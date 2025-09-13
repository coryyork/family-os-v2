interface RealtimeConfig {
  token: string;
  onMessage?: (message: string) => void;
  onError?: (error: Error) => void;
  onStatusChange?: (status: RealtimeStatus) => void;
}

export type RealtimeStatus = "disconnected" | "connecting" | "connected" | "listening" | "error";

// Browser-compatible event emitter
class SimpleEventEmitter {
  private listeners: Map<string, Set<Function>> = new Map();

  on(event: string, listener: Function): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(listener);
  }

  off(event: string, listener: Function): void {
    const eventListeners = this.listeners.get(event);
    if (eventListeners) {
      eventListeners.delete(listener);
      if (eventListeners.size === 0) {
        this.listeners.delete(event);
      }
    }
  }

  emit(event: string, ...args: any[]): void {
    const eventListeners = this.listeners.get(event);
    if (eventListeners) {
      eventListeners.forEach(listener => listener(...args));
    }
  }

  removeAllListeners(event?: string): void {
    if (event) {
      this.listeners.delete(event);
    } else {
      this.listeners.clear();
    }
  }
}

export class RealtimeVoiceService extends SimpleEventEmitter {
  private ws: WebSocket | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private audioContext: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private status: RealtimeStatus = "disconnected";
  private config: RealtimeConfig | null = null;
  private audioQueue: Float32Array[] = [];
  private isPlaying = false;
  private audioProcessor: ScriptProcessorNode | null = null;
  private isRecording = false;
  private retryCount = 0;
  private maxRetries = 3; // Reduced for circuit breaker
  private isRetrying = false;
  
  // Circuit breaker properties
  private circuitBreakerState: "closed" | "open" | "half-open" = "closed";
  private failureCount = 0;
  private lastFailureTime = 0;
  private circuitBreakerTimeout = 5000; // 5 seconds cooldown for testing
  private maxFailures = 3; // Open circuit after 3 consecutive failures
  private hasRecordedSuccessForSession = false; // Track if we've recorded success for current session

  constructor() {
    super();
  }

  // Circuit breaker methods
  private recordFailure() {
    this.failureCount++;
    this.lastFailureTime = Date.now();
    
    if (this.failureCount >= this.maxFailures) {
      this.circuitBreakerState = "open";
      console.log(`🔴 Circuit breaker OPENED after ${this.failureCount} failures. Cooldown: ${this.circuitBreakerTimeout}ms`);
    }
  }

  private recordSuccess() {
    console.log("🔍 DEBUG: recordSuccess() called from:", new Error().stack?.split('\n')[2]?.trim());
    this.failureCount = 0;
    this.retryCount = 0;
    this.circuitBreakerState = "closed";
    console.log("🟢 Circuit breaker CLOSED - service restored");
  }

  private canRetry(): boolean {
    const now = Date.now();
    
    switch (this.circuitBreakerState) {
      case "closed":
        return this.retryCount < this.maxRetries;
      
      case "open":
        // Check if cooldown period has passed
        if (now - this.lastFailureTime > this.circuitBreakerTimeout) {
          this.circuitBreakerState = "half-open";
          console.log("🟡 Circuit breaker HALF-OPEN - attempting test connection");
          return true;
        }
        return false;
      
      case "half-open":
        // Allow one retry in half-open state
        return this.retryCount === 0;
      
      default:
        return false;
    }
  }

  async connect(config: RealtimeConfig): Promise<void> {
    this.config = config;
    
    // Reset session success flag for new connection
    this.hasRecordedSuccessForSession = false;
    
    // Close any existing connection first to prevent multiple WebSockets
    if (this.ws && this.ws.readyState !== WebSocket.CLOSED) {
      this.ws.close();
      this.ws = null;
    }
    
    this.setStatus("connecting");

    try {
      // Don't capture microphone here - wait until session.updated
      // This prevents mic staying on during failed connections

      // Connect to our relay server instead of directly to OpenAI
      const wsUrl = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/realtime-voice?token=${encodeURIComponent(config.token)}`;
      console.log("Connecting to voice WebSocket:", wsUrl);
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        // Set to connected when WebSocket opens successfully
        console.log("WebSocket connected, waiting for session configuration...");
        this.setStatus("connected");
        // Don't reset retry count here - only reset on successful session configuration
        // Don't reset circuit breaker state here - only reset on successful session configuration
        this.isRetrying = false;
        // Don't send session update immediately - wait for session.created from OpenAI
      };

      this.ws.onmessage = async (event) => {
        // OpenAI Realtime API sends JSON messages (not binary)
        try {
          let data = event.data;
          
          // If it's a Blob, convert to text first
          if (event.data instanceof Blob) {
            data = await event.data.text();
          }
          
          const message = JSON.parse(data);
          this.handleMessage(message);
        } catch (error) {
          console.error("Failed to parse message:", error, event.data);
        }
      };

      this.ws.onerror = (error) => {
        console.error("WebSocket error:", error);
        this.setStatus("error");
        config.onError?.(new Error("WebSocket connection failed"));
      };

      this.ws.onclose = () => {
        // Only set disconnected and cleanup if we're not retrying (to prevent UI flashing)
        if (!this.isRetrying) {
          this.setStatus("disconnected");
          this.cleanup();
        }
      };
    } catch (error) {
      console.error("Failed to connect:", error);
      this.setStatus("error");
      throw error;
    }
  }

  private async startMicrophoneCapture() {
    // Get user media for microphone access with proper constraints
    const audioConstraints = {
      audio: {
        channelCount: 1,
        sampleRate: { ideal: 24000, min: 16000, max: 48000 },
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      }
    };
    
    this.stream = await navigator.mediaDevices.getUserMedia(audioConstraints);
    console.log("Microphone captured successfully");

    // Initialize audio context for playback
    this.audioContext = new AudioContext({ sampleRate: 24000 });
    console.log("AudioContext initialized");
  }

  private sendSessionUpdate() {
    // DISABLED: Session update causes server errors even with minimal configuration
    // Instructions are now sent directly in response.create calls instead
    console.log("Session update disabled to prevent OpenAI server errors");
    return;
  }

  private startRecording() {
    if (!this.stream || !this.audioContext) {
      console.error("Cannot start recording: stream or audioContext not initialized");
      return;
    }
    
    this.isRecording = true;
    console.log("Starting audio recording with proper protocol...");

    try {
      // Use AudioContext to process audio chunks with proper buffering
      const source = this.audioContext.createMediaStreamSource(this.stream);
      // Use 4096 buffer size for desktop, could use 2048 for mobile if needed
      const bufferSize = 4096;
      this.audioProcessor = this.audioContext.createScriptProcessor(bufferSize, 1, 1);

      source.connect(this.audioProcessor);
      this.audioProcessor.connect(this.audioContext.destination);

      // Buffer for accumulating audio before commit
      let audioBuffer: Int16Array[] = [];
      let bufferStartTime = Date.now();
      const BUFFER_DURATION_MS = 1000; // Commit every 1 second
      let silenceDetectionCount = 0;
      const SILENCE_THRESHOLD = 0.01;

      this.audioProcessor.onaudioprocess = (e) => {
        if (!this.isRecording || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;

        const inputData = e.inputBuffer.getChannelData(0);
        
        // Check if audio is above silence threshold
        const audioLevel = Math.max(...Array.from(inputData).map(Math.abs));
        if (audioLevel < SILENCE_THRESHOLD) {
          silenceDetectionCount++;
        } else {
          silenceDetectionCount = 0;
        }
        
        const pcm16 = this.float32ToPCM16(inputData);
        
        // Add to buffer
        audioBuffer.push(pcm16);
        
        // Check if we should commit the buffer
        const currentTime = Date.now();
        if (currentTime - bufferStartTime >= BUFFER_DURATION_MS) {
          // Only commit if we have non-silent audio
          if (silenceDetectionCount < 10 || audioBuffer.length > 0) {
            this.commitAudioBuffer(audioBuffer);
          }
          audioBuffer = [];
          bufferStartTime = currentTime;
        }
      };

      console.log("Audio processor started, recording in progress...");
    } catch (error) {
      console.error("Error starting recording:", error);
      this.isRecording = false;
      this.config?.onError?.(new Error("Failed to start audio recording"));
    }
  }

  private commitAudioBuffer(audioBuffer: Int16Array[]) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || audioBuffer.length === 0) return;

    try {
      // Combine all buffered chunks into a single array for efficiency
      const totalLength = audioBuffer.reduce((sum, chunk) => sum + chunk.length, 0);
      
      // Check if we have at least 100ms of audio (2400 samples at 24kHz)
      if (totalLength < 2400) {
        console.log(`Audio buffer too small: ${totalLength} samples, skipping commit`);
        return;
      }
      
      const combinedBuffer = new Int16Array(totalLength);
      let offset = 0;
      
      for (const chunk of audioBuffer) {
        combinedBuffer.set(chunk, offset);
        offset += chunk.length;
      }

      // Send raw PCM16 audio (OpenAI's expected format)
      this.ws.send(JSON.stringify({
        type: "input_audio_buffer.append",
        audio: this.arrayBufferToBase64(combinedBuffer.buffer)
      }));

      // Commit the buffer
      this.ws.send(JSON.stringify({
        type: "input_audio_buffer.commit"
      }));

      // Request a response - configuration is already set in session.update
      this.ws.send(JSON.stringify({
        type: "response.create"
      }));

      console.log(`Committed PCM16 audio buffer: ${totalLength} samples (${(totalLength / 24000).toFixed(2)}s)`);
    } catch (error) {
      console.error("Error committing audio buffer:", error);
    }
  }

  private handleAudioData(audioData: Uint8Array) {
    // Handle binary audio data from OpenAI
    // First check if this is actually audio data
    if (audioData.length % 2 !== 0) {
      console.warn('Received binary data with odd byte length, skipping');
      return;
    }
    // Convert to base64 and queue for playback
    const base64Audio = this.uint8ArrayToBase64(audioData);
    this.queueAudio(base64Audio);
  }

  private uint8ArrayToBase64(uint8Array: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < uint8Array.length; i++) {
      binary += String.fromCharCode(uint8Array[i]);
    }
    return btoa(binary);
  }

  private handleMessage(message: any) {
    switch (message.type) {
      case "session.created":
        console.log("Session created, configuring audio settings...");
        
        // Send session configuration - this is REQUIRED for the API to work
        const sessionUpdate = {
          type: "session.update",
          session: {
            modalities: ["text", "audio"],
            instructions: "You are Zero, a helpful AI assistant for the Field Force productivity app. Be concise and helpful. Help users manage their tasks, goals, and issues.",
            voice: "alloy",
            input_audio_format: "pcm16",
            output_audio_format: "pcm16",
            input_audio_transcription: {
              enabled: false
            },
            turn_detection: {
              type: "none"
            },
            temperature: 0.8,
            max_response_output_tokens: 4096
          }
        };
        
        console.log("Sending session update:", JSON.stringify(sessionUpdate));
        this.ws?.send(JSON.stringify(sessionUpdate));
        
        // Start microphone capture after sending configuration
        console.log("Starting microphone capture...");
        this.startMicrophoneCapture().then(() => {
          // Set the proper status and start recording
          this.setStatus("listening");
          this.startRecording();
          console.log("Microphone capture started successfully, now listening for voice input");
        }).catch(error => {
          console.error("Failed to capture microphone:", error);
          this.setStatus("error");
          this.config?.onError?.(new Error("Failed to access microphone"));
        });
        break;

      case "session.updated":
        console.log("Session updated successfully!");
        // Don't call recordSuccess() here - wait for actual AI output
        // Microphone is already started in session.created
        break;

      case "response.audio.delta":
        // First successful response - record success for circuit breaker
        if (!this.hasRecordedSuccessForSession) {
          this.recordSuccess();
          this.hasRecordedSuccessForSession = true;
        }
        if (message.delta) {
          this.queueAudio(message.delta);
        }
        break;

      case "response.audio_transcript.delta":
        if (message.delta) {
          this.config?.onMessage?.(message.delta);
        }
        break;

      case "response.text.delta":
        // First successful response - record success for circuit breaker
        if (!this.hasRecordedSuccessForSession) {
          this.recordSuccess();
          this.hasRecordedSuccessForSession = true;
        }
        if (message.delta) {
          this.config?.onMessage?.(message.delta);
        }
        break;

      case "response.done":
        // Response completed
        this.playQueuedAudio();
        break;

      case "error":
        console.error("Realtime API error:", message.error);
        this.recordFailure();
        
        if (this.canRetry()) {
          // Don't let WebSocket close trigger disconnect status during retry
          this.isRetrying = true;
          this.retryWithBackoff();
        } else {
          // Circuit breaker is open or retries exhausted
          this.isRetrying = false;
          const errorMsg = this.circuitBreakerState === "open" 
            ? "Voice service temporarily unavailable due to external service issues. Please try again later."
            : message.error.message;
          this.config?.onError?.(new Error(errorMsg));
        }
        break;
    }
  }

  private async retryWithBackoff() {
    this.retryCount++;
    // Longer initial delay to reduce flashing - start at 2 seconds
    const backoffDelay = Math.min(2000 * Math.pow(1.5, this.retryCount - 1), 30000); // Cap at 30s
    const jitter = Math.random() * 0.2 * backoffDelay; // Add 20% jitter
    const totalDelay = backoffDelay + jitter;
    
    console.log(`Retrying connection in ${Math.round(totalDelay)}ms (attempt ${this.retryCount}/${this.maxRetries}) - keeping UI stable`);
    
    // Don't change status during retries to prevent UI flashing
    // Keep the current "connected" status to maintain steady UI state
    
    // Wait for backoff period
    await new Promise(resolve => setTimeout(resolve, totalDelay));
    
    // Only retry if we're still supposed to be retrying (user might have disconnected)
    if (this.config && this.isRetrying) {
      // Reset retry flag before attempting new connection
      this.isRetrying = false;
      this.connect(this.config);
    }
  }

  private queueAudio(base64Audio: string) {
    const audioData = this.base64ToArrayBuffer(base64Audio);
    const float32Audio = this.pcm16ToFloat32(new Int16Array(audioData));
    this.audioQueue.push(float32Audio);
  }

  private async playQueuedAudio() {
    if (this.isPlaying || !this.audioContext || this.audioQueue.length === 0) return;

    this.isPlaying = true;

    // Combine all audio chunks
    const totalLength = this.audioQueue.reduce((sum, chunk) => sum + chunk.length, 0);
    const combinedAudio = new Float32Array(totalLength);
    let offset = 0;

    for (const chunk of this.audioQueue) {
      combinedAudio.set(chunk, offset);
      offset += chunk.length;
    }

    // Create audio buffer and play
    const audioBuffer = this.audioContext.createBuffer(1, combinedAudio.length, 24000);
    audioBuffer.copyToChannel(combinedAudio, 0);

    const source = this.audioContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.audioContext.destination);
    source.onended = () => {
      this.isPlaying = false;
      this.audioQueue = [];
    };
    source.start();
  }

  private float32ToPCM16(float32Array: Float32Array): Int16Array {
    const pcm16 = new Int16Array(float32Array.length);
    for (let i = 0; i < float32Array.length; i++) {
      // Clamp the value between -1 and 1
      const s = Math.max(-1, Math.min(1, float32Array[i]));
      // Convert to 16-bit signed integer
      // Use proper scaling: multiply by 32768 for negative, 32767 for positive
      pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return pcm16;
  }

  private pcm16ToFloat32(pcm16Array: Int16Array): Float32Array {
    const float32 = new Float32Array(pcm16Array.length);
    for (let i = 0; i < pcm16Array.length; i++) {
      float32[i] = pcm16Array[i] / (pcm16Array[i] < 0 ? 0x8000 : 0x7FFF);
    }
    return float32;
  }

  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  private pcm16ToWav(pcmData: Int16Array, sampleRate: number, channels: number): ArrayBuffer {
    const length = pcmData.length;
    const arrayBuffer = new ArrayBuffer(44 + length * 2);
    const view = new DataView(arrayBuffer);

    // WAV header
    const writeString = (offset: number, string: string) => {
      for (let i = 0; i < string.length; i++) {
        view.setUint8(offset + i, string.charCodeAt(i));
      }
    };

    writeString(0, 'RIFF'); // ChunkID
    view.setUint32(4, 36 + length * 2, true); // ChunkSize
    writeString(8, 'WAVE'); // Format
    writeString(12, 'fmt '); // Subchunk1ID
    view.setUint32(16, 16, true); // Subchunk1Size
    view.setUint16(20, 1, true); // AudioFormat (PCM)
    view.setUint16(22, channels, true); // NumChannels
    view.setUint32(24, sampleRate, true); // SampleRate
    view.setUint32(28, sampleRate * channels * 2, true); // ByteRate
    view.setUint16(32, channels * 2, true); // BlockAlign
    view.setUint16(34, 16, true); // BitsPerSample
    writeString(36, 'data'); // Subchunk2ID
    view.setUint32(40, length * 2, true); // Subchunk2Size

    // PCM data
    let offset = 44;
    for (let i = 0; i < length; i++) {
      view.setInt16(offset, pcmData[i], true);
      offset += 2;
    }

    return arrayBuffer;
  }

  private base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }

  private setStatus(status: RealtimeStatus) {
    this.status = status;
    this.config?.onStatusChange?.(status);
    this.emit("statusChange", status);
  }

  private async cleanup() {
    console.log("Cleaning up voice service...");
    
    this.isRecording = false;
    
    if (this.audioProcessor) {
      this.audioProcessor.disconnect();
      this.audioProcessor = null;
    }

    if (this.mediaRecorder) {
      this.mediaRecorder.stop();
      this.mediaRecorder = null;
    }

    // Explicitly stop all MediaStream tracks to release microphone
    if (this.stream) {
      this.stream.getTracks().forEach(track => {
        console.log(`Stopping track: ${track.kind} (${track.label})`);
        track.stop();
      });
      this.stream = null;
    }

    // Properly close AudioContext
    if (this.audioContext) {
      try {
        await this.audioContext.close();
        console.log("AudioContext closed successfully");
      } catch (error) {
        console.error("Error closing AudioContext:", error);
      }
      this.audioContext = null;
    }

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    this.audioQueue = [];
    this.isPlaying = false;
  }

  async disconnect() {
    await this.cleanup();
    this.setStatus("disconnected");
  }

  sendMessage(message: string) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket is not connected");
    }

    this.ws.send(JSON.stringify({
      type: "conversation.item.create",
      item: {
        type: "message",
        role: "user",
        content: [{
          type: "text",
          text: message
        }]
      }
    }));

    // Request a response with audio configuration
    this.ws.send(JSON.stringify({
      type: "response.create",
      response: {
        modalities: ["text", "audio"],
        audio: {
          voice: "verse",
          format: "pcm16"
        }
      }
    }));
  }

  getStatus(): RealtimeStatus {
    return this.status;
  }
}
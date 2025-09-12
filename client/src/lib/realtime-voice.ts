interface RealtimeConfig {
  token: string;
  onMessage?: (message: string) => void;
  onError?: (error: Error) => void;
  onStatusChange?: (status: RealtimeStatus) => void;
}

export type RealtimeStatus = "disconnected" | "connecting" | "connected" | "error";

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

  constructor() {
    super();
  }

  async connect(config: RealtimeConfig): Promise<void> {
    this.config = config;
    this.setStatus("connecting");

    try {
      // Get user media for microphone access
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 24000,
          echoCancellation: true,
          noiseSuppression: true,
        }
      });

      // Initialize audio context for playback
      this.audioContext = new AudioContext({ sampleRate: 24000 });

      // Connect to our relay server instead of directly to OpenAI
      const wsUrl = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/realtime-voice?token=${encodeURIComponent(config.token)}`;
      console.log("Connecting to voice WebSocket:", wsUrl);
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this.setStatus("connected");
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
        this.setStatus("disconnected");
        this.cleanup();
      };
    } catch (error) {
      console.error("Failed to connect:", error);
      this.setStatus("error");
      throw error;
    }
  }

  private sendSessionUpdate() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    // Use minimal configuration to avoid server errors
    const sessionConfig = {
      type: "session.update",
      session: {
        modalities: ["text", "audio"],
        instructions: "You are Zero, a helpful AI assistant. Be concise and helpful.",
        voice: "verse", // Use Realtime-supported voice
        input_audio_format: "pcm16",
        output_audio_format: "pcm16"
        // Temporarily removing turn_detection to reduce variables
      }
    };

    console.log("Sending session update:", JSON.stringify(sessionConfig, null, 2));
    this.ws.send(JSON.stringify(sessionConfig));
  }

  private startRecording() {
    if (!this.stream) return;

    // Create a MediaRecorder to capture audio
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') 
      ? 'audio/webm;codecs=opus' 
      : 'audio/webm';

    this.mediaRecorder = new MediaRecorder(this.stream, {
      mimeType,
      bitsPerSecond: 128000
    });

    // Use AudioContext to process audio chunks
    const source = this.audioContext!.createMediaStreamSource(this.stream);
    const processor = this.audioContext!.createScriptProcessor(4096, 1, 1);

    source.connect(processor);
    processor.connect(this.audioContext!.destination);

    processor.onaudioprocess = (e) => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        const inputData = e.inputBuffer.getChannelData(0);
        const pcm16 = this.float32ToPCM16(inputData);
        
        // Send audio data to OpenAI
        this.ws.send(JSON.stringify({
          type: "input_audio_buffer.append",
          audio: this.arrayBufferToBase64(pcm16.buffer)
        }));
      }
    };

    this.mediaRecorder.start();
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
        console.log("Session created, configuring session...");
        // Now send session update with our configuration
        this.sendSessionUpdate();
        break;

      case "session.updated":
        console.log("Session updated, starting recording...");
        // Session is configured, now start recording
        this.startRecording();
        break;

      case "response.audio.delta":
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
        this.config?.onError?.(new Error(message.error.message));
        break;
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
      const s = Math.max(-1, Math.min(1, float32Array[i]));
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

  private cleanup() {
    if (this.mediaRecorder) {
      this.mediaRecorder.stop();
      this.mediaRecorder = null;
    }

    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }

    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    this.audioQueue = [];
    this.isPlaying = false;
  }

  disconnect() {
    this.cleanup();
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

    // Request a response
    this.ws.send(JSON.stringify({
      type: "response.create"
    }));
  }

  getStatus(): RealtimeStatus {
    return this.status;
  }
}
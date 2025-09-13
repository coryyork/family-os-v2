interface DirectVoiceConfig {
  sessionToken: string;
  onMessage?: (message: string) => void;
  onError?: (error: Error) => void;
  onStatusChange?: (status: VoiceStatus) => void;
}

export type VoiceStatus = "disconnected" | "connecting" | "connected" | "listening" | "error";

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

export class WebRTCVoiceService extends SimpleEventEmitter {
  private ws: WebSocket | null = null;
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private status: VoiceStatus = "disconnected";
  private config: DirectVoiceConfig | null = null;
  private isListening = false;
  private cleanup = false;

  constructor() {
    super();
  }

  async connect(config: DirectVoiceConfig): Promise<void> {
    this.config = config;
    this.cleanup = false;
    this.setStatus("connecting");

    try {
      // Get user media for microphone first
      await this.setupMicrophone();

      // Connect directly to OpenAI Realtime API using ephemeral token
      const wsUrl = `wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview&session=${config.sessionToken}`;
      console.log("🔗 Connecting directly to OpenAI Realtime API with session token");
      
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        console.log("✅ Connected to OpenAI Realtime API");
        this.setStatus("connected");
        this.sendSessionUpdate();
      };

      this.ws.onmessage = (event) => {
        this.handleMessage(event);
      };

      this.ws.onerror = (error) => {
        console.error("❌ WebSocket error:", error);
        this.setStatus("error");
        config.onError?.(new Error("Connection to OpenAI failed"));
      };

      this.ws.onclose = () => {
        console.log("🔌 WebSocket closed");
        if (!this.cleanup) {
          this.setStatus("disconnected");
        }
      };

    } catch (error) {
      console.error("❌ Failed to connect:", error);
      this.setStatus("error");
      this.cleanup = true;
      await this.disconnect();
      throw error;
    }
  }

  private async setupMicrophone(): Promise<void> {
    try {
      const constraints = {
        audio: {
          channelCount: 1,
          sampleRate: { ideal: 24000, min: 16000, max: 48000 },
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        }
      };

      this.mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      console.log("🎤 Microphone access granted");

      // Audio tracks will be processed directly via AudioContext
      const audioTrack = this.mediaStream.getAudioTracks()[0];
      console.log("🎤 Microphone track ready for audio processing");

      // Initialize audio context for playback
      this.audioContext = new AudioContext({ sampleRate: 24000 });

    } catch (error) {
      console.error("❌ Failed to setup microphone:", error);
      throw new Error("Microphone access required for voice chat");
    }
  }

  private sendSessionUpdate(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    const sessionUpdate = {
      type: "session.update",
      session: {
        modalities: ["text", "audio"],
        instructions: "You are Zero, a helpful AI assistant. Be conversational and natural. Keep responses brief and engaging.",
        voice: "verse",
        input_audio_format: "pcm16",
        output_audio_format: "pcm16",
        turn_detection: {
          type: "server_vad",
          threshold: 0.5,
          prefix_padding_ms: 300,
          silence_duration_ms: 500
        }
      }
    };

    this.ws.send(JSON.stringify(sessionUpdate));
    console.log("⚙️ Sent session configuration to OpenAI");
  }

  private handleMessage(event: MessageEvent): void {
    try {
      // Check if this is binary audio data
      if (event.data instanceof ArrayBuffer) {
        this.handleAudioData(new Uint8Array(event.data));
        return;
      }

      // Parse JSON message
      const message = JSON.parse(event.data);
      console.log("📧 Received from OpenAI:", message.type);

      switch (message.type) {
        case "session.created":
          console.log("🎉 Session created successfully");
          break;

        case "session.updated":
          console.log("✅ Session configured, ready for audio");
          this.setStatus("listening");
          this.startAudioCapture();
          break;

        case "conversation.item.created":
          if (message.item?.type === "message" && message.item?.role === "assistant") {
            const content = message.item.content?.[0]?.text || "";
            if (content) {
              this.config?.onMessage?.(content);
            }
          }
          break;

        case "response.audio.delta":
          if (message.delta) {
            this.playAudio(message.delta);
          }
          break;

        case "error":
          console.error("🚨 OpenAI Error:", message.error);
          this.config?.onError?.(new Error(message.error?.message || "OpenAI error"));
          break;

        default:
          console.log("📧 Unhandled message type:", message.type);
      }
    } catch (error) {
      console.error("❌ Failed to parse message:", error);
    }
  }

  private handleAudioData(audioData: Uint8Array): void {
    if (!this.audioContext || this.cleanup) return;
    
    // Convert Uint8Array to base64 and play
    const base64Audio = this.uint8ArrayToBase64(audioData);
    this.playAudio(base64Audio);
  }

  private uint8ArrayToBase64(uint8Array: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < uint8Array.length; i++) {
      binary += String.fromCharCode(uint8Array[i]);
    }
    return btoa(binary);
  }

  private async playAudio(base64Audio: string): Promise<void> {
    if (!this.audioContext || this.cleanup) return;

    try {
      // Decode base64 to ArrayBuffer
      const binaryString = atob(base64Audio);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      // Decode PCM16 audio data
      const audioBuffer = await this.audioContext.decodeAudioData(bytes.buffer);
      
      // Create and play audio source
      const source = this.audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(this.audioContext.destination);
      source.start();

      console.log("🔊 Playing audio response");
    } catch (error) {
      console.error("❌ Audio playback error:", error);
    }
  }

  private startAudioCapture(): void {
    if (!this.mediaStream || !this.audioContext) return;

    console.log("🎤 Starting audio capture...");
    
    // Create audio processor for capturing microphone input
    const source = this.audioContext.createMediaStreamSource(this.mediaStream);
    const processor = this.audioContext.createScriptProcessor(4096, 1, 1);

    processor.onaudioprocess = (e) => {
      if (!this.isListening || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;

      const inputData = e.inputBuffer.getChannelData(0);
      const pcm16 = this.float32ToPCM16(inputData);
      
      // Send audio to OpenAI
      this.ws.send(JSON.stringify({
        type: "input_audio_buffer.append",
        audio: this.arrayBufferToBase64(pcm16.buffer)
      }));
    };

    source.connect(processor);
    processor.connect(this.audioContext.destination);
    
    this.isListening = true;
    console.log("🎤 Audio capture started");
  }

  private float32ToPCM16(float32Array: Float32Array): Int16Array {
    const pcm16 = new Int16Array(float32Array.length);
    for (let i = 0; i < float32Array.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Array[i]));
      pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return pcm16;
  }

  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  startListening(): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      console.log("🎤 Starting to listen for voice input");
      this.isListening = true;
      this.setStatus("listening");
    }
  }

  stopListening(): void {
    console.log("🔇 Stopping voice input");
    this.isListening = false;
    this.setStatus("connected");
  }

  async disconnect(): Promise<void> {
    console.log("🔄 Disconnecting voice service...");
    this.cleanup = true;
    this.isListening = false;

    // Close WebSocket connection
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    // Stop microphone and clean up media stream
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => {
        track.stop();
        console.log("🔇 Stopped microphone track:", track.kind);
      });
      this.mediaStream = null;
    }

    // Close audio context
    if (this.audioContext && this.audioContext.state !== "closed") {
      await this.audioContext.close();
      this.audioContext = null;
    }

    this.setStatus("disconnected");
    this.removeAllListeners();
    console.log("✅ Voice service disconnected and cleaned up");
  }

  private setStatus(status: VoiceStatus): void {
    if (this.status !== status) {
      this.status = status;
      console.log(`🔄 Voice status changed to: ${status}`);
      this.config?.onStatusChange?.(status);
      this.emit("statusChange", status);
    }
  }

  getStatus(): VoiceStatus {
    return this.status;
  }

  isConnected(): boolean {
    return this.status === "connected" || this.status === "listening";
  }
}
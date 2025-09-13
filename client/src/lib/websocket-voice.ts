interface VoiceConfig {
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

export class WebSocketVoiceService extends SimpleEventEmitter {
  private ws: WebSocket | null = null;
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private scriptProcessor: ScriptProcessorNode | null = null;
  private remoteAudio: HTMLAudioElement | null = null;
  private status: VoiceStatus = "disconnected";
  private config: VoiceConfig | null = null;
  private isListening = false;
  private cleanup = false;

  constructor() {
    super();
  }

  async connect(config: VoiceConfig): Promise<void> {
    this.config = config;
    this.cleanup = false;
    this.setStatus("connecting");

    try {
      console.log("🔗 Starting WebSocket + Web Audio API connection to OpenAI proxy");

      // Set up Web Audio API for microphone processing
      await this.setupWebAudio();

      // Connect to our backend WebSocket proxy (not directly to OpenAI)
      await this.connectToBackendProxy();

    } catch (error) {
      console.error("❌ Failed to connect:", error);
      this.setStatus("error");
      this.cleanup = true;
      await this.disconnect();
      throw error;
    }
  }

  private async setupWebAudio(): Promise<void> {
    try {
      console.log("🎵 Setting up Web Audio API...");

      // Create AudioContext
      this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      
      // Get microphone access
      const constraints = {
        audio: {
          sampleRate: { ideal: 24000, min: 16000, max: 48000 },
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        }
      };

      this.mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      console.log("🎤 Microphone access granted");

      // Create source from microphone
      const source = this.audioContext.createMediaStreamSource(this.mediaStream);
      
      // Create script processor for real-time audio processing
      const bufferSize = 4096; // Power of 2, between 256-16384
      this.scriptProcessor = this.audioContext.createScriptProcessor(bufferSize, 1, 1);

      // Process audio in real-time
      this.scriptProcessor.onaudioprocess = (event) => {
        if (this.isListening && this.ws && this.ws.readyState === WebSocket.OPEN) {
          const inputData = event.inputBuffer.getChannelData(0);
          
          // Convert to PCM16 format as required by OpenAI
          const pcm16Data = this.convertToPCM16(inputData);
          
          // Send binary audio data to backend proxy
          const audioMessage = {
            type: "input_audio_buffer.append",
            audio: Array.from(pcm16Data) // Convert to regular array for JSON
          };
          
          this.ws.send(JSON.stringify(audioMessage));
        }
      };

      // Connect the audio graph: microphone -> script processor -> destination
      source.connect(this.scriptProcessor);
      this.scriptProcessor.connect(this.audioContext.destination);

      console.log("✅ Web Audio API setup complete");

    } catch (error) {
      console.error("❌ Failed to setup Web Audio API:", error);
      throw new Error("Microphone access required for voice chat");
    }
  }

  private convertToPCM16(float32Array: Float32Array): Int16Array {
    // Convert Float32 audio data to PCM16 format (required by OpenAI)
    const buffer = new ArrayBuffer(float32Array.length * 2);
    const view = new DataView(buffer);
    
    for (let i = 0; i < float32Array.length; i++) {
      // Convert from -1.0 to 1.0 range to -32768 to 32767 range
      const sample = Math.max(-1, Math.min(1, float32Array[i]));
      view.setInt16(i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
    }
    
    return new Int16Array(buffer);
  }

  private async connectToBackendProxy(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        // Connect to our backend WebSocket proxy (not directly to OpenAI)
        const wsUrl = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/realtime-voice`;
        console.log("🚀 Connecting to backend proxy:", wsUrl);
        
        this.ws = new WebSocket(wsUrl);

        this.ws.onopen = () => {
          console.log("✅ Connected to backend WebSocket proxy");
          this.setStatus("connected");
          resolve();
        };

        this.ws.onmessage = (event) => {
          this.handleWebSocketMessage(event.data);
        };

        this.ws.onerror = (error) => {
          console.error("❌ WebSocket error:", error);
          this.config?.onError?.(new Error("WebSocket connection error"));
          reject(error);
        };

        this.ws.onclose = () => {
          console.log("🔌 WebSocket connection closed");
          if (!this.cleanup) {
            this.setStatus("error");
            this.config?.onError?.(new Error("WebSocket connection lost"));
          }
        };

      } catch (error) {
        console.error("❌ Failed to create WebSocket connection:", error);
        reject(error);
      }
    });
  }

  private handleWebSocketMessage(data: string): void {
    try {
      const message = JSON.parse(data);
      console.log("📧 Received from backend proxy:", message.type);

      switch (message.type) {
        case "session.created":
          console.log("🎉 OpenAI session created successfully via proxy");
          this.setStatus("listening");
          this.isListening = true;
          break;

        case "session.updated":
          console.log("✅ OpenAI session configured, ready for audio");
          break;

        case "input_audio_buffer.speech_started":
          console.log("🎤 Speech detection started");
          break;

        case "input_audio_buffer.speech_stopped":
          console.log("🔇 Speech detection stopped");
          break;

        case "response.audio.delta":
          // Handle audio response from OpenAI
          if (message.delta) {
            this.playAudioResponse(message.delta);
          }
          break;

        case "response.audio.transcript.delta":
          // Handle transcript from OpenAI
          if (message.delta) {
            this.config?.onMessage?.(message.delta);
          }
          break;

        case "conversation.item.created":
          if (message.item?.type === "message" && message.item?.role === "assistant") {
            const content = message.item.content?.[0]?.text || "";
            if (content) {
              this.config?.onMessage?.(content);
            }
          }
          break;

        case "response.text.delta":
          if (message.delta) {
            this.config?.onMessage?.(message.delta);
          }
          break;

        case "error":
          console.error("🚨 OpenAI Error via proxy:", message.error);
          this.config?.onError?.(new Error(message.error?.message || "OpenAI error"));
          break;

        default:
          console.log("📧 Unhandled message type:", message.type);
      }
    } catch (error) {
      console.error("❌ Failed to parse WebSocket message:", error);
    }
  }

  private playAudioResponse(audioData: string): void {
    try {
      // Convert base64 audio data to playable audio
      // OpenAI sends audio as base64 encoded PCM16
      const binaryString = atob(audioData);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      // Convert PCM16 to audio buffer and play
      if (this.audioContext) {
        const audioBuffer = this.audioContext.createBuffer(1, bytes.length / 2, 24000);
        const channelData = audioBuffer.getChannelData(0);
        
        const dataView = new DataView(bytes.buffer);
        for (let i = 0; i < channelData.length; i++) {
          channelData[i] = dataView.getInt16(i * 2, true) / 0x7FFF;
        }

        const source = this.audioContext.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(this.audioContext.destination);
        source.start();
      }
    } catch (error) {
      console.error("❌ Failed to play audio response:", error);
    }
  }

  startListening(): void {
    if (this.ws?.readyState === WebSocket.OPEN && this.audioContext) {
      console.log("🎤 Starting to listen for voice input");
      this.isListening = true;
      this.setStatus("listening");
      
      // Resume audio context if suspended (required for some browsers)
      if (this.audioContext.state === 'suspended') {
        this.audioContext.resume();
      }
    }
  }

  stopListening(): void {
    console.log("🔇 Stopping voice input");
    this.isListening = false;
    this.setStatus("connected");
  }

  async disconnect(): Promise<void> {
    console.log("🔄 Disconnecting WebSocket voice service...");
    this.cleanup = true;
    this.isListening = false;

    // Close WebSocket
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    // Clean up Web Audio API
    if (this.scriptProcessor) {
      this.scriptProcessor.disconnect();
      this.scriptProcessor = null;
    }

    if (this.audioContext) {
      await this.audioContext.close();
      this.audioContext = null;
    }

    // Stop microphone
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => {
        track.stop();
        console.log("🔇 Stopped microphone track:", track.kind);
      });
      this.mediaStream = null;
    }

    // Stop remote audio
    if (this.remoteAudio) {
      this.remoteAudio.pause();
      this.remoteAudio.src = "";
      this.remoteAudio = null;
    }

    this.setStatus("disconnected");
    this.removeAllListeners();
    console.log("✅ WebSocket voice service disconnected and cleaned up");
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
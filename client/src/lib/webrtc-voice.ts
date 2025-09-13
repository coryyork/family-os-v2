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
  private peerConnection: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private mediaStream: MediaStream | null = null;
  private remoteAudio: HTMLAudioElement | null = null;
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
      console.log("🔗 Starting OpenAI Realtime API WebRTC connection");

      // Get user media for microphone first
      await this.setupMicrophone();

      // Create RTCPeerConnection with proper configuration for OpenAI
      this.peerConnection = new RTCPeerConnection({
        iceServers: []  // OpenAI handles ICE internally
      });

      // Set up peer connection event handlers
      this.setupPeerConnectionHandlers();
      
      // Add explicit audio transceiver for robust negotiation
      this.peerConnection.addTransceiver('audio', { direction: 'sendrecv' });
      console.log("🔊 Added explicit audio transceiver");
      
      // Add microphone track to peer connection
      if (this.mediaStream) {
        this.mediaStream.getTracks().forEach(track => {
          this.peerConnection!.addTrack(track, this.mediaStream!);
          console.log("🎤 Added microphone track to peer connection");
        });
      }

      // Create data channel for OpenAI events
      this.dataChannel = this.peerConnection.createDataChannel('oai-events', {
        ordered: true
      });
      
      this.setupDataChannelHandlers(this.dataChannel);

      // Create offer and connect to OpenAI
      await this.connectToOpenAI();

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

    } catch (error) {
      console.error("❌ Failed to setup microphone:", error);
      throw new Error("Microphone access required for voice chat");
    }
  }

  private setupPeerConnectionHandlers(): void {
    if (!this.peerConnection) return;

    // Handle remote audio tracks from OpenAI
    this.peerConnection.ontrack = (event) => {
      console.log("🔊 Received remote audio track from OpenAI");
      const [remoteStream] = event.streams;
      
      if (remoteStream && remoteStream.getAudioTracks().length > 0) {
        // Create HTML audio element for playback
        if (!this.remoteAudio) {
          this.remoteAudio = new Audio();
          this.remoteAudio.autoplay = true;
          this.remoteAudio.playsInline = true; // Important for mobile
        }
        
        this.remoteAudio.srcObject = remoteStream;
        console.log("🔊 Connected OpenAI audio stream to audio element");
      }
    };

    // Handle connection state changes
    this.peerConnection.onconnectionstatechange = () => {
      const state = this.peerConnection?.connectionState;
      console.log(`🔄 WebRTC connection state: ${state}`);
      
      switch (state) {
        case 'connected':
          this.setStatus("connected");
          break;
        case 'disconnected':
        case 'failed':
        case 'closed':
          if (!this.cleanup) {
            this.setStatus("error");
            this.config?.onError?.(new Error("WebRTC connection to OpenAI failed"));
          }
          break;
      }
    };

    // Handle ICE connection state
    this.peerConnection.oniceconnectionstatechange = () => {
      const state = this.peerConnection?.iceConnectionState;
      console.log(`🧊 ICE connection state: ${state}`);
    };

    // Handle ICE candidates
    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        console.log("🧊 ICE candidate generated (handled internally by OpenAI)");
      } else {
        console.log("🧊 ICE gathering completed");
      }
    };

    // Handle server-initiated data channels from OpenAI
    this.peerConnection.ondatachannel = (event) => {
      console.log(`📡 Received server-initiated data channel: ${event.channel.label}`);
      const channel = event.channel;
      
      // Set up handlers for the OpenAI-initiated channel
      this.setupDataChannelHandlers(channel);
      
      // If this is the main events channel, use it
      if (channel.label === 'oai-events' || channel.label === 'events') {
        this.dataChannel = channel;
        console.log("✅ Using OpenAI-initiated data channel as main channel");
      }
    };
  }

  private setupDataChannelHandlers(channel: RTCDataChannel): void {
    channel.onopen = () => {
      console.log(`📡 Data channel '${channel.label}' opened`);
      
      if (channel.label === 'oai-events') {
        // Send initial session configuration
        this.sendSessionUpdate();
        this.setStatus("listening");
        this.isListening = true;
      }
    };

    channel.onmessage = (event) => {
      this.handleDataChannelMessage(event.data);
    };

    channel.onerror = (error) => {
      console.error(`❌ Data channel '${channel.label}' error:`, error);
      this.config?.onError?.(new Error("Data channel error"));
    };

    channel.onclose = () => {
      console.log(`📡 Data channel '${channel.label}' closed`);
    };
  }

  private async connectToOpenAI(): Promise<void> {
    if (!this.peerConnection || !this.config) return;

    try {
      // Create SDP offer
      console.log("🤝 Creating SDP offer for OpenAI...");
      const offer = await this.peerConnection.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: false
      });
      
      // Set local description
      await this.peerConnection.setLocalDescription(offer);
      console.log("📝 Set local SDP description");

      // Connect to OpenAI using a WebRTC signaling approach
      // Based on OpenAI documentation, we need to establish WebRTC connection differently
      console.log("🚀 Initiating WebRTC connection to OpenAI...");
      
      // Create a WebRTC connection using the ephemeral token
      // This follows the pattern from OpenAI's official documentation
      await this.performOpenAIWebRTCHandshake(offer);

    } catch (error) {
      console.error("❌ OpenAI WebRTC connection failed:", error);
      throw error;
    }
  }

  private async performOpenAIWebRTCHandshake(offer: RTCSessionDescriptionInit): Promise<void> {
    if (!this.config || !this.peerConnection) return;

    try {
      console.log("🎯 Establishing WebRTC connection with OpenAI Realtime API");
      
      // Send SDP offer to OpenAI's WebRTC endpoint
      // This follows the official OpenAI WebRTC documentation pattern
      const response = await fetch(`https://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview-2024-12-17`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.config.sessionToken}`,
          'Content-Type': 'application/sdp',
          'OpenAI-Beta': 'realtime=v1',  // CRITICAL: Required for OpenAI Realtime API
          'Accept': 'application/sdp'
        },
        body: offer.sdp || '',
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("❌ OpenAI WebRTC handshake failed:", response.status, errorText);
        throw new Error(`OpenAI WebRTC connection failed: ${response.status} ${errorText}`);
      }

      // Get SDP answer from OpenAI
      const answerSdp = await response.text();
      console.log("✅ Received SDP answer from OpenAI");

      // Set remote description with OpenAI's SDP answer
      const answer: RTCSessionDescriptionInit = {
        type: 'answer',
        sdp: answerSdp
      };

      await this.peerConnection.setRemoteDescription(answer);
      console.log("🤝 Set remote SDP description from OpenAI");

    } catch (error) {
      console.error("❌ WebRTC handshake failed:", error);
      throw error;
    }
  }

  private sendSessionUpdate(): void {
    if (!this.dataChannel || this.dataChannel.readyState !== 'open') return;

    const sessionUpdate = {
      type: "session.update",
      session: {
        modalities: ["text", "audio"],
        instructions: "You are Zero, a helpful AI assistant. Be conversational and natural. Keep responses brief and engaging.",
        voice: "alloy",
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

    try {
      this.dataChannel.send(JSON.stringify(sessionUpdate));
      console.log("⚙️ Sent session configuration via data channel");
    } catch (error) {
      console.error("❌ Failed to send session update:", error);
    }
  }

  private handleDataChannelMessage(data: string | ArrayBuffer): void {
    try {
      // Handle binary audio data
      if (data instanceof ArrayBuffer) {
        console.log("🔊 Received binary audio data via data channel");
        // Audio will be handled via ontrack event instead
        return;
      }

      // Parse JSON message
      const message = JSON.parse(data as string);
      console.log("📧 Received from OpenAI:", message.type);

      switch (message.type) {
        case "session.created":
          console.log("🎉 OpenAI session created successfully");
          break;

        case "session.updated":
          console.log("✅ OpenAI session configured, ready for audio");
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

        case "response.audio.transcript.delta":
          if (message.delta) {
            this.config?.onMessage?.(message.delta);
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
      console.error("❌ Failed to parse data channel message:", error);
    }
  }

  startListening(): void {
    if (this.peerConnection?.connectionState === 'connected') {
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
    console.log("🔄 Disconnecting WebRTC voice service...");
    this.cleanup = true;
    this.isListening = false;

    // Close data channel
    if (this.dataChannel) {
      this.dataChannel.close();
      this.dataChannel = null;
    }

    // Close peer connection
    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }

    // Stop remote audio
    if (this.remoteAudio) {
      this.remoteAudio.pause();
      this.remoteAudio.srcObject = null;
      this.remoteAudio = null;
    }

    // Stop microphone and clean up media stream
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => {
        track.stop();
        console.log("🔇 Stopped microphone track:", track.kind);
      });
      this.mediaStream = null;
    }

    this.setStatus("disconnected");
    this.removeAllListeners();
    console.log("✅ WebRTC voice service disconnected and cleaned up");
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
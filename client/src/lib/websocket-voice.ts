interface VoiceConfig {
  onMessage?: (message: string) => void;
  onError?: (error: Error) => void;
  onStatusChange?: (status: VoiceStatus) => void;
  onInterruption?: () => void;
  userId?: string;
  companyId?: string;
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
  private sessionReady = false;
  private audioBuffer: ArrayBuffer[] = [];
  private maxBufferSize = 100; // Maximum number of audio chunks to buffer
  private heartbeatInterval: number | null = null;
  private lastPongTime = Date.now();
  
  // CRITICAL FIX: Audio deduplication and queuing to prevent double playback
  private audioChunkQueue: ArrayBuffer[] = [];
  private isPlayingAudio = false;
  private playbackScheduler: number | null = null;
  private processedAudioHashes = new Set<string>(); // Track processed audio to prevent duplicates
  private maxHashRetention = 1000; // Maximum number of hashes to retain
  
  // JITTER BUFFER: Smooth out incoming TTS audio playback
  private jitterBuffer: { buffer: AudioBuffer; scheduledTime: number }[] = [];
  private targetJitterBufferMs = 200; // Target 200ms buffer for smooth playback
  private nextScheduledPlayTime = 0;
  
  // INTERRUPTION STATE: Track when user actively interrupts AI response
  private isInterruptionMode = false;
  
  // MUTE STATE: Allow user to stop audio input while keeping session active
  private isMuted = false;
  
  // MOBILE LIFECYCLE: Handle mobile browser backgrounding/restoration
  private isAppHidden = false;
  private visibilityChangeListener: (() => void) | null = null;
  private pageHideListener: (() => void) | null = null;
  private pageShowListener: (() => void) | null = null;
  private reconnectionTimeoutId: number | null = null;
  private connectionStaleDetectorId: number | null = null;
  private isForceReconnectionPending = false;
  private lastConnectionTime = 0;
  private connectionAttempts = 0;
  private maxReconnectionAttempts = 3;

  constructor() {
    super();
    this.setupMobileLifecycleHandlers();
  }

  private setupMobileLifecycleHandlers(): void {
    console.log("📱 [MOBILE-LIFECYCLE] Setting up mobile browser lifecycle handlers...");
    
    // Handle visibility changes (primary mobile backgrounding detection)
    this.visibilityChangeListener = () => {
      const isHidden = document.hidden || document.visibilityState === 'hidden';
      
      console.log(`📱 [MOBILE-LIFECYCLE] Visibility changed: ${isHidden ? 'HIDDEN' : 'VISIBLE'}`, {
        wasHidden: this.isAppHidden,
        nowHidden: isHidden,
        visibilityState: document.visibilityState,
        connectionStatus: this.status,
        hasConnection: !!this.ws,
        wsReadyState: this.ws?.readyState
      });
      
      if (isHidden && !this.isAppHidden) {
        // App is being backgrounded
        this.handleAppBackgrounded();
      } else if (!isHidden && this.isAppHidden) {
        // App is being restored from background
        this.handleAppRestored();
      }
      
      this.isAppHidden = isHidden;
    };
    
    // Handle page hide events (iOS Safari additional detection)
    this.pageHideListener = () => {
      console.log("📱 [MOBILE-LIFECYCLE] Page hide event triggered");
      if (!this.isAppHidden) {
        this.handleAppBackgrounded();
        this.isAppHidden = true;
      }
    };
    
    // Handle page show events (iOS Safari additional detection)
    this.pageShowListener = () => {
      console.log("📱 [MOBILE-LIFECYCLE] Page show event triggered");
      if (this.isAppHidden) {
        this.handleAppRestored();
        this.isAppHidden = false;
      }
    };
    
    // Add event listeners
    document.addEventListener('visibilitychange', this.visibilityChangeListener, false);
    window.addEventListener('pagehide', this.pageHideListener, false);
    window.addEventListener('pageshow', this.pageShowListener, false);
    
    console.log("📱 [MOBILE-LIFECYCLE] Mobile lifecycle handlers set up successfully");
  }
  
  private handleAppBackgrounded(): void {
    console.log("📱 [MOBILE-LIFECYCLE] App backgrounded - preparing for potential connection loss");
    
    // Clear any pending reconnection attempts
    if (this.reconnectionTimeoutId) {
      clearTimeout(this.reconnectionTimeoutId);
      this.reconnectionTimeoutId = null;
    }
    
    // Stop heartbeat to save battery
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    
    // Mark connection as potentially stale
    this.lastConnectionTime = Date.now();
    
    // Set up stale connection detector for when app returns
    if (this.connectionStaleDetectorId) {
      clearTimeout(this.connectionStaleDetectorId);
    }
    
    console.log("📱 [MOBILE-LIFECYCLE] Background handling complete");
  }
  
  private handleAppRestored(): void {
    console.log("📱 [MOBILE-LIFECYCLE] App restored from background - checking connection health");
    
    const timeBackgrounded = Date.now() - this.lastConnectionTime;
    console.log(`📱 [MOBILE-LIFECYCLE] App was backgrounded for ${timeBackgrounded}ms`);
    
    // Clear stale detector
    if (this.connectionStaleDetectorId) {
      clearTimeout(this.connectionStaleDetectorId);
      this.connectionStaleDetectorId = null;
    }
    
    // If connection exists and appears healthy, restart heartbeat
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.status === 'connected') {
      console.log("📱 [MOBILE-LIFECYCLE] Connection appears healthy, restarting heartbeat");
      this.restartHeartbeat();
      
      // But still do a connection health check
      this.connectionStaleDetectorId = window.setTimeout(() => {
        this.checkConnectionHealth();
      }, 2000);
      
    } else {
      // Connection is definitely stale or lost - force reconnection
      console.log("📱 [MOBILE-LIFECYCLE] Connection lost or stale, forcing reconnection");
      this.forceReconnection();
    }
  }
  
  private checkConnectionHealth(): void {
    console.log("📱 [MOBILE-LIFECYCLE] Checking connection health...");
    
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      console.log("📱 [MOBILE-LIFECYCLE] Connection unhealthy - websocket not open");
      this.forceReconnection();
      return;
    }
    
    // Send ping to test connection
    try {
      this.ws.send(JSON.stringify({ type: 'ping', timestamp: Date.now(), healthCheck: true }));
      
      // Set timeout to check if we get a pong
      const healthCheckTimeout = setTimeout(() => {
        console.log("📱 [MOBILE-LIFECYCLE] Health check timeout - connection appears stale");
        this.forceReconnection();
      }, 5000);
      
      // Clear timeout if we get a pong
      const originalOnMessage = this.ws.onmessage;
      this.ws.onmessage = (event) => {
        if (typeof event.data === 'string') {
          try {
            const message = JSON.parse(event.data);
            if (message.type === 'pong' && message.healthCheck) {
              console.log("📱 [MOBILE-LIFECYCLE] Health check passed - connection is healthy");
              clearTimeout(healthCheckTimeout);
              this.ws!.onmessage = originalOnMessage; // Restore original handler
              return;
            }
          } catch (e) {
            // Not JSON, pass to original handler
          }
        }
        
        // Pass to original handler
        if (originalOnMessage && this.ws) {
          originalOnMessage.call(this.ws, event);
        }
      };
      
    } catch (error) {
      console.log("📱 [MOBILE-LIFECYCLE] Health check send failed:", error);
      this.forceReconnection();
    }
  }
  
  private async forceReconnection(): Promise<void> {
    if (this.isForceReconnectionPending) {
      console.log("📱 [MOBILE-LIFECYCLE] Force reconnection already pending, skipping");
      return;
    }
    
    console.log("📱 [MOBILE-LIFECYCLE] Starting force reconnection...");
    this.isForceReconnectionPending = true;
    this.connectionAttempts++;
    
    try {
      // Complete disconnect and cleanup
      await this.forceCompleteDisconnect();
      
      // Wait a bit before reconnecting
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Attempt reconnection if we have config
      if (this.config && this.connectionAttempts <= this.maxReconnectionAttempts) {
        console.log(`📱 [MOBILE-LIFECYCLE] Attempting reconnection (attempt ${this.connectionAttempts}/${this.maxReconnectionAttempts})`);
        await this.connect(this.config);
        
        // Reset connection attempts on successful connection
        if (this.status === 'connected') {
          this.connectionAttempts = 0;
        }
      } else if (this.connectionAttempts > this.maxReconnectionAttempts) {
        console.log("📱 [MOBILE-LIFECYCLE] Max reconnection attempts exceeded");
        this.setStatus("error");
        this.config?.onError?.(new Error("Unable to reconnect after app restoration. Please try starting a new voice session."));
      } else {
        console.log("📱 [MOBILE-LIFECYCLE] No config available for reconnection");
      }
    } catch (error) {
      console.error("📱 [MOBILE-LIFECYCLE] Force reconnection failed:", error);
      this.setStatus("error");
    } finally {
      this.isForceReconnectionPending = false;
    }
  }
  
  private async forceCompleteDisconnect(): Promise<void> {
    console.log("🔄 [MOBILE-LIFECYCLE] Starting complete disconnect and state reset...");
    
    // Clear all timers and intervals
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    
    if (this.reconnectionTimeoutId) {
      clearTimeout(this.reconnectionTimeoutId);
      this.reconnectionTimeoutId = null;
    }
    
    if (this.connectionStaleDetectorId) {
      clearTimeout(this.connectionStaleDetectorId);
      this.connectionStaleDetectorId = null;
    }
    
    if (this.playbackScheduler) {
      clearTimeout(this.playbackScheduler);
      this.playbackScheduler = null;
    }
    
    // Force close WebSocket if it exists
    if (this.ws) {
      console.log("🔄 [MOBILE-LIFECYCLE] Force closing WebSocket...");
      this.ws.onopen = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      this.ws.onmessage = null;
      
      if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
        this.ws.close(1000, 'Force disconnect');
      }
      
      this.ws = null;
    }
    
    // Clean up audio context and media stream
    if (this.scriptProcessor) {
      this.scriptProcessor.disconnect();
      this.scriptProcessor = null;
    }
    
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => {
        track.stop();
      });
      this.mediaStream = null;
    }
    
    if (this.audioContext && this.audioContext.state !== 'closed') {
      try {
        await this.audioContext.close();
      } catch (error) {
        console.warn("🔄 [MOBILE-LIFECYCLE] Error closing audio context:", error);
      }
      this.audioContext = null;
    }
    
    if (this.remoteAudio) {
      this.remoteAudio.pause();
      this.remoteAudio.src = '';
      this.remoteAudio.load();
      this.remoteAudio = null;
    }
    
    // Reset all state
    this.cleanup = true;
    this.sessionReady = false;
    this.isListening = false;
    this.audioBuffer = [];
    this.audioChunkQueue = [];
    this.isPlayingAudio = false;
    this.processedAudioHashes.clear();
    this.jitterBuffer = [];
    this.nextScheduledPlayTime = 0;
    this.isInterruptionMode = false;
    this.lastPongTime = Date.now();
    
    console.log("🔄 [MOBILE-LIFECYCLE] Complete disconnect finished");
  }
  
  private restartHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
    
    this.heartbeatInterval = window.setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping', timestamp: Date.now() }));
        
        // Check if we've missed a pong (timeout after 35 seconds)
        if (Date.now() - this.lastPongTime > 35000) {
          console.warn('🔔 [VOICE] Heartbeat timeout, reconnecting...');
          this.ws?.close(1000, 'Heartbeat timeout');
        }
      }
    }, 25000);
    
    this.lastPongTime = Date.now();
  }
  
  // MOBILE-ENHANCED: Error categorization for better recovery
  private categorizeWebSocketError(error: any, ws: WebSocket | null): string {
    console.log("📱 [MOBILE-ERROR] Categorizing error:", error, "WebSocket state:", ws?.readyState);
    
    // Check WebSocket close codes for specific error types
    if (ws) {
      switch (ws.readyState) {
        case WebSocket.CONNECTING:
          return 'connection_timeout';
        case WebSocket.CLOSING:
          return 'connection_closing';
        case WebSocket.CLOSED:
          return 'connection_closed';
      }
    }
    
    // Check error message patterns for mobile-specific issues
    const errorMsg = error?.message || String(error);
    const lowerMsg = errorMsg.toLowerCase();
    
    if (lowerMsg.includes('network') || lowerMsg.includes('connection') || lowerMsg.includes('timeout')) {
      return 'network_error';
    }
    
    if (lowerMsg.includes('unauthorized') || lowerMsg.includes('forbidden') || lowerMsg.includes('401') || lowerMsg.includes('403')) {
      return 'auth_error';
    }
    
    if (lowerMsg.includes('bad response') || lowerMsg.includes('500') || lowerMsg.includes('502') || lowerMsg.includes('503')) {
      return 'server_error';
    }
    
    if (lowerMsg.includes('cors') || lowerMsg.includes('origin')) {
      return 'cors_error';
    }
    
    // Mobile-specific error patterns
    if (this.isAppHidden || (Date.now() - this.lastConnectionTime) > 30000) {
      return 'stale_connection';
    }
    
    return 'unknown_error';
  }
  
  private determineRecoveryAction(errorCategory: string): 'retry' | 'abort' | 'user_action' {
    switch (errorCategory) {
      case 'network_error':
      case 'connection_timeout':
      case 'stale_connection':
      case 'connection_closed':
        return 'retry';
        
      case 'server_error':
        return this.connectionAttempts < 2 ? 'retry' : 'abort';
        
      case 'auth_error':
      case 'cors_error':
        return 'user_action';
        
      default:
        return this.connectionAttempts < 1 ? 'retry' : 'abort';
    }
  }
  
  private handleFinalError(errorCategory: string): void {
    console.log(`📱 [MOBILE-ERROR] Handling final error: ${errorCategory}`);
    this.setStatus("error");
    
    // Reset connection attempts for future retries
    this.connectionAttempts = 0;
    this.isForceReconnectionPending = false;
  }
  
  private createUserFriendlyError(errorCategory: string, isMobile: boolean): Error {
    let message = '';
    let suggestion = '';
    
    switch (errorCategory) {
      case 'network_error':
      case 'connection_timeout':
        message = 'Voice connection lost due to network issues';
        suggestion = isMobile 
          ? 'Please check your mobile data or Wi-Fi connection and try starting a new voice session'
          : 'Please check your internet connection and try again';
        break;
        
      case 'stale_connection':
        message = 'Voice connection became stale';
        suggestion = isMobile
          ? 'This often happens when switching between apps. Please start a new voice session'
          : 'Please try starting a new voice session';
        break;
        
      case 'server_error':
        message = 'Voice service temporarily unavailable';
        suggestion = 'Please try again in a few moments';
        break;
        
      case 'auth_error':
        message = 'Voice session authentication failed';
        suggestion = 'Please refresh the page and try again';
        break;
        
      case 'cors_error':
        message = 'Voice connection blocked by security policy';
        suggestion = 'Please refresh the page and ensure you\'re accessing the site correctly';
        break;
        
      default:
        message = 'Voice connection failed';
        suggestion = isMobile
          ? 'Please try closing and reopening the app, or start a new voice session'
          : 'Please refresh the page and try again';
    }
    
    const fullMessage = `${message}. ${suggestion}`;
    console.log(`📱 [MOBILE-ERROR] User-friendly error: ${fullMessage}`);
    
    return new Error(fullMessage);
  }

  async connect(config: VoiceConfig): Promise<void> {
    console.log("🎤 [VOICE-DEBUG] ========== VOICE CONNECTION START ==========");
    console.log("🎤 [VOICE-DEBUG] Config received:", {
      hasUserId: !!config?.userId,
      hasCompanyId: !!config?.companyId,
      hasStatusChange: !!config?.onStatusChange,
      timestamp: new Date().toISOString(),
      isMobileReconnection: this.isForceReconnectionPending
    });
    
    // CRITICAL FIX: Force complete disconnect before reconnecting (enhanced for mobile)
    if (this.ws && this.ws.readyState !== WebSocket.CLOSED) {
      console.log("🔄 [VOICE-DEBUG] Forcing disconnect before reconnect...");
      await this.forceCompleteDisconnect();
      // Give more time for cleanup to complete on mobile
      await new Promise(resolve => setTimeout(resolve, 200));
      console.log("🔄 [VOICE-DEBUG] Disconnect completed, proceeding...");
    }
    
    // CRITICAL FIX: Reset state properly for retry attempts
    this.config = config;
    this.cleanup = false;
    this.sessionReady = false;
    this.isListening = false;
    
    console.log("🎤 [VOICE-DEBUG] State reset completed, starting connection process...");
    
    // Clear any existing audio buffers and state
    this.audioBuffer = [];
    this.audioChunkQueue = [];
    this.isPlayingAudio = false;
    this.processedAudioHashes.clear();
    
    // Clear jitter buffer state
    this.jitterBuffer = [];
    this.nextScheduledPlayTime = 0;
    
    // Reset interruption state
    this.isInterruptionMode = false;
    
    // Don't reset mute state on connect - preserve user's mute preference
    // this.isMuted = false;
    
    if (this.playbackScheduler) {
      clearTimeout(this.playbackScheduler);
      this.playbackScheduler = null;
    }
    
    this.setStatus("connecting");

    try {
      console.log("🔗 [DEBUG] Starting WebSocket + Web Audio API connection to OpenAI proxy");
      console.log("🔍 [DEBUG] Browser support check:", {
        userAgent: navigator.userAgent,
        hasAudioContext: !!(window.AudioContext || (window as any).webkitAudioContext),
        hasWebSocket: !!window.WebSocket,
        hasGetUserMedia: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
        permissions: !!navigator.permissions
      });

      // Set up Web Audio API for microphone processing
      console.log("🎵 [VOICE-DEBUG] Starting Web Audio API setup...");
      await this.setupWebAudio();
      console.log("✅ [VOICE-DEBUG] Web Audio API setup completed successfully");

      // Connect to our backend WebSocket proxy (not directly to OpenAI)
      console.log("🚀 [VOICE-DEBUG] Starting WebSocket connection...");
      await this.connectToBackendProxy();
      console.log("✅ [VOICE-DEBUG] WebSocket connection completed successfully");
      
      console.log("🎤 [VOICE-DEBUG] ========== VOICE CONNECTION COMPLETE ==========");

    } catch (error: any) {
      console.error("❌ [DEBUG] Failed to connect:", error);
      console.error("❌ [DEBUG] Error stack:", error?.stack);
      console.error("❌ [DEBUG] Connection state:", {
        hasConfig: !!this.config,
        hasAudioContext: !!this.audioContext,
        hasMediaStream: !!this.mediaStream,
        hasScriptProcessor: !!this.scriptProcessor,
        hasWebSocket: !!this.ws,
        wsReadyState: this.ws?.readyState,
        status: this.status
      });
      
      // CRITICAL FIX: Ensure proper cleanup on connection failure
      this.setStatus("error");
      this.cleanup = true;
      
      // Clean up any partially initialized state
      await this.disconnect();
      
      // CRITICAL FIX: After cleanup, reset cleanup flag to allow retry
      setTimeout(() => {
        if (this.status === "error") {
          console.log("🔄 [DEBUG] Resetting error state to allow retry...");
          this.cleanup = false;
          this.setStatus("disconnected");
        }
      }, 1000);
      
      throw error;
    }
  }

  private async setupWebAudio(): Promise<void> {
    try {
      console.log("🎵 [DEBUG] Setting up Web Audio API...");

      // Check microphone permission status first
      if (navigator.permissions) {
        try {
          const permissionStatus = await navigator.permissions.query({ name: 'microphone' as PermissionName });
          console.log("🎤 [DEBUG] Microphone permission status:", permissionStatus.state);
          
          permissionStatus.onchange = () => {
            console.log("🎤 [DEBUG] Microphone permission changed to:", permissionStatus.state);
          };
        } catch (permError) {
          console.warn("⚠️ [DEBUG] Could not check microphone permissions:", permError);
        }
      }

      // Create AudioContext
      console.log("🔊 [DEBUG] Creating AudioContext...");
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) {
        throw new Error("AudioContext not supported in this browser");
      }
      
      this.audioContext = new AudioContextClass();
      console.log("🔊 [DEBUG] AudioContext created:", {
        state: this.audioContext.state,
        sampleRate: this.audioContext.sampleRate,
        destination: !!this.audioContext.destination
      });
      
      // Check if context needs to be resumed (Chrome requirement)
      if (this.audioContext.state === 'suspended') {
        console.log("🔊 [DEBUG] AudioContext suspended, attempting to resume...");
        await this.audioContext.resume();
        console.log("🔊 [DEBUG] AudioContext resumed, new state:", this.audioContext.state);
      }
      
      // Get microphone access
      console.log("🎤 [DEBUG] Requesting microphone access...");
      const constraints = {
        audio: {
          sampleRate: { ideal: 24000, min: 16000, max: 48000 },
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        }
      };
      console.log("🎤 [DEBUG] Using constraints:", constraints);

      this.mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      console.log("🎤 [DEBUG] Microphone access granted!");
      console.log("🎤 [DEBUG] MediaStream details:", {
        id: this.mediaStream.id,
        active: this.mediaStream.active,
        tracks: this.mediaStream.getTracks().map(track => ({
          id: track.id,
          kind: track.kind,
          label: track.label,
          enabled: track.enabled,
          readyState: track.readyState,
          muted: track.muted
        }))
      });

      // Create source from microphone
      console.log("🔗 [DEBUG] Creating MediaStreamSource...");
      const source = this.audioContext.createMediaStreamSource(this.mediaStream);
      console.log("🔗 [DEBUG] MediaStreamSource created:", {
        channelCount: source.channelCount,
        channelCountMode: source.channelCountMode,
        channelInterpretation: source.channelInterpretation
      });
      
      // Create script processor for real-time audio processing
      console.log("⚙️ [DEBUG] Creating ScriptProcessorNode...");
      const bufferSize = 4096; // Power of 2, between 256-16384
      this.scriptProcessor = this.audioContext.createScriptProcessor(bufferSize, 1, 1);
      console.log("⚙️ [DEBUG] ScriptProcessorNode created with buffer size:", bufferSize);

      // Process audio in real-time
      this.scriptProcessor.onaudioprocess = (event) => {
        if (this.isListening && this.ws && this.ws.readyState === WebSocket.OPEN) {
          // Skip processing audio when muted
          if (this.isMuted) {
            // Log occasionally when muted to show it's working
            if (Math.random() < 0.01) {
              console.log("🔇 [MUTE] Skipping audio processing - microphone is muted");
            }
            return;
          }
          
          const inputData = event.inputBuffer.getChannelData(0);
          
          // Convert to PCM16 format as required by OpenAI
          const pcm16Data = this.convertToPCM16(inputData);
          
          // CRITICAL: Only send audio if session is ready
          if (this.sessionReady) {
            // CRITICAL FIX: Ensure FIFO ordering - add current frame to buffer if backlog exists
            if (this.audioBuffer.length > 0) {
              // Add current frame to end of buffer to maintain order
              this.audioBuffer.push(pcm16Data.buffer);
              console.log("📤 [DEBUG] Added to buffer queue (FIFO ordering), total:", this.audioBuffer.length);
              this.throttleBufferedAudioSending();
            } else {
              // No backlog - send current audio immediately
              try {
                this.ws.send(pcm16Data.buffer);
                
                // Log occasionally to avoid spam
                if (Math.random() < 0.01) {
                  console.log("🎤 [DEBUG] Sent binary audio to backend (size:", pcm16Data.byteLength, "bytes, session ready)");
                }
              } catch (sendError) {
                console.error("❌ [DEBUG] Failed to send audio data:", sendError);
                // On send error, buffer this frame for retry
                this.audioBuffer.push(pcm16Data.buffer);
              }
            }
          } else {
            // Buffer audio until session is ready
            if (this.audioBuffer.length < this.maxBufferSize) {
              this.audioBuffer.push(pcm16Data.buffer);
              
              // Log occasionally
              if (Math.random() < 0.05) {
                console.log("⏳ [DEBUG] Buffering audio, waiting for session ready. Buffer size:", this.audioBuffer.length);
              }
            }
          }
        }
      };

      // Connect the audio graph: microphone -> script processor -> muted destination (keeps node alive)
      console.log("🔗 [DEBUG] Connecting audio graph...");
      source.connect(this.scriptProcessor);
      
      // CRITICAL FIX: Connect to muted gain node to keep ScriptProcessorNode alive without local playback
      const muteGain = this.audioContext.createGain();
      muteGain.gain.setValueAtTime(0, this.audioContext.currentTime); // Mute local playback
      this.scriptProcessor.connect(muteGain);
      muteGain.connect(this.audioContext.destination);
      console.log("🔗 [DEBUG] Audio graph connected with muted local monitoring");

      console.log("✅ [DEBUG] Web Audio API setup complete");

    } catch (error) {
      console.error("❌ [DEBUG] Failed to setup Web Audio API:", error);
      const errorObj = error as Error;
      console.error("❌ [DEBUG] Error details:", {
        name: errorObj.name,
        message: errorObj.message,
        stack: errorObj.stack
      });
      
      // Provide specific error messages for common issues
      if (errorObj.name === 'NotAllowedError') {
        throw new Error("Microphone access denied. Please allow microphone access and try again.");
      } else if (errorObj.name === 'NotFoundError') {
        throw new Error("No microphone found. Please connect a microphone and try again.");
      } else if (errorObj.name === 'NotSupportedError') {
        throw new Error("Microphone access not supported in this browser.");
      } else {
        throw new Error(`Microphone setup failed: ${errorObj.message}`);
      }
    }
  }

  private convertToPCM16(float32Array: Float32Array): Int16Array {
    // Convert Float32 audio data to PCM16 format (required by OpenAI)
    // AND downsample from browser sample rate to 24kHz if needed
    
    const browserSampleRate = this.audioContext?.sampleRate || 48000;
    const targetSampleRate = 24000; // OpenAI expects 24kHz
    
    // Calculate downsampling ratio
    const downsampleRatio = browserSampleRate / targetSampleRate;
    
    let processedArray = float32Array;
    
    // Downsample if browser sample rate is higher than 24kHz
    if (downsampleRatio > 1) {
      const newLength = Math.floor(float32Array.length / downsampleRatio);
      const downsampled = new Float32Array(newLength);
      
      for (let i = 0; i < newLength; i++) {
        // Simple linear interpolation for downsampling
        const sourceIndex = i * downsampleRatio;
        const sourceIndexFloor = Math.floor(sourceIndex);
        const sourceIndexCeil = Math.min(sourceIndexFloor + 1, float32Array.length - 1);
        const fraction = sourceIndex - sourceIndexFloor;
        
        downsampled[i] = float32Array[sourceIndexFloor] * (1 - fraction) +
                         float32Array[sourceIndexCeil] * fraction;
      }
      
      processedArray = downsampled;
      
      // Log downsampling once in a while
      if (Math.random() < 0.001) {
        console.log("🎵 [DEBUG] Downsampled audio from", browserSampleRate, "Hz to", targetSampleRate, "Hz");
        console.log("🎵 [DEBUG] Original length:", float32Array.length, "Downsampled length:", downsampled.length);
      }
    }
    
    // Convert to PCM16
    const buffer = new ArrayBuffer(processedArray.length * 2);
    const view = new DataView(buffer);
    
    for (let i = 0; i < processedArray.length; i++) {
      // Convert from -1.0 to 1.0 range to -32768 to 32767 range
      const sample = Math.max(-1, Math.min(1, processedArray[i]));
      view.setInt16(i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
    }
    
    return new Int16Array(buffer);
  }

  private async connectToBackendProxy(): Promise<void> {
    return new Promise(async (resolve, reject) => {
      try {
        // Connect to our backend WebSocket proxy (not directly to OpenAI)
        // Include userId and companyId for authentication
        const params = new URLSearchParams();
        if (this.config?.userId) params.append('userId', this.config.userId);
        if (this.config?.companyId) params.append('companyId', this.config.companyId);
        
        // MOBILE BROWSER FIX: Enhanced mobile detection and URL construction
        const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(navigator.userAgent);
        const isStandalone = (navigator as any).standalone || 
                            window.matchMedia('(display-mode: standalone)').matches;
        const isSecureContext = window.isSecureContext;
        const isSafari = /Safari/.test(navigator.userAgent) && !/Chrome/.test(navigator.userAgent);
        const isChromeMobile = /Chrome/.test(navigator.userAgent) && isMobile;
        
        console.log("📱 [MOBILE-WS] Mobile browser detection:", {
          isMobile,
          isStandalone,
          isSecureContext,
          isSafari,
          isChromeMobile,
          userAgent: navigator.userAgent,
          location: {
            protocol: window.location.protocol,
            hostname: window.location.hostname,
            host: window.location.host,
            origin: window.location.origin
          }
        });
        
        // Build production-safe WebSocket URL for voice connection
        let wsUrl: string = '';
        
        if (isStandalone && window.location.host.includes('localhost')) {
          // iOS PWA reporting localhost - fetch correct URL from server
          console.log("🍎 [VOICE-iOS] Detected iOS PWA, fetching WebSocket config from server...");
          
          try {
            const response = await fetch('/api/ws-config', { credentials: 'include' });
            if (response.ok) {
              const wsConfig = await response.json();
              
              // Normalize URL and enforce correct path
              let baseUrl = wsConfig.voiceUrl;
              const urlObj = new URL(baseUrl || `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/realtime-voice`);
              
              // Force correct path if missing or incorrect
              if (!urlObj.pathname || urlObj.pathname === '/') {
                urlObj.pathname = '/realtime-voice';
              }
              
              // Add query parameters
              if (this.config?.userId) urlObj.searchParams.set('userId', this.config.userId);
              if (this.config?.companyId) urlObj.searchParams.set('companyId', this.config.companyId);
              
              wsUrl = urlObj.toString();
              console.log("🍎 [VOICE-iOS] Normalized URL:", wsUrl);
            } else {
              throw new Error(`Failed to fetch WebSocket config: ${response.status}`);
            }
          } catch (error) {
            console.error("🍎 [VOICE-iOS] Failed to fetch WebSocket config:", error);
            throw new Error("Unable to determine production URL for iOS PWA. Please try refreshing the app.");
          }
        } else {
          // MOBILE-ENHANCED URL construction with production safety
          const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
          let host = window.location.host;
          
          console.log("📱 [MOBILE-WS] Starting URL construction:", {
            originalHost: host,
            protocol,
            hostname: window.location.hostname,
            port: window.location.port,
            origin: window.location.origin
          });
          
          // MOBILE FIX: Enhanced host validation and reconstruction
          if (!host || host === 'undefined' || host.includes(':undefined') || host === '' || host === 'null') {
            console.warn("⚠️ [MOBILE-WS] Invalid host detected, reconstructing from parts");
            const hostname = window.location.hostname || 'localhost';
            const port = window.location.port;
            
            if (protocol === 'wss:' && (!port || port === '443')) {
              host = hostname; // Production HTTPS - no explicit port needed
            } else if (protocol === 'ws:' && (!port || port === '80')) {
              host = `${hostname}:5000`; // Development HTTP - explicit port needed
            } else {
              host = port ? `${hostname}:${port}` : hostname; // Custom port or fallback
            }
            console.log("🔧 [MOBILE-WS] Reconstructed host:", host);
          }
          
          // MOBILE FIX: Additional validation for common mobile browser issues
          if (isMobile && (host.includes('localhost') || host.includes('127.0.0.1'))) {
            console.warn("📱 [MOBILE-WS] Mobile browser with localhost detected - this may not work");
            
            // Try to get the actual production URL from the server
            try {
              const response = await fetch('/api/ws-config', { credentials: 'include' });
              if (response.ok) {
                const wsConfig = await response.json();
                if (wsConfig.voiceUrl && !wsConfig.voiceUrl.includes('localhost')) {
                  console.log("📱 [MOBILE-WS] Using server-provided URL:", wsConfig.voiceUrl);
                  const urlObj = new URL(wsConfig.voiceUrl);
                  params.forEach((value, key) => urlObj.searchParams.set(key, value));
                  wsUrl = urlObj.toString();
                } else {
                  throw new Error("Server URL also contains localhost");
                }
              } else {
                throw new Error(`Server returned ${response.status}`);
              }
            } catch (error) {
              console.warn("📱 [MOBILE-WS] Could not fetch production URL:", error);
              // Continue with standard construction as fallback
            }
          }
          
          // Standard URL construction if no mobile-specific handling applied
          if (!wsUrl) {
            const baseUrl = `${protocol}//${host}`;
            try {
              const urlObj = new URL(baseUrl);
              urlObj.pathname = '/realtime-voice';
              params.forEach((value, key) => urlObj.searchParams.set(key, value));
              wsUrl = urlObj.toString();
              console.log("📱 [MOBILE-WS] Standard URL constructed:", wsUrl);
            } catch (error) {
              console.error("📱 [MOBILE-WS] URL construction failed:", error);
              const errorMessage = error instanceof Error ? error.message : String(error);
              throw new Error(`Invalid URL construction: ${baseUrl} - ${errorMessage}`);
            }
          }
        }
        
        // MOBILE-ENHANCED: Final URL validation and path enforcement
        try {
          const finalUrlObj = new URL(wsUrl);
          
          // Validate protocol
          if (finalUrlObj.protocol !== 'ws:' && finalUrlObj.protocol !== 'wss:') {
            console.error("📱 [MOBILE-WS] Invalid WebSocket protocol:", finalUrlObj.protocol);
            throw new Error(`Invalid WebSocket protocol: ${finalUrlObj.protocol}. Expected 'ws:' or 'wss:'`);
          }
          
          // Validate host
          if (!finalUrlObj.host || finalUrlObj.host === 'null' || finalUrlObj.host === 'undefined') {
            console.error("📱 [MOBILE-WS] Invalid WebSocket host:", finalUrlObj.host);
            throw new Error(`Invalid WebSocket host: ${finalUrlObj.host}`);
          }
          
          // Ensure correct path
          if (!finalUrlObj.pathname || finalUrlObj.pathname === '/') {
            finalUrlObj.pathname = '/realtime-voice';
            wsUrl = finalUrlObj.toString();
            console.log("🔧 [MOBILE-WS] Enforced correct path:", wsUrl);
          }
          
          // Final validation
          if (!wsUrl.includes('/realtime-voice')) {
            console.error("📱 [MOBILE-WS] URL missing required path:", wsUrl);
            throw new Error(`WebSocket URL missing required path '/realtime-voice': ${wsUrl}`);
          }
          
          console.log("✅ [MOBILE-WS] Final validated URL:", wsUrl);
          
        } catch (urlError) {
          console.error("📱 [MOBILE-WS] URL validation failed:", urlError);
          const errorMessage = urlError instanceof Error ? urlError.message : String(urlError);
          throw new Error(`WebSocket URL validation failed: ${errorMessage}. URL: ${wsUrl}`);
        }
        
        // iOS mobile debugging telemetry
        const finalUrlObj = new URL(wsUrl);
        console.log("🍎 [VOICE] iOS Mobile Diagnostics:", {
          isStandalone,
          isSecureContext,
          userAgent: navigator.userAgent.includes('iPhone') || navigator.userAgent.includes('iPad'),
          protocol: window.location.protocol,
          hostname: window.location.hostname,
          host: window.location.host,
          origin: window.location.origin,
          finalUrl: wsUrl,
          finalPath: finalUrlObj.pathname,
          hasAudioContext: !!(window.AudioContext || (window as any).webkitAudioContext),
          timestamp: new Date().toISOString()
        });
        
        // PRODUCTION FIX: Validate URL before creating WebSocket
        if (!wsUrl.includes('/realtime-voice')) {
          const errorMsg = `❌ [VOICE] Invalid WebSocket URL - missing /realtime-voice path: ${wsUrl}`;
          console.error(errorMsg);
          throw new Error(`Voice connection failed: Invalid URL constructed. Expected path '/realtime-voice' but got: ${wsUrl}`);
        }
        
        // CRITICAL: Add unique identifier to prevent confusion with presence connections
        const connectionId = `voice-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        console.log("🎤 [VOICE] Creating voice WebSocket with ID:", connectionId, "URL:", wsUrl);
        
        this.ws = new WebSocket(wsUrl);
        console.log("🚀 [DEBUG] Voice WebSocket object created, readyState:", this.ws.readyState);

        // Add detailed event listeners with debugging
        this.ws.onopen = (event) => {
          console.log("✅ [VOICE-DEBUG] WebSocket opened successfully!");
          console.log("✅ [VOICE-DEBUG] Open event details:", {
            readyState: this.ws?.readyState,
            url: this.ws?.url,
            protocol: this.ws?.protocol,
            extensions: this.ws?.extensions,
            actualUrl: this.ws?.url
          });
          this.setStatus("connected");
          this.lastPongTime = Date.now();
          
          // Start heartbeat for iOS mobile stability (every 25 seconds)
          this.heartbeatInterval = window.setInterval(() => {
            if (this.ws?.readyState === WebSocket.OPEN) {
              this.ws.send(JSON.stringify({ type: 'ping', timestamp: Date.now() }));
              
              // Check if we've missed a pong (timeout after 35 seconds)
              if (Date.now() - this.lastPongTime > 35000) {
                console.warn('🔔 [VOICE] Heartbeat timeout, reconnecting...');
                this.ws?.close(1000, 'Heartbeat timeout');
              }
            }
          }, 25000);
          
          resolve();
        };

        this.ws.onmessage = (event) => {
          // Handle both text (JSON) and binary (audio) messages
          if (typeof event.data === 'string') {
            // Check for heartbeat pong first
            try {
              const data = JSON.parse(event.data);
              if (data.type === 'pong') {
                this.lastPongTime = Date.now();
                console.log('💓 [VOICE] Heartbeat pong received');
                return;
              }
            } catch (e) {
              // Not JSON or not a pong, continue with normal processing
            }
            
            // Text message (JSON events)
            console.log("📝 [DEBUG] WebSocket TEXT message received:", {
              data: event.data.substring(0, 200) + '...',
              timestamp: new Date().toISOString()
            });
            this.handleWebSocketMessage(event.data);
          } else if (event.data instanceof Blob) {
            // Binary message (audio data) - convert Blob to ArrayBuffer
            console.log("🔊 [DEBUG] WebSocket BINARY message received (Blob):", {
              size: event.data.size,
              type: event.data.type,
              timestamp: new Date().toISOString()
            });
            event.data.arrayBuffer().then(buffer => {
              this.handleBinaryAudioMessage(buffer);
            }).catch(err => {
              console.error("❌ Failed to convert Blob to ArrayBuffer:", err);
            });
          } else if (event.data instanceof ArrayBuffer) {
            // Binary message (audio data) - already an ArrayBuffer
            console.log("🔊 [DEBUG] WebSocket BINARY message received (ArrayBuffer):", {
              size: event.data.byteLength,
              timestamp: new Date().toISOString()
            });
            this.handleBinaryAudioMessage(event.data);
          } else {
            console.warn("⚠️ [DEBUG] Unknown WebSocket message type:", typeof event.data);
          }
        };

        this.ws.onerror = (error) => {
          console.error("❌ [MOBILE-ERROR] WebSocket error event:", error);
          console.error("❌ [MOBILE-ERROR] WebSocket state during error:", {
            readyState: this.ws?.readyState,
            url: this.ws?.url,
            bufferedAmount: this.ws?.bufferedAmount,
            isMobile,
            isStandalone,
            connectionAttempts: this.connectionAttempts
          });
          
          // MOBILE-ENHANCED: Categorize error and provide appropriate recovery
          const errorCategory = this.categorizeWebSocketError(error, this.ws);
          const recoveryAction = this.determineRecoveryAction(errorCategory);
          
          console.log(`📱 [MOBILE-ERROR] Error category: ${errorCategory}, Recovery: ${recoveryAction}`);
          
          if (recoveryAction === 'retry' && this.connectionAttempts < this.maxReconnectionAttempts) {
            console.log("📱 [MOBILE-ERROR] Attempting automatic recovery...");
            this.setStatus("connecting");
            
            // Delay before retry with exponential backoff
            const retryDelay = Math.min(1000 * Math.pow(2, this.connectionAttempts), 10000);
            setTimeout(() => {
              this.forceReconnection().catch(retryError => {
                console.error("📱 [MOBILE-ERROR] Retry failed:", retryError);
                this.handleFinalError(errorCategory);
              });
            }, retryDelay);
            
          } else {
            this.handleFinalError(errorCategory);
          }
          
          // Don't reject immediately - let recovery attempt first
          if (recoveryAction !== 'retry') {
            const connectionError = this.createUserFriendlyError(errorCategory, isMobile);
            this.config?.onError?.(connectionError);
            reject(connectionError);
          }
        };

        this.ws.onclose = (event) => {
          console.log("🔌 [MOBILE-CLOSE] WebSocket connection closed");
          console.log("🔌 [MOBILE-CLOSE] Close event details:", {
            code: event.code,
            reason: event.reason,
            wasClean: event.wasClean,
            isMobile,
            isAppHidden: this.isAppHidden,
            connectionAttempts: this.connectionAttempts,
            timeBackgrounded: Date.now() - this.lastConnectionTime,
            timestamp: new Date().toISOString(),
            cleanupFlag: this.cleanup
          });
          
          // Clear heartbeat interval on close
          if (this.heartbeatInterval) {
            clearInterval(this.heartbeatInterval);
            this.heartbeatInterval = null;
          }
          
          // Log common close codes for debugging
          const closeCodeMeanings = {
            1000: "Normal closure",
            1001: "Going away",
            1002: "Protocol error",
            1003: "Unsupported data",
            1005: "No status received",
            1006: "Abnormal closure",
            1007: "Invalid frame payload data",
            1008: "Policy violation",
            1009: "Message too big",
            1010: "Missing extension",
            1011: "Internal error",
            1015: "TLS handshake failure"
          };
          
          console.log("🔌 [DEBUG] Close code meaning:", closeCodeMeanings[event.code as keyof typeof closeCodeMeanings] || "Unknown code");
          
          if (!this.cleanup) {
            console.log("⚠️ [DEBUG] Unexpected closure, setting error status");
            this.setStatus("error");
            this.config?.onError?.(new Error(`WebSocket connection lost: ${event.code} ${event.reason || closeCodeMeanings[event.code as keyof typeof closeCodeMeanings] || 'Unknown reason'}`));
          } else {
            console.log("✅ [DEBUG] Expected closure due to cleanup");
          }
        };

        // Set a timeout to detect connection issues
        const connectionTimeout = setTimeout(() => {
          if (this.ws?.readyState !== WebSocket.OPEN) {
            console.error("⏰ [DEBUG] WebSocket connection timeout");
            console.error("⏰ [DEBUG] Final readyState:", this.ws?.readyState);
            this.ws?.close();
            reject(new Error("WebSocket connection timeout"));
          }
        }, 10000); // 10 second timeout
        
        // Clear timeout once connection is established
        this.ws.addEventListener('open', () => {
          clearTimeout(connectionTimeout);
        });

      } catch (error) {
        console.error("❌ [DEBUG] Failed to create WebSocket connection:", error);
        const errorObj = error as Error;
        console.error("❌ [DEBUG] Creation error details:", {
          name: errorObj.name,
          message: errorObj.message,
          stack: errorObj.stack
        });
        reject(error);
      }
    });
  }

  private handleWebSocketMessage(data: string): void {
    try {
      const message = JSON.parse(data);
      console.log("📧 Received JSON message from backend proxy:", message.type);

      switch (message.type) {
        case "session.created":
          console.log("🎉 OpenAI session created successfully via proxy");
          console.log("⏳ Waiting for session.updated before sending audio...");
          this.setStatus("listening");
          this.isListening = true;
          // Don't set sessionReady yet - wait for session.updated
          break;

        case "session.updated":
          console.log("✅ OpenAI session configured, ready for audio");
          console.log("🚀 Session is now ready to receive audio data");
          this.sessionReady = true;
          break;

        case "input_audio_buffer.speech_started":
          console.log("🎤 Speech detection started - interruption mode activated");
          this.handleUserInterruption();
          break;

        case "input_audio_buffer.speech_stopped":
          console.log("🔇 Speech detection stopped");
          // Clear interruption mode when user stops speaking to allow AI response
          if (this.isInterruptionMode) {
            console.log("🔄 [INTERRUPTION] User finished speaking - clearing interruption mode");
            this.isInterruptionMode = false;
          }
          break;

        case "response.audio.delta":
          // Audio is now handled as binary messages only to prevent duplicate playback
          // The server converts response.audio.delta to binary and sends it directly
          console.log("📝 response.audio.delta received (now handled as binary)");
          // Clear interruption mode when AI starts responding to allow audio playback
          if (this.isInterruptionMode) {
            console.log("🔄 [INTERRUPTION] AI response starting - clearing interruption mode");
            this.isInterruptionMode = false;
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

  private handleBinaryAudioMessage(audioBuffer: ArrayBuffer): void {
    try {
      console.log("🎵 [DEBUG] Processing binary audio data:", {
        byteLength: audioBuffer.byteLength,
        hasAudioContext: !!this.audioContext,
        audioContextState: this.audioContext?.state,
        jitterBufferLength: this.jitterBuffer.length
      });

      if (!this.audioContext) {
        console.warn("⚠️ No audio context available for incoming audio");
        return;
      }

      // ENHANCED: Skip processing if user is actively interrupting AI response
      if (this.isInterruptionMode) {
        console.log("🚫 [INTERRUPTION] Skipping AI audio - user is actively interrupting");
        
        // FALLBACK: Auto-clear interruption mode if no user speech detected for safety
        // This prevents the flag from getting stuck if VAD misses speech_stopped
        if (!this.sessionReady || !this.isListening) {
          console.log("🔄 [INTERRUPTION] Auto-clearing stuck interruption mode - session not active");
          this.isInterruptionMode = false;
        } else {
          return;
        }
      }

      // CRITICAL FIX: Add audio deduplication to prevent double playback
      const audioHash = this.generateAudioHash(audioBuffer);
      if (this.processedAudioHashes.has(audioHash)) {
        console.log("🔄 [DEBUG] Skipping duplicate audio chunk (hash:", audioHash.substring(0, 8), ")");
        return;
      }

      // Add to processed hashes
      this.processedAudioHashes.add(audioHash);
      
      // Limit hash retention to prevent memory leaks
      if (this.processedAudioHashes.size > this.maxHashRetention) {
        const firstHash = this.processedAudioHashes.values().next().value;
        if (firstHash !== undefined) {
          this.processedAudioHashes.delete(firstHash);
        }
      }

      // Convert to AudioBuffer immediately and add to jitter buffer
      this.addToJitterBuffer(audioBuffer);
      
    } catch (error) {
      console.error("❌ Failed to handle binary audio message:", error);
    }
  }

  private generateAudioHash(audioBuffer: ArrayBuffer): string {
    // Generate a simple hash of the audio buffer to detect duplicates
    const uint8Array = new Uint8Array(audioBuffer);
    let hash = 0;
    for (let i = 0; i < Math.min(uint8Array.length, 256); i++) { // Sample first 256 bytes for performance
      hash = ((hash << 5) - hash + uint8Array[i]) & 0xffffffff;
    }
    return hash.toString(16) + '_' + uint8Array.length;
  }

  private addToJitterBuffer(audioBuffer: ArrayBuffer): void {
    try {
      if (!this.audioContext) return;

      // Convert PCM16 to AudioBuffer
      const int16Array = new Int16Array(audioBuffer);
      const audioBufferLength = int16Array.length;
      
      // Create AudioBuffer (OpenAI uses 24kHz sample rate for output)
      const decodedBuffer = this.audioContext.createBuffer(1, audioBufferLength, 24000);
      const channelData = decodedBuffer.getChannelData(0);
      
      // Convert PCM16 to Float32 for Web Audio API (use 32768 to avoid clipping on -32768)
      for (let i = 0; i < audioBufferLength; i++) {
        channelData[i] = int16Array[i] / 32768;
      }

      // Calculate when this should play
      const currentTime = this.audioContext.currentTime;
      const bufferDurationMs = (decodedBuffer.duration * 1000);
      
      // Initialize nextScheduledPlayTime if this is the first buffer
      if (this.nextScheduledPlayTime === 0) {
        // Start with target jitter buffer delay
        this.nextScheduledPlayTime = currentTime + (this.targetJitterBufferMs / 1000);
        console.log("🎵 [JITTER] Initializing jitter buffer with", this.targetJitterBufferMs, "ms delay");
      }

      // Add to jitter buffer
      this.jitterBuffer.push({
        buffer: decodedBuffer,
        scheduledTime: this.nextScheduledPlayTime
      });

      // Update next scheduled time
      this.nextScheduledPlayTime += decodedBuffer.duration;

      // Start playback if not already running
      if (!this.isPlayingAudio) {
        this.startJitterBufferPlayback();
      }

      // Log buffer status occasionally
      if (Math.random() < 0.1) {
        const bufferLevelMs = this.jitterBuffer.length * (bufferDurationMs || 20);
        console.log("🎵 [JITTER] Buffer level:", bufferLevelMs.toFixed(0), "ms, target:", this.targetJitterBufferMs, "ms");
      }

    } catch (error) {
      console.error("❌ Failed to add to jitter buffer:", error);
    }
  }

  private startJitterBufferPlayback(): void {
    if (this.isPlayingAudio || this.jitterBuffer.length === 0 || !this.audioContext) {
      return;
    }

    this.isPlayingAudio = true;
    this.scheduleNextAudioChunk();
  }

  private scheduleNextAudioChunk(): void {
    if (this.jitterBuffer.length === 0 || !this.audioContext) {
      this.isPlayingAudio = false;
      return;
    }

    const audioItem = this.jitterBuffer.shift()!;
    const currentTime = this.audioContext.currentTime;
    
    // Check if we should play this chunk now or schedule it for later
    const playTime = Math.max(audioItem.scheduledTime, currentTime);
    
    // Handle underrun - if we're behind schedule, catch up
    if (playTime > audioItem.scheduledTime + 0.1) { // More than 100ms behind
      console.warn("⚠️ [JITTER] Audio underrun detected, catching up");
      // Reset scheduling to current time
      this.nextScheduledPlayTime = currentTime + (this.targetJitterBufferMs / 1000);
    }

    // Play the audio chunk
    const source = this.audioContext.createBufferSource();
    source.buffer = audioItem.buffer;
    source.connect(this.audioContext.destination);
    
    source.onended = () => {
      // Schedule next chunk
      this.scheduleNextAudioChunk();
    };
    
    try {
      source.start(playTime);
    } catch (error) {
      console.error("❌ Failed to start audio source:", error);
      // Continue to next chunk
      this.scheduleNextAudioChunk();
    }
  }

  private handleUserInterruption(): void {
    console.log("🚫 [INTERRUPTION] User speaking detected - immediately stopping AI audio playback");
    
    // Set interruption mode to block new AI audio from playing
    this.isInterruptionMode = true;
    
    // CRITICAL: Immediately clear jitter buffer to stop all queued AI audio
    if (this.jitterBuffer.length > 0) {
      console.log("🧹 [INTERRUPTION] Clearing", this.jitterBuffer.length, "audio chunks from jitter buffer");
      this.jitterBuffer = [];
    }
    
    // Stop current audio playback immediately
    this.isPlayingAudio = false;
    
    // Reset scheduling to prevent future audio chunks from playing old content
    this.nextScheduledPlayTime = 0;
    
    // Clear any processed audio hashes to start fresh after interruption
    this.processedAudioHashes.clear();
    
    // Clear any remaining audio chunks to prevent backlog
    this.audioChunkQueue = [];
    this.audioBuffer = [];
    
    // Trigger visual feedback for interruption (if callback provided)
    this.config?.onInterruption?.();
    
    console.log("✅ [INTERRUPTION] Audio interruption completed - user has priority");
  }

  private throttleBufferedAudioSending(): void {
    if (this.audioBuffer.length === 0 || !this.ws || this.ws.readyState !== WebSocket.OPEN || this.isMuted) {
      return;
    }

    // Send buffered audio in small batches to prevent server backpressure
    const batchSize = 3; // Send 3 frames at a time
    const framesToSend = this.audioBuffer.splice(0, Math.min(batchSize, this.audioBuffer.length));
    
    framesToSend.forEach((buffer, index) => {
      try {
        // Small delay between sends to prevent overwhelming the server
        setTimeout(() => {
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(buffer);
          }
        }, index * 5); // 5ms spacing between frames
      } catch (sendError) {
        console.error("❌ [DEBUG] Failed to send throttled buffered audio:", sendError);
      }
    });

    // Continue sending remaining buffered audio if any
    if (this.audioBuffer.length > 0) {
      setTimeout(() => {
        this.throttleBufferedAudioSending();
      }, 20); // Continue after 20ms
    }
  }

  private async processAudioQueue(): Promise<void> {
    if (this.isPlayingAudio || this.audioChunkQueue.length === 0) {
      return;
    }

    this.isPlayingAudio = true;
    
    try {
      while (this.audioChunkQueue.length > 0) {
        const audioBuffer = this.audioChunkQueue.shift()!;
        await this.playBinaryAudioQueued(audioBuffer);
        
        // Small delay between chunks to prevent overlap
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    } catch (error) {
      console.error("❌ Error processing audio queue:", error);
    } finally {
      this.isPlayingAudio = false;
    }
  }

  private playBinaryAudioQueued(audioBuffer: ArrayBuffer): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        if (!this.audioContext) {
          console.warn("⚠️ No audio context available for playback");
          resolve();
          return;
        }

        // Convert PCM16 binary data to audio buffer
        const int16Array = new Int16Array(audioBuffer);
        const audioBufferLength = int16Array.length;
        
        // Create AudioBuffer (OpenAI uses 24kHz sample rate for output)
        const outputAudioBuffer = this.audioContext.createBuffer(1, audioBufferLength, 24000);
        const channelData = outputAudioBuffer.getChannelData(0);
        
        // Convert PCM16 to Float32 for Web Audio API
        for (let i = 0; i < audioBufferLength; i++) {
          channelData[i] = int16Array[i] / 0x7FFF;
        }

        // Play the audio with completion callback
        const source = this.audioContext.createBufferSource();
        source.buffer = outputAudioBuffer;
        source.connect(this.audioContext.destination);
        
        source.onended = () => {
          console.log("🔊 [DEBUG] Audio chunk playback completed:", {
            duration: outputAudioBuffer.duration,
            sampleRate: outputAudioBuffer.sampleRate,
            length: outputAudioBuffer.length
          });
          resolve();
        };
        
        // Note: AudioBufferSourceNode doesn't have onerror property
        // Use try/catch around source.start() for error handling
        try {
          source.start();
        } catch (audioError) {
          console.error("❌ Audio source start error:", audioError);
          reject(audioError);
          return;
        }
        
        console.log("🔊 [DEBUG] Started playing queued audio:", {
          duration: outputAudioBuffer.duration,
          sampleRate: outputAudioBuffer.sampleRate,
          length: outputAudioBuffer.length,
          remainingInQueue: this.audioChunkQueue.length
        });
      } catch (error) {
        console.error("❌ Failed to play binary audio:", error);
        reject(error);
      }
    });
  }

  private playBinaryAudio(audioBuffer: ArrayBuffer): void {
    // Legacy method - now redirects to queued playback
    this.handleBinaryAudioMessage(audioBuffer);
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
    console.log("🎤 [DEBUG] startListening called");
    console.log("🎤 [DEBUG] Current state:", {
      wsReadyState: this.ws?.readyState,
      wsOpen: this.ws?.readyState === WebSocket.OPEN,
      hasAudioContext: !!this.audioContext,
      audioContextState: this.audioContext?.state,
      hasMediaStream: !!this.mediaStream,
      mediaStreamActive: this.mediaStream?.active,
      hasScriptProcessor: !!this.scriptProcessor,
      currentStatus: this.status,
      isListening: this.isListening
    });
    
    if (this.ws?.readyState === WebSocket.OPEN && this.audioContext) {
      console.log("🎤 [DEBUG] Starting to listen for voice input");
      this.isListening = true;
      this.setStatus("listening");
      
      // Resume audio context if suspended (required for some browsers)
      if (this.audioContext.state === 'suspended') {
        console.log("🔊 [DEBUG] Resuming suspended AudioContext...");
        this.audioContext.resume().then(() => {
          console.log("🔊 [DEBUG] AudioContext resumed successfully, state:", this.audioContext?.state);
        }).catch(err => {
          console.error("❌ [DEBUG] Failed to resume AudioContext:", err);
        });
      }
      
      console.log("✅ [DEBUG] Voice listening started successfully");
    } else {
      console.warn("⚠️ [DEBUG] Cannot start listening:", {
        wsNotOpen: this.ws?.readyState !== WebSocket.OPEN,
        noAudioContext: !this.audioContext
      });
    }
  }

  stopListening(): void {
    console.log("🔇 Stopping voice input");
    this.isListening = false;
    this.setStatus("connected");
  }

  async disconnect(): Promise<void> {
    console.log("🔄 [DEBUG] Disconnecting WebSocket voice service...");
    console.log("🔄 [DEBUG] Current state before disconnect:", {
      hasWs: !!this.ws,
      wsReadyState: this.ws?.readyState,
      hasAudioContext: !!this.audioContext,
      audioContextState: this.audioContext?.state,
      hasMediaStream: !!this.mediaStream,
      mediaStreamActive: this.mediaStream?.active,
      hasScriptProcessor: !!this.scriptProcessor,
      isListening: this.isListening,
      status: this.status
    });
    
    this.cleanup = true;
    this.isListening = false;
    
    // MOBILE LIFECYCLE: Clean up mobile lifecycle handlers
    console.log("📱 [MOBILE-LIFECYCLE] Cleaning up mobile lifecycle handlers...");
    if (this.visibilityChangeListener) {
      document.removeEventListener('visibilitychange', this.visibilityChangeListener);
      this.visibilityChangeListener = null;
    }
    
    if (this.pageHideListener) {
      window.removeEventListener('pagehide', this.pageHideListener);
      this.pageHideListener = null;
    }
    
    if (this.pageShowListener) {
      window.removeEventListener('pageshow', this.pageShowListener);
      this.pageShowListener = null;
    }
    
    // Clear all mobile-related timers
    if (this.reconnectionTimeoutId) {
      clearTimeout(this.reconnectionTimeoutId);
      this.reconnectionTimeoutId = null;
    }
    
    if (this.connectionStaleDetectorId) {
      clearTimeout(this.connectionStaleDetectorId);
      this.connectionStaleDetectorId = null;
    }
    
    // Reset mobile lifecycle state
    this.isForceReconnectionPending = false;
    this.connectionAttempts = 0;
    
    // Clear heartbeat interval
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    this.sessionReady = false;
    this.audioBuffer = [];
    
    // CRITICAL FIX: Clean up audio deduplication and queue
    this.audioChunkQueue = [];
    this.isPlayingAudio = false;
    this.processedAudioHashes.clear();
    
    // Reset interruption state
    this.isInterruptionMode = false;
    
    if (this.playbackScheduler) {
      clearTimeout(this.playbackScheduler);
      this.playbackScheduler = null;
    }

    // Close WebSocket with proper cleanup
    if (this.ws) {
      console.log("🔌 [VOICE] Closing voice WebSocket connection...");
      try {
        // Remove event listeners FIRST to prevent callbacks during cleanup
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        
        // Only close if not already closed/closing
        if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
          this.ws.close(1000, 'Voice client disconnect');
          console.log("🔌 [VOICE] WebSocket close() called with reason");
        } else {
          console.log("🔌 [VOICE] WebSocket already closed/closing, state:", this.ws.readyState);
        }
        
        this.ws = null;
        console.log("🔌 [VOICE] Voice WebSocket reference cleared");
      } catch (err) {
        console.error("❌ [VOICE] Error closing WebSocket:", err);
        this.ws = null; // Clear reference anyway
      }
    }

    // Clean up Web Audio API
    if (this.scriptProcessor) {
      console.log("⚙️ [DEBUG] Disconnecting ScriptProcessorNode...");
      try {
        this.scriptProcessor.disconnect();
        this.scriptProcessor = null;
        console.log("⚙️ [DEBUG] ScriptProcessorNode disconnected");
      } catch (err) {
        console.error("❌ [DEBUG] Error disconnecting ScriptProcessorNode:", err);
      }
    }

    if (this.audioContext) {
      console.log("🔊 [DEBUG] Closing AudioContext...");
      try {
        await this.audioContext.close();
        this.audioContext = null;
        console.log("🔊 [DEBUG] AudioContext closed");
      } catch (err) {
        console.error("❌ [DEBUG] Error closing AudioContext:", err);
      }
    }

    // Stop microphone
    if (this.mediaStream) {
      console.log("🎤 [DEBUG] Stopping microphone tracks...");
      this.mediaStream.getTracks().forEach((track, index) => {
        console.log(`🔇 [DEBUG] Stopping track ${index}:`, {
          id: track.id,
          kind: track.kind,
          label: track.label,
          readyState: track.readyState
        });
        track.stop();
      });
      this.mediaStream = null;
      console.log("🎤 [DEBUG] All microphone tracks stopped");
    }

    // Stop remote audio
    if (this.remoteAudio) {
      console.log("🔊 [DEBUG] Stopping remote audio...");
      this.remoteAudio.pause();
      this.remoteAudio.src = "";
      this.remoteAudio = null;
      console.log("🔊 [DEBUG] Remote audio stopped");
    }

    this.setStatus("disconnected");
    this.removeAllListeners();
    console.log("✅ [DEBUG] WebSocket voice service disconnected and cleaned up");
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

  setMuted(muted: boolean): void {
    console.log(`🔇 Setting muted state to: ${muted}`);
    this.isMuted = muted;
    
    // When muting, clear input audio buffers to prevent leakage
    if (muted) {
      console.log("🔇 [MUTE] Clearing input audio buffers to prevent leakage");
      this.audioBuffer = [];
      // Note: Don't clear audioChunkQueue (output playback) - mute only affects microphone input
      
      // Disable MediaStream tracks to truly mute at OS level
      if (this.mediaStream) {
        this.mediaStream.getAudioTracks().forEach(track => {
          console.log("🔇 [MUTE] Disabling audio track:", track.label);
          track.enabled = false;
        });
      }
    } else {
      // When unmuting, re-enable MediaStream tracks
      if (this.mediaStream) {
        this.mediaStream.getAudioTracks().forEach(track => {
          console.log("🔊 [UNMUTE] Re-enabling audio track:", track.label);
          track.enabled = true;
        });
      }
    }
  }

  isMutedState(): boolean {
    return this.isMuted;
  }

  isConnected(): boolean {
    return this.status === "connected" || this.status === "listening";
  }
}
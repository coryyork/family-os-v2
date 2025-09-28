// WORKING APP APPROACH: Removed SafariCacheWorkaround - not needed with direct WebSocket connection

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
  
  // SAFARI iOS CACHE FIX: Track session and cached state
  private sessionId = Date.now().toString(36);
  private lastSessionCleanup = 0;
  private pageVisibilityHandler: ((event: Event) => void) | null = null;
  private pageHideHandler: ((event: Event) => void) | null = null;
  private beforeUnloadHandler: ((event: BeforeUnloadEvent) => void) | null = null;

  constructor() {
    super();
    
    // SAFARI iOS LIVE SITE FIX: Clear stale cached state on construction
    if (this.isIOSSafari()) {
      console.log("🍎 [SAFARI-LIVE] Detected Safari iOS - clearing stale cached state");
      // Force clear any cached audio state from previous sessions
      this.clearSafariIOSCachedState();
    }
    
    // Initialize Safari iOS page lifecycle handlers
    if (this.isIOSSafari() || this.isIOSDevice()) {
      this.initializeSafariLifecycleHandlers();
    }
  }

  async connect(config: VoiceConfig): Promise<void> {
    // WORKING APP APPROACH: Direct connection without cache clearing
    console.log("🎤 [VOICE] Starting direct connection without cache management");
    
    console.log("🎤 [VOICE-DEBUG] ========== VOICE CONNECTION START ==========");
    console.log("🎤 [VOICE-DEBUG] Config received:", {
      hasUserId: !!config?.userId,
      hasCompanyId: !!config?.companyId,
      hasStatusChange: !!config?.onStatusChange,
      timestamp: new Date().toISOString()
    });
    
    // CRITICAL FIX: Force complete disconnect before reconnecting
    if (this.ws && this.ws.readyState !== WebSocket.CLOSED) {
      console.log("🔄 [VOICE-DEBUG] Forcing disconnect before reconnect...");
      await this.disconnect();
      // Give time for cleanup to complete
      await new Promise(resolve => setTimeout(resolve, 100));
      console.log("🔄 [VOICE-DEBUG] Disconnect completed, proceeding...");
    }
    
    // Enhanced Safari iOS specific retry backoff
    const isIOSSafari = this.isIOSSafari();
    const isIOSDevice = this.isIOSDevice();
    
    if (isIOSSafari || isIOSDevice) {
      console.log("🍎 [Safari iOS] Adding iOS-specific connection delay for session stability...");
      
      // MOBILE OPTIMIZATION: Enhanced reconnection for iOS Safari
      await this.detectAndCleanupStaleCachedState();
      
      // SAFARI iOS CACHE FIX: Always clear AudioContext for Safari iOS
      if (this.audioContext) {
        console.log("🍎 [Safari iOS] Forcing AudioContext cleanup for fresh start...");
        try {
          await this.audioContext.close();
        } catch (err) {
          console.warn("🍎 [Safari iOS] AudioContext close error (expected):", err);
        }
        this.audioContext = null;
      }
      
      // Add extra delay for Safari iOS to allow session state to stabilize
      await new Promise(resolve => setTimeout(resolve, 250));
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
      
      // PWA RACE CONDITION FIX: Ensure audio setup is ready before WebSocket connection
      if (this.isPWAMode() && (!this.audioContext || !this.mediaStream)) {
        console.log("🍎 [PWA-FIX] Audio setup incomplete - checking for recovery in progress...");
        
        // If we're in PWA mode and audio setup failed, wait for potential recovery
        const maxWaitTime = 3000; // 3 seconds max wait
        const checkInterval = 100; // Check every 100ms
        let waited = 0;
        
        while (waited < maxWaitTime && this.status === "connecting") {
          // Check if recovery completed successfully
          if (this.audioContext && this.audioContext.state !== 'closed') {
            console.log("🍎 [PWA-FIX] Audio recovery detected - proceeding with connection");
            break;
          }
          
          await new Promise(resolve => setTimeout(resolve, checkInterval));
          waited += checkInterval;
        }
        
        // If still no audio context after waiting, proceed anyway for graceful degradation
        if (!this.audioContext && this.isPWAMode()) {
          console.log("🍎 [PWA-FIX] Proceeding without audio setup - user can retry manually");
          // Don't throw error in PWA - allow graceful degradation
        }
      }
      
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

      // SAFARI iOS LIVE SITE FIX: Always create fresh AudioContext for Safari iOS
      const isIOSSafari = this.isIOSSafari();
      if (isIOSSafari) {
        // Force fresh AudioContext creation for Safari iOS (prevents cache issues)
        if (this.audioContext) {
          console.log("🍎 [SAFARI-LIVE] Closing existing AudioContext for fresh creation...");
          try {
            await this.audioContext.close();
          } catch (err) {
            console.warn("🍎 [SAFARI-LIVE] AudioContext close warning:", err);
          }
          this.audioContext = null;
        }
        
        // Clear any global reference that Safari might cache
        if ((window as any).__safariAudioContext) {
          try {
            await (window as any).__safariAudioContext.close();
          } catch (e) {
            // Ignore errors
          }
          delete (window as any).__safariAudioContext;
        }
      } else if (this.audioContext && this.audioContext.state !== 'closed') {
        // Non-Safari: Reuse existing AudioContext if available
        console.log("🔊 [SAFARI FIX] Reusing existing AudioContext:", {
          state: this.audioContext.state,
          sampleRate: this.audioContext.sampleRate
        });
        
        // Resume if suspended
        if (this.audioContext.state === 'suspended') {
          console.log("🔊 [SAFARI FIX] Resuming suspended AudioContext...");
          try {
            await this.audioContext.resume();
            console.log("🔊 [SAFARI FIX] AudioContext resumed successfully, state:", this.audioContext.state);
          } catch (resumeError) {
            console.error("❌ [SAFARI FIX] Failed to resume AudioContext:", resumeError);
            // Fall through to create new AudioContext
            this.audioContext = null;
          }
        }
      }
      
      // Create new AudioContext only if we don't have a working one
      if (!this.audioContext || this.audioContext.state === 'closed') {
        console.log("🔊 [DEBUG] Creating new AudioContext...");
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioContextClass) {
          throw new Error("AudioContext not supported in this browser");
        }
        
        try {
          this.audioContext = new AudioContextClass();
          console.log("🔊 [DEBUG] AudioContext created:", {
            state: this.audioContext.state,
            sampleRate: this.audioContext.sampleRate,
            destination: !!this.audioContext.destination,
            isPWA: this.isPWAMode()
          });
        } catch (contextError: any) {
          console.error("❌ [SAFARI FIX] Failed to create AudioContext:", contextError);
          
          // FIXED: PWA-aware error handling - less aggressive for PWAs
          const isIOSSafari = this.isIOSSafari();
          const isIOSDevice = this.isIOSDevice();
          const isPWA = this.isPWAMode();
          
          // Provide user-friendly error messages with actionable guidance
          if (isIOSSafari && (contextError.name === 'InvalidStateError' || contextError.name === 'NotAllowedError')) {
            console.error("🍎 [SAFARI iOS] AudioContext creation blocked");
            this.handleAudioContextInteractionError(contextError, "Safari on iOS");
            return; // Exit early - handleAudioContextInteractionError will handle PWA vs non-PWA
          }
          
          // Handle other common iOS WebView errors (including Replit app)
          if (isIOSDevice && contextError.name === 'InvalidStateError') {
            console.error("🍎 [iOS] AudioContext creation failed");
            this.handleAudioContextInteractionError(contextError, "iOS device");
            return; // Exit early - handleAudioContextInteractionError will handle PWA vs non-PWA
          }
          
          // Handle generic AudioContext errors - graceful for PWAs, strict for non-PWAs
          if (contextError.name === 'NotSupportedError') {
            if (isPWA) {
              console.error("🍎 [PWA] AudioContext not supported - attempting graceful recovery");
              this.handleAudioContextInteractionError(contextError, "PWA");
              return;
            }
            throw new Error("Audio is not supported in this browser. Please use a modern browser with audio support.");
          }
          
          if (contextError.name === 'NotAllowedError') {
            if (isPWA) {
              console.error("🍎 [PWA] AudioContext denied - attempting graceful recovery");
              this.handleAudioContextInteractionError(contextError, "PWA");
              return;
            }
            throw new Error("Audio access was denied. Please allow audio permissions and try again.");
          }
          
          throw contextError;
        }
        
        // Check if context needs to be resumed (Chrome requirement)
        if (this.audioContext.state === 'suspended') {
          console.log("🔊 [DEBUG] AudioContext suspended, attempting to resume...");
          await this.audioContext.resume();
          console.log("🔊 [DEBUG] AudioContext resumed, new state:", this.audioContext.state);
        }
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
        // WORKING APP APPROACH: Use session-based authentication (no URL parameters needed)
        console.log("🎤 [VOICE] Using session-based authentication (no URL parameters required)");
        
        // iOS PWA CRITICAL FIX: Detect standalone mode and force production URLs  
        const isStandalone = (navigator as any).standalone || 
                            window.matchMedia('(display-mode: standalone)').matches;
        const isSecureContext = window.isSecureContext;
        
        // Build production-safe WebSocket URL for voice connection
        let wsUrl: string;
        
        if (isStandalone && window.location.host.includes('localhost')) {
          // iOS PWA reporting localhost - fetch correct URL from server
          console.log("🍎 [VOICE-iOS] Detected iOS PWA, fetching WebSocket config from server...");
          
          try {
            // WORKING APP APPROACH: Simple credentials include without cache-busting
            const fetchOptions = {
              credentials: 'include' as RequestCredentials,
              cache: 'no-store' as RequestCache,
              headers: {
                'Cache-Control': 'no-store'
              }
            };
            
            const response = await fetch('/api/ws-config', fetchOptions);
            if (response.ok) {
              const wsConfig = await response.json();
              
              // Normalize URL and enforce correct path
              let baseUrl = wsConfig.voiceUrl;
              const urlObj = new URL(baseUrl || `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/api/voice/connect`);
              
              // Force correct path if missing or incorrect
              if (!urlObj.pathname || urlObj.pathname === '/') {
                urlObj.pathname = '/api/voice/connect';
              }
              
              // SESSION AUTH: No URL parameters needed with session-based authentication
              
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
          // Standard URL construction with production safety
          console.log("🔍 [VOICE-DEBUG] Window location details:", {
            protocol: window.location.protocol,
            host: window.location.host,
            hostname: window.location.hostname,
            port: window.location.port,
            href: window.location.href,
            origin: window.location.origin
          });
          
          const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
          let host = window.location.host;
          
          // CRITICAL FIX: Ensure we never use cached or incorrect domains
          // Force use of current window location to avoid day0.team production domain issues
          if (host === 'day0.team' || host.includes('day0.team')) {
            console.warn("🚨 [VOICE-FIX] Detected incorrect production domain, forcing current window.location");
            host = window.location.host; // Force refresh from current window
            
            // If still incorrect, manually reconstruct
            if (host === 'day0.team' || host.includes('day0.team')) {
              console.warn("🚨 [VOICE-FIX] Still incorrect, manually reconstructing from window properties");
              const currentHostname = window.location.hostname;
              const currentPort = window.location.port;
              host = currentPort ? `${currentHostname}:${currentPort}` : currentHostname;
              console.log("🔧 [VOICE-FIX] Reconstructed host:", host);
            }
          }
          
          console.log("🔍 [VOICE-DEBUG] Final URL construction:", { protocol, host });
          
          // Handle edge cases in host detection
          if (!host || host === 'undefined' || host.includes(':undefined') || host === '') {
            console.warn("⚠️ [VOICE] Invalid host detected, reconstructing");
            const hostname = window.location.hostname || 'localhost';
            const port = window.location.port;
            
            if (protocol === 'wss:' && !port) {
              host = hostname; // Production HTTPS - no explicit port needed
            } else if (protocol === 'ws:' && !port) {
              host = `${hostname}:5000`; // Development HTTP - explicit port needed
            } else {
              host = `${hostname}:${port}`; // Custom port specified
            }
            console.log("🔧 [VOICE] Reconstructed host:", host);
          }
          
          // Standard URL construction with path normalization
          const baseUrl = `${protocol}//${host}`;
          const urlObj = new URL(baseUrl);
          urlObj.pathname = '/api/voice/connect';
          // SESSION AUTH: No URL parameters needed
          
          // WORKING APP APPROACH: No cache-busting needed with direct WebSocket connection
          console.log("🎤 [VOICE] Direct WebSocket connection - no cache-busting required");
          
          wsUrl = urlObj.toString();
        }
        
        // Final URL validation and path enforcement
        const finalUrlObj = new URL(wsUrl);
        if (!finalUrlObj.pathname || finalUrlObj.pathname === '/') {
          finalUrlObj.pathname = '/api/voice/connect';
          wsUrl = finalUrlObj.toString();
          console.log("🔧 [VOICE] Enforced correct path:", wsUrl);
        }
        
        // Enhanced iOS debugging telemetry  
        const isIOSSafari = this.isIOSSafari();
        const isIOSDevice = this.isIOSDevice();
        const isSafariBrowser = this.isSafariBrowser();
        const isMobile = /Mobi|Android/i.test(navigator.userAgent);
        
        console.log("🍎 [VOICE] iOS Mobile Diagnostics:", {
          isStandalone,
          isSecureContext,
          userAgent: !!navigator.userAgent,
          isIOSSafari,
          isIOSDevice,
          isSafariBrowser,
          isMobile,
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
        if (!wsUrl.includes('/api/voice/connect')) {
          const errorMsg = `❌ [VOICE] Invalid WebSocket URL - missing /api/voice/connect path: ${wsUrl}`;
          console.error(errorMsg);
          throw new Error(`Voice connection failed: Invalid URL constructed. Expected path '/api/voice/connect' but got: ${wsUrl}`);
        }
        
        // CRITICAL SAFARI FIX: Final domain validation before WebSocket creation
        if (wsUrl.includes('day0.team')) {
          console.error("🚨 [VOICE-CRITICAL] Detected production domain in development environment!");
          console.error("🚨 [VOICE-CRITICAL] This would cause connection failures on Safari Mobile");
          
          // Force reconstruction with current window location
          const currentProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
          const currentHost = window.location.host;
          wsUrl = `${currentProtocol}//${currentHost}/api/voice/connect`;
          
          console.log("🔧 [VOICE-FIX] Corrected URL to current environment:", wsUrl);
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
            actualUrl: this.ws?.url,
            isSafari: /^((?!chrome|android).)*safari/i.test(navigator.userAgent),
            isIOS: /iPad|iPhone|iPod/.test(navigator.userAgent)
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
          console.error("❌ [DEBUG] WebSocket error event:", error);
          console.error("❌ [DEBUG] WebSocket state during error:", {
            readyState: this.ws?.readyState,
            url: this.ws?.url,
            bufferedAmount: this.ws?.bufferedAmount
          });
          
          // Enhanced iOS specific error diagnostics
          const isIOSSafari = this.isIOSSafari();
          const isIOSDevice = this.isIOSDevice();
          
          if (isIOSDevice) {
            console.error("🍎 [iOS] WebSocket Error Details:", {
              error,
              isIOSSafari,
              isIOSDevice,
              readyState: this.ws?.readyState,
              url: this.ws?.url,
              cookieEnabled: navigator.cookieEnabled,
              isSecureContext: window.isSecureContext,
              sessionStorage: !!window.sessionStorage,
              localStorage: !!window.localStorage,
              timestamp: new Date().toISOString()
            });
          }
          
          // CRITICAL FIX: Better error handling to prevent blocking
          this.setStatus("error");
          
          // Provide iOS specific error message
          let errorMessage = "WebSocket connection error - please check your internet connection and try again";
          if (this.isIOSDevice()) {
            errorMessage = "Voice connection failed on Safari iOS. Please try these steps: 1) Refresh the page, 2) Check your internet connection, 3) Make sure Safari is updated to the latest version.";
          }
          
          const connectionError = new Error(errorMessage);
          this.config?.onError?.(connectionError);
          
          // WORKING APP APPROACH: Simple error logging without forced refreshes
          console.error("🎤 [VOICE] Connection failed - user can retry manually");
          
          reject(connectionError);
        };

        this.ws.onclose = (event) => {
          console.log("🔌 [DEBUG] WebSocket connection closed");
          console.log("🔌 [DEBUG] Close event details:", {
            code: event.code,
            reason: event.reason,
            wasClean: event.wasClean,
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
            const errorMsg = `WebSocket connection lost: ${event.code} ${event.reason || closeCodeMeanings[event.code as keyof typeof closeCodeMeanings] || 'Unknown reason'}`;
            this.config?.onError?.(new Error(errorMsg));
            
            // WORKING APP APPROACH: Simple error logging without forced refresh
            console.error("🎤 [VOICE] Unexpected disconnect (code: " + event.code + ") - user can retry");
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
        }, this.isMobileDevice() ? 15000 : 10000); // MOBILE OPTIMIZATION: 15s timeout for mobile devices
        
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
    
    // SAFARI iOS FIX: Remove page lifecycle event listeners
    if (this.isIOSSafari() || this.isIOSDevice()) {
      if (this.pageVisibilityHandler) {
        document.removeEventListener('visibilitychange', this.pageVisibilityHandler);
        this.pageVisibilityHandler = null;
      }
      if (this.pageHideHandler) {
        window.removeEventListener('pagehide', this.pageHideHandler);
        this.pageHideHandler = null;
      }
      if (this.beforeUnloadHandler) {
        window.removeEventListener('beforeunload', this.beforeUnloadHandler);
        this.beforeUnloadHandler = null;
      }
      console.log("🍎 [Safari iOS] Removed page lifecycle event listeners");
    }
    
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

    // SAFARI iOS FIX: Close AudioContext for Safari iOS to prevent cache issues
    if (this.audioContext && this.audioContext.state !== 'closed') {
      const isIOSSafari = this.isIOSSafari();
      if (isIOSSafari) {
        console.log("🍎 [Safari iOS] Closing AudioContext to prevent cache issues...");
        try {
          await this.audioContext.close();
          console.log("🍎 [Safari iOS] AudioContext closed successfully");
          this.audioContext = null; // Clear reference for Safari iOS
        } catch (err) {
          console.error("❌ [Safari iOS] Error closing AudioContext:", err);
          this.audioContext = null; // Clear reference anyway
        }
      } else {
        // Non-Safari: Suspend AudioContext for reuse
        console.log("🔊 [SAFARI FIX] Suspending AudioContext instead of closing...");
        try {
          if (this.audioContext.state === 'running') {
            await this.audioContext.suspend();
            console.log("🔊 [SAFARI FIX] AudioContext suspended, state:", this.audioContext.state);
          } else {
            console.log("🔊 [SAFARI FIX] AudioContext already in state:", this.audioContext.state);
          }
          // Keep reference to AudioContext for reuse - don't set to null
        } catch (err) {
          console.error("❌ [SAFARI FIX] Error suspending AudioContext:", err);
          console.warn("🔊 [SAFARI FIX] Suspend failed but preserving AudioContext for reuse");
        }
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

  // SAFARI iOS DETECTION: Enhanced browser and device detection
  private isSafariBrowser(): boolean {
    const userAgent = navigator.userAgent.toLowerCase();
    
    // More comprehensive Safari detection
    const isSafari = /safari/.test(userAgent) && !/chrome/.test(userAgent) && !/android/.test(userAgent);
    const isWebKit = /webkit/.test(userAgent) && !/chrome/.test(userAgent);
    const isAppleWebKit = /applewebkit/.test(userAgent) && !/chrome/.test(userAgent);
    
    // Check for Replit mobile app (which uses WebView on iOS)
    const isReplitApp = /replit/i.test(userAgent);
    
    return isSafari || isWebKit || isAppleWebKit || isReplitApp;
  }
  
  private isIOSDevice(): boolean {
    const userAgent = navigator.userAgent.toLowerCase();
    
    // Comprehensive iOS device detection
    const isIOS = /ipad|iphone|ipod/.test(userAgent);
    const isIOSWebView = /os \d+_\d+(_\d+)? like mac os x/.test(userAgent);
    const hasIOSFeatures = 'ontouchstart' in window && /mobile/.test(userAgent);
    
    // Check for standalone mode (iOS PWA)
    const isStandalone = (navigator as any).standalone || window.matchMedia('(display-mode: standalone)').matches;
    
    // Check for Replit iOS app specifically
    const isReplitIOS = /replit/i.test(userAgent) && (isIOS || isIOSWebView);
    
    return isIOS || isIOSWebView || (hasIOSFeatures && isStandalone) || isReplitIOS;
  }
  
  private isReplitIOSApp(): boolean {
    const userAgent = navigator.userAgent.toLowerCase();
    // Detect Replit iOS app specifically
    return /replit/i.test(userAgent) && (
      /ipad|iphone|ipod/.test(userAgent) || 
      /os \d+_\d+(_\d+)? like mac os x/.test(userAgent)
    );
  }
  
  private isIOSSafari(): boolean {
    return this.isSafariBrowser() && this.isIOSDevice();
  }
  
  // MOBILE OPTIMIZATION: Detect mobile devices for enhanced timeout and audio handling
  private isMobileDevice(): boolean {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
           (navigator.maxTouchPoints && navigator.maxTouchPoints > 1);
  }
  
  // FIXED: Non-blocking AudioContext error handler for PWA contexts
  private handleAudioContextInteractionError(error: Error, platform: string): void {
    console.error(`🍎 [${platform}] AudioContext creation issue detected:`, {
      errorName: error.name,
      errorMessage: error.message,
      platform,
      isPWA: this.isPWAMode(),
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent
    });

    // PWA CONTEXT: Handle gracefully without blocking user
    if (this.isPWAMode()) {
      console.log("🍎 [PWA-FIX] Detected PWA context - handling AudioContext lifecycle gracefully");
      
      // For PWAs, this is often a lifecycle issue, not a permission issue
      // Don't block the user - attempt auto-recovery
      this.handlePWAAudioContextRecovery(error, platform);
      return; // Exit early - no blocking error notification
    }

    // NON-PWA CONTEXT: Show user guidance for true permission issues
    this.setStatus("error");
    
    // Provide specific guidance based on the platform
    let userMessage = "";
    let actionGuidance = "";
    
    if (platform.includes("Safari")) {
      userMessage = "Safari requires you to tap to enable audio";
      actionGuidance = "Please tap the voice button again to continue";
    } else if (platform.includes("iOS")) {
      userMessage = "iOS requires user interaction for audio";
      actionGuidance = "Please tap the voice button again to enable voice chat";
    } else {
      userMessage = "Browser requires user interaction for audio";
      actionGuidance = "Please click the voice button again to continue";
    }
    
    // Provide comprehensive error with retry guidance
    const fullMessage = `${userMessage}. ${actionGuidance}.`;
    
    // Call error callback with user-friendly message
    if (this.config?.onError) {
      this.config.onError(new Error(fullMessage));
    }
    
    // Also emit error event for components that listen to events
    this.emit("error", {
      type: "user_interaction_required",
      platform,
      message: fullMessage,
      originalError: error,
      canRetry: true,
      retryAction: "tap_voice_button"
    });
    
    console.log(`✅ [${platform}] User interaction error handled - awaiting retry`);
  }

  // PWA-specific AudioContext recovery without blocking UI
  private handlePWAAudioContextRecovery(error: Error, platform: string): void {
    console.log(`🔄 [PWA-RECOVERY] Starting non-blocking AudioContext recovery for ${platform}...`);
    
    // Set to connecting status (not error) to allow automatic retry
    this.setStatus("connecting");
    
    // ARCHITECT FIX: Bounded retry logic with backoff
    const retryAttempt = (this as any).recoveryAttempts || 0;
    const maxRetries = 3;
    const backoffDelay = Math.min(1000 * Math.pow(2, retryAttempt), 5000); // 1s, 2s, 4s, max 5s
    
    if (retryAttempt >= maxRetries) {
      console.log("ℹ️ [PWA-RECOVERY] Max recovery attempts reached - user can retry manually");
      this.setStatus("disconnected");
      return;
    }
    
    // Track retry attempts
    (this as any).recoveryAttempts = retryAttempt + 1;
    
    // Schedule automatic retry without user intervention
    setTimeout(async () => {
      try {
        console.log(`🔄 [PWA-RECOVERY] Attempting AudioContext auto-recovery (attempt ${retryAttempt + 1}/${maxRetries})...`);
        
        // Clear any existing AudioContext
        if (this.audioContext) {
          try {
            await this.audioContext.close();
          } catch (closeError) {
            console.log("🔄 [PWA-RECOVERY] AudioContext close during recovery:", closeError);
          }
          this.audioContext = null;
        }
        
        // Try to create fresh AudioContext (this often works on PWA retry)
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        this.audioContext = new AudioContextClass();
        
        // Resume if needed
        if (this.audioContext.state === 'suspended') {
          await this.audioContext.resume();
        }
        
        console.log("✅ [PWA-RECOVERY] AudioContext auto-recovery successful");
        
        // Reset recovery attempts on success
        (this as any).recoveryAttempts = 0;
        
        // Don't automatically reconnect - let user retry when ready
        this.setStatus("disconnected");
        
      } catch (recoveryError) {
        console.error("❌ [PWA-RECOVERY] Auto-recovery failed:", recoveryError);
        
        // Retry if we haven't exceeded max attempts
        if ((this as any).recoveryAttempts < maxRetries) {
          console.log(`🔄 [PWA-RECOVERY] Retry ${(this as any).recoveryAttempts}/${maxRetries} failed, will retry in ${backoffDelay * 2}ms`);
          this.handlePWAAudioContextRecovery(error, platform);
        } else {
          console.log("ℹ️ [PWA-RECOVERY] All recovery attempts failed - user can retry voice manually");
          this.setStatus("disconnected");
          (this as any).recoveryAttempts = 0; // Reset for next time
        }
      }
    }, backoffDelay);
    
    console.log(`🔄 [PWA-RECOVERY] Recovery scheduled (attempt ${retryAttempt + 1}/${maxRetries}, delay: ${backoffDelay}ms)`);
  }

  // PWA STORAGE CLEANUP METHODS: Fix Safari iOS persistent state issues
  private isPWAMode(): boolean {
    // Detect if running as installed PWA on iOS
    const isStandalone = (navigator as any).standalone || 
                        window.matchMedia('(display-mode: standalone)').matches ||
                        window.matchMedia('(display-mode: fullscreen)').matches;
    
    const isPWAEnvironment = 'serviceWorker' in navigator || 
                            window.location.protocol === 'https:' ||
                            window.location.hostname === 'localhost';
    
    return isStandalone && isPWAEnvironment;
  }
  
  private clearPWAPersistentStorage(): void {
    try {
      console.log("🧹 [PWA-FIX] Clearing PWA persistent storage to fix voice AI...");
      
      // Clear localStorage items that might interfere with voice AI
      const storageKeys = [
        'pwa-sync-queue',
        'voice-session-state', 
        'audio-context-state',
        'websocket-voice-config',
        'media-stream-state',
        'voice-permissions',
        'openai-session-data'
      ];
      
      let clearedCount = 0;
      storageKeys.forEach(key => {
        if (localStorage.getItem(key)) {
          localStorage.removeItem(key);
          clearedCount++;
          console.log(`🧹 [PWA-FIX] Cleared localStorage key: ${key}`);
        }
      });
      
      // Clear sessionStorage as well
      if (sessionStorage.getItem('voice-session-temp')) {
        sessionStorage.removeItem('voice-session-temp');
        clearedCount++;
      }
      
      // Clear any IndexedDB related to voice if it exists
      if ('indexedDB' in window) {
        // Note: Can't directly clear IndexedDB here, but logging for visibility
        console.log("🧹 [PWA-FIX] IndexedDB detected - PWA reinstall may still be needed for complete cleanup");
      }
      
      console.log(`✅ [PWA-FIX] Cleared ${clearedCount} persistent storage items`);
      
      // Force a small delay to ensure storage is cleared
      return;
      
    } catch (error) {
      console.error("❌ [PWA-FIX] Failed to clear PWA persistent storage:", error);
    }
  }

  // SAFARI iOS LIFECYCLE HANDLERS: Proper cleanup on page hide/unload
  private initializeSafariLifecycleHandlers(): void {
    console.log("🍎 [Safari iOS] Initializing page lifecycle handlers...");
    
    // ARCHITECT FIX: Enhanced page visibility handler with proper teardown
    this.pageVisibilityHandler = async (event: Event) => {
      if (document.visibilityState === 'hidden') {
        console.log("🍎 [Safari iOS] Page becoming hidden - performing full teardown...");
        
        // Use centralized teardown
        await this.performSafariTeardown('visibility-hidden');
        
        // Mark session for cleanup
        sessionStorage.setItem('dz.voice.safari-cleanup-needed', 'true');
        sessionStorage.setItem('dz.voice.safari-last-hide', Date.now().toString());
      } else if (document.visibilityState === 'visible') {
        // Check if we need to reinit after background
        const cleanupNeeded = sessionStorage.getItem('dz.voice.safari-cleanup-needed');
        if (cleanupNeeded === 'true') {
          console.log("🍎 [Safari iOS] Page becoming visible - ready for reinit on next user action");
          sessionStorage.removeItem('dz.voice.safari-cleanup-needed');
        }
      }
    };
    
    // ARCHITECT FIX: Enhanced pagehide handler for BFCache compatibility
    this.pageHideHandler = async (event: Event) => {
      console.log("🍎 [Safari iOS] pagehide event fired - performing complete teardown...");
      
      // Use centralized teardown for BFCache
      await this.performSafariTeardown('pagehide');
      
      // Mark for full cleanup on next load
      sessionStorage.setItem('dz.voice.safari-full-cleanup', 'true');
    };
    
    // ARCHITECT FIX: Enhanced beforeunload handler with synchronous teardown
    this.beforeUnloadHandler = (event: BeforeUnloadEvent) => {
      console.log("🍎 [Safari iOS] beforeunload event - final synchronous cleanup...");
      
      // Use synchronous teardown (can't use async in beforeunload)
      this.performSafariTeardownSync('beforeunload');
      
      // Mark session as ended
      sessionStorage.setItem('dz.voice.safari-session-ended', Date.now().toString());
    };
    
    // Register the handlers
    document.addEventListener('visibilitychange', this.pageVisibilityHandler);
    window.addEventListener('pagehide', this.pageHideHandler);
    window.addEventListener('beforeunload', this.beforeUnloadHandler);
    
    // ARCHITECT FIX: Add pageshow handler for BFCache restoration
    window.addEventListener('pageshow', (event: PageTransitionEvent) => {
      if (event.persisted) {
        // Page restored from BFCache
        console.log("🍎 [Safari iOS] Page restored from BFCache - marking for reinit");
        sessionStorage.setItem('dz.voice.safari-bfcache-restore', 'true');
        
        // Clear any stale state
        this.clearSafariIOSCachedState();
      }
    });
    
    console.log("✅ [Safari iOS] Enhanced page lifecycle handlers registered with BFCache support");
  }
  
  // ARCHITECT FIX: Centralized teardown method for Safari iOS
  private async performSafariTeardown(context: string): Promise<void> {
    console.log(`🍎 [Safari iOS] Performing full teardown (${context})...`);
    
    // 1. Close WebSocket
    if (this.ws) {
      try {
        this.ws.close(1000, `Safari iOS ${context}`);
      } catch (err) {
        console.warn(`🍎 [Safari iOS] WS close error:`, err);
      }
      this.ws = null;
    }
    
    // 2. Stop all MediaStream tracks
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => {
        track.stop();
        console.log(`🍎 [Safari iOS] Stopped track: ${track.kind}`);
      });
      this.mediaStream = null;
    }
    
    // 3. Close AudioContext
    if (this.audioContext && this.audioContext.state !== 'closed') {
      try {
        await this.audioContext.close();
        console.log(`🍎 [Safari iOS] AudioContext closed`);
      } catch (err) {
        console.warn(`🍎 [Safari iOS] AudioContext close error:`, err);
      }
      this.audioContext = null;
    }
    
    // 4. Clear timers
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.playbackScheduler) {
      clearTimeout(this.playbackScheduler);
      this.playbackScheduler = null;
    }
    
    // 5. Reset internal flags
    this.sessionReady = false;
    this.isListening = false;
    this.cleanup = true;
    this.setStatus('disconnected');
    
    // Log telemetry
    console.log(`🍎 [Safari iOS] Teardown complete (${context})`, {
      timestamp: new Date().toISOString(),
      context
    });
  }
  
  // ARCHITECT FIX: Synchronous teardown for beforeunload
  private performSafariTeardownSync(context: string): void {
    console.log(`🍎 [Safari iOS] Performing synchronous teardown (${context})...`);
    
    // WebSocket close (synchronous)
    if (this.ws) {
      try {
        this.ws.close(1000, `Safari iOS ${context}`);
      } catch (err) {}
      this.ws = null;
    }
    
    // Stop tracks (synchronous)
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => track.stop());
      this.mediaStream = null;
    }
    
    // Clear timers (synchronous)
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.playbackScheduler) {
      clearTimeout(this.playbackScheduler);
      this.playbackScheduler = null;
    }
    
    // Reset flags
    this.sessionReady = false;
    this.isListening = false;
    this.cleanup = true;
    this.status = 'disconnected';
  }
  
  // SAFARI iOS CACHE DETECTION: Detect and cleanup stale cached state
  private async detectAndCleanupStaleCachedState(): Promise<void> {
    console.log("🍎 [Safari iOS] Detecting stale cached state...");
    
    const now = Date.now();
    const sessionKey = 'safari-voice-session';
    const lastSessionKey = 'safari-voice-last-session';
    const cleanupNeededKey = 'safari-voice-cleanup-needed';
    const fullCleanupKey = 'safari-voice-full-cleanup';
    const lastHideKey = 'safari-voice-last-hide';
    const sessionEndedKey = 'safari-voice-session-ended';
    
    // Check if we need full cleanup from previous session
    if (sessionStorage.getItem(fullCleanupKey) === 'true') {
      console.log("🍎 [Safari iOS] Full cleanup flag detected - clearing all cached state...");
      await this.performFullSafariCleanup();
      sessionStorage.removeItem(fullCleanupKey);
    }
    
    // Check if cleanup is needed from page hide
    if (sessionStorage.getItem(cleanupNeededKey) === 'true') {
      console.log("🍎 [Safari iOS] Cleanup needed from previous page hide...");
      await this.performFullSafariCleanup();
      sessionStorage.removeItem(cleanupNeededKey);
    }
    
    // Check for stale session
    const lastSession = sessionStorage.getItem(lastSessionKey);
    const sessionEnded = sessionStorage.getItem(sessionEndedKey);
    const lastHide = sessionStorage.getItem(lastHideKey);
    
    if (sessionEnded) {
      const endedTime = parseInt(sessionEnded, 10);
      const timeSinceEnd = now - endedTime;
      
      // If session ended more than 5 seconds ago, cleanup
      if (timeSinceEnd > 5000) {
        console.log(`🍎 [Safari iOS] Stale session detected (ended ${timeSinceEnd}ms ago) - cleaning up...`);
        await this.performFullSafariCleanup();
      }
      sessionStorage.removeItem(sessionEndedKey);
    }
    
    if (lastHide) {
      const hideTime = parseInt(lastHide, 10);
      const timeSinceHide = now - hideTime;
      
      // If hidden more than 10 seconds ago, cleanup
      if (timeSinceHide > 10000) {
        console.log(`🍎 [Safari iOS] Page was hidden ${timeSinceHide}ms ago - cleaning up...`);
        await this.performFullSafariCleanup();
      }
      sessionStorage.removeItem(lastHideKey);
    }
    
    // Update current session
    const currentSession = sessionStorage.getItem(sessionKey);
    if (currentSession !== this.sessionId) {
      console.log("🍎 [Safari iOS] New session detected - clearing previous session state...");
      
      // Store last session for reference
      if (currentSession) {
        sessionStorage.setItem(lastSessionKey, currentSession);
      }
      
      // Set new session
      sessionStorage.setItem(sessionKey, this.sessionId);
      
      // Perform cleanup for new session
      await this.performFullSafariCleanup();
    }
    
    console.log("✅ [Safari iOS] Cached state detection and cleanup complete");
  }
  
  // SAFARI iOS CLEANUP: Perform full cleanup of cached resources
  private async performFullSafariCleanup(): Promise<void> {
    console.log("🧹 [Safari iOS] Performing full cleanup of cached resources...");
    
    // Clear any existing AudioContext
    if (this.audioContext) {
      console.log("🧹 [Safari iOS] Closing cached AudioContext...");
      try {
        if (this.audioContext.state !== 'closed') {
          await this.audioContext.close();
        }
      } catch (err) {
        console.warn("🧹 [Safari iOS] AudioContext close warning:", err);
      }
      this.audioContext = null;
    }
    
    // Clear WebSocket if exists
    if (this.ws) {
      console.log("🧹 [Safari iOS] Closing cached WebSocket...");
      if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
        this.ws.close(1000, 'Safari iOS cache cleanup');
      }
      this.ws = null;
    }
    
    // Clear media stream
    if (this.mediaStream) {
      console.log("🧹 [Safari iOS] Stopping cached media stream...");
      this.mediaStream.getTracks().forEach(track => track.stop());
      this.mediaStream = null;
    }
    
    // Clear script processor
    if (this.scriptProcessor) {
      console.log("🧹 [Safari iOS] Disconnecting cached script processor...");
      try {
        this.scriptProcessor.disconnect();
      } catch (err) {
        console.warn("🧹 [Safari iOS] Script processor disconnect warning:", err);
      }
      this.scriptProcessor = null;
    }
    
    // Reset all state variables
    this.sessionReady = false;
    this.isListening = false;
    this.cleanup = false;
    this.audioBuffer = [];
    this.audioChunkQueue = [];
    this.isPlayingAudio = false;
    this.processedAudioHashes.clear();
    this.jitterBuffer = [];
    this.nextScheduledPlayTime = 0;
    this.isInterruptionMode = false;
    
    // Clear any timers
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    
    if (this.playbackScheduler) {
      clearTimeout(this.playbackScheduler);
      this.playbackScheduler = null;
    }
    
    // Clear localStorage voice-related items
    const keysToRemove = [
      'voice-session-state',
      'audio-context-state',
      'websocket-voice-config',
      'media-stream-state',
      'voice-permissions'
    ];
    
    keysToRemove.forEach(key => {
      if (localStorage.getItem(key)) {
        localStorage.removeItem(key);
        console.log(`🧹 [Safari iOS] Removed localStorage key: ${key}`);
      }
    });
    
    console.log("✅ [Safari iOS] Full cleanup complete - ready for fresh connection");
  }
  
  // COMPREHENSIVE PWA RESET: Complete cleanup without requiring reinstall
  async resetVoiceAICompletely(): Promise<void> {
    try {
      console.log("🔄 [PWA-RESET] Starting comprehensive voice AI reset for Safari iOS PWA...");
      
      // Step 1: Complete resource cleanup - stop all media tracks
      if (this.mediaStream) {
        console.log("🎤 [PWA-RESET] Stopping all media tracks...");
        this.mediaStream.getTracks().forEach(track => {
          track.stop();
          console.log(`🎤 [PWA-RESET] Stopped ${track.kind} track`);
        });
        this.mediaStream = null;
      }
      
      // Step 2: Disconnect and clean current session
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        console.log("🔌 [PWA-RESET] Disconnecting current WebSocket connection...");
        await this.disconnect();
      }
      
      // Step 3: Clear timers and intervals first
      if (this.heartbeatInterval) {
        clearInterval(this.heartbeatInterval);
        this.heartbeatInterval = null;
      }
      if (this.playbackScheduler) {
        clearTimeout(this.playbackScheduler);
        this.playbackScheduler = null;
      }
      
      // Step 4: Reset AudioContext completely for Safari iOS
      if (this.audioContext && this.isIOSSafari()) {
        console.log("🔊 [PWA-RESET] Resetting AudioContext for Safari iOS...");
        try {
          // Close the existing context completely on reset
          await this.audioContext.close();
          this.audioContext = null;
          console.log("🔊 [PWA-RESET] AudioContext closed and cleared");
        } catch (err) {
          console.warn("🔊 [PWA-RESET] AudioContext close failed, clearing reference anyway:", err);
          this.audioContext = null;
        }
      }
      
      // Step 5: Clear all audio-related state
      this.audioBuffer = [];
      this.audioChunkQueue = [];
      this.jitterBuffer = [];
      this.processedAudioHashes.clear();
      this.isInterruptionMode = false;
      this.isPlayingAudio = false;
      this.nextScheduledPlayTime = 0;
      
      // Step 6: Reset connection state
      this.sessionReady = false;
      this.isListening = false;
      this.cleanup = false;
      this.lastPongTime = 0;
      this.setStatus("disconnected");
      
      // Step 7: Comprehensive PWA cleanup for Safari iOS
      if (this.isIOSSafari() && this.isPWAMode()) {
        await this.clearComprehensivePWAStorage();
      }
      
      console.log("✅ [PWA-RESET] Complete voice AI reset finished - ready for fresh connection");
      
      // Notify user about successful reset
      this.config?.onError?.(new Error("Voice AI has been completely reset. Please try using voice again - it should work now without needing to reinstall the app."));
      
    } catch (error) {
      console.error("❌ [PWA-RESET] Failed to complete voice AI reset:", error);
      this.config?.onError?.(new Error("Voice AI reset failed. You may need to reinstall the app to fix the issue."));
    }
  }

  // SAFARI iOS LIVE SITE CACHE FIX: Clear stale cached state
  private clearSafariIOSCachedState(): void {
    try {
      console.log("🍎 [SAFARI-LIVE] Clearing Safari iOS cached voice state (namespaced)...");
      
      // Generate a unique session ID to force new session
      const sessionId = `voice-session-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      sessionStorage.setItem('dz.voice.session-id', sessionId);
      
      // ARCHITECT FIX: Only clear namespaced voice-specific keys to avoid collateral damage
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (
          key.startsWith('dz.voice.') || // Namespaced voice keys
          key.startsWith('voice-') ||    // Legacy voice keys
          key === 'openai-voice-cache' || // Specific known cache key
          key === 'audio-context-state'   // Specific audio state key
        )) {
          keysToRemove.push(key);
        }
      }
      
      keysToRemove.forEach(key => {
        localStorage.removeItem(key);
        console.log(`🍎 [SAFARI-LIVE] Cleared localStorage key: ${key}`);
      });
      
      // ARCHITECT FIX: Only clear namespaced voice session storage
      const sessionKeysToKeep = ['dz.voice.session-id'];
      const sessionKeysToRemove: string[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const key = sessionStorage.key(i);
        if (key && !sessionKeysToKeep.includes(key) && (
          key.startsWith('dz.voice.') || // Namespaced voice keys
          key.startsWith('voice-')       // Legacy voice keys
        )) {
          sessionKeysToRemove.push(key);
        }
      }
      
      sessionKeysToRemove.forEach(key => {
        sessionStorage.removeItem(key);
        console.log(`🍎 [SAFARI-LIVE] Cleared sessionStorage key: ${key}`);
      });
      
      // Force clear any existing AudioContext reference
      if ((window as any).__safariAudioContext) {
        try {
          (window as any).__safariAudioContext.close();
        } catch (e) {
          // Ignore errors
        }
        delete (window as any).__safariAudioContext;
      }
      
      console.log(`✅ [SAFARI-LIVE] Safari iOS cache state cleared - session ${sessionId}`);
      
    } catch (error) {
      console.error("❌ [SAFARI-LIVE] Failed to clear Safari iOS cached state:", error);
    }
  }
  
  // COMPREHENSIVE PWA STORAGE CLEANUP: Clear all persistent state that survives cache clear
  private async clearComprehensivePWAStorage(): Promise<void> {
    try {
      console.log("🧹 [PWA-DEEP-CLEAN] Starting comprehensive PWA storage cleanup...");
      let cleanupCount = 0;
      
      // 1. Clear localStorage with actual keys used by the app
      const storageKeys = [
        'pwa-sync-queue',
        'voice-session-state', 
        'audio-context-state',
        'websocket-voice-config',
        'media-stream-state',
        'voice-permissions',
        'openai-session-data',
        'voice-ai-session',
        'audio-permission-granted',
        'webrtc-session-data'
      ];
      
      storageKeys.forEach(key => {
        if (localStorage.getItem(key)) {
          localStorage.removeItem(key);
          cleanupCount++;
          console.log(`🧹 [PWA-DEEP-CLEAN] Cleared localStorage: ${key}`);
        }
      });
      
      // 2. Clear sessionStorage
      if (sessionStorage.getItem('voice-session-temp')) {
        sessionStorage.removeItem('voice-session-temp');
        cleanupCount++;
      }
      
      // 3. Clear Cache Storage (critical for PWA)
      if ('caches' in window) {
        console.log("🗂️ [PWA-DEEP-CLEAN] Clearing Cache Storage...");
        try {
          const cacheNames = await caches.keys();
          for (const cacheName of cacheNames) {
            // Only clear caches that might contain voice-related resources
            if (cacheName.includes('voice') || cacheName.includes('audio') || cacheName.includes('workbox')) {
              await caches.delete(cacheName);
              cleanupCount++;
              console.log(`🗂️ [PWA-DEEP-CLEAN] Deleted cache: ${cacheName}`);
            }
          }
        } catch (err) {
          console.warn("🗂️ [PWA-DEEP-CLEAN] Cache cleanup failed:", err);
        }
      }
      
      // 4. Clear IndexedDB databases related to voice/audio
      if ('indexedDB' in window) {
        console.log("🗄️ [PWA-DEEP-CLEAN] Clearing IndexedDB...");
        try {
          const databases = ['voice-sessions', 'audio-cache', 'workbox-expiration'];
          for (const dbName of databases) {
            await new Promise<void>((resolve, reject) => {
              const deleteReq = indexedDB.deleteDatabase(dbName);
              deleteReq.onsuccess = () => {
                console.log(`🗄️ [PWA-DEEP-CLEAN] Deleted IndexedDB: ${dbName}`);
                cleanupCount++;
                resolve();
              };
              deleteReq.onerror = () => resolve(); // Don't fail if DB doesn't exist
              deleteReq.onblocked = () => resolve(); // Don't fail if blocked
            });
          }
        } catch (err) {
          console.warn("🗄️ [PWA-DEEP-CLEAN] IndexedDB cleanup failed:", err);
        }
      }
      
      // 5. Update Service Worker to clear any cached state
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        console.log("🔧 [PWA-DEEP-CLEAN] Updating Service Worker...");
        try {
          const registration = await navigator.serviceWorker.getRegistration();
          if (registration) {
            await registration.update();
            console.log("🔧 [PWA-DEEP-CLEAN] Service Worker updated");
            cleanupCount++;
          }
        } catch (err) {
          console.warn("🔧 [PWA-DEEP-CLEAN] Service Worker update failed:", err);
        }
      }
      
      console.log(`✅ [PWA-DEEP-CLEAN] Comprehensive cleanup completed: ${cleanupCount} items cleared`);
      
      // 6. Force page reload for iOS PWA to rebind audio permissions
      if (this.isIOSSafari() && this.isPWAMode()) {
        console.log("🔄 [PWA-DEEP-CLEAN] Scheduling page reload for iOS PWA permission rebind...");
        setTimeout(() => {
          console.log("🔄 [PWA-DEEP-CLEAN] Reloading page to complete reset...");
          window.location.reload();
        }, 2000); // Give user time to see the message
      }
      
    } catch (error) {
      console.error("❌ [PWA-DEEP-CLEAN] Comprehensive cleanup failed:", error);
    }
  }
}
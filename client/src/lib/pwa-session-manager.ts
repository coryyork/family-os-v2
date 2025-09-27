// PWA Session Manager for Safari iOS Background/Foreground Auth Management
import { pwaManager } from './pwa';
import { queryClient } from '@/lib/queryClient';

export interface PWASessionState {
  isPWA: boolean;
  isVisible: boolean;
  isBackground: boolean;
  lastForegroundTime: number;
  sessionStale: boolean;
}

export interface PWASessionConfig {
  onAuthRefresh?: (user: any) => void;
  onVoiceReconnect?: () => void;
  onError?: (error: Error) => void;
  sessionStaleThreshold?: number; // milliseconds
  enableDebugLogging?: boolean;
}

export class PWASessionManager {
  private static instance: PWASessionManager;
  private config: PWASessionConfig = {};
  private state: PWASessionState;
  private visibilityTimer: number | null = null;
  private authRefreshPromise: Promise<any> | null = null;
  private isVoiceActive = false;
  private initialized = false;
  private reconnectionInProgress = false;
  
  // Store bound event handlers to properly remove them
  private onVisibilityChange = this.handleVisibilityChange.bind(this);
  private onFocus = this.handleFocus.bind(this);
  private onBlur = this.handleBlur.bind(this);
  private onPageShow = this.handlePageShow.bind(this);
  private onPageHide = this.handlePageHide.bind(this);

  private constructor() {
    this.state = {
      isPWA: pwaManager.isInstalled(),
      isVisible: !document.hidden,
      isBackground: document.hidden,
      lastForegroundTime: Date.now(),
      sessionStale: false
    };
  }

  static getInstance(): PWASessionManager {
    if (!PWASessionManager.instance) {
      PWASessionManager.instance = new PWASessionManager();
    }
    return PWASessionManager.instance;
  }

  init(config: PWASessionConfig = {}): void {
    // Prevent double initialization
    if (this.initialized) {
      console.log('🍎 [PWA Session] Already initialized, updating config only');
      this.config = { ...this.config, ...config };
      return;
    }

    this.config = {
      sessionStaleThreshold: 10000, // 10 seconds for iOS PWA (reduced from 30s)
      enableDebugLogging: true,
      ...config
    };

    if (this.config.enableDebugLogging) {
      console.log('🍎 [PWA Session] Initializing PWA session manager...', {
        isPWA: this.state.isPWA,
        isVisible: this.state.isVisible,
        isBackground: this.state.isBackground,
        userAgent: navigator.userAgent
      });
    }

    // Only enable for PWA mode or iOS (tightened detection)
    const isIOSPWAOrSafari = this.isIOSPWAOrSafari();
    if (!isIOSPWAOrSafari) {
      console.log('🍎 [PWA Session] Not iOS PWA or Safari iOS, skipping session management');
      return;
    }

    this.setupEventListeners();
    this.initialized = true;
  }

  updateConfig(config: Partial<PWASessionConfig>): void {
    this.config = { ...this.config, ...config };
  }

  setVoiceActive(active: boolean): void {
    this.isVoiceActive = active;
    if (this.config.enableDebugLogging) {
      console.log('🍎 [PWA Session] Voice active state changed:', active);
    }
  }

  private setupEventListeners(): void {
    // Listen for visibility changes (background/foreground)
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    
    // Listen for window focus/blur (additional Safari iOS detection)
    window.addEventListener('focus', this.onFocus);
    window.addEventListener('blur', this.onBlur);
    
    // Listen for page show/hide events (Safari iOS specific)
    window.addEventListener('pageshow', this.onPageShow);
    window.addEventListener('pagehide', this.onPageHide);

    if (this.config.enableDebugLogging) {
      console.log('🍎 [PWA Session] Event listeners registered');
    }
  }

  private async handleVisibilityChange(): Promise<void> {
    const wasVisible = this.state.isVisible;
    this.state.isVisible = !document.hidden;
    this.state.isBackground = document.hidden;

    if (this.config.enableDebugLogging) {
      console.log('🍎 [PWA Session] Visibility changed:', {
        wasVisible,
        isVisible: this.state.isVisible,
        isBackground: this.state.isBackground,
        timeSinceLastForeground: Date.now() - this.state.lastForegroundTime
      });
    }

    if (!wasVisible && this.state.isVisible) {
      // App came to foreground
      await this.handleForeground();
    } else if (wasVisible && !this.state.isVisible) {
      // App went to background
      this.handleBackground();
    }
  }

  private async handleFocus(): Promise<void> {
    if (this.config.enableDebugLogging) {
      console.log('🍎 [PWA Session] Window focused');
    }
    if (!this.state.isVisible) {
      this.state.isVisible = true;
      this.state.isBackground = false;
      await this.handleForeground();
    }
  }

  private handleBlur(): void {
    if (this.config.enableDebugLogging) {
      console.log('🍎 [PWA Session] Window blurred');
    }
    if (this.state.isVisible) {
      this.state.isVisible = false;
      this.state.isBackground = true;
      this.handleBackground();
    }
  }

  private async handlePageShow(event: PageTransitionEvent): Promise<void> {
    if (this.config.enableDebugLogging) {
      console.log('🍎 [PWA Session] Page show event:', {
        persisted: event.persisted,
        sessionStale: this.state.sessionStale
      });
    }

    // If page was restored from cache (Safari iOS specific)
    if (event.persisted || this.state.sessionStale) {
      await this.handleForeground();
    }
  }

  private handlePageHide(event: PageTransitionEvent): void {
    if (this.config.enableDebugLogging) {
      console.log('🍎 [PWA Session] Page hide event:', {
        persisted: event.persisted
      });
    }
    this.handleBackground();
  }

  private async handleForeground(): Promise<void> {
    const timeInBackground = Date.now() - this.state.lastForegroundTime;
    this.state.lastForegroundTime = Date.now();
    
    // Check if session might be stale
    const sessionStaleThreshold = this.config.sessionStaleThreshold || 10000;
    this.state.sessionStale = timeInBackground > sessionStaleThreshold;

    if (this.config.enableDebugLogging) {
      console.log('🍎 [PWA Session] App foregrounded:', {
        timeInBackground,
        sessionStale: this.state.sessionStale,
        sessionStaleThreshold,
        isVoiceActive: this.isVoiceActive
      });
    }

    // Always refresh auth on iOS PWA foreground if session might be stale
    if (this.state.sessionStale) {
      console.log('🍎 [PWA Session] Session potentially stale, refreshing authentication...');
      try {
        await this.refreshAuthentication();
      } catch (error) {
        console.error('🍎 [PWA Session] Auth refresh failed:', error);
      }
    }

    // ENHANCED: Voice reconnection with AudioContext preservation support
    if (this.isVoiceActive && this.config.onVoiceReconnect && !this.reconnectionInProgress) {
      console.log('🍎 [PWA Session] Voice was active, initiating enhanced reconnection...');
      this.reconnectionInProgress = true;
      
      // Enhanced delay calculation based on session state and background time
      const baseDelay = this.state.sessionStale ? 1500 : 300;
      const backgroundDelay = Math.min(timeInBackground / 10, 1000); // Add up to 1s based on background time
      const totalDelay = baseDelay + backgroundDelay;
      
      console.log('🍎 [PWA Session] Voice reconnection scheduled:', {
        timeInBackground,
        sessionStale: this.state.sessionStale,
        baseDelay,
        backgroundDelay,
        totalDelay
      });
      
      setTimeout(() => {
        this.attemptVoiceReconnection();
      }, totalDelay);
    }

    // Clear any existing timer
    if (this.visibilityTimer) {
      clearTimeout(this.visibilityTimer);
      this.visibilityTimer = null;
    }
  }

  private handleBackground(): void {
    if (this.config.enableDebugLogging) {
      console.log('🍎 [PWA Session] App backgrounded');
    }

    // Set a timer to mark session as potentially stale after threshold
    const sessionStaleThreshold = this.config.sessionStaleThreshold || 30000;
    this.visibilityTimer = window.setTimeout(() => {
      this.state.sessionStale = true;
      if (this.config.enableDebugLogging) {
        console.log('🍎 [PWA Session] Session marked as stale after background timeout');
      }
    }, sessionStaleThreshold);
  }

  private async refreshAuthentication(): Promise<any> {
    // Prevent multiple concurrent refresh attempts
    if (this.authRefreshPromise) {
      console.log('🍎 [PWA Session] Auth refresh already in progress, waiting...');
      return this.authRefreshPromise;
    }

    try {
      console.log('🍎 [PWA Session] Starting authentication refresh...');
      
      this.authRefreshPromise = fetch('/api/user', { 
        credentials: 'include',
        cache: 'no-cache'
      });

      const response = await this.authRefreshPromise;
      
      if (response.ok) {
        const user = await response.json();
        console.log('🍎 [PWA Session] Authentication refreshed successfully:', {
          id: user?.id,
          companyId: user?.companyId
        });

        // Invalidate React Query cache to refresh user data
        queryClient.invalidateQueries({ queryKey: ['/api/user'] });
        queryClient.invalidateQueries({ queryKey: ['/api/ai/settings'] });

        // Reset session stale flag
        this.state.sessionStale = false;

        // Notify config callbacks
        if (this.config.onAuthRefresh) {
          this.config.onAuthRefresh(user);
        }

        // Note: Voice reconnection is handled in handleForeground() to avoid duplicates

        return user;
      } else {
        throw new Error(`Auth refresh failed: ${response.status}`);
      }
    } catch (error) {
      console.error('🍎 [PWA Session] Authentication refresh failed:', error);
      
      if (this.config.onError) {
        this.config.onError(error as Error);
      }
      
      throw error;
    } finally {
      this.authRefreshPromise = null;
    }
  }

  // ENHANCED iOS PWA or Safari detection - includes Replit mobile app and broader compatibility  
  private isIOSPWAOrSafari(): boolean {
    const userAgent = navigator.userAgent.toLowerCase();
    
    // Enhanced iOS device detection
    const isIOS = /ipad|iphone|ipod/.test(userAgent);
    const isIOSWebView = /os \d+_\d+(_\d+)? like mac os x/.test(userAgent);
    const hasIOSFeatures = 'ontouchstart' in window && /mobile/.test(userAgent);
    
    // Enhanced Safari/WebKit detection including Replit app
    const isSafari = /safari/.test(userAgent) && !/chrome/.test(userAgent) && !/android/.test(userAgent);
    const isWebKit = /webkit/.test(userAgent) && !/chrome/.test(userAgent);
    const isAppleWebKit = /applewebkit/.test(userAgent) && !/chrome/.test(userAgent);
    const isReplitApp = /replit/i.test(userAgent);
    
    const isPWA = this.state.isPWA || (window.navigator as any).standalone === true || 
                  window.matchMedia('(display-mode: standalone)').matches;
    
    const isIOSDevice = isIOS || isIOSWebView || (hasIOSFeatures && isPWA);
    const isSafariOrCompatible = isSafari || isWebKit || isAppleWebKit || isReplitApp;
    
    // iOS devices in PWA mode OR iOS Safari/WebKit browsers (including Replit app)
    return isIOSDevice && (isPWA || isSafariOrCompatible);
  }

  // Public API
  getState(): PWASessionState {
    return { ...this.state };
  }

  isSessionStale(): boolean {
    return this.state.sessionStale;
  }

  isPWAInstalled(): boolean {
    return this.state.isPWA;
  }

  async forceAuthRefresh(): Promise<any> {
    this.state.sessionStale = true;
    return this.refreshAuthentication();
  }

  // ENHANCED: Voice reconnection with retry logic and AudioContext awareness
  private async attemptVoiceReconnection(): Promise<void> {
    if (!this.config.onVoiceReconnect || !this.reconnectionInProgress) {
      console.log('🍎 [PWA Session] Voice reconnection cancelled - no callback or not in progress');
      return;
    }

    try {
      console.log('🍎 [PWA Session] Attempting voice reconnection with AudioContext preservation...');
      
      // Call the voice reconnection callback
      await this.config.onVoiceReconnect();
      
      console.log('✅ [PWA Session] Voice reconnection completed successfully');
      
    } catch (error: any) {
      console.error('❌ [PWA Session] Voice reconnection failed:', {
        errorName: error?.name,
        errorMessage: error?.message,
        isAudioContextError: error?.name?.includes('AudioContext') || error?.message?.includes('audio'),
        canRetry: this.shouldRetryVoiceReconnection(error)
      });
      
      // Handle specific AudioContext errors with retry logic
      if (this.shouldRetryVoiceReconnection(error)) {
        console.log('🍎 [PWA Session] Scheduling voice reconnection retry in 3 seconds...');
        setTimeout(() => {
          if (this.reconnectionInProgress && this.isVoiceActive) {
            this.attemptVoiceReconnection();
          }
        }, 3000);
        return; // Don't reset reconnection flag yet
      }
      
      // For non-retryable errors, notify user if callback available
      if (this.config.onError) {
        this.config.onError(error);
      }
    } finally {
      // Reset reconnection flag after delay (unless we're retrying)
      setTimeout(() => {
        this.reconnectionInProgress = false;
        console.log('🍎 [PWA Session] Voice reconnection process completed');
      }, 2000);
    }
  }
  
  private shouldRetryVoiceReconnection(error: any): boolean {
    if (!error) return false;
    
    // Retry on AudioContext user interaction errors (Safari iOS)
    const isUserInteractionError = error.message?.includes('user interaction') || 
                                   error.message?.includes('tap') ||
                                   error.name === 'InvalidStateError' ||
                                   error.name === 'NotAllowedError';
    
    // Don't retry on certain non-recoverable errors
    const isNonRecoverableError = error.message?.includes('not supported') ||
                                  error.message?.includes('denied permanently');
    
    return isUserInteractionError && !isNonRecoverableError;
  }

  destroy(): void {
    // Remove event listeners using the stored bound references
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('focus', this.onFocus);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('pageshow', this.onPageShow);
    window.removeEventListener('pagehide', this.onPageHide);
    
    if (this.visibilityTimer) {
      clearTimeout(this.visibilityTimer);
      this.visibilityTimer = null;
    }

    this.authRefreshPromise = null;
    this.initialized = false;
    this.isVoiceActive = false;
  }
}

// Export singleton instance
export const pwaSessionManager = PWASessionManager.getInstance();
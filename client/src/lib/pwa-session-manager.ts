// PWA Session Manager for Safari iOS Background/Foreground Auth Management
import { pwaManager } from './pwa';
import { queryClient } from './queryClient';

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
    this.config = {
      sessionStaleThreshold: 30000, // 30 seconds default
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

    // Only enable for PWA mode or Safari iOS
    const isSafariIOS = this.isSafariIOS();
    if (!this.state.isPWA && !isSafariIOS) {
      console.log('🍎 [PWA Session] Not a PWA or Safari iOS, skipping session management');
      return;
    }

    this.setupEventListeners();
  }

  private setupEventListeners(): void {
    // Listen for visibility changes (background/foreground)
    document.addEventListener('visibilitychange', this.handleVisibilityChange.bind(this));
    
    // Listen for window focus/blur (additional Safari iOS detection)
    window.addEventListener('focus', this.handleFocus.bind(this));
    window.addEventListener('blur', this.handleBlur.bind(this));
    
    // Listen for page show/hide events (Safari iOS specific)
    window.addEventListener('pageshow', this.handlePageShow.bind(this));
    window.addEventListener('pagehide', this.handlePageHide.bind(this));

    if (this.config.enableDebugLogging) {
      console.log('🍎 [PWA Session] Event listeners registered');
    }
  }

  private async handleVisibilityChange(): void {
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

  private async handleFocus(): void {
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

  private async handlePageShow(event: PageTransitionEvent): void {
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

  private async handleForeground(): void {
    const timeInBackground = Date.now() - this.state.lastForegroundTime;
    this.state.lastForegroundTime = Date.now();
    
    // Check if session might be stale
    const sessionStaleThreshold = this.config.sessionStaleThreshold || 30000;
    this.state.sessionStale = timeInBackground > sessionStaleThreshold;

    if (this.config.enableDebugLogging) {
      console.log('🍎 [PWA Session] App foregrounded:', {
        timeInBackground,
        sessionStale: this.state.sessionStale,
        sessionStaleThreshold
      });
    }

    // If session might be stale, refresh authentication
    if (this.state.sessionStale && this.isSafariIOS()) {
      console.log('🍎 [PWA Session] Session potentially stale, refreshing authentication...');
      await this.refreshAuthentication();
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

        // If voice service might need reconnection, trigger it
        if (this.config.onVoiceReconnect) {
          console.log('🍎 [PWA Session] Triggering voice service reconnection...');
          this.config.onVoiceReconnect();
        }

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

  // Safari iOS detection
  private isSafariIOS(): boolean {
    const userAgent = navigator.userAgent;
    const isSafari = /^((?!chrome|android).)*safari/i.test(userAgent);
    const isIOS = /iPad|iPhone|iPod/.test(userAgent);
    return isSafari || isIOS;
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

  destroy(): void {
    document.removeEventListener('visibilitychange', this.handleVisibilityChange.bind(this));
    window.removeEventListener('focus', this.handleFocus.bind(this));
    window.removeEventListener('blur', this.handleBlur.bind(this));
    window.removeEventListener('pageshow', this.handlePageShow.bind(this));
    window.removeEventListener('pagehide', this.handlePageHide.bind(this));
    
    if (this.visibilityTimer) {
      clearTimeout(this.visibilityTimer);
      this.visibilityTimer = null;
    }

    this.authRefreshPromise = null;
  }
}

// Export singleton instance
export const pwaSessionManager = PWASessionManager.getInstance();
// PWA Session Manager for Safari iOS Background/Foreground Auth Management
import { pwaManager } from './pwa';
import { queryClient } from '@/lib/queryClient';

export interface PWASessionState {
  isPWA: boolean;
  isVisible: boolean;
  isBackground: boolean;
  lastForegroundTime: number;
  sessionStale: boolean;
  isFreshLaunch: boolean;
  appStartTime: number;
}

export interface PWASessionConfig {
  onAuthRefresh?: (user: any) => void;
  onVoiceReconnect?: () => void;
  onVoiceReset?: () => void;
  onError?: (error: Error) => void;
  sessionStaleThreshold?: number; // milliseconds
  enableDebugLogging?: boolean;
  forceAuthOnFreshLaunch?: boolean;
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
    const now = Date.now();
    const lastSessionTime = this.getLastSessionTime();
    const isFreshLaunch = this.detectFreshLaunch(lastSessionTime, now);
    
    this.state = {
      isPWA: pwaManager.isInstalled(),
      isVisible: !document.hidden,
      isBackground: document.hidden,
      lastForegroundTime: now,
      sessionStale: false,
      isFreshLaunch,
      appStartTime: now
    };
    
    // Store session start time for fresh launch detection
    this.storeSessionTime(now);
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
      forceAuthOnFreshLaunch: true, // Always refresh auth on fresh launches
      ...config
    };

    if (this.config.enableDebugLogging) {
      console.log('🍎 [PWA Session] Initializing PWA session manager...', {
        isPWA: this.state.isPWA,
        isVisible: this.state.isVisible,
        isBackground: this.state.isBackground,
        isFreshLaunch: this.state.isFreshLaunch,
        appStartTime: this.state.appStartTime,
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
    
    // Handle fresh app launches immediately
    if (this.state.isFreshLaunch) {
      console.log('🍎 [PWA Session] Fresh app launch detected, handling startup...');
      // Use setTimeout to allow React to finish initialization
      setTimeout(() => {
        this.handleFreshLaunch();
      }, 1000);
    }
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

    // CRITICAL: Always attempt voice reconnection on iOS PWA if voice was active
    if (this.isVoiceActive && this.config.onVoiceReconnect && !this.reconnectionInProgress) {
      console.log('🍎 [PWA Session] Voice was active, triggering reconnection...');
      this.reconnectionInProgress = true;
      
      // Small delay to ensure auth refresh is complete if it occurred
      setTimeout(() => {
        if (this.config.onVoiceReconnect && this.reconnectionInProgress) {
          this.config.onVoiceReconnect();
        }
        // Reset reconnection flag after attempt
        setTimeout(() => {
          this.reconnectionInProgress = false;
        }, 2000);
      }, this.state.sessionStale ? 1000 : 200);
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

  // iOS PWA or Safari detection - includes non-PWA iOS Safari for broader compatibility  
  private isIOSPWAOrSafari(): boolean {
    const userAgent = navigator.userAgent;
    const isIOS = /iPad|iPhone|iPod/.test(userAgent);
    const isSafari = /^((?!chrome|android).)*safari/i.test(userAgent);
    const isPWA = this.state.isPWA || (window.navigator as any).standalone === true || 
                  window.matchMedia('(display-mode: standalone)').matches;
    
    // Only iOS devices in PWA mode OR iOS Safari browser
    return isIOS && (isPWA || isSafari);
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

  // Fresh launch detection methods
  private getLastSessionTime(): number | null {
    try {
      const stored = sessionStorage.getItem('pwa-session-time');
      return stored ? parseInt(stored, 10) : null;
    } catch {
      return null;
    }
  }

  private storeSessionTime(time: number): void {
    try {
      sessionStorage.setItem('pwa-session-time', time.toString());
    } catch {
      // Ignore storage errors
    }
  }

  private detectFreshLaunch(lastSessionTime: number | null, currentTime: number): boolean {
    if (!lastSessionTime) {
      // No previous session stored, definitely a fresh launch
      return true;
    }
    
    // If more than 30 seconds since last session, consider it a fresh launch
    // This helps distinguish force-close/reopen from quick background/foreground
    const timeSinceLastSession = currentTime - lastSessionTime;
    const freshLaunchThreshold = 30000; // 30 seconds
    
    return timeSinceLastSession > freshLaunchThreshold;
  }

  private async handleFreshLaunch(): Promise<void> {
    if (this.config.enableDebugLogging) {
      console.log('🍎 [PWA Session] Handling fresh app launch...');
    }

    // Always refresh authentication on fresh launches for iOS PWA
    if (this.config.forceAuthOnFreshLaunch) {
      console.log('🍎 [PWA Session] Fresh launch - forcing authentication refresh...');
      try {
        await this.refreshAuthentication();
      } catch (error) {
        console.error('🍎 [PWA Session] Fresh launch auth refresh failed:', error);
      }
    }

    // Clear any stale voice service state
    if (this.config.onVoiceReset) {
      console.log('🍎 [PWA Session] Fresh launch - resetting voice service state...');
      this.config.onVoiceReset();
    }

    // Reset fresh launch flag after handling
    this.state.isFreshLaunch = false;
  }

  // Public API additions
  isFreshLaunch(): boolean {
    return this.state.isFreshLaunch;
  }

  async handleFreshLaunchManually(): Promise<void> {
    await this.handleFreshLaunch();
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
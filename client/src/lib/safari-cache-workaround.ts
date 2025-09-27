// Safari Mobile Cache Workaround
// This module implements aggressive cache-busting specifically for Safari Mobile
// to address the persistent voice AI caching issue on live deployments

interface SafariSessionInfo {
  sessionId: string;
  timestamp: number;
  forceRefresh: boolean;
}

export class SafariCacheWorkaround {
  private static readonly SESSION_KEY = 'safari-voice-session';
  private static readonly SESSION_TTL = 1000; // 1 second TTL for Safari sessions
  
  // Detect if we're on Safari Mobile
  static isSafariMobile(): boolean {
    const ua = navigator.userAgent.toLowerCase();
    const isSafari = /safari/.test(ua) && !/chrome/.test(ua) && !/android/.test(ua);
    const isMobile = /iphone|ipad|ipod/.test(ua) || /mobile/.test(ua);
    return isSafari && isMobile;
  }
  
  // Generate a unique session ID that changes frequently
  static generateSessionId(): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 15);
    const userAgent = btoa(navigator.userAgent).substring(0, 10);
    return `safari-${timestamp}-${random}-${userAgent}`;
  }
  
  // Get or create a session for Safari Mobile
  static getSession(): SafariSessionInfo {
    if (!this.isSafariMobile()) {
      // Return a static session for non-Safari browsers
      return {
        sessionId: 'standard-session',
        timestamp: Date.now(),
        forceRefresh: false
      };
    }
    
    // For Safari Mobile, always generate a new session
    const newSession: SafariSessionInfo = {
      sessionId: this.generateSessionId(),
      timestamp: Date.now(),
      forceRefresh: true
    };
    
    // Try to get existing session from sessionStorage (not localStorage - more volatile)
    try {
      const stored = sessionStorage.getItem(this.SESSION_KEY);
      if (stored) {
        const existing = JSON.parse(stored);
        // Check if session is expired (1 second TTL for aggressive refresh)
        if (Date.now() - existing.timestamp < this.SESSION_TTL) {
          return existing;
        }
      }
    } catch (e) {
      console.log('🍎 [Safari Workaround] Session storage error:', e);
    }
    
    // Store new session
    try {
      sessionStorage.setItem(this.SESSION_KEY, JSON.stringify(newSession));
    } catch (e) {
      console.log('🍎 [Safari Workaround] Failed to store session:', e);
    }
    
    return newSession;
  }
  
  // Clear Safari-specific caches and storage
  static async clearSafariCaches(): Promise<void> {
    if (!this.isSafariMobile()) return;
    
    console.log('🍎 [Safari Workaround] Clearing all Safari caches...');
    
    // Clear session storage
    try {
      sessionStorage.clear();
    } catch (e) {
      console.log('Failed to clear sessionStorage:', e);
    }
    
    // Clear local storage items related to voice/AI
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.includes('voice') || key.includes('ai') || key.includes('token'))) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach(key => localStorage.removeItem(key));
    } catch (e) {
      console.log('Failed to clear voice-related localStorage:', e);
    }
    
    // Force reload all Service Worker caches if available
    if ('caches' in window) {
      try {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map(name => caches.delete(name)));
        console.log('🍎 [Safari Workaround] Cleared all caches');
      } catch (e) {
        console.log('Failed to clear caches:', e);
      }
    }
    
    // Unregister Service Workers for Safari
    if ('serviceWorker' in navigator) {
      try {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map(reg => reg.unregister()));
        console.log('🍎 [Safari Workaround] Unregistered all Service Workers');
      } catch (e) {
        console.log('Failed to unregister Service Workers:', e);
      }
    }
  }
  
  // Generate cache-busting parameters for API calls
  static getCacheBustingParams(): Record<string, string> {
    if (!this.isSafariMobile()) {
      return {};
    }
    
    const session = this.getSession();
    return {
      'safari-session': session.sessionId,
      'safari-ts': Date.now().toString(),
      'safari-rand': Math.random().toString(36).substring(2, 9)
    };
  }
  
  // Modify fetch options for Safari Mobile
  static getSafariFetchOptions(options: RequestInit = {}): RequestInit {
    if (!this.isSafariMobile()) {
      return options;
    }
    
    return {
      ...options,
      cache: 'no-store',
      credentials: 'include',
      headers: {
        ...options.headers,
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0',
        'X-Safari-Session': this.getSession().sessionId
      }
    };
  }
  
  // Force a hard refresh for Safari Mobile after voice errors
  static forceHardRefresh(): void {
    if (!this.isSafariMobile()) return;
    
    console.log('🍎 [Safari Workaround] Forcing hard refresh...');
    
    // Clear everything first
    this.clearSafariCaches().then(() => {
      // Use multiple methods to force refresh
      try {
        // Method 1: location.reload with forceGet
        location.reload();
      } catch (e) {
        // Method 2: Replace current location
        location.replace(location.href + '?refresh=' + Date.now());
      }
    });
  }
  
  // Initialize workaround on page load
  static initialize(): void {
    if (!this.isSafariMobile()) return;
    
    console.log('🍎 [Safari Workaround] Initializing Safari Mobile workarounds...');
    
    // Clear stale sessions on page load
    this.clearSafariCaches();
    
    // Generate new session
    const session = this.getSession();
    console.log('🍎 [Safari Workaround] New session:', session.sessionId);
    
    // Add beforeunload handler to clear caches
    window.addEventListener('beforeunload', () => {
      if (this.isSafariMobile()) {
        sessionStorage.clear();
      }
    });
    
    // Add visibility change handler to refresh session
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.isSafariMobile()) {
        sessionStorage.removeItem(this.SESSION_KEY);
      }
    });
  }
}

// Auto-initialize on module load
if (typeof window !== 'undefined') {
  SafariCacheWorkaround.initialize();
}
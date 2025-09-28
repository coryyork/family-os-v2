// PWA Service Worker Registration and Management

export class PWAManager {
  private static instance: PWAManager;
  private registration: ServiceWorkerRegistration | null = null;

  private constructor() {}

  static getInstance(): PWAManager {
    if (!PWAManager.instance) {
      PWAManager.instance = new PWAManager();
    }
    return PWAManager.instance;
  }

  // Helper to detect ALL Safari browsers (iOS and desktop)
  private isSafariBrowser(): boolean {
    const ua = navigator.userAgent;
    const uaLower = ua.toLowerCase();
    
    // Log the user agent for debugging
    console.log('🔍 [Safari Detection] User Agent:', ua);
    console.log('🔍 [Safari Detection] Vendor:', navigator.vendor);
    console.log('🔍 [Safari Detection] Platform:', navigator.platform);
    
    // STEP 1: EXCLUDE known non-Safari browsers
    // These browsers might have "Safari" in their UA but are NOT Safari
    const isChrome = uaLower.includes('chrome') || uaLower.includes('crios');
    const isFirefox = uaLower.includes('firefox') || uaLower.includes('fxios');
    const isEdge = uaLower.includes('edg') || uaLower.includes('edge');
    const isOpera = uaLower.includes('opr') || uaLower.includes('opera');
    const isSamsungBrowser = uaLower.includes('samsungbrowser');
    const isDuckDuckGo = uaLower.includes('ddg') || uaLower.includes('duckduckgo');
    const isBrave = (navigator as any).brave?.isBrave?.() || false;
    
    // If it's any of these browsers, it's definitely NOT Safari
    if (isChrome || isFirefox || isEdge || isOpera || isSamsungBrowser || isDuckDuckGo || isBrave) {
      console.log('🔍 [Safari Detection] Excluded browser detected:', {
        isChrome, isFirefox, isEdge, isOpera, isSamsungBrowser, isDuckDuckGo, isBrave
      });
      return false;
    }
    
    // STEP 2: Check for positive Safari indicators
    
    // Check if "Safari" is in the UA (after excluding other browsers)
    const hasSafariInUA = uaLower.includes('safari');
    
    // Check for "Version/" which is Safari-specific (Chrome uses "Chrome/", Firefox uses "Firefox/")
    const hasVersionSlash = ua.includes('Version/');
    
    // Check if vendor is Apple
    const isAppleVendor = navigator.vendor && navigator.vendor.indexOf('Apple') > -1;
    
    // Check for iOS devices
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || 
                  /iPhone|iPad|iPod/i.test(navigator.platform || '') ||
                  // Additional iOS detection for newer iPads that report as Mac
                  (navigator.maxTouchPoints > 1 && /MacIntel/i.test(navigator.platform || ''));
    
    // Check for macOS
    const isMacOS = /Macintosh|MacIntel|MacPPC|Mac68K/i.test(ua) || 
                    /Mac/i.test(navigator.platform || '');
    
    // STEP 3: Determine if it's Safari
    // More permissive logic: If it has Safari indicators and is on Apple platform
    const isSafari = hasSafariInUA && (
      // Desktop Safari: has Version/ and Apple vendor
      (hasVersionSlash && isAppleVendor) ||
      // iOS Safari: on iOS device with Safari in UA
      (isIOS && hasSafariInUA) ||
      // macOS Safari: on Mac with Safari and Version/
      (isMacOS && hasSafariInUA && hasVersionSlash) ||
      // Fallback: Apple vendor with Safari in UA (covers edge cases)
      (isAppleVendor && hasSafariInUA)
    );
    
    // Additional check: Safari-specific properties
    const hasSafariSpecificProps = 'safari' in window || 
                                   'SafariRemoteNotification' in window ||
                                   (window.navigator as any).standalone !== undefined;
    
    // Final decision: Use either detection method
    const finalResult = isSafari || (hasSafariSpecificProps && isAppleVendor && !isChrome && !isFirefox);
    
    // Log detection results
    console.log('🔍 [Safari Detection] Results:', {
      excludedBrowser: { isChrome, isFirefox, isEdge, isOpera },
      safariIndicators: { hasSafariInUA, hasVersionSlash },
      platform: { isAppleVendor, isIOS, isMacOS },
      safariSpecific: hasSafariSpecificProps,
      isSafari,
      finalResult
    });
    
    return finalResult;
  }

  async init(): Promise<void> {
    // SAFARI CHECK FIRST: Check Safari before anything else
    console.log('🔍 [PWA] Initializing PWA Manager...');
    const isSafari = this.isSafariBrowser();
    
    if (isSafari) {
      console.log('🍎 [SAFARI-DETECTED] Safari browser confirmed - service worker will be DISABLED');
      console.log('🍎 [SAFARI-DETECTED] This prevents voice AI cache issues on Safari');
      
      // Try to unregister any existing service workers
      try {
        if ('serviceWorker' in navigator) {
          const registrations = await navigator.serviceWorker.getRegistrations();
          if (registrations.length > 0) {
            console.log('🍎 [SAFARI-FIX] Found existing service workers on Safari, unregistering...');
            for (const registration of registrations) {
              const success = await registration.unregister();
              console.log(`🍎 [SAFARI-FIX] Service worker unregistered: ${success}`);
            }
            
            // Clear caches as well
            if ('caches' in window) {
              const cacheNames = await caches.keys();
              for (const name of cacheNames) {
                await caches.delete(name);
                console.log(`🍎 [SAFARI-FIX] Deleted cache: ${name}`);
              }
            }
            
            console.log('✅ [SAFARI-FIX] All service workers and caches cleared for Safari');
            
            // Store a flag to prevent re-registration
            sessionStorage.setItem('safari-sw-unregistered', 'true');
            
            // If we just unregistered, reload once to ensure clean state
            if (!sessionStorage.getItem('safari-reloaded')) {
              sessionStorage.setItem('safari-reloaded', 'true');
              console.log('🔄 [SAFARI-FIX] Reloading page for clean state...');
              window.location.reload();
              return;
            }
          } else {
            console.log('✅ [SAFARI-FIX] No service workers found on Safari - clean state');
          }
        }
      } catch (error) {
        console.error('❌ [SAFARI-FIX] Error unregistering service workers:', error);
      }
      
      console.log('🍎 [SAFARI-FIX] Exiting PWA init - Safari detected, no service worker will be registered');
      return; // Exit early for Safari
    }
    
    // NON-SAFARI BROWSERS: Continue with normal service worker registration
    console.log('✅ [PWA] Not Safari - proceeding with service worker registration');
    
    // Check if we're in a secure context (required for service workers)
    if (!window.isSecureContext && location.hostname !== 'localhost') {
      console.log('⚠️ Not in secure context, service worker registration skipped');
      console.log('📱 PWA features may be limited but app will still function');
      return;
    }

    if (!('serviceWorker' in navigator)) {
      console.log('❌ Service workers not supported in this browser');
      console.log('📱 PWA features may be limited but app will still function');
      return;
    }

    try {
      console.log('🔄 Registering service worker...');
      
      this.registration = await navigator.serviceWorker.register('/sw.js', {
        scope: '/',
        updateViaCache: 'imports'
      });

      console.log('✅ Service worker registered successfully');

      // Handle service worker updates
      this.registration.addEventListener('updatefound', () => {
        const newWorker = this.registration?.installing;
        if (newWorker) {
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              console.log('🔄 New service worker available, refreshing...');
              // Optionally show a notification to the user about the update
              this.showUpdateNotification();
            }
          });
        }
      });

      // Listen for service worker messages
      navigator.serviceWorker.addEventListener('message', (event) => {
        console.log('📱 Message from service worker:', event.data);
        this.handleServiceWorkerMessage(event.data);
      });

      // Check for waiting service worker
      if (this.registration.waiting) {
        this.showUpdateNotification();
      }

    } catch (error) {
      console.error('❌ Service worker registration failed:', error);
    }
  }

  private showUpdateNotification(): void {
    // You can integrate this with your existing toast system
    if (confirm('A new version of the app is available. Refresh to update?')) {
      window.location.reload();
    }
  }

  private handleServiceWorkerMessage(message: any): void {
    switch (message.type) {
      case 'CACHE_UPDATED':
        console.log('📦 Cache updated for:', message.url);
        break;
      case 'OFFLINE':
        console.log('🔌 App is now offline');
        // You can show offline indicator here
        break;
      case 'ONLINE':
        console.log('🌐 App is now online');
        // You can hide offline indicator here
        break;
      default:
        console.log('📱 Unknown service worker message:', message);
    }
  }

  async requestPersistentStorage(): Promise<boolean> {
    if ('storage' in navigator && 'persist' in navigator.storage) {
      try {
        const permission = await navigator.storage.persist();
        console.log(permission ? '✅ Persistent storage granted' : '❌ Persistent storage denied');
        return permission;
      } catch (error) {
        console.error('❌ Error requesting persistent storage:', error);
        return false;
      }
    }
    return false;
  }

  async getStorageEstimate(): Promise<StorageEstimate | null> {
    if ('storage' in navigator && 'estimate' in navigator.storage) {
      try {
        const estimate = await navigator.storage.estimate();
        console.log('📊 Storage estimate:', estimate);
        return estimate;
      } catch (error) {
        console.error('❌ Error getting storage estimate:', error);
        return null;
      }
    }
    return null;
  }

  async registerSync(tag: string): Promise<void> {
    if (this.registration && 'sync' in this.registration) {
      try {
        await (this.registration as any).sync.register(tag);
        console.log(`✅ Background sync registered: ${tag}`);
      } catch (error) {
        console.error(`❌ Failed to register background sync: ${tag}`, error);
      }
    }
  }

  async scheduleBackgroundSync(action: string, data: any): Promise<void> {
    // Store data for background sync
    const syncData = {
      id: Date.now().toString(),
      action,
      data,
      timestamp: Date.now()
    };

    // Store in IndexedDB or localStorage for the service worker to process
    this.storeForSync(syncData);
    
    // Register background sync
    await this.registerSync(`sync-${action}`);
  }

  private storeForSync(data: any): void {
    // Simple localStorage implementation
    // In production, you'd want to use IndexedDB
    const existingData = JSON.parse(localStorage.getItem('pwa-sync-queue') || '[]');
    existingData.push(data);
    localStorage.setItem('pwa-sync-queue', JSON.stringify(existingData));
  }

  async checkConnectivity(): Promise<boolean> {
    if (!navigator.onLine) {
      return false;
    }

    try {
      // Try to fetch a small resource to verify connectivity
      const response = await fetch('/manifest.json', { 
        cache: 'no-cache',
        method: 'HEAD'
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  getInstallPrompt(): BeforeInstallPromptEvent | null {
    // This would be set by the PWA install prompt component
    return (window as any).__pwaInstallPrompt || null;
  }

  async requestNotificationPermission(): Promise<NotificationPermission> {
    if ('Notification' in window) {
      try {
        const permission = await Notification.requestPermission();
        console.log(`📱 Notification permission: ${permission}`);
        return permission;
      } catch (error) {
        console.error('❌ Error requesting notification permission:', error);
        return 'denied';
      }
    }
    return 'denied';
  }

  async showNotification(title: string, options: NotificationOptions = {}): Promise<void> {
    if (this.registration && 'showNotification' in this.registration) {
      try {
        await this.registration.showNotification(title, {
          icon: '/icons/icon-192x192.png',
          badge: '/icons/icon-72x72.png',
          ...options
        });
      } catch (error) {
        console.error('❌ Error showing notification:', error);
      }
    }
  }

  isInstalled(): boolean {
    // Check if running in standalone mode (PWA installed)
    if (window.matchMedia('(display-mode: standalone)').matches) {
      return true;
    }
    
    // Check iOS standalone mode
    if ((window.navigator as any).standalone === true) {
      return true;
    }
    
    // Check for window.navigator.getInstalledRelatedApps (if available)
    if ('getInstalledRelatedApps' in navigator) {
      return false; // Will be determined async, but assume not installed for now
    }
    
    return false;
  }

  getInstallationState(): 'installed' | 'installable' | 'not-installable' {
    if (this.isInstalled()) {
      return 'installed';
    }
    
    if (this.getInstallPrompt()) {
      return 'installable';
    }
    
    // Check if we meet PWA criteria even without install prompt
    if (this.registration && window.isSecureContext) {
      return 'installable';
    }
    
    return 'not-installable';
  }

  async checkPWAInstallability(): Promise<{installable: boolean, reasons: string[]}> {
    const reasons: string[] = [];
    let installable = true;

    // Check secure context
    if (!window.isSecureContext && location.hostname !== 'localhost') {
      installable = false;
      reasons.push('Not served over HTTPS');
    }

    // Check service worker
    if (!this.registration) {
      installable = false;
      reasons.push('Service worker not registered');
    }

    // Check manifest
    try {
      const response = await fetch('/manifest.json');
      if (!response.ok) {
        installable = false;
        reasons.push('Manifest not found');
      } else {
        const manifest = await response.json();
        if (!manifest.name) {
          reasons.push('Manifest missing name');
        }
        if (!manifest.icons || manifest.icons.length === 0) {
          reasons.push('Manifest missing icons');
        }
        if (manifest.display !== 'standalone' && manifest.display !== 'fullscreen') {
          reasons.push('Manifest display mode not standalone');
        }
      }
    } catch (error) {
      installable = false;
      reasons.push('Failed to fetch manifest');
    }

    return { installable, reasons };
  }
}

// Export singleton instance
export const pwaManager = PWAManager.getInstance();

// Global PWA utilities
export const PWAUtils = {
  async isAppInstallable(): Promise<boolean> {
    const result = await pwaManager.checkPWAInstallability();
    return result.installable;
  },

  async getInstallabilityReasons(): Promise<string[]> {
    const result = await pwaManager.checkPWAInstallability();
    return result.reasons;
  },

  isRunningStandalone(): boolean {
    return pwaManager.isInstalled();
  },

  async requestInstallation(): Promise<boolean> {
    const installPrompt = pwaManager.getInstallPrompt();
    if (installPrompt) {
      try {
        await installPrompt.prompt();
        const result = await installPrompt.userChoice;
        return result.outcome === 'accepted';
      } catch (error) {
        console.error('Failed to prompt for installation:', error);
        return false;
      }
    }
    return false;
  }
};

// Types for better TypeScript support
export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}
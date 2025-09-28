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
    // TEMPORARY FIX: Disable service worker for ALL browsers to fix voice AI issues
    console.log('⚠️ [PWA] Service Worker DISABLED - Temporary fix for voice AI reliability');
    console.log('🔧 [PWA] Cleaning up any existing service workers...');
    
    // Aggressively unregister ALL existing service workers on every load
    try {
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        if (registrations.length > 0) {
          console.log(`🧹 [PWA] Found ${registrations.length} service workers to clean up...`);
          
          for (const registration of registrations) {
            try {
              const success = await registration.unregister();
              console.log(`🗑️ [PWA] Service worker unregistered: ${success} - Scope: ${registration.scope}`);
            } catch (err) {
              console.error('❌ [PWA] Failed to unregister worker:', err);
            }
          }
          
          // Also clear all caches to ensure clean state
          if ('caches' in window) {
            const cacheNames = await caches.keys();
            console.log(`🧹 [PWA] Found ${cacheNames.length} caches to clear...`);
            
            for (const name of cacheNames) {
              try {
                await caches.delete(name);
                console.log(`🗑️ [PWA] Deleted cache: ${name}`);
              } catch (err) {
                console.error('❌ [PWA] Failed to delete cache:', err);
              }
            }
          }
          
          console.log('✅ [PWA] All service workers and caches cleared');
          
          // Mark that we've done cleanup this session
          sessionStorage.setItem('sw-cleanup-done', 'true');
          
          // Force reload once if we just cleaned up and haven't reloaded yet
          if (!sessionStorage.getItem('sw-cleanup-reloaded')) {
            sessionStorage.setItem('sw-cleanup-reloaded', 'true');
            console.log('🔄 [PWA] Reloading page for completely clean state...');
            window.location.reload();
            return;
          }
        } else {
          console.log('✅ [PWA] No service workers found - clean state');
        }
      } else {
        console.log('ℹ️ [PWA] Service workers not supported in this browser');
      }
    } catch (error) {
      console.error('❌ [PWA] Error during service worker cleanup:', error);
    }
    
    // DO NOT REGISTER ANY NEW SERVICE WORKERS
    console.log('🚫 [PWA] Service worker registration SKIPPED - Voice AI will work reliably');
    console.log('📢 [PWA] Note: Offline functionality temporarily disabled to ensure voice AI reliability');
    
    // Exit early - no service worker registration
    return;
    
    // REMOVED: All service worker registration code below this line
    // This code is now unreachable and left commented for reference
    /* Service worker registration disabled to fix voice AI issues */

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
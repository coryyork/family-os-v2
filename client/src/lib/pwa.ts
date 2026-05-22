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

  async init(): Promise<void> {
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

    // Recovery for users stuck on the old (v1) service worker that broke
    // HTML navigations like /issues with ERR_FAILED. We unregister any
    // existing SW registration once per build, then reload so the browser
    // re-registers the fixed SW from scratch.
    try {
      const RECOVERY_KEY = 'pwa-sw-recovery-v2';
      if (!sessionStorage.getItem(RECOVERY_KEY) && navigator.serviceWorker.controller) {
        const existing = await navigator.serviceWorker.getRegistrations();
        const hasOld = existing.length > 0;
        sessionStorage.setItem(RECOVERY_KEY, '1');
        if (hasOld) {
          await Promise.all(existing.map(r => r.unregister().catch(() => false)));
          // Drop any caches the previous SW populated so stale HTML/JS can't
          // resurface from cacheFirst on next paint.
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map(k => caches.delete(k).catch(() => false)));
          }
          // One-shot reload to pick up the new SW with a clean slate
          location.reload();
          return;
        }
      }
    } catch (err) {
      console.warn('SW recovery skipped:', err);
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
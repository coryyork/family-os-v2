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

    try {
      console.log('🔄 Registering service worker...');
      
      // Generate stable build ID that only changes on actual deployment
      const isDev = import.meta.env.DEV;
      
      // In development, use a more stable identifier to avoid constant churn
      // In production, this should be set by the build process
      const buildId = isDev ? 'dev-stable' : (import.meta.env.VITE_BUILD_ID || 'prod-stable');
      
      // Register service worker with build ID and mode parameters
      this.registration = await navigator.serviceWorker.register(
        `/sw.js?v=${buildId}&mode=${isDev ? 'dev' : 'prod'}`, 
        {
          scope: '/',
          updateViaCache: 'none'  // Always check for SW updates
        }
      );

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
    // Create a custom modal that won't get stuck like native confirm()
    this.createUpdateModal();
  }

  private createUpdateModal(): void {
    // Remove any existing update modal
    const existingModal = document.getElementById('pwa-update-modal');
    if (existingModal) {
      existingModal.remove();
    }

    // Create modal elements
    const modal = document.createElement('div');
    modal.id = 'pwa-update-modal';
    modal.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 10000;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    `;

    const dialog = document.createElement('div');
    dialog.style.cssText = `
      background: white;
      border-radius: 8px;
      padding: 20px;
      margin: 20px;
      max-width: 400px;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
    `;

    const message = document.createElement('p');
    message.textContent = 'A new version of the app is available. Refresh to update?';
    message.style.cssText = `
      margin: 0 0 20px 0;
      font-size: 16px;
      line-height: 1.5;
      color: #333;
    `;

    const buttonContainer = document.createElement('div');
    buttonContainer.style.cssText = `
      display: flex;
      gap: 10px;
      justify-content: flex-end;
    `;

    const cancelButton = document.createElement('button');
    cancelButton.textContent = 'Cancel';
    cancelButton.style.cssText = `
      padding: 8px 16px;
      border: 1px solid #ccc;
      background: white;
      border-radius: 4px;
      cursor: pointer;
      font-size: 14px;
      min-width: 80px;
      touch-action: manipulation;
    `;

    const okButton = document.createElement('button');
    okButton.textContent = 'OK';
    okButton.style.cssText = `
      padding: 8px 16px;
      border: none;
      background: #007AFF;
      color: white;
      border-radius: 4px;
      cursor: pointer;
      font-size: 14px;
      min-width: 80px;
      touch-action: manipulation;
    `;

    // Event handlers
    const closeModal = () => {
      modal.remove();
    };

    const updateApp = () => {
      closeModal();
      window.location.reload();
    };

    cancelButton.addEventListener('click', closeModal);
    okButton.addEventListener('click', updateApp);
    
    // Allow escape key and backdrop click
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        closeModal();
      }
    });
    
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal();
      }
    });

    // Build the modal
    buttonContainer.appendChild(cancelButton);
    buttonContainer.appendChild(okButton);
    dialog.appendChild(message);
    dialog.appendChild(buttonContainer);
    modal.appendChild(dialog);

    // Add to DOM
    document.body.appendChild(modal);

    // Focus the OK button for accessibility
    setTimeout(() => okButton.focus(), 100);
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
      case 'FORCE_RELOAD':
        console.log('🔄 Service worker requesting force reload to get fresh content...');
        // Force reload to get latest code without cache
        window.location.reload();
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
import { useState, useEffect, useCallback } from "react";

export interface PWAInstallState {
  // Platform detection
  platform: 'ios' | 'android' | 'desktop' | 'other';
  isInAppBrowser: boolean;
  isStandalone: boolean;
  isMobile: boolean;
  
  // Installation state
  canInstall: boolean;
  isInstalling: boolean;
  hasBeenDismissed: boolean;
  hasBeenInstalled: boolean;
  showPrompt: boolean;
  
  // Actions
  install: () => Promise<void>;
  dismiss: () => void;
  snooze: (hours?: number) => void;
  showInstallInstructions: () => void;
  showShareInstructions: () => void;
  openInSystemBrowser: () => void;
}

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

const STORAGE_KEYS = {
  DISMISSED: 'pwa-prompt-dismissed',
  INSTALLED: 'pwa-installed', 
  SNOOZED_UNTIL: 'pwa-snoozed-until',
  USER_ENGAGED: 'pwa-user-engaged'
} as const;

export function usePWAInstall(): PWAInstallState {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalling, setIsInstalling] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [hasUserEngaged, setHasUserEngaged] = useState(false);

  // Platform detection
  const platform = detectPlatform();
  const isInAppBrowser = detectInAppBrowser();
  const isStandalone = detectStandaloneMode();
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

  // Storage state
  const hasBeenDismissed = localStorage.getItem(STORAGE_KEYS.DISMISSED) === 'true';
  const hasBeenInstalled = localStorage.getItem(STORAGE_KEYS.INSTALLED) === 'true';
  const snoozedUntil = localStorage.getItem(STORAGE_KEYS.SNOOZED_UNTIL);
  const isCurrentlySnoozed = snoozedUntil ? Date.now() < parseInt(snoozedUntil) : false;

  // Can install conditions
  const canInstall = (
    !isStandalone && 
    !hasBeenInstalled && 
    (deferredPrompt !== null || platform === 'ios') &&
    isMobile
  );

  // Track user engagement
  useEffect(() => {
    const trackEngagement = () => {
      setHasUserEngaged(true);
      localStorage.setItem(STORAGE_KEYS.USER_ENGAGED, 'true');
    };

    const events = ['click', 'scroll', 'keypress', 'touchstart'];
    events.forEach(event => {
      document.addEventListener(event, trackEngagement, { once: true, passive: true });
    });

    // Check if user has engaged before
    if (localStorage.getItem(STORAGE_KEYS.USER_ENGAGED) === 'true') {
      setHasUserEngaged(true);
    }

    return () => {
      events.forEach(event => {
        document.removeEventListener(event, trackEngagement);
      });
    };
  }, []);

  // Handle beforeinstallprompt event
  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      console.log('🎯 PWA: beforeinstallprompt event captured');
    };

    const handleAppInstalled = () => {
      console.log('✅ PWA: App was installed');
      localStorage.setItem(STORAGE_KEYS.INSTALLED, 'true');
      setDeferredPrompt(null);
      setShowPrompt(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  // Show prompt logic
  useEffect(() => {
    if (!canInstall || hasBeenDismissed || isCurrentlySnoozed || !hasUserEngaged) {
      return;
    }

    // Delay showing the prompt for better UX
    const timer = setTimeout(() => {
      setShowPrompt(true);
    }, 2000);

    return () => clearTimeout(timer);
  }, [canInstall, hasBeenDismissed, isCurrentlySnoozed, hasUserEngaged]);

  // Install function
  const install = useCallback(async (): Promise<void> => {
    if (isInstalling) return;
    
    setIsInstalling(true);
    
    try {
      if (deferredPrompt && platform === 'android') {
        // Use native install prompt for Android Chrome
        console.log('🚀 PWA: Showing native install prompt');
        await deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        
        console.log(`PWA: User choice - ${outcome}`);
        
        if (outcome === 'accepted') {
          localStorage.setItem(STORAGE_KEYS.INSTALLED, 'true');
          setShowPrompt(false);
        }
        
        setDeferredPrompt(null);
      } else if (platform === 'ios') {
        // For iOS, show share-based installation or instructions
        await handleiOSInstall();
      } else {
        // Fallback: show instructions
        showInstallInstructions();
      }
    } catch (error) {
      console.error('PWA: Installation error:', error);
      showInstallInstructions();
    } finally {
      setIsInstalling(false);
    }
  }, [deferredPrompt, platform, isInstalling]);

  // Handle iOS installation
  const handleiOSInstall = async (): Promise<void> => {
    // For iOS, we cannot reliably detect installation via Web Share API
    // Just show instructions to guide the user through manual installation
    showInstallInstructions();
  };

  // Snooze for specified hours (default 24 hours)
  const snooze = useCallback((hours: number = 24): void => {
    const snoozeUntil = Date.now() + (hours * 60 * 60 * 1000);
    localStorage.setItem(STORAGE_KEYS.SNOOZED_UNTIL, snoozeUntil.toString());
    setShowPrompt(false);
  }, []);

  // Handle in-app browser redirect to system browser
  const openInSystemBrowser = useCallback((): void => {
    const currentUrl = window.location.href;
    
    // Try to open in system browser
    const newWindow = window.open(currentUrl, '_blank');
    
    if (!newWindow || newWindow.closed) {
      // Fallback: Redirect to install page with better instructions
      window.location.href = '/install';
      return;
    }
    
    // Snooze for 1 hour after attempting to open system browser
    snooze(1);
  }, [snooze]);

  // Dismiss permanently
  const dismiss = useCallback((): void => {
    localStorage.setItem(STORAGE_KEYS.DISMISSED, 'true');
    setShowPrompt(false);
    setDeferredPrompt(null);
  }, []);

  // Show platform-specific instructions
  const showInstallInstructions = useCallback((): void => {
    // Redirect to dedicated install page for better UX
    window.location.href = '/install';
  }, []);

  // Show iOS share instructions with a simple alert
  const showShareInstructions = useCallback((): void => {
    if (platform === 'ios') {
      alert("To add to home screen:\n1. Tap the Share button (□↗) at the bottom\n2. Scroll down and tap 'Add to Home Screen'\n3. Tap 'Add'");
    } else {
      // For other platforms, trigger normal install
      install();
    }
    // Mark as shown so user knows action was taken
    localStorage.setItem(STORAGE_KEYS.INSTALLED, 'true');
    setShowPrompt(false);
  }, [platform, install]);

  return {
    platform,
    isInAppBrowser,
    isStandalone,
    isMobile,
    canInstall,
    isInstalling,
    hasBeenDismissed,
    hasBeenInstalled,
    showPrompt,
    install,
    dismiss,
    snooze,
    showInstallInstructions,
    showShareInstructions,
    openInSystemBrowser
  };
}

// Platform detection utilities
function detectPlatform(): 'ios' | 'android' | 'desktop' | 'other' {
  const userAgent = navigator.userAgent.toLowerCase();
  
  if (/ipad|iphone|ipod/.test(userAgent)) {
    return 'ios';
  } else if (/android/.test(userAgent)) {
    return 'android';
  } else if (/windows|mac|linux/.test(userAgent) && !/mobile/.test(userAgent)) {
    return 'desktop';
  }
  
  return 'other';
}

function detectInAppBrowser(): boolean {
  const userAgent = navigator.userAgent.toLowerCase();
  
  // Common in-app browser patterns
  const inAppPatterns = [
    /fban|fbav/i, // Facebook
    /twitter/i, // Twitter
    /line/i, // Line
    /instagram/i, // Instagram
    /linkedin/i, // LinkedIn
    /messenger/i, // Facebook Messenger
    /wechat/i, // WeChat
    /micromessenger/i, // WeChat
    /qq/i // QQ
  ];
  
  return inAppPatterns.some(pattern => pattern.test(userAgent));
}

function detectStandaloneMode(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true ||
    document.referrer.includes('android-app://') ||
    window.location.search.includes('utm_source=homescreen')
  );
}

function getInstallInstructions(platform: string, isInAppBrowser: boolean): string {
  if (isInAppBrowser) {
    return platform === 'ios' 
      ? "To install this app:\n1. Tap the 'Open in Safari' option\n2. In Safari, tap the Share button (□↗)\n3. Scroll down and tap 'Add to Home Screen'\n4. Tap 'Add' to confirm"
      : "To install this app:\n1. Open this page in your main browser (Chrome, Firefox, etc.)\n2. Look for 'Add to Home Screen' or 'Install App' option\n3. Follow the prompts to install";
  }

  switch (platform) {
    case 'ios':
      return "To add this app to your home screen:\n1. Tap the Share button (□↗) at the bottom of the screen\n2. Scroll down and tap 'Add to Home Screen'\n3. Customize the name if desired\n4. Tap 'Add' to confirm";
    
    case 'android':
      return "To add this app to your home screen:\n1. Tap the menu button (⋮) in your browser\n2. Look for 'Add to Home Screen' or 'Install App'\n3. Tap 'Add' to confirm\n4. The app will appear on your home screen";
    
    default:
      return "To install this app:\n1. Look for an 'Install' or 'Add to Home Screen' option in your browser\n2. Follow the prompts to install\n3. The app will be available like a native app";
  }
}
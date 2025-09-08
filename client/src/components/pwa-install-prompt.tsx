import { useState, useEffect } from "react";
import { X, Smartphone, Plus, Share } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface PWAInstallPromptProps {
  onClose?: () => void;
}

export function PWAInstallPrompt({ onClose }: PWAInstallPromptProps) {
  const [showPrompt, setShowPrompt] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  useEffect(() => {
    // Check if user has already dismissed the prompt
    const dismissed = localStorage.getItem("pwa-prompt-dismissed");
    const installed = localStorage.getItem("pwa-installed");
    
    if (dismissed === "true" || installed === "true") {
      return;
    }

    // Check if it's a mobile device
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone;

    // Show prompt if mobile and not already in standalone mode
    if (isMobile && !isStandalone) {
      // Delay showing the prompt for better UX
      const timer = setTimeout(() => {
        setShowPrompt(true);
      }, 3000);

      return () => clearTimeout(timer);
    }

    // Listen for beforeinstallprompt event (for Android Chrome)
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setShowPrompt(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstall = async () => {
    if (deferredPrompt) {
      // Use the deferred prompt for Android Chrome
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      
      if (outcome === 'accepted') {
        localStorage.setItem("pwa-installed", "true");
      }
      
      setDeferredPrompt(null);
      handleClose();
    } else {
      // Check if Web Share API is available (primarily for iOS)
      const canShare = 'share' in navigator;
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
      
      if (canShare && (isIOS || window.matchMedia('(max-width: 768px)').matches)) {
        try {
          // Use Web Share API to open native share menu
          await navigator.share({
            title: 'DayZero.TEAM - Team Management Platform',
            text: 'Add DayZero.TEAM to your home screen for quick access to your team management platform.',
            url: window.location.href
          });
          
          // Don't close immediately - let user complete the action
          // Most users will add to home screen from the share menu
          setTimeout(() => {
            localStorage.setItem("pwa-installed", "true");
            handleClose();
          }, 2000);
          
        } catch (error) {
          // If share was cancelled or failed, fall back to instructions
          if (isIOS && isSafari) {
            alert("To add this app to your home screen:\n1. Tap the Share button (⎋)\n2. Scroll down and tap 'Add to Home Screen'\n3. Tap 'Add' to confirm");
          } else {
            alert("To add this app to your home screen:\n1. Open browser menu (⋮)\n2. Select 'Add to Home Screen' or 'Install App'\n3. Tap 'Add' to confirm");
          }
          handleClose();
        }
      } else {
        // Fallback to instructions for browsers without Web Share API
        if (isIOS && isSafari) {
          alert("To add this app to your home screen:\n1. Tap the Share button (⎋)\n2. Scroll down and tap 'Add to Home Screen'\n3. Tap 'Add' to confirm");
        } else {
          alert("To add this app to your home screen:\n1. Open browser menu (⋮)\n2. Select 'Add to Home Screen' or 'Install App'\n3. Tap 'Add' to confirm");
        }
        handleClose();
      }
    }
  };

  const handleClose = () => {
    setShowPrompt(false);
    localStorage.setItem("pwa-prompt-dismissed", "true");
    onClose?.();
  };

  if (!showPrompt) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 md:left-auto md:right-4 md:max-w-sm">
      <Card className="bg-gradient-to-br from-blue-900/95 to-cyan-900/95 backdrop-blur-sm border-blue-500/30 shadow-2xl shadow-blue-500/20">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <div className="relative flex-shrink-0">
              <div className="p-2 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-lg">
                <Smartphone className="h-5 w-5 text-white" />
              </div>
              <div className="absolute -top-1 -right-1 bg-green-500 rounded-full p-0.5">
                <Plus className="h-3 w-3 text-white" />
              </div>
            </div>
            
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-white text-sm mb-1">
                Add DayZero.TEAM to Home Screen
              </h3>
              <p className="text-xs text-blue-100/80 mb-3 leading-relaxed">
                Get instant access and a native app experience. One tap to add our productivity platform to your home screen.
              </p>
              
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={handleInstall}
                  className="bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600 text-white text-xs h-7 px-3 flex items-center gap-1"
                  data-testid="button-install-pwa"
                >
                  <Share className="h-3 w-3" />
                  Add to Home Screen
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleClose}
                  className="text-blue-100/70 hover:text-white hover:bg-white/10 text-xs h-7 px-2"
                  data-testid="button-dismiss-pwa"
                >
                  Not Now
                </Button>
              </div>
            </div>
            
            <Button
              size="sm"
              variant="ghost"
              onClick={handleClose}
              className="flex-shrink-0 text-blue-100/70 hover:text-white hover:bg-white/10 h-6 w-6 p-0"
              data-testid="button-close-pwa"
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
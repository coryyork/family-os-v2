import { X, Smartphone, Plus, Share, Download, ExternalLink, AlertCircle, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { usePWAInstall } from "@/hooks/use-pwa-install";

interface PWAInstallPromptProps {
  onClose?: () => void;
}

export function PWAInstallPrompt({ onClose }: PWAInstallPromptProps) {
  const pwa = usePWAInstall();

  const handleInstall = async () => {
    // Handle in-app browser differently
    if (pwa.isInAppBrowser) {
      pwa.openInSystemBrowser();
      onClose?.();
    } else {
      await pwa.install();
      onClose?.();
    }
  };

  const handleSnooze = () => {
    pwa.snooze(24); // Snooze for 24 hours
    onClose?.();
  };

  const handleDismiss = () => {
    pwa.dismiss();
    onClose?.();
  };

  // Don't show if can't install or shouldn't show prompt
  if (!pwa.showPrompt || !pwa.canInstall) return null;

  // Platform-specific content
  const getPlatformContent = () => {
    if (pwa.isInAppBrowser) {
      return {
        title: "Open in Browser First",
        description: pwa.platform === 'ios' 
          ? "Tap 'Open in Safari' to install this app to your home screen."
          : "Open this page in your main browser to install the app.",
        icon: <ExternalLink className="h-5 w-5 text-white" />,
        buttonText: pwa.platform === 'ios' ? "Open in Safari" : "Open in Browser",
        showWarning: true
      };
    }

    switch (pwa.platform) {
      case 'android':
        return {
          title: "Install DayZero.TEAM",
          description: "Get instant access with our native app experience. Install directly to your home screen.",
          icon: <Download className="h-5 w-5 text-white" />,
          buttonText: "Install App",
          showWarning: false
        };
      
      case 'ios':
        return {
          title: "Add to Home Screen",
          description: "Tap the share button below and select 'Add to Home Screen' for quick access.",
          icon: <Share className="h-5 w-5 text-white" />,
          buttonText: "Add to Home Screen",
          showWarning: false
        };
      
      default:
        return {
          title: "Install DayZero.TEAM",
          description: "Add this app to your device for quick access and native app experience.",
          icon: <Plus className="h-5 w-5 text-white" />,
          buttonText: "Install App",
          showWarning: false
        };
    }
  };

  const content = getPlatformContent();

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 md:left-auto md:right-4 md:max-w-sm">
      <Card className="bg-gradient-to-br from-blue-900/95 to-cyan-900/95 backdrop-blur-sm border-blue-500/30 shadow-2xl shadow-blue-500/20">
        <CardContent className="p-4">
          {/* Warning badge for in-app browsers */}
          {content.showWarning && (
            <div className="mb-3 flex items-center gap-2">
              <Badge variant="outline" className="bg-yellow-500/20 border-yellow-500/50 text-yellow-200 text-xs">
                <AlertCircle className="h-3 w-3 mr-1" />
                In-App Browser Detected
              </Badge>
            </div>
          )}

          <div className="flex items-start gap-3">
            <div className="relative flex-shrink-0">
              <div className="p-2 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-lg">
                {content.icon}
              </div>
              {pwa.platform === 'android' && !pwa.isInAppBrowser && (
                <div className="absolute -top-1 -right-1 bg-green-500 rounded-full p-0.5">
                  <Plus className="h-3 w-3 text-white" />
                </div>
              )}
            </div>
            
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <h3 className="font-semibold text-white text-sm">
                  {content.title}
                </h3>
                <Badge 
                  variant="outline" 
                  className="bg-blue-500/20 border-blue-400/50 text-blue-200 text-xs uppercase tracking-wide"
                >
                  {pwa.platform === 'ios' ? 'iOS' : pwa.platform === 'android' ? 'Android' : 'Web'}
                </Badge>
              </div>
              
              <p className="text-xs text-blue-100/80 mb-3 leading-relaxed">
                {content.description}
              </p>
              
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={handleInstall}
                  disabled={pwa.isInstalling}
                  className="bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600 disabled:from-green-400 disabled:to-emerald-400 text-white text-xs h-7 px-3 flex items-center gap-1"
                  data-testid="button-install-pwa"
                >
                  {pwa.isInstalling ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    content.icon
                  )}
                  {pwa.isInstalling ? 'Installing...' : content.buttonText}
                </Button>
                
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleSnooze}
                  className="text-blue-100/70 hover:text-white hover:bg-white/10 text-xs h-7 px-2"
                  data-testid="button-snooze-pwa"
                >
                  Later
                </Button>
                
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleDismiss}
                  className="text-blue-100/50 hover:text-white hover:bg-white/10 text-xs h-7 px-2"
                  data-testid="button-dismiss-pwa"
                >
                  Never
                </Button>
              </div>
            </div>
            
            <Button
              size="sm"
              variant="ghost"
              onClick={handleDismiss}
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
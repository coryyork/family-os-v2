import { Share, Home, Clock, X } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { usePWAInstall } from "@/hooks/use-pwa-install";

interface PWAInstallPromptProps {
  onClose?: () => void;
}

export function PWAInstallPrompt({ onClose }: PWAInstallPromptProps) {
  const pwa = usePWAInstall();

  const handleInstall = async () => {
    // iOS: Tell users to use share button
    // Android/Desktop: Use browser's install prompt
    if (pwa.platform === 'ios') {
      // Show iOS-specific instructions
      pwa.showShareInstructions();
    } else {
      await pwa.install();
    }
    onClose?.();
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

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 md:left-auto md:right-4 md:max-w-xs">
      <Card className="bg-white dark:bg-gray-900 shadow-lg border border-gray-200 dark:border-gray-700">
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Home className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              <h3 className="font-semibold text-sm">Add to Home Screen</h3>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={handleDismiss}
              className="h-6 w-6 p-0"
              data-testid="button-close-pwa"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          
          <p className="text-xs text-gray-600 dark:text-gray-400 mb-4">
            Quick access to Family OS from your home screen
          </p>
          
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={handleInstall}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
              data-testid="button-install-pwa"
            >
              <Share className="h-4 w-4 mr-1" />
              Add to Home
            </Button>
            
            <Button
              size="sm"
              variant="outline"
              onClick={handleSnooze}
              className="flex-1"
              data-testid="button-snooze-pwa"
            >
              <Clock className="h-4 w-4 mr-1" />
              Later
            </Button>
            
            <Button
              size="sm"
              variant="ghost"
              onClick={handleDismiss}
              className="text-gray-500"
              data-testid="button-dismiss-pwa"
            >
              Never
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
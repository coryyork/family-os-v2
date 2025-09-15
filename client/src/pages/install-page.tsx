import { useEffect } from "react";
import { Link } from "wouter";
import { usePWAInstall } from "@/hooks/use-pwa-install";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { 
  Download, 
  Share, 
  Plus, 
  Smartphone, 
  Monitor, 
  ArrowLeft,
  CheckCircle,
  ExternalLink,
  AlertCircle,
  Loader2,
  Chrome,
  Globe
} from "lucide-react";

export default function InstallPage() {
  const pwa = usePWAInstall();

  // Update page title
  useEffect(() => {
    document.title = "Install DayZero.TEAM - Add to Home Screen";
  }, []);

  const handleInstall = async () => {
    if (pwa.isInAppBrowser) {
      pwa.openInSystemBrowser();
    } else {
      await pwa.install();
    }
  };

  const getStepIcon = (step: number) => (
    <div className="w-8 h-8 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-semibold flex-shrink-0">
      {step}
    </div>
  );

  const renderIOSInstructions = () => (
    <Card className="mb-6">
      <CardHeader className="pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-blue-100 dark:bg-blue-900 rounded-lg">
            <Globe className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <CardTitle className="text-lg">iOS Installation (Safari)</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Add DayZero.TEAM to your iPhone or iPad home screen
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-4 items-start">
          {getStepIcon(1)}
          <div className="flex-1">
            <h4 className="font-medium mb-1">Open in Safari</h4>
            <p className="text-sm text-muted-foreground">
              Make sure you're viewing this page in Safari browser (not Chrome or other browsers)
            </p>
          </div>
        </div>
        
        <div className="flex gap-4 items-start">
          {getStepIcon(2)}
          <div className="flex-1">
            <h4 className="font-medium mb-1 flex items-center gap-2">
              Tap the Share button
              <Share className="h-4 w-4 text-blue-600" />
            </h4>
            <p className="text-sm text-muted-foreground">
              Look for the share icon at the bottom of the screen
            </p>
          </div>
        </div>
        
        <div className="flex gap-4 items-start">
          {getStepIcon(3)}
          <div className="flex-1">
            <h4 className="font-medium mb-1 flex items-center gap-2">
              Select "Add to Home Screen"
              <Plus className="h-4 w-4 text-green-600" />
            </h4>
            <p className="text-sm text-muted-foreground">
              Scroll down in the share menu and tap "Add to Home Screen"
            </p>
          </div>
        </div>
        
        <div className="flex gap-4 items-start">
          {getStepIcon(4)}
          <div className="flex-1">
            <h4 className="font-medium mb-1 flex items-center gap-2">
              Tap "Add"
              <CheckCircle className="h-4 w-4 text-green-600" />
            </h4>
            <p className="text-sm text-muted-foreground">
              Confirm the installation and the app will appear on your home screen
            </p>
          </div>
        </div>
        
        {pwa.platform === 'ios' && !pwa.isInAppBrowser && (
          <div className="mt-4 pt-4 border-t">
            <Button 
              onClick={pwa.showInstallInstructions}
              variant="outline" 
              className="w-full"
              data-testid="button-show-ios-instructions"
            >
              <Share className="h-4 w-4 mr-2" />
              Show Safari Share Menu Guide
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );

  const renderAndroidInstructions = () => (
    <Card className="mb-6">
      <CardHeader className="pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-green-100 dark:bg-green-900 rounded-lg">
            <Chrome className="h-5 w-5 text-green-600 dark:text-green-400" />
          </div>
          <div>
            <CardTitle className="text-lg">Android Installation (Chrome)</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Install DayZero.TEAM as a native app on your Android device
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {pwa.canInstall && !pwa.isInAppBrowser && pwa.platform === 'android' && (
          <div className="bg-green-50 dark:bg-green-900/20 p-4 rounded-lg border border-green-200 dark:border-green-800 mb-4">
            <div className="flex items-center gap-3 mb-3">
              <CheckCircle className="h-5 w-5 text-green-600" />
              <span className="font-medium text-green-800 dark:text-green-200">
                Ready to Install!
              </span>
            </div>
            <Button 
              onClick={handleInstall}
              disabled={pwa.isInstalling}
              className="w-full bg-green-600 hover:bg-green-700"
              data-testid="button-install-android"
            >
              {pwa.isInstalling ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Download className="h-4 w-4 mr-2" />
              )}
              {pwa.isInstalling ? 'Installing...' : 'Install App Now'}
            </Button>
          </div>
        )}
        
        <div className="flex gap-4 items-start">
          {getStepIcon(1)}
          <div className="flex-1">
            <h4 className="font-medium mb-1">Open Chrome Browser</h4>
            <p className="text-sm text-muted-foreground">
              Make sure you're using Chrome browser for the best installation experience
            </p>
          </div>
        </div>
        
        <div className="flex gap-4 items-start">
          {getStepIcon(2)}
          <div className="flex-1">
            <h4 className="font-medium mb-1">Look for Install Banner</h4>
            <p className="text-sm text-muted-foreground">
              Chrome will show an "Install app" banner or you can use the menu option
            </p>
          </div>
        </div>
        
        <div className="flex gap-4 items-start">
          {getStepIcon(3)}
          <div className="flex-1">
            <h4 className="font-medium mb-1">Or Use Browser Menu</h4>
            <p className="text-sm text-muted-foreground">
              Tap the three dots menu → "Add to Home screen" or "Install app"
            </p>
          </div>
        </div>
        
        <div className="flex gap-4 items-start">
          {getStepIcon(4)}
          <div className="flex-1">
            <h4 className="font-medium mb-1 flex items-center gap-2">
              Confirm Installation
              <CheckCircle className="h-4 w-4 text-green-600" />
            </h4>
            <p className="text-sm text-muted-foreground">
              Tap "Install" and the app will be added to your home screen and app drawer
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );

  const renderInAppBrowserWarning = () => (
    <Card className="mb-6 border-yellow-200 dark:border-yellow-800">
      <CardHeader className="pb-4">
        <div className="flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-yellow-600" />
          <div>
            <CardTitle className="text-lg text-yellow-800 dark:text-yellow-200">
              In-App Browser Detected
            </CardTitle>
            <p className="text-sm text-yellow-700 dark:text-yellow-300 mt-1">
              You need to open this page in your main browser to install the app
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            You're currently viewing this page in an in-app browser. To install DayZero.TEAM, 
            you need to open it in your device's main browser.
          </p>
          
          <Button 
            onClick={pwa.openInSystemBrowser}
            className="w-full"
            data-testid="button-open-browser"
          >
            <ExternalLink className="h-4 w-4 mr-2" />
            Open in {pwa.platform === 'ios' ? 'Safari' : 'Chrome'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );

  const renderDesktopInstructions = () => (
    <Card className="mb-6">
      <CardHeader className="pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-purple-100 dark:bg-purple-900 rounded-lg">
            <Monitor className="h-5 w-5 text-purple-600 dark:text-purple-400" />
          </div>
          <div>
            <CardTitle className="text-lg">Desktop Installation</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Install DayZero.TEAM as a desktop app
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-4 items-start">
          {getStepIcon(1)}
          <div className="flex-1">
            <h4 className="font-medium mb-1">Look for Install Button</h4>
            <p className="text-sm text-muted-foreground">
              Chrome and Edge will show an install icon in the address bar
            </p>
          </div>
        </div>
        
        <div className="flex gap-4 items-start">
          {getStepIcon(2)}
          <div className="flex-1">
            <h4 className="font-medium mb-1">Or Use Browser Menu</h4>
            <p className="text-sm text-muted-foreground">
              Go to browser menu → "Install DayZero.TEAM..." or "Create shortcut..."
            </p>
          </div>
        </div>
        
        <div className="flex gap-4 items-start">
          {getStepIcon(3)}
          <div className="flex-1">
            <h4 className="font-medium mb-1 flex items-center gap-2">
              Enjoy Desktop App
              <CheckCircle className="h-4 w-4 text-green-600" />
            </h4>
            <p className="text-sm text-muted-foreground">
              The app will open in its own window and appear in your taskbar/dock
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-4 mb-4">
            <Button 
              variant="ghost" 
              size="sm" 
              asChild
              data-testid="button-back-home"
            >
              <Link href="/">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Dashboard
              </Link>
            </Button>
          </div>
          
          <div className="flex items-center gap-4 mb-4">
            <div className="p-3 bg-primary/10 rounded-lg">
              <Smartphone className="h-8 w-8 text-primary" />
            </div>
            <div>
              <h1 className="text-3xl font-bold">Install DayZero.TEAM</h1>
              <p className="text-muted-foreground">
                Get quick access with our progressive web app
              </p>
            </div>
          </div>

          {/* Platform Detection */}
          <div className="flex flex-wrap gap-2 mb-6">
            <Badge variant="outline" className="bg-card">
              Platform: {pwa.platform === 'ios' ? 'iOS' : pwa.platform === 'android' ? 'Android' : pwa.platform}
            </Badge>
            {pwa.isInAppBrowser && (
              <Badge variant="outline" className="bg-yellow-100 dark:bg-yellow-900 text-yellow-800 dark:text-yellow-200">
                In-App Browser
              </Badge>
            )}
            {pwa.isStandalone && (
              <Badge variant="default" className="bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200">
                Already Installed
              </Badge>
            )}
          </div>
        </div>

        {/* Already Installed State */}
        {pwa.isStandalone && (
          <Card className="mb-6 border-green-200 dark:border-green-800">
            <CardContent className="pt-6">
              <div className="text-center">
                <CheckCircle className="h-12 w-12 text-green-600 mx-auto mb-4" />
                <h3 className="text-xl font-semibold mb-2">App Already Installed!</h3>
                <p className="text-muted-foreground mb-4">
                  You're currently using the installed version of DayZero.TEAM. 
                  Great choice for better performance and offline access!
                </p>
                <Button asChild>
                  <Link href="/">
                    Continue to Dashboard
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* In-App Browser Warning */}
        {pwa.isInAppBrowser && renderInAppBrowserWarning()}

        {/* Installation Instructions based on platform */}
        {!pwa.isStandalone && (
          <>
            {pwa.platform === 'ios' && renderIOSInstructions()}
            {pwa.platform === 'android' && renderAndroidInstructions()}
            {pwa.platform === 'desktop' && renderDesktopInstructions()}
            {pwa.platform === 'other' && renderAndroidInstructions()} {/* Fallback to Android instructions */}
            
            <Separator className="my-8" />
            
            {/* Benefits Section */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CheckCircle className="h-5 w-5 text-green-600" />
                  Why Install DayZero.TEAM?
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 flex-shrink-0" />
                      <div>
                        <h4 className="font-medium">Faster Performance</h4>
                        <p className="text-sm text-muted-foreground">
                          Native app experience with instant loading
                        </p>
                      </div>
                    </div>
                    
                    <div className="flex items-start gap-3">
                      <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 flex-shrink-0" />
                      <div>
                        <h4 className="font-medium">Offline Access</h4>
                        <p className="text-sm text-muted-foreground">
                          Continue working even without internet connection
                        </p>
                      </div>
                    </div>
                    
                    <div className="flex items-start gap-3">
                      <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 flex-shrink-0" />
                      <div>
                        <h4 className="font-medium">Push Notifications</h4>
                        <p className="text-sm text-muted-foreground">
                          Stay updated with team activities and reminders
                        </p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 flex-shrink-0" />
                      <div>
                        <h4 className="font-medium">Home Screen Access</h4>
                        <p className="text-sm text-muted-foreground">
                          Quick access from your device's home screen
                        </p>
                      </div>
                    </div>
                    
                    <div className="flex items-start gap-3">
                      <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 flex-shrink-0" />
                      <div>
                        <h4 className="font-medium">Full Screen Experience</h4>
                        <p className="text-sm text-muted-foreground">
                          No browser UI, just your team productivity tools
                        </p>
                      </div>
                    </div>
                    
                    <div className="flex items-start gap-3">
                      <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 flex-shrink-0" />
                      <div>
                        <h4 className="font-medium">Automatic Updates</h4>
                        <p className="text-sm text-muted-foreground">
                          Always stay up-to-date with the latest features
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </>
        )}

        {/* Help Section */}
        <Card className="mt-8">
          <CardHeader>
            <CardTitle>Need Help?</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-4">
              Having trouble installing the app? Contact our support team or check out our help documentation.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <Button variant="outline" asChild>
                <Link href="/knowledge-base">
                  Knowledge Base
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/settings">
                  Settings & Support
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
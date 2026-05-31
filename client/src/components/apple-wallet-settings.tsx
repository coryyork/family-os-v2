import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Wallet, Download, Bell, CheckCircle, Smartphone, Loader2, AlertCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface WalletStatus {
  configured: boolean;
  passTypeIdentifier: string | null;
}

interface WalletRegistration {
  id: string;
  deviceLibraryIdentifier: string;
  serialNumber: string;
  createdAt: string;
}

export default function AppleWalletSettings() {
  const { toast } = useToast();
  const [isDownloading, setIsDownloading] = useState(false);

  const { data: walletStatus, isLoading: statusLoading } = useQuery<WalletStatus>({
    queryKey: ["/api/wallet/status"],
  });

  const { data: registrations = [], isLoading: registrationsLoading } = useQuery<WalletRegistration[]>({
    queryKey: ["/api/wallet/registrations"],
    enabled: walletStatus?.configured,
  });

  const testNotificationMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest("POST", "/api/wallet/test-notification");
    },
    onSuccess: (data: any) => {
      if (data.success) {
        toast({
          title: "Notification sent",
          description: "Check your Apple Wallet for the update.",
        });
      } else {
        toast({
          title: "No devices registered",
          description: "Add the pass to Apple Wallet first to receive notifications.",
          variant: "destructive",
        });
      }
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to send test notification.",
        variant: "destructive",
      });
    },
  });

  const handleDownloadPass = async () => {
    setIsDownloading(true);
    try {
      const response = await fetch("/api/wallet/pass", {
        credentials: "include",
      });
      
      if (!response.ok) {
        throw new Error("Failed to download pass");
      }
      
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "dayzero-pass.pkpass";
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      
      toast({
        title: "Pass downloaded",
        description: "Open the file on your iPhone to add it to Apple Wallet.",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to download wallet pass. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsDownloading(false);
    }
  };

  if (statusLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wallet className="h-5 w-5" />
            Apple Wallet
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-4">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!walletStatus?.configured) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wallet className="h-5 w-5" />
            Apple Wallet
          </CardTitle>
          <CardDescription>
            Add Family OS to your Apple Wallet for quick access and notifications.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Apple Wallet integration is not yet configured. Please contact your administrator to set up the required certificates.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Wallet className="h-5 w-5" />
          Apple Wallet
        </CardTitle>
        <CardDescription>
          Add Family OS to your Apple Wallet for quick access and push notifications.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <Button
              onClick={handleDownloadPass}
              disabled={isDownloading}
              className="flex items-center gap-2"
              data-testid="button-download-wallet-pass"
            >
              {isDownloading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {isDownloading ? "Downloading..." : "Download Wallet Pass"}
            </Button>
            
            {registrations.length > 0 && (
              <Button
                variant="outline"
                onClick={() => testNotificationMutation.mutate()}
                disabled={testNotificationMutation.isPending}
                className="flex items-center gap-2"
                data-testid="button-test-wallet-notification"
              >
                {testNotificationMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Bell className="h-4 w-4" />
                )}
                Test Notification
              </Button>
            )}
          </div>

          <div className="text-sm text-muted-foreground">
            <p className="mb-2">After downloading:</p>
            <ol className="list-decimal list-inside space-y-1">
              <li>Open the downloaded file on your iPhone</li>
              <li>Tap "Add" to add the pass to your Wallet</li>
              <li>You'll receive notifications for important updates</li>
            </ol>
          </div>
        </div>

        <div className="border-t pt-4">
          <h4 className="font-medium mb-3 flex items-center gap-2">
            <Smartphone className="h-4 w-4" />
            Registered Devices
          </h4>
          
          {registrationsLoading ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading...
            </div>
          ) : registrations.length > 0 ? (
            <div className="space-y-2">
              {registrations.map((reg) => (
                <div
                  key={reg.id}
                  className="flex items-center justify-between p-3 bg-muted/50 rounded-lg"
                  data-testid={`wallet-registration-${reg.id}`}
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 text-green-500" />
                    <span className="text-sm font-medium">
                      Device {reg.deviceLibraryIdentifier.slice(0, 8)}...
                    </span>
                  </div>
                  <Badge variant="secondary">Active</Badge>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No devices registered yet. Add the pass to Apple Wallet to enable notifications.
            </p>
          )}
        </div>

        <div className="border-t pt-4">
          <h4 className="font-medium mb-2">Notifications you'll receive:</h4>
          <ul className="text-sm text-muted-foreground space-y-1">
            <li className="flex items-center gap-2">
              <CheckCircle className="h-3 w-3 text-green-500" />
              When someone tags you in a comment
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle className="h-3 w-3 text-green-500" />
              When a todo is created for you
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle className="h-3 w-3 text-green-500" />
              When a todo is due today
            </li>
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Copy, Mail, RotateCcw, CheckCircle, XCircle, Loader2, Clock, AlertCircle, Eye } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { z } from "zod";

interface EmailSettings {
  inboundEmailEnabled: boolean;
  timezone: string | null;
  emailAddress: string | null;
  tokenRotatedAt: string | null;
}

interface RegenerateTokenResponse {
  message: string;
  emailSettings: EmailSettings;
  fullEmailAddress?: string;
}

const updateEmailSettingsSchema = z.object({
  inboundEmailEnabled: z.boolean().optional(),
  timezone: z.string().min(1).optional(),
});

// Common timezones for easy selection
const COMMON_TIMEZONES = [
  { value: 'UTC', label: 'UTC - Coordinated Universal Time' },
  { value: 'America/New_York', label: 'EST/EDT - Eastern Time' },
  { value: 'America/Chicago', label: 'CST/CDT - Central Time' },
  { value: 'America/Denver', label: 'MST/MDT - Mountain Time' },
  { value: 'America/Los_Angeles', label: 'PST/PDT - Pacific Time' },
  { value: 'America/Toronto', label: 'Canada - Eastern Time' },
  { value: 'America/Vancouver', label: 'Canada - Pacific Time' },
  { value: 'Europe/London', label: 'GMT/BST - British Time' },
  { value: 'Europe/Paris', label: 'CET/CEST - Central European Time' },
  { value: 'Europe/Berlin', label: 'CET/CEST - Central European Time' },
  { value: 'Asia/Tokyo', label: 'JST - Japan Standard Time' },
  { value: 'Asia/Shanghai', label: 'CST - China Standard Time' },
  { value: 'Asia/Kolkata', label: 'IST - India Standard Time' },
  { value: 'Australia/Sydney', label: 'AEST/AEDT - Australian Eastern Time' },
];

export default function EmailToTodoSettings() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [copiedRecently, setCopiedRecently] = useState(false);
  const [revealedAddress, setRevealedAddress] = useState<string | null>(null);

  // Fetch current email settings
  const { data: emailSettings, isLoading, error, refetch } = useQuery<EmailSettings>({
    queryKey: ["/api/user/email-settings"],
  });

  // Update email settings mutation
  const updateSettingsMutation = useMutation({
    mutationFn: async (updates: { inboundEmailEnabled?: boolean; timezone?: string }) => {
      const validatedUpdates = updateEmailSettingsSchema.parse(updates);
      const res = await apiRequest("PATCH", "/api/user/email-settings", validatedUpdates);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/user/email-settings"] });
      toast({
        title: "Settings Updated",
        description: "Your email-to-todo settings have been updated successfully.",
      });
    },
    onError: () => {
      toast({
        title: "Update Failed",
        description: "Failed to update email settings. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Regenerate token mutation
  const regenerateTokenMutation = useMutation({
    mutationFn: async (): Promise<RegenerateTokenResponse> => {
      const res = await apiRequest("POST", "/api/user/regenerate-email-token");
      return await res.json();
    },
    onSuccess: (data: RegenerateTokenResponse) => {
      queryClient.invalidateQueries({ queryKey: ["/api/user/email-settings"] });
      
      // Store the revealed address for display
      if (data.fullEmailAddress) {
        setRevealedAddress(data.fullEmailAddress);
      }
      
      toast({
        title: "Email Address Updated",
        description: "Your email-to-todo address has been regenerated. The new address is now shown below.",
      });
    },
    onError: () => {
      toast({
        title: "Regeneration Failed",
        description: "Failed to regenerate email address. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleToggleEnabled = (enabled: boolean) => {
    updateSettingsMutation.mutate({ inboundEmailEnabled: enabled });
  };

  const handleTimezoneChange = (timezone: string) => {
    updateSettingsMutation.mutate({ timezone });
  };

  const handleRegenerateToken = () => {
    setIsRegenerating(true);
    regenerateTokenMutation.mutate(undefined, {
      onSettled: () => setIsRegenerating(false),
    });
  };

  const handleCopyEmail = async () => {
    const addressToCopy = revealedAddress || emailSettings?.emailAddress;
    
    if (addressToCopy) {
      // Copy the actual usable address (either revealed or masked if no revealed address)
      if (revealedAddress) {
        await navigator.clipboard.writeText(revealedAddress);
        setCopiedRecently(true);
        toast({
          title: "Email Address Copied",
          description: "Your actual email-to-todo address has been copied to clipboard.",
        });
      } else {
        // If no revealed address, user needs to regenerate to get the full address
        toast({
          title: "Regenerate Required",
          description: "Click 'Regenerate' to get your actual email address for copying.",
          variant: "destructive",
        });
        return;
      }
      
      setTimeout(() => setCopiedRecently(false), 2000);
    }
  };

  const formatTokenRotatedDate = (date: string | null) => {
    if (!date) return "Never";
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (isLoading) {
    return (
      <Card className="bg-gradient-to-br from-slate-900/50 to-slate-800/50 border-slate-700/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            Email to Todo
          </CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin" />
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="bg-gradient-to-br from-slate-900/50 to-slate-800/50 border-slate-700/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            Email to Todo
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Failed to load email settings. Please refresh the page or try again later.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="bg-gradient-to-br from-slate-900/50 to-slate-800/50 border-slate-700/50">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mail className="h-5 w-5" />
          Email to Todo
        </CardTitle>
        <CardDescription>
          Create todos by sending emails to your personalized address
        </CardDescription>
      </CardHeader>
      
      <CardContent className="space-y-6">
        {/* Feature Enable/Disable */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <Label htmlFor="email-enabled" className="text-base font-medium">
                Enable Email to Todo
              </Label>
              <p className="text-sm text-muted-foreground">
                Allow creating todos by sending emails to your unique address
              </p>
            </div>
            <Switch
              id="email-enabled"
              checked={emailSettings?.inboundEmailEnabled || false}
              onCheckedChange={handleToggleEnabled}
              disabled={updateSettingsMutation.isPending}
              data-testid="switch-email-enabled"
            />
          </div>
          
          <div className="flex items-center gap-2 text-sm">
            {emailSettings?.inboundEmailEnabled ? (
              <>
                <CheckCircle className="h-4 w-4 text-green-500" />
                <span className="text-green-400">Email processing is active</span>
              </>
            ) : (
              <>
                <XCircle className="h-4 w-4 text-red-500" />
                <span className="text-red-400">Email processing is disabled</span>
              </>
            )}
          </div>
        </div>

        {/* Email Address Display */}
        {emailSettings?.inboundEmailEnabled && (
          <div className="space-y-3">
            <Label className="text-base font-medium">Your Email-to-Todo Address</Label>
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Input
                  value={revealedAddress || emailSettings.emailAddress || "Generating..."}
                  readOnly
                  className="bg-slate-800/50 border-slate-600 font-mono text-sm"
                  data-testid="input-email-address"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleCopyEmail}
                  disabled={!emailSettings.emailAddress}
                  className="border-slate-600 hover:bg-slate-700"
                  data-testid="button-copy-email"
                >
                  {copiedRecently ? (
                    <CheckCircle className="h-4 w-4 text-green-500" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </Button>
              </div>
              
              {!revealedAddress && emailSettings.emailAddress && (
                <Alert className="bg-amber-950/30 border-amber-800/50">
                  <Eye className="h-4 w-4" />
                  <AlertDescription className="text-sm">
                    <strong>Address Hidden:</strong> For security, your email address is masked. 
                    Click 'Regenerate' below to reveal and copy your actual email address.
                  </AlertDescription>
                </Alert>
              )}
              
              <Alert className="bg-blue-950/30 border-blue-800/50">
                <Mail className="h-4 w-4" />
                <AlertDescription className="text-sm">
                  <strong>How to use:</strong> Send an email to this address to create a todo. 
                  The subject line becomes the todo title, and the email body becomes the description. 
                  Todos are created in your private workspace and due at 5 PM in your timezone.
                </AlertDescription>
              </Alert>
            </div>
          </div>
        )}

        {/* Timezone Selection */}
        <div className="space-y-3">
          <Label className="text-base font-medium">Timezone</Label>
          <Select
            value={emailSettings?.timezone || "UTC"}
            onValueChange={handleTimezoneChange}
            disabled={updateSettingsMutation.isPending}
          >
            <SelectTrigger className="bg-slate-800/50 border-slate-600" data-testid="select-timezone">
              <SelectValue placeholder="Select your timezone" />
            </SelectTrigger>
            <SelectContent>
              {COMMON_TIMEZONES.map((tz) => (
                <SelectItem key={tz.value} value={tz.value}>
                  {tz.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Clock className="h-4 w-4" />
            <span>Todos created via email will be due at 5:00 PM in your selected timezone</span>
          </div>
        </div>

        {/* Security Actions */}
        {emailSettings?.inboundEmailEnabled && (
          <div className="space-y-3">
            <Label className="text-base font-medium">Security</Label>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-medium">Regenerate Email Address</p>
                  <p className="text-sm text-muted-foreground">
                    Generate a new email address for security. Your old address will stop working.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleRegenerateToken}
                  disabled={isRegenerating || regenerateTokenMutation.isPending}
                  className="border-slate-600 hover:bg-slate-700"
                  data-testid="button-regenerate-token"
                >
                  {isRegenerating || regenerateTokenMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <RotateCcw className="h-4 w-4 mr-2" />
                  )}
                  Regenerate
                </Button>
              </div>
              
              {emailSettings.tokenRotatedAt && (
                <p className="text-xs text-muted-foreground">
                  Last updated: {formatTokenRotatedDate(emailSettings.tokenRotatedAt)}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Help Section */}
        <Alert className="bg-slate-800/30 border-slate-600/50">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="text-sm space-y-2">
            <p><strong>Email Examples:</strong></p>
            <ul className="list-disc list-inside space-y-1 text-xs">
              <li>Subject: "Call client tomorrow" → Creates a todo with that title</li>
              <li>Subject: "Meeting prep" + Body: "Review agenda items" → Creates todo with description</li>
              <li>Empty subject → Uses first line of email body as todo title</li>
            </ul>
            <p className="text-xs mt-2">
              <strong>Note:</strong> Only emails from your registered account will create todos for security.
            </p>
          </AlertDescription>
        </Alert>
      </CardContent>
    </Card>
  );
}
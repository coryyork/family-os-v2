import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Bell, Mail, MessageSquare, Loader2, Send } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

export default function NotificationPreferences() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [emailNotifications, setEmailNotifications] = useState(user?.emailNotificationsEnabled ?? true);
  const [smsNotifications, setSmsNotifications] = useState(user?.smsNotificationsEnabled ?? true);
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber || "");
  const [phoneError, setPhoneError] = useState("");

  const updatePreferencesMutation = useMutation({
    mutationFn: async (updates: { emailNotificationsEnabled?: boolean; smsNotificationsEnabled?: boolean; phoneNumber?: string }) => {
      return await apiRequest("PATCH", "/api/user/notification-preferences", updates);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/user"] });
      toast({
        title: "Preferences updated",
        description: "Your notification settings have been saved.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update preferences",
        variant: "destructive",
      });
    },
  });

  const testEmailMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest("POST", "/api/admin/test-daily-pulse-email");
    },
    onSuccess: (data: any) => {
      toast({
        title: "Test email sent",
        description: `A test daily pulse email was sent to ${data.sentTo}. Check your inbox.`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to send test email",
        variant: "destructive",
      });
    },
  });

  const validatePhoneNumber = (phone: string): boolean => {
    if (!phone) return true; // Empty is valid (nullable)
    const e164Regex = /^\+[1-9]\d{1,14}$/;
    return e164Regex.test(phone);
  };

  const handleEmailToggle = (enabled: boolean) => {
    setEmailNotifications(enabled);
    updatePreferencesMutation.mutate({ emailNotificationsEnabled: enabled });
  };

  const handleSmsToggle = (enabled: boolean) => {
    setSmsNotifications(enabled);
    updatePreferencesMutation.mutate({ smsNotificationsEnabled: enabled });
  };

  const handlePhoneNumberSave = () => {
    if (!validatePhoneNumber(phoneNumber)) {
      setPhoneError("Phone number must be in E.164 format (e.g., +15551234567)");
      return;
    }
    setPhoneError("");
    updatePreferencesMutation.mutate({ phoneNumber: phoneNumber || null });
  };

  const handlePhoneNumberChange = (value: string) => {
    setPhoneNumber(value);
    if (phoneError) {
      setPhoneError("");
    }
  };

  return (
    <Card className="bg-gradient-to-br from-slate-900/50 to-slate-800/50 border-slate-700/50">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bell className="h-5 w-5" />
          Notification Preferences
        </CardTitle>
        <CardDescription>
          Control how you receive notifications for daily metric reminders, mentions, and task assignments
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          {/* Email Notifications */}
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <Label htmlFor="email-notifications" className="text-sm font-medium cursor-pointer">
                  Email Notifications
                </Label>
              </div>
              <p className="text-xs text-muted-foreground">
                Daily pulse reminders at 8 AM in your timezone, task assignments, and @mentions
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => testEmailMutation.mutate()}
                disabled={testEmailMutation.isPending || !emailNotifications}
                data-testid="button-test-email"
              >
                {testEmailMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span className="ml-1">Test</span>
              </Button>
              <Switch
                id="email-notifications"
                checked={emailNotifications}
                onCheckedChange={handleEmailToggle}
                disabled={updatePreferencesMutation.isPending}
                data-testid="switch-email-notifications"
              />
            </div>
          </div>

          {/* SMS Notifications */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-muted-foreground" />
                  <Label htmlFor="sms-notifications" className="text-sm font-medium cursor-pointer">
                    SMS Notifications
                  </Label>
                </div>
                <p className="text-xs text-muted-foreground">
                  Get text messages for important notifications
                </p>
              </div>
              <Switch
                id="sms-notifications"
                checked={smsNotifications}
                onCheckedChange={handleSmsToggle}
                disabled={updatePreferencesMutation.isPending}
                data-testid="switch-sms-notifications"
              />
            </div>

            {/* Phone Number Input */}
            {smsNotifications && (
              <div className="ml-6 space-y-2 pt-2 border-l-2 border-slate-700 pl-4">
                <Label htmlFor="phone-number" className="text-sm font-medium">
                  Phone Number
                </Label>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <Input
                      id="phone-number"
                      type="tel"
                      placeholder="+15551234567"
                      value={phoneNumber}
                      onChange={(e) => handlePhoneNumberChange(e.target.value)}
                      className={phoneError ? "border-red-500" : ""}
                      data-testid="input-phone-number"
                    />
                    {phoneError && (
                      <p className="text-xs text-red-400 mt-1">{phoneError}</p>
                    )}
                    <p className="text-xs text-muted-foreground mt-1">
                      Use E.164 format: country code + number (e.g., +15551234567)
                    </p>
                  </div>
                  <Button
                    onClick={handlePhoneNumberSave}
                    disabled={updatePreferencesMutation.isPending || !phoneNumber}
                    size="sm"
                    className="shrink-0"
                    data-testid="button-save-phone-number"
                  >
                    {updatePreferencesMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      "Save"
                    )}
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Info Box */}
          <div className="bg-blue-900/20 border border-blue-700/50 rounded-lg p-3">
            <p className="text-xs text-blue-300">
              <strong>Note:</strong> You'll receive in-app notifications regardless of these settings. 
              These preferences only control email and SMS alerts.
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

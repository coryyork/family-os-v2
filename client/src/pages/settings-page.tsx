import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Camera, User, Loader2, Bot, Calendar, Info, Copy, Check, Mic, RefreshCw, Building2, Globe, Lock, Eye, EyeOff, MessageSquare, Phone, Download, MapPin } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { Team } from "@shared/schema";
import EmailToTodoSettings from "@/components/email-to-todo-settings";
import NotificationPreferences from "@/components/notification-preferences";
import AppleWalletSettings from "@/components/apple-wallet-settings";
import { apiRequest } from "@/lib/queryClient";

interface User {
  id: string;
  name: string;
  username: string;
  profilePhotoPath?: string;
  isSuperAdmin?: boolean;
  shareLocation?: boolean;
}

interface GoogleCalendarConnection {
  connected: boolean;
  selectedCalendarId?: string;
  selectedCalendarName?: string;
}

interface GoogleCalendarItem {
  id: string;
  summary: string;
  description?: string;
  primary?: boolean;
  accessRole?: string;
}

interface OrganizationSettings {
  id: string;
  name: string;
  timezone: string;
}

interface UserTimezoneSettings {
  timezone: string | null;
  orgTimezone: string;
}

const COMMON_TIMEZONES = [
  { value: "America/New_York", label: "Eastern Time (US & Canada)" },
  { value: "America/Chicago", label: "Central Time (US & Canada)" },
  { value: "America/Denver", label: "Mountain Time (US & Canada)" },
  { value: "America/Los_Angeles", label: "Pacific Time (US & Canada)" },
  { value: "America/Anchorage", label: "Alaska" },
  { value: "Pacific/Honolulu", label: "Hawaii" },
  { value: "America/Phoenix", label: "Arizona (no DST)" },
  { value: "America/Toronto", label: "Toronto" },
  { value: "America/Vancouver", label: "Vancouver" },
  { value: "Europe/London", label: "London" },
  { value: "Europe/Paris", label: "Paris" },
  { value: "Europe/Berlin", label: "Berlin" },
  { value: "Europe/Amsterdam", label: "Amsterdam" },
  { value: "Asia/Tokyo", label: "Tokyo" },
  { value: "Asia/Shanghai", label: "Shanghai" },
  { value: "Asia/Singapore", label: "Singapore" },
  { value: "Asia/Dubai", label: "Dubai" },
  { value: "Asia/Kolkata", label: "India" },
  { value: "Australia/Sydney", label: "Sydney" },
  { value: "Australia/Melbourne", label: "Melbourne" },
  { value: "Pacific/Auckland", label: "Auckland" },
  { value: "UTC", label: "UTC" },
];

export default function SettingsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedTeamId, setSelectedTeamId] = useState<string>(() => {
    // Initialize from localStorage if available
    return localStorage.getItem('selectedTeamId') || "";
  });
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [showSetupInstructions, setShowSetupInstructions] = useState(false);
  const [copiedRedirectUri, setCopiedRedirectUri] = useState(false);
  const [limitlessApiKey, setLimitlessApiKey] = useState("");
  const [isLimitlessConnected, setIsLimitlessConnected] = useState(false);
  
  // Password change state
  const [isPasswordDialogOpen, setIsPasswordDialogOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Fetch teams for sidebar
  const { data: teams, isLoading: teamsLoading } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  // Handle team selection with persistence
  const handleTeamChange = (teamId: string) => {
    setSelectedTeamId(teamId);
    localStorage.setItem('selectedTeamId', teamId);
  };

  // Validate stored team on app load (but don't auto-select)
  useEffect(() => {
    console.log("Settings page validation - Teams:", teams?.length, "Loading:", teamsLoading, "Selected:", selectedTeamId);
    // Only validate if teams are fully loaded and we have a selected team
    if (!teamsLoading && teams?.length && selectedTeamId) {
      // Check if stored team still exists in user's teams
      const teamExists = teams.some(team => team.id === selectedTeamId);
      console.log("Settings page - Team exists check:", teamExists, "for team:", selectedTeamId);
      if (!teamExists) {
        console.log("Settings page - Clearing invalid team selection:", selectedTeamId, "Available teams:", teams.map(t => ({id: t.id, name: t.name})));
        // Clear invalid selection but don't auto-select
        setSelectedTeamId("");
        localStorage.removeItem('selectedTeamId');
      }
    }
  }, [teams?.length, teamsLoading]); // Add teamsLoading to prevent validation during loading

  // Handle OAuth redirect callback (for mobile browsers using same-window navigation)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const googleCalendarStatus = params.get('google_calendar');
    const reason = params.get('reason');
    
    if (googleCalendarStatus) {
      // Clear the URL parameters
      const newUrl = window.location.pathname;
      window.history.replaceState({}, '', newUrl);
      
      if (googleCalendarStatus === 'connected') {
        toast({
          title: "Google Calendar Connected",
          description: "Your Google Calendar has been successfully connected.",
        });
        // Refetch connection status
        queryClient.invalidateQueries({ queryKey: ["/api/google-calendar/connection"] });
        queryClient.invalidateQueries({ queryKey: ["/api/google-calendar/calendars"] });
      } else if (googleCalendarStatus === 'error') {
        const errorMessages: Record<string, string> = {
          oauth_denied: "You denied access to Google Calendar.",
          no_code: "No authorization code received from Google.",
          no_state: "Invalid authentication state.",
          config_error: "Server configuration error.",
          invalid_state: "Invalid or expired authentication state. Please try again.",
          state_expired: "Authentication expired. Please try again.",
          token_error: "Failed to get access token from Google.",
        };
        toast({
          title: "Connection Failed",
          description: errorMessages[reason || ''] || "Failed to connect Google Calendar. Please try again.",
          variant: "destructive",
        });
      }
    }
  }, [toast, queryClient]);

  const copyRedirectUri = () => {
    if (setupInfo?.redirectUri) {
      navigator.clipboard.writeText(setupInfo.redirectUri);
      setCopiedRedirectUri(true);
      setTimeout(() => setCopiedRedirectUri(false), 2000);
      toast({
        title: "Copied!",
        description: "Redirect URI copied to clipboard",
      });
    }
  };

  // Get current user data
  const { data: currentUser } = useQuery<User>({
    queryKey: ["/api/user"],
  });

  // Google Calendar connection status
  const { data: googleCalendarConnection, refetch: refetchGoogleCalendar } = useQuery<GoogleCalendarConnection>({
    queryKey: ["/api/google-calendar/connection"],
  });

  // Google Calendar setup info
  const { data: setupInfo } = useQuery<{
    redirectUri: string;
    hasCredentials: boolean;
    instructions: {
      step1: string;
      step2: string;
      step3: string;
      step4: string;
      step5: string;
      step6: string;
      note: string;
    };
  }>({
    queryKey: ["/api/google-calendar/setup-info"],
  });

  // Detect if user is on mobile
  const isMobile = () => {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
           (window.innerWidth <= 768);
  };

  // Google Calendar connect mutation
  const connectGoogleCalendar = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/google-calendar/connect", {
        method: "GET",
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to get auth URL");
      const { authUrl } = await response.json();
      
      // On mobile, use same-window navigation (popups are often blocked)
      if (isMobile()) {
        window.location.href = authUrl;
        return; // Navigation will redirect, no need to resolve
      }
      
      // On desktop, use popup
      const popup = window.open(authUrl, "google-auth", "width=500,height=600");
      
      // If popup was blocked, fall back to same-window navigation
      if (!popup || popup.closed || typeof popup.closed === 'undefined') {
        window.location.href = authUrl;
        return;
      }
      
      // Poll for popup closure (indicating success)
      return new Promise<void>((resolve, reject) => {
        const pollTimer = setInterval(() => {
          if (popup?.closed) {
            clearInterval(pollTimer);
            // Refetch connection status after popup closes
            setTimeout(() => {
              refetchGoogleCalendar();
              resolve();
            }, 1000);
          }
        }, 1000);
        
        // Timeout after 5 minutes
        setTimeout(() => {
          clearInterval(pollTimer);
          if (!popup?.closed) {
            popup?.close();
            reject(new Error("Authentication timeout"));
          }
        }, 300000);
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/google-calendar/calendars"] });
      toast({
        title: "Google Calendar Connected",
        description: "Your Google Calendar has been successfully connected.",
      });
    },
    onError: (error) => {
      toast({
        title: "Connection Failed",
        description: error instanceof Error ? error.message : "Failed to connect Google Calendar",
        variant: "destructive",
      });
    },
  });

  // Google Calendar disconnect mutation
  const disconnectGoogleCalendar = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/google-calendar/disconnect", {
        method: "DELETE",
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to disconnect");
      return response.json();
    },
    onSuccess: () => {
      refetchGoogleCalendar();
      queryClient.invalidateQueries({ queryKey: ["/api/google-calendar/calendars"] });
      toast({
        title: "Google Calendar Disconnected",
        description: "Your Google Calendar has been disconnected.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to disconnect Google Calendar",
        variant: "destructive",
      });
    },
  });

  // Google Calendar list - fetch available calendars when connected
  const { data: googleCalendars, isLoading: calendarsLoading, refetch: refetchCalendars } = useQuery<GoogleCalendarItem[]>({
    queryKey: ["/api/google-calendar/calendars"],
    enabled: !!googleCalendarConnection?.connected,
  });

  // Google Calendar select mutation
  const selectGoogleCalendar = useMutation({
    mutationFn: async ({ calendarId, calendarName }: { calendarId: string; calendarName: string }) => {
      const response = await apiRequest("POST", "/api/google-calendar/select", {
        calendarId,
        calendarName,
      });
      return response.json();
    },
    onSuccess: () => {
      refetchGoogleCalendar();
      queryClient.invalidateQueries({ queryKey: ["/api/google-calendar/events"] });
      toast({
        title: "Calendar Selected",
        description: "Your calendar selection has been saved.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to select calendar",
        variant: "destructive",
      });
    },
  });

  // Handle calendar selection change
  const handleCalendarSelect = (calendarId: string) => {
    const calendar = googleCalendars?.find(c => c.id === calendarId);
    if (calendar) {
      selectGoogleCalendar.mutate({
        calendarId: calendar.id,
        calendarName: calendar.summary,
      });
    }
  };

  // Limitless save API key mutation
  const saveLimitlessApiKey = useMutation({
    mutationFn: async (apiKey: string) => {
      const response = await fetch("/api/limitless/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ apiKey }),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to save API key");
      }
      return response.json();
    },
    onSuccess: () => {
      setIsLimitlessConnected(true);
      setLimitlessApiKey("");
      queryClient.invalidateQueries({ queryKey: ["/api/limitless/settings"] });
      toast({
        title: "Limitless Connected",
        description: "Your Limitless AI pendant has been successfully connected.",
      });
    },
    onError: (error) => {
      toast({
        title: "Connection Failed",
        description: error instanceof Error ? error.message : "Failed to save Limitless API key",
        variant: "destructive",
      });
    },
  });

  // Limitless disconnect mutation
  const disconnectLimitless = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/limitless/settings", {
        method: "DELETE",
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to disconnect");
      return response.json();
    },
    onSuccess: () => {
      setIsLimitlessConnected(false);
      setLimitlessApiKey("");
      queryClient.invalidateQueries({ queryKey: ["/api/limitless/settings"] });
      toast({
        title: "Limitless Disconnected",
        description: "Your Limitless AI pendant has been disconnected.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to disconnect Limitless",
        variant: "destructive",
      });
    },
  });

  // Password change mutation
  const changePassword = useMutation({
    mutationFn: async (data: { currentPassword: string; newPassword: string }) => {
      const response = await apiRequest("POST", "/api/user/change-password", data);
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to change password");
      }
      return response.json();
    },
    onSuccess: () => {
      setIsPasswordDialogOpen(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast({
        title: "Password Changed",
        description: "Your password has been updated successfully.",
      });
    },
    onError: (error) => {
      toast({
        title: "Password Change Failed",
        description: error instanceof Error ? error.message : "Failed to change password",
        variant: "destructive",
      });
    },
  });

  const handlePasswordChange = () => {
    if (newPassword !== confirmPassword) {
      toast({
        title: "Passwords Don't Match",
        description: "New password and confirmation must match.",
        variant: "destructive",
      });
      return;
    }
    if (newPassword.length < 6) {
      toast({
        title: "Password Too Short",
        description: "Password must be at least 6 characters.",
        variant: "destructive",
      });
      return;
    }
    changePassword.mutate({ currentPassword, newPassword });
  };

  // Location sharing toggle (super admins only)
  const toggleLocationSharing = useMutation({
    mutationFn: async (shareLocation: boolean) => {
      const response = await apiRequest("PATCH", "/api/user/location-sharing", { shareLocation });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/user"] });
      toast({
        title: "Location Sharing Updated",
        description: "Your location sharing preference has been saved.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update location sharing preference.",
        variant: "destructive",
      });
    },
  });

  // Fetch Limitless connection status
  const { data: limitlessStatus } = useQuery<{ connected: boolean; hasApiKey: boolean; teamId: string | null }>({
    queryKey: ["/api/limitless/settings"],
  });
  
  // Limitless team preference mutation
  const saveLimitlessTeam = useMutation({
    mutationFn: async (teamId: string | null) => {
      const response = await fetch("/api/limitless/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ teamId }),
      });
      if (!response.ok) throw new Error("Failed to save team preference");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/limitless/settings"] });
      toast({
        title: "Team Updated",
        description: "Your Limitless voice commands will now create items in this team.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to save team preference",
        variant: "destructive",
      });
    },
  });

  // Organization settings (only for company admins)
  const isCompanyAdmin = user?.role === "company_admin";
  
  const { data: orgSettings, isLoading: orgSettingsLoading } = useQuery<OrganizationSettings>({
    queryKey: ["/api/organization/settings"],
    enabled: isCompanyAdmin,
  });

  const updateOrgSettings = useMutation({
    mutationFn: async (data: { timezone: string }) => {
      const response = await apiRequest("PATCH", "/api/organization/settings", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/organization/settings"] });
      toast({
        title: "Settings Updated",
        description: "Organization timezone has been updated. Daily reminders will now be sent at 7 AM in this timezone.",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update settings",
        variant: "destructive",
      });
    },
  });

  // User timezone settings
  const { data: userTimezone, isLoading: userTimezoneLoading } = useQuery<UserTimezoneSettings>({
    queryKey: ["/api/user/timezone"],
  });

  const updateUserTimezone = useMutation({
    mutationFn: async (data: { timezone: string | null }) => {
      const response = await apiRequest("PATCH", "/api/user/timezone", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/user/timezone"] });
      queryClient.invalidateQueries({ queryKey: ["/api/user"] });
      toast({
        title: "Timezone Updated",
        description: "Your personal timezone has been updated. Times will now be displayed in your local timezone.",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update timezone",
        variant: "destructive",
      });
    },
  });

  // Auto-detect browser timezone
  const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  // Update connection status when data changes
  useEffect(() => {
    if (limitlessStatus) {
      setIsLimitlessConnected(limitlessStatus.connected);
    }
  }, [limitlessStatus]);

  // Simple file upload for profile photo
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Basic file validation
    if (!file.type.startsWith("image/")) {
      toast({
        title: "Invalid file type",
        description: "Please select an image file.",
        variant: "destructive",
      });
      return;
    }

    if (file.size > 5242880) { // 5MB
      toast({
        title: "File too large",
        description: "Please select an image smaller than 5MB.",
        variant: "destructive",
      });
      return;
    }

    setIsUploadingPhoto(true);

    try {
      // Get upload URL
      const uploadResponse = await fetch("/api/profile-photo/upload", {
        method: "POST",
      });
      
      if (!uploadResponse.ok) {
        throw new Error("Failed to get upload URL");
      }
      
      const { uploadURL } = await uploadResponse.json();

      // Upload file directly to object storage
      const uploadFileResponse = await fetch(uploadURL, {
        method: "PUT",
        body: file,
        headers: {
          "Content-Type": file.type,
        },
      });

      if (!uploadFileResponse.ok) {
        throw new Error("Failed to upload file");
      }

      // Update user's profile photo in database
      const updateResponse = await fetch("/api/profile-photo", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profilePhotoURL: uploadURL }),
      });

      if (!updateResponse.ok) {
        throw new Error("Failed to update profile photo");
      }

      // Refresh user data
      queryClient.invalidateQueries({ queryKey: ["/api/user"] });
      
      toast({
        title: "Profile photo updated",
        description: "Your profile photo has been successfully updated.",
      });

    } catch (error) {
      console.error("Profile photo upload error:", error);
      toast({
        title: "Error",
        description: "Failed to update profile photo. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsUploadingPhoto(false);
      // Clear the file input
      event.target.value = "";
    }
  };

  if (!currentUser) {
    return (
      <div className="flex h-screen overflow-hidden bg-background">
        <Sidebar 
          user={user} 
          teams={teams || []} 
          selectedTeamId={selectedTeamId} 
          onTeamChange={setSelectedTeamId}
        />
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header 
            teams={teams || []}
            selectedTeamId={selectedTeamId}
            onTeamChange={handleTeamChange}
          />
          <main className="flex-1 flex items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar 
        user={user} 
        teams={teams || []} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={setSelectedTeamId}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          teams={teams || []}
          selectedTeamId={selectedTeamId}
          onTeamChange={setSelectedTeamId}
        />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent">
          Settings
        </h1>
        <p className="text-muted-foreground mt-1">
          Manage your account settings and preferences
        </p>
      </div>

      {/* Profile Information */}
      <Card className="bg-gradient-to-br from-slate-900/50 to-slate-800/50 border-slate-700/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5" />
            Profile Information
          </CardTitle>
          <CardDescription>
            Update your profile photo and personal information
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Profile Photo Section */}
          <div className="space-y-4">
            <Label>Profile Photo</Label>
            <div className="flex items-center gap-4">
              <Avatar className="h-20 w-20 border-2 border-blue-500/20">
                <AvatarImage 
                  src={currentUser.profilePhotoPath ? `${currentUser.profilePhotoPath}` : undefined} 
                  alt={currentUser.name}
                  className="object-cover"
                />
                <AvatarFallback className="bg-gradient-to-br from-blue-500 to-cyan-500 text-white text-lg font-semibold">
                  {currentUser.name.charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              
              <div className="space-y-2">
                <div className="relative">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    disabled={isUploadingPhoto}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    id="profile-photo-upload"
                  />
                  <Button 
                    asChild
                    disabled={isUploadingPhoto}
                    className="bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600"
                  >
                    <label htmlFor="profile-photo-upload" className="cursor-pointer">
                      {isUploadingPhoto ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <Camera className="h-4 w-4 mr-2" />
                      )}
                      {isUploadingPhoto ? "Uploading..." : "Change Photo"}
                    </label>
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  JPG, PNG up to 5MB. Recommended: 400x400px
                </p>
              </div>
            </div>
          </div>

          {/* Basic Information */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="name">Display Name</Label>
              <Input 
                id="name" 
                value={currentUser.name} 
                disabled
                className="bg-slate-800/50 border-slate-600"
              />
              <p className="text-xs text-muted-foreground">
                Contact your administrator to change your name
              </p>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="email">Email Address</Label>
              <Input 
                id="email" 
                value={currentUser.username} 
                disabled
                className="bg-slate-800/50 border-slate-600"
              />
              <p className="text-xs text-muted-foreground">
                Contact your administrator to change your email
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Organization Settings - Only for company admins */}
      {isCompanyAdmin && (
        <Card className="bg-gradient-to-br from-slate-900/50 to-slate-800/50 border-slate-700/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5" />
              Organization Settings
            </CardTitle>
            <CardDescription>
              Configure settings that apply to your entire organization
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {orgSettingsLoading ? (
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm text-muted-foreground">Loading settings...</span>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Globe className="h-4 w-4" />
                    Organization Timezone
                  </Label>
                  <p className="text-xs text-muted-foreground mb-2">
                    This timezone is used for daily metric reminders and activity ring challenge evaluations. 
                    Team members will receive their morning reminders at 7 AM in this timezone.
                  </p>
                  <Select
                    value={orgSettings?.timezone || "America/New_York"}
                    onValueChange={(value) => updateOrgSettings.mutate({ timezone: value })}
                    disabled={updateOrgSettings.isPending}
                  >
                    <SelectTrigger 
                      className="w-full max-w-md bg-slate-800/50 border-slate-600"
                      data-testid="select-org-timezone"
                    >
                      <SelectValue placeholder="Select timezone" />
                    </SelectTrigger>
                    <SelectContent>
                      {COMMON_TIMEZONES.map((tz) => (
                        <SelectItem key={tz.value} value={tz.value} data-testid={`timezone-option-${tz.value}`}>
                          {tz.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {updateOrgSettings.isPending && (
                    <p className="text-xs text-blue-400 flex items-center gap-1">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Saving...
                    </p>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* User Timezone Settings */}
      <Card className="bg-gradient-to-br from-slate-900/50 to-slate-800/50 border-slate-700/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5" />
            Your Timezone
          </CardTitle>
          <CardDescription>
            Set your personal timezone to see times displayed in your local time
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {userTimezoneLoading ? (
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="text-sm text-muted-foreground">Loading settings...</span>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  Personal Timezone
                </Label>
                <p className="text-xs text-muted-foreground mb-2">
                  Times throughout the app will be displayed in your selected timezone. 
                  {userTimezone?.orgTimezone && (
                    <span className="block mt-1">
                      Your organization uses <strong>{COMMON_TIMEZONES.find(tz => tz.value === userTimezone.orgTimezone)?.label || userTimezone.orgTimezone}</strong> for shared features like metric reminders and challenges.
                    </span>
                  )}
                </p>
                <div className="flex flex-col gap-3">
                  <Select
                    value={userTimezone?.timezone || "__org__"}
                    onValueChange={(value) => updateUserTimezone.mutate({ timezone: value === "__org__" ? null : value })}
                    disabled={updateUserTimezone.isPending}
                  >
                    <SelectTrigger 
                      className="w-full max-w-md bg-slate-800/50 border-slate-600"
                      data-testid="select-user-timezone"
                    >
                      <SelectValue placeholder="Use organization timezone" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__org__" data-testid="timezone-option-org">
                        Use organization timezone ({COMMON_TIMEZONES.find(tz => tz.value === userTimezone?.orgTimezone)?.label || userTimezone?.orgTimezone || "Not set"})
                      </SelectItem>
                      {COMMON_TIMEZONES.map((tz) => (
                        <SelectItem key={tz.value} value={tz.value} data-testid={`user-timezone-option-${tz.value}`}>
                          {tz.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  
                  {/* Auto-detect button */}
                  {browserTimezone && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => updateUserTimezone.mutate({ timezone: browserTimezone })}
                        disabled={updateUserTimezone.isPending || userTimezone?.timezone === browserTimezone}
                        className="text-xs"
                        data-testid="button-detect-timezone"
                      >
                        <RefreshCw className="h-3 w-3 mr-1" />
                        Use my browser timezone ({COMMON_TIMEZONES.find(tz => tz.value === browserTimezone)?.label || browserTimezone})
                      </Button>
                    </div>
                  )}
                </div>
                
                {updateUserTimezone.isPending && (
                  <p className="text-xs text-blue-400 flex items-center gap-1">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Saving...
                  </p>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* AI Assistant Settings */}
      <Card className="bg-gradient-to-br from-slate-900/50 to-slate-800/50 border-slate-700/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bot className="h-5 w-5" />
            AI Assistant
          </CardTitle>
          <CardDescription>
            Configure Zero, your AI assistant, and manage knowledge base
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <Link href="/settings/ai">
              <Button className="bg-gradient-to-r from-blue-500 to-purple-500 hover:from-blue-600 hover:to-purple-600" data-testid="button-ai-settings">
                Configure AI Settings
              </Button>
            </Link>
            <p className="text-xs text-muted-foreground">
              Customize Zero's behavior and manage your knowledge base
            </p>
          </div>
        </CardContent>
      </Card>

      {/* SMS Text Assistant */}
      <Card className="bg-gradient-to-br from-slate-900/50 to-slate-800/50 border-slate-700/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5" />
            SMS Text Assistant
          </CardTitle>
          <CardDescription>
            Text Zero anytime from your phone for quick updates, creating todos, checking goals, and more
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex items-center gap-4 p-4 rounded-lg bg-slate-800/60 border border-slate-600/50">
              <div className="flex items-center justify-center h-12 w-12 rounded-full bg-gradient-to-br from-green-500 to-emerald-600 shrink-0">
                <Phone className="h-6 w-6 text-white" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm text-muted-foreground">Zero's Phone Number</div>
                <div className="text-xl font-bold tracking-wide">+1 (606) 708-8966</div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                className="border-slate-600 hover:bg-slate-700 gap-2"
                onClick={() => {
                  const vcard = [
                    'BEGIN:VCARD',
                    'VERSION:3.0',
                    'FN:Zero AI Assistant',
                    'TEL;TYPE=CELL:+16067088966',
                    'NOTE:DayZero AI Assistant - Text for help with todos, goals, issues, and more',
                    'END:VCARD'
                  ].join('\n');
                  const blob = new Blob([vcard], { type: 'text/vcard' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'Zero-AI-Assistant.vcf';
                  a.click();
                  URL.revokeObjectURL(url);
                  toast({ title: "Contact card downloaded", description: "Open the file to add Zero to your contacts" });
                }}
                data-testid="button-download-vcard"
              >
                <Download className="h-4 w-4" />
                Save to Contacts
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="border-slate-600 hover:bg-slate-700 gap-2"
                onClick={() => {
                  navigator.clipboard.writeText('+16067088966');
                  toast({ title: "Phone number copied" });
                }}
                data-testid="button-copy-sms-number"
              >
                <Copy className="h-4 w-4" />
                Copy Number
              </Button>
            </div>

            <div className="p-3 rounded-lg bg-amber-950/30 border border-amber-800/50">
              <div className="flex gap-2">
                <Info className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                <div className="text-sm text-amber-200/80">
                  <span className="font-medium">To activate SMS:</span> You must add your phone number in your profile above. Zero matches incoming texts to your account by phone number.
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Notification Preferences */}
      <NotificationPreferences />

      {/* Email to Todo Settings */}
      <EmailToTodoSettings />

      {/* Google Calendar Integration */}
      <Card className="bg-gradient-to-br from-slate-900/50 to-slate-800/50 border-slate-700/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5" />
            Google Integration
          </CardTitle>
          <CardDescription>
            Connect your Google account to access Calendar and Gmail through the AI assistant
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {googleCalendarConnection?.connected ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 bg-green-500 rounded-full"></div>
                  <span className="text-sm font-medium text-green-400">Connected to Google (Calendar + Gmail)</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  If the AI assistant can't access your email, disconnect and reconnect to grant Gmail permissions.
                </p>
                
                {/* Calendar Selection */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Select Calendar to Display</Label>
                  <div className="flex items-center gap-2">
                    {calendarsLoading ? (
                      <div className="flex-1 h-10 bg-slate-800/50 border border-slate-600 rounded-md flex items-center px-3">
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        <span className="text-sm text-muted-foreground">Loading calendars...</span>
                      </div>
                    ) : (
                      <Select
                        value={googleCalendarConnection.selectedCalendarId || ""}
                        onValueChange={handleCalendarSelect}
                        disabled={selectGoogleCalendar.isPending || !googleCalendars?.length}
                      >
                        <SelectTrigger 
                          className="w-full bg-slate-800/50 border-slate-600"
                          data-testid="select-google-calendar"
                        >
                          <SelectValue placeholder={!googleCalendars?.length ? "No calendars available" : "Select a calendar"} />
                        </SelectTrigger>
                        <SelectContent>
                          {googleCalendars?.map((calendar) => (
                            <SelectItem 
                              key={calendar.id} 
                              value={calendar.id}
                              data-testid={`calendar-option-${calendar.id}`}
                            >
                              {calendar.summary} {calendar.primary && "(Primary)"}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    <Button
                      size="icon"
                      variant="outline"
                      onClick={() => refetchCalendars()}
                      disabled={calendarsLoading}
                      className="shrink-0"
                      title="Refresh calendars"
                      data-testid="button-refresh-calendars"
                    >
                      <RefreshCw className={`h-4 w-4 ${calendarsLoading ? 'animate-spin' : ''}`} />
                    </Button>
                  </div>
                  {googleCalendarConnection.selectedCalendarName && (
                    <p className="text-xs text-muted-foreground">
                      Currently showing: {googleCalendarConnection.selectedCalendarName}
                    </p>
                  )}
                  {!googleCalendarConnection.selectedCalendarId && !calendarsLoading && googleCalendars?.length && (
                    <p className="text-xs text-yellow-400">
                      Please select a calendar to display events
                    </p>
                  )}
                  {selectGoogleCalendar.isPending && (
                    <p className="text-xs text-blue-400 flex items-center gap-1">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Saving selection...
                    </p>
                  )}
                </div>

                <Button 
                  variant="outline" 
                  onClick={() => disconnectGoogleCalendar.mutate()}
                  disabled={disconnectGoogleCalendar.isPending}
                  className="border-red-600 text-red-400 hover:bg-red-900/20"
                  data-testid="button-disconnect-google-calendar"
                >
                  {disconnectGoogleCalendar.isPending ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : null}
                  Disconnect Google Calendar
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 bg-gray-400 rounded-full"></div>
                  <span className="text-sm text-muted-foreground">Not connected</span>
                </div>
                <Button 
                  onClick={() => connectGoogleCalendar.mutate()}
                  disabled={connectGoogleCalendar.isPending}
                  className="bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600"
                  data-testid="button-connect-google-calendar"
                >
                  {connectGoogleCalendar.isPending ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Calendar className="h-4 w-4 mr-2" />
                  )}
                  {connectGoogleCalendar.isPending ? "Connecting..." : "Connect Google Calendar"}
                </Button>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Your Google Calendar events will appear in blue on the calendar page alongside your todos and goals. Read-only access.
            </p>
            
            {/* Setup Instructions Collapsible */}
            {setupInfo && (
              <Collapsible open={showSetupInstructions} onOpenChange={setShowSetupInstructions}>
                <CollapsibleTrigger asChild>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="w-full justify-start text-blue-400 hover:text-blue-300 hover:bg-blue-900/20"
                  >
                    <Info className="h-4 w-4 mr-2" />
                    {showSetupInstructions ? 'Hide Setup Instructions' : 'Show Setup Instructions'}
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent className="mt-3 space-y-3">
                  <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4 space-y-3">
                    <h4 className="text-sm font-semibold text-foreground">Google Cloud Console Setup</h4>
                    
                    <div className="space-y-2">
                      <p className="text-xs text-muted-foreground">{setupInfo.instructions.step1}</p>
                      <p className="text-xs text-muted-foreground">{setupInfo.instructions.step2}</p>
                      <p className="text-xs text-muted-foreground">{setupInfo.instructions.step3}</p>
                      <p className="text-xs text-muted-foreground">{setupInfo.instructions.step4}</p>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-xs font-semibold text-foreground">Authorized Redirect URI:</Label>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 text-xs bg-slate-900 border border-slate-600 rounded px-2 py-1.5 text-blue-300 font-mono break-all">
                          {setupInfo.redirectUri}
                        </code>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={copyRedirectUri}
                          className="shrink-0"
                        >
                          {copiedRedirectUri ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        </Button>
                      </div>
                    </div>

                    <div className="bg-yellow-900/20 border border-yellow-700/50 rounded p-3">
                      <p className="text-xs text-yellow-300">
                        <strong>Important:</strong> {setupInfo.instructions.note}
                      </p>
                    </div>

                    <p className="text-xs text-muted-foreground">{setupInfo.instructions.step6}</p>
                  </div>
                </CollapsibleContent>
              </Collapsible>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Limitless AI Integration */}
      <Card className="bg-gradient-to-br from-slate-900/50 to-slate-800/50 border-slate-700/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mic className="h-5 w-5" />
            Limitless AI Pendant
          </CardTitle>
          <CardDescription>
            Connect your Limitless AI pendant to view and manage your recorded conversations
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {isLimitlessConnected ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 bg-green-500 rounded-full"></div>
                  <span className="text-sm font-medium text-green-400">Connected to Limitless</span>
                </div>
                <div className="flex gap-2">
                  <Link href="/limitless">
                    <Button 
                      className="bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600"
                      data-testid="button-view-lifelogs"
                    >
                      <Mic className="h-4 w-4 mr-2" />
                      View Lifelogs
                    </Button>
                  </Link>
                  <Button 
                    variant="outline" 
                    onClick={() => disconnectLimitless.mutate()}
                    disabled={disconnectLimitless.isPending}
                    className="border-red-600 text-red-400 hover:bg-red-900/20"
                    data-testid="button-disconnect-limitless"
                  >
                    {disconnectLimitless.isPending ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : null}
                    Disconnect
                  </Button>
                </div>
                
                <div className="space-y-2 pt-3 border-t border-slate-700/50">
                  <Label htmlFor="limitless-team">Default Team for Voice Commands</Label>
                  <Select
                    value={limitlessStatus?.teamId || ""}
                    onValueChange={(value) => saveLimitlessTeam.mutate(value || null)}
                    disabled={saveLimitlessTeam.isPending}
                  >
                    <SelectTrigger id="limitless-team" className="w-full">
                      <SelectValue placeholder="Select a team..." />
                    </SelectTrigger>
                    <SelectContent>
                      {teams?.map((team) => (
                        <SelectItem key={team.id} value={team.id}>
                          {team.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    When you say "ZERO" followed by a task or issue, it will be created in this team.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 bg-gray-400 rounded-full"></div>
                  <span className="text-sm text-muted-foreground">Not connected</span>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="limitless-api-key">Limitless API Key</Label>
                  <Input
                    id="limitless-api-key"
                    type="password"
                    placeholder="Enter your Limitless API key"
                    value={limitlessApiKey}
                    onChange={(e) => setLimitlessApiKey(e.target.value)}
                    data-testid="input-limitless-api-key"
                  />
                </div>
                <Button 
                  onClick={() => saveLimitlessApiKey.mutate(limitlessApiKey)}
                  disabled={saveLimitlessApiKey.isPending || !limitlessApiKey.trim()}
                  className="bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600"
                  data-testid="button-connect-limitless"
                >
                  {saveLimitlessApiKey.isPending ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Mic className="h-4 w-4 mr-2" />
                  )}
                  {saveLimitlessApiKey.isPending ? "Connecting..." : "Connect Limitless"}
                </Button>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Your Limitless pendant recordings will be accessible in the Limitless page. Get your API key from the Limitless Developer settings.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Apple Wallet Settings */}
      <AppleWalletSettings />

      {/* Location Sharing - Super Admins only */}
      {currentUser?.isSuperAdmin && (
        <Card className="bg-gradient-to-br from-slate-900/50 to-slate-800/50 border-slate-700/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5" />
              Location Sharing
            </CardTitle>
            <CardDescription>
              Control whether your location is visible to team members in the directory and presence features
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <Label htmlFor="location-sharing-toggle" className="text-sm font-medium">
                  Share my location
                </Label>
                <p className="text-xs text-muted-foreground">
                  {currentUser.shareLocation !== false
                    ? "Your city and country are visible to team members."
                    : "Your location is hidden from team members."}
                </p>
              </div>
              <Switch
                id="location-sharing-toggle"
                checked={currentUser.shareLocation !== false}
                onCheckedChange={(checked) => toggleLocationSharing.mutate(checked)}
                disabled={toggleLocationSharing.isPending}
                data-testid="toggle-location-sharing"
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Security Settings */}
      <Card className="bg-gradient-to-br from-slate-900/50 to-slate-800/50 border-slate-700/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5" />
            Security
          </CardTitle>
          <CardDescription>
            Manage your account security settings
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <Button 
              variant="outline" 
              className="border-slate-600 hover:bg-slate-700"
              onClick={() => setIsPasswordDialogOpen(true)}
              data-testid="button-change-password"
            >
              <Lock className="h-4 w-4 mr-2" />
              Change Password
            </Button>
            <p className="text-xs text-muted-foreground">
              Update your account password to keep your account secure
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Password Change Dialog */}
      <Dialog open={isPasswordDialogOpen} onOpenChange={setIsPasswordDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Lock className="h-5 w-5" />
              Change Password
            </DialogTitle>
            <DialogDescription>
              Enter your current password and choose a new password.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="current-password">Current Password</Label>
              <div className="relative">
                <Input
                  id="current-password"
                  type={showCurrentPassword ? "text" : "password"}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  data-testid="input-current-password"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                  onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                >
                  {showCurrentPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-password">New Password</Label>
              <div className="relative">
                <Input
                  id="new-password"
                  type={showNewPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password (min 6 characters)"
                  data-testid="input-new-password"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                >
                  {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirm New Password</Label>
              <div className="relative">
                <Input
                  id="confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  data-testid="input-confirm-password"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            {newPassword && confirmPassword && newPassword !== confirmPassword && (
              <p className="text-sm text-red-500">Passwords do not match</p>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setIsPasswordDialogOpen(false);
                setCurrentPassword("");
                setNewPassword("");
                setConfirmPassword("");
              }}
              data-testid="button-cancel-password"
            >
              Cancel
            </Button>
            <Button
              onClick={handlePasswordChange}
              disabled={changePassword.isPending || !currentPassword || !newPassword || !confirmPassword || newPassword !== confirmPassword}
              data-testid="button-submit-password"
            >
              {changePassword.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Changing...
                </>
              ) : (
                "Change Password"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
          </div>
        </main>
      </div>
    </div>
  );
}
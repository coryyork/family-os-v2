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
import { Camera, User, Loader2, Bot, Calendar, Info, Copy, Check, Mic, MessageSquare } from "lucide-react";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { Team } from "@shared/schema";
import EmailToTodoSettings from "@/components/email-to-todo-settings";
import NotificationPreferences from "@/components/notification-preferences";
import { apiRequest } from "@/lib/queryClient";

interface User {
  id: string;
  name: string;
  username: string;
  profilePhotoPath?: string;
}

interface GoogleCalendarConnection {
  connected: boolean;
  selectedCalendarId?: string;
  selectedCalendarName?: string;
}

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
  const [googleChatTeamId, setGoogleChatTeamId] = useState<string>("");
  const [googleChatWebhookUrl, setGoogleChatWebhookUrl] = useState<string>("");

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

  // Google Calendar connect mutation
  const connectGoogleCalendar = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/google-calendar/connect", {
        method: "GET",
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to get auth URL");
      const { authUrl } = await response.json();
      
      // Open OAuth popup
      const popup = window.open(authUrl, "google-auth", "width=500,height=600");
      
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

  // Google Chat webhook save mutation
  const saveGoogleChatWebhook = useMutation({
    mutationFn: async ({ teamId, webhookUrl }: { teamId: string; webhookUrl: string | null }) => {
      return await apiRequest(`/api/teams/${teamId}`, {
        method: "PATCH",
        body: JSON.stringify({ googleChatWebhookUrl: webhookUrl }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
      toast({
        title: "Google Chat Webhook Updated",
        description: "Team notification settings have been saved.",
      });
    },
    onError: (error) => {
      toast({
        title: "Failed to Save",
        description: error instanceof Error ? error.message : "Failed to update webhook URL",
        variant: "destructive",
      });
    },
  });

  // Google Chat webhook test mutation
  const testGoogleChatWebhook = useMutation({
    mutationFn: async (teamId: string) => {
      const response = await fetch(`/api/teams/${teamId}/test-google-chat-webhook`, {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to send test message");
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Test Message Sent",
        description: "Check your Google Chat space for the test notification.",
      });
    },
    onError: (error) => {
      toast({
        title: "Test Failed",
        description: error instanceof Error ? error.message : "Failed to send test message",
        variant: "destructive",
      });
    },
  });

  // Fetch Limitless connection status
  const { data: limitlessStatus } = useQuery<{ connected: boolean; hasApiKey: boolean }>({
    queryKey: ["/api/limitless/settings"],
  });

  // Update connection status when data changes
  useEffect(() => {
    if (limitlessStatus) {
      setIsLimitlessConnected(limitlessStatus.connected);
    }
  }, [limitlessStatus]);

  // Update Google Chat webhook URL when team changes
  useEffect(() => {
    if (googleChatTeamId && teams) {
      const selectedTeam = teams.find(t => t.id === googleChatTeamId);
      if (selectedTeam) {
        setGoogleChatWebhookUrl(selectedTeam.googleChatWebhookUrl || "");
      }
    }
  }, [googleChatTeamId, teams]);

  // Filter teams where user is leader or admin
  const managableTeams = teams?.filter(team => 
    user?.role === 'company_admin' || team.leaderId === user?.id
  ) || [];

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
            onNewItem={() => console.log("New item clicked")} 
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
          onNewItem={() => console.log("New item clicked")} 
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

      {/* Notification Preferences */}
      <NotificationPreferences />

      {/* Email to Todo Settings */}
      <EmailToTodoSettings />

      {/* Google Calendar Integration */}
      <Card className="bg-gradient-to-br from-slate-900/50 to-slate-800/50 border-slate-700/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5" />
            Google Calendar Integration
          </CardTitle>
          <CardDescription>
            Connect your Google Calendar to view events alongside your todos and goals
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {googleCalendarConnection?.connected ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 bg-green-500 rounded-full"></div>
                  <span className="text-sm font-medium text-green-400">Connected to Google Calendar</span>
                </div>
                {googleCalendarConnection.selectedCalendarName && (
                  <p className="text-sm text-muted-foreground">
                    Selected calendar: {googleCalendarConnection.selectedCalendarName}
                  </p>
                )}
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

      {/* Team Integrations - Google Chat */}
      <Card className="bg-gradient-to-br from-slate-900/50 to-slate-800/50 border-slate-700/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5" />
            Team Integrations
          </CardTitle>
          <CardDescription>
            Configure integrations for your teams (team leaders and company admins only)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {managableTeams.length > 0 ? (
              <>
                <div className="space-y-2">
                  <Label htmlFor="google-chat-team-select">Select Team</Label>
                  <Select 
                    value={googleChatTeamId} 
                    onValueChange={setGoogleChatTeamId}
                  >
                    <SelectTrigger id="google-chat-team-select" data-testid="select-google-chat-team">
                      <SelectValue placeholder="Choose a team to configure..." />
                    </SelectTrigger>
                    <SelectContent>
                      {managableTeams.map((team) => (
                        <SelectItem key={team.id} value={team.id}>
                          {team.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {googleChatTeamId && (
                  <div className="space-y-4 pt-2 border-t border-slate-700">
                    <div className="space-y-2">
                      <Label htmlFor="google-chat-webhook-url" className="flex items-center gap-2">
                        Google Chat Webhook URL
                        <span className="text-xs text-muted-foreground font-normal">(optional)</span>
                      </Label>
                      <Input
                        id="google-chat-webhook-url"
                        type="url"
                        placeholder="https://chat.googleapis.com/v1/spaces/..."
                        value={googleChatWebhookUrl}
                        onChange={(e) => setGoogleChatWebhookUrl(e.target.value)}
                        className="bg-slate-800/50 border-slate-600 font-mono text-sm"
                        data-testid="input-google-chat-webhook-url"
                      />
                      <p className="text-xs text-muted-foreground">
                        Team notifications (todos, mentions, issues) will be sent to this Google Chat space. 
                        <a 
                          href="https://developers.google.com/workspace/chat/quickstart/webhooks" 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="text-blue-400 hover:text-blue-300 ml-1"
                        >
                          Learn how to get a webhook URL →
                        </a>
                      </p>
                    </div>

                    <div className="flex gap-2">
                      <Button 
                        onClick={() => saveGoogleChatWebhook.mutate({ 
                          teamId: googleChatTeamId, 
                          webhookUrl: googleChatWebhookUrl.trim() || null 
                        })}
                        disabled={saveGoogleChatWebhook.isPending}
                        className="bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600"
                        data-testid="button-save-google-chat-webhook"
                      >
                        {saveGoogleChatWebhook.isPending ? (
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        ) : null}
                        Save Webhook
                      </Button>

                      {googleChatWebhookUrl.trim() && (
                        <Button 
                          onClick={() => testGoogleChatWebhook.mutate(googleChatTeamId)}
                          disabled={testGoogleChatWebhook.isPending}
                          variant="outline"
                          className="border-green-600 text-green-400 hover:bg-green-900/20"
                          data-testid="button-test-google-chat-webhook"
                        >
                          {testGoogleChatWebhook.isPending ? (
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          ) : null}
                          Test Webhook
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="text-sm text-muted-foreground">
                You need to be a team leader or company admin to configure team integrations.
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Security Settings */}
      <Card className="bg-gradient-to-br from-slate-900/50 to-slate-800/50 border-slate-700/50">
        <CardHeader>
          <CardTitle>Security</CardTitle>
          <CardDescription>
            Manage your account security settings
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <Button variant="outline" className="border-slate-600 hover:bg-slate-700">
              Change Password
            </Button>
            <p className="text-xs text-muted-foreground">
              Password changes require administrator approval
            </p>
          </div>
        </CardContent>
      </Card>
          </div>
        </main>
      </div>
    </div>
  );
}
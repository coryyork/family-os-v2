import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Camera, User, Loader2, Bot, Calendar } from "lucide-react";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { Team } from "@shared/schema";
import EmailToTodoSettings from "@/components/email-to-todo-settings";
import { VoiceDiagnostics } from "@/components/voice-diagnostics";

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

  // Get current user data
  const { data: currentUser } = useQuery<User>({
    queryKey: ["/api/user"],
  });

  // Google Calendar connection status
  const { data: googleCalendarConnection, refetch: refetchGoogleCalendar } = useQuery<GoogleCalendarConnection>({
    queryKey: ["/api/google-calendar/connection"],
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
              Customize Zero's behavior, enable voice chat, and manage your knowledge base
            </p>
          </div>
        </CardContent>
      </Card>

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
          </div>
        </CardContent>
      </Card>

      {/* Voice Diagnostics */}
      <Card className="bg-gradient-to-br from-purple-900/50 to-indigo-800/50 border-purple-700/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bot className="h-5 w-5" />
            Voice Connection Diagnostics
          </CardTitle>
          <CardDescription>
            Test voice functionality and diagnose connection issues
          </CardDescription>
        </CardHeader>
        <CardContent>
          <VoiceDiagnostics />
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
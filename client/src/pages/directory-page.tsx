import { useState, useEffect, lazy, Suspense } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation } from "@tanstack/react-query";
import { User, Team } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { usePresence } from "@/hooks/use-presence";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { ErrorBoundary } from "@/components/error-boundary";

const UserLocationsMap = lazy(() => import("@/components/directory/user-locations-map").catch(() => {
  return { default: () => <div className="mb-4 p-4 rounded-lg bg-muted text-center text-sm text-muted-foreground">Map could not be loaded. Please reload the page.</div> };
}));
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Search, Users, Mail, UserCheck, Crown, Plus, UserPlus, QrCode, Link, Copy, Check, Trash2, Clock, Circle, Key, ChevronsUpDown, MapPin, ShieldAlert, Map, Phone, Pencil, X } from "lucide-react";
import { Loader2 } from "lucide-react";

const inviteUserSchema = z.object({
  name: z.string().min(1, "Name is required"),
  username: z.string().email("Please enter a valid email address"),
  role: z.enum(["team_member", "team_leader", "company_admin"]),
  password: z.string().min(6, "Password must be at least 6 characters"),
  teamIds: z.array(z.string()).optional(),
});

type InviteUserFormData = z.infer<typeof inviteUserSchema>;

export default function DirectoryPage() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const { onlineUsers } = usePresence();
  const [selectedTeamId, setSelectedTeamId] = useState<string>(() => {
    // Initialize from localStorage if available
    return localStorage.getItem('selectedTeamId') || "";
  });
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [showInviteDialog, setShowInviteDialog] = useState(false);
  const [selectedQRTeamId, setSelectedQRTeamId] = useState<string>("");
  const [linkCopied, setLinkCopied] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [userToDelete, setUserToDelete] = useState<User | null>(null);
  const [reassignToUserId, setReassignToUserId] = useState<string>("");
  const [reassignSearchQuery, setReassignSearchQuery] = useState<string>("");
  const [reassignDropdownOpen, setReassignDropdownOpen] = useState(false);
  const [showResetPasswordDialog, setShowResetPasswordDialog] = useState(false);
  const [userToResetPassword, setUserToResetPassword] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Fetch user's teams for sidebar
  const { data: teams, isLoading: teamsLoading } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  // Fetch all users in the company
  const { data: companyUsers, isLoading: usersLoading } = useQuery<User[]>({
    queryKey: ["/api/companies", user?.companyId, "users"],
    enabled: !!user?.companyId,
  });

  // Fetch all teams in the company for team selection
  const { data: companyTeams } = useQuery<Team[]>({
    queryKey: ["/api/companies", user?.companyId, "teams"],
    enabled: !!user?.companyId,
  });

  // Fetch QR code for selected team
  const { data: qrCodeData } = useQuery<{ qrCode: string }>({
    queryKey: ["/api/teams", selectedQRTeamId, "qr"],
    enabled: !!selectedQRTeamId,
  });

  // Handle team selection with persistence
  const handleTeamChange = (teamId: string) => {
    setSelectedTeamId(teamId);
    localStorage.setItem('selectedTeamId', teamId);
  };

  // Validate stored team on app load (but don't auto-select)
  useEffect(() => {
    console.log("Directory page validation - Teams:", teams?.length, "Loading:", teamsLoading, "Selected:", selectedTeamId);
    // Only validate if teams are fully loaded and we have a selected team
    if (!teamsLoading && teams?.length && selectedTeamId) {
      // Check if stored team still exists in user's teams
      const teamExists = teams.some(team => team.id === selectedTeamId);
      console.log("Directory page - Team exists check:", teamExists, "for team:", selectedTeamId);
      if (!teamExists) {
        console.log("Directory page - Clearing invalid team selection:", selectedTeamId, "Available teams:", teams.map(t => ({id: t.id, name: t.name})));
        // Clear invalid selection but don't auto-select
        setSelectedTeamId("");
        localStorage.removeItem('selectedTeamId');
      }
    }
  }, [teams?.length, teamsLoading]); // Add teamsLoading to prevent validation during loading

  // Filter users based on search query
  const filteredUsers = companyUsers?.filter(companyUser =>
    companyUser.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    companyUser.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (companyUser.role || '').toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  const getUserInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const getRoleBadgeVariant = (role: string) => {
    switch (role) {
      case "company_admin":
        return "default" as const;
      case "team_leader":
        return "secondary" as const;
      default:
        return "outline" as const;
    }
  };

  const formatRole = (role: string) => {
    return role.split('_').map(word => 
      word.charAt(0).toUpperCase() + word.slice(1)
    ).join(' ');
  };

  const formatLastSeen = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInMinutes = Math.floor((now.getTime() - date.getTime()) / (1000 * 60));
    
    if (diffInMinutes < 1) return 'just now';
    if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
    
    const diffInHours = Math.floor(diffInMinutes / 60);
    if (diffInHours < 24) return `${diffInHours}h ago`;
    
    const diffInDays = Math.floor(diffInHours / 24);
    if (diffInDays < 7) return `${diffInDays}d ago`;
    
    // For longer periods, show the actual date
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
    });
  };

  const inviteForm = useForm<InviteUserFormData>({
    resolver: zodResolver(inviteUserSchema),
    defaultValues: {
      name: "",
      username: "",
      role: "team_member",
      password: "",
      teamIds: [],
    },
  });

  const inviteUserMutation = useMutation({
    mutationFn: async (data: InviteUserFormData) => {
      const res = await apiRequest("POST", "/api/invite-user", {
        ...data,
        companyId: user?.companyId,
      });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/companies", user?.companyId, "users"] });
      setShowInviteDialog(false);
      inviteForm.reset();
      toast({
        title: "Success",
        description: "User invited successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const deleteUserMutation = useMutation({
    mutationFn: async ({ userId, reassignTo }: { userId: string; reassignTo: string }) => {
      const res = await apiRequest("DELETE", `/api/users/${userId}`, { reassignTo });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/companies", user?.companyId, "users"] });
      setShowDeleteDialog(false);
      setUserToDelete(null);
      setReassignToUserId("");
      toast({
        title: "Success",
        description: "User deleted successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete user",
        variant: "destructive",
      });
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: string }) => {
      const res = await apiRequest("PATCH", `/api/users/${userId}/role`, { role });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/companies", user?.companyId, "users"] });
      toast({
        title: "Success",
        description: "User role updated successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update user role",
        variant: "destructive",
      });
    },
  });

  const [editingPhoneUserId, setEditingPhoneUserId] = useState<string | null>(null);
  const [editingPhoneValue, setEditingPhoneValue] = useState("");

  const updatePhoneMutation = useMutation({
    mutationFn: async ({ userId, phoneNumber }: { userId: string; phoneNumber: string }) => {
      const res = await apiRequest("PUT", `/api/admin/users/${userId}/phone`, { phoneNumber });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/companies", user?.companyId, "users"] });
      setEditingPhoneUserId(null);
      setEditingPhoneValue("");
      toast({
        title: "Success",
        description: "Phone number updated successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update phone number",
        variant: "destructive",
      });
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: async ({ userId, password }: { userId: string; password: string }) => {
      const res = await apiRequest("POST", `/api/users/${userId}/reset-password`, { password });
      return await res.json();
    },
    onSuccess: () => {
      // Invalidate user cache to ensure fresh data
      queryClient.invalidateQueries({ queryKey: ["/api/companies", user?.companyId, "users"] });
      setShowResetPasswordDialog(false);
      setUserToResetPassword(null);
      setNewPassword("");
      setConfirmPassword("");
      toast({
        title: "Password Reset",
        description: "The user's password has been reset successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to reset password",
        variant: "destructive",
      });
    },
  });

  const onInviteUser = (data: InviteUserFormData) => {
    inviteUserMutation.mutate(data);
  };

  const getShareableLink = (teamId: string) => {
    // Use the actual Replit app URL in production, localhost in development
    const baseUrl = window.location.hostname === 'localhost' 
      ? window.location.origin 
      : `https://${window.location.hostname}`;
    return `${baseUrl}/team-invite/${teamId}`;
  };

  const copyLinkToClipboard = async (teamId: string) => {
    const link = getShareableLink(teamId);
    try {
      await navigator.clipboard.writeText(link);
      setLinkCopied(true);
      toast({
        title: "Link copied!",
        description: "The shareable team link has been copied to your clipboard",
      });
      setTimeout(() => setLinkCopied(false), 2000);
    } catch (error) {
      toast({
        title: "Failed to copy",
        description: "Could not copy link to clipboard",
        variant: "destructive",
      });
    }
  };

  if (teamsLoading || usersLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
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
          onTeamChange={handleTeamChange}
        />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-6xl mx-auto space-y-4 sm:space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Directory</h1>
                <p className="text-muted-foreground mt-1 text-sm sm:text-base">
                  All users in your organization
                </p>
              </div>
              
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4">
                <div className="flex items-center space-x-2 text-muted-foreground">
                  <Users className="h-5 w-5" />
                  <span className="text-sm font-medium">
                    {filteredUsers.length} user{filteredUsers.length !== 1 ? 's' : ''}
                  </span>
                </div>
                
                <Dialog open={showInviteDialog} onOpenChange={setShowInviteDialog}>
                  <DialogTrigger asChild>
                    <Button data-testid="button-invite-user">
                      <UserPlus className="h-4 w-4 mr-2" />
                      Invite User
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Invite New User</DialogTitle>
                      <DialogDescription>
                        Add a new user to your organization
                      </DialogDescription>
                    </DialogHeader>
                    
                    <Form {...inviteForm}>
                      <form onSubmit={inviteForm.handleSubmit(onInviteUser)} className="space-y-4">
                        <FormField
                          control={inviteForm.control}
                          name="name"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Full Name</FormLabel>
                              <FormControl>
                                <Input 
                                  placeholder="Enter full name" 
                                  data-testid="input-invite-name"
                                  {...field} 
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        
                        <FormField
                          control={inviteForm.control}
                          name="username"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Email Address</FormLabel>
                              <FormControl>
                                <Input 
                                  type="email"
                                  placeholder="Enter email address" 
                                  data-testid="input-invite-email"
                                  {...field} 
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        
                        <FormField
                          control={inviteForm.control}
                          name="role"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Role</FormLabel>
                              <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <FormControl>
                                  <SelectTrigger data-testid="select-invite-role">
                                    <SelectValue placeholder="Select a role" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  <SelectItem value="team_member">Team Member</SelectItem>
                                  <SelectItem value="team_leader">Team Leader</SelectItem>
                                  <SelectItem value="company_admin">Company Admin</SelectItem>
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        
                        <FormField
                          control={inviteForm.control}
                          name="teamIds"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Teams (Optional)</FormLabel>
                              <FormControl>
                                <Select
                                  onValueChange={(value) => {
                                    const currentTeams = field.value || [];
                                    if (currentTeams.includes(value)) {
                                      field.onChange(currentTeams.filter(id => id !== value));
                                    } else {
                                      field.onChange([...currentTeams, value]);
                                    }
                                  }}
                                >
                                  <SelectTrigger data-testid="select-invite-teams">
                                    <SelectValue placeholder={
                                      field.value?.length 
                                        ? `${field.value.length} team${field.value.length > 1 ? 's' : ''} selected`
                                        : "Select teams to join"
                                    } />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {companyTeams?.map((team) => {
                                      const isSelected = field.value?.includes(team.id) || false;
                                      return (
                                        <SelectItem key={team.id} value={team.id}>
                                          <div className="flex items-center space-x-2">
                                            <div className={`w-3 h-3 rounded border ${
                                              isSelected 
                                                ? 'bg-primary border-primary' 
                                                : 'border-muted-foreground'
                                            }`}>
                                              {isSelected && (
                                                <div className="w-full h-full flex items-center justify-center text-primary-foreground text-xs">✓</div>
                                              )}
                                            </div>
                                            <span>{team.name}</span>
                                          </div>
                                        </SelectItem>
                                      );
                                    })}
                                  </SelectContent>
                                </Select>
                              </FormControl>
                              <FormMessage />
                              {field.value?.length ? (
                                <div className="flex flex-wrap gap-1 mt-2">
                                  {field.value.map((teamId) => {
                                    const team = companyTeams?.find(t => t.id === teamId);
                                    return team ? (
                                      <Badge key={teamId} variant="secondary" className="text-xs">
                                        {team.name}
                                        <button
                                          type="button"
                                          onClick={() => {
                                            field.onChange(field.value?.filter(id => id !== teamId));
                                          }}
                                          className="ml-1 hover:text-destructive"
                                        >
                                          ×
                                        </button>
                                      </Badge>
                                    ) : null;
                                  })}
                                </div>
                              ) : null}
                            </FormItem>
                          )}
                        />
                        
                        <FormField
                          control={inviteForm.control}
                          name="password"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Temporary Password</FormLabel>
                              <FormControl>
                                <Input 
                                  type="password"
                                  placeholder="Create temporary password" 
                                  data-testid="input-invite-password"
                                  {...field} 
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        
                        <div className="flex justify-end space-x-2">
                          <Button 
                            type="button" 
                            variant="outline" 
                            onClick={() => setShowInviteDialog(false)}
                            data-testid="button-cancel-invite"
                          >
                            Cancel
                          </Button>
                          <Button 
                            type="submit" 
                            disabled={inviteUserMutation.isPending}
                            data-testid="button-submit-invite"
                          >
                            {inviteUserMutation.isPending ? (
                              <Loader2 className="h-4 w-4 animate-spin mr-2" />
                            ) : null}
                            Invite User
                          </Button>
                        </div>
                      </form>
                    </Form>
                  </DialogContent>
                </Dialog>
              </div>
            </div>

            {/* Search Bar and QR Code Section */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
              <Card className="lg:col-span-2">
                <CardContent className="p-6">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search by name, email, or role..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10"
                      data-testid="input-search-users"
                    />
                  </div>
                </CardContent>
              </Card>
              
              {/* QR Code and Shareable Link Display */}
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-center space-x-2">
                    <QrCode className="h-5 w-5 text-primary" />
                    <CardTitle className="text-lg">Team Invite</CardTitle>
                  </div>
                  <CardDescription>
                    Select a team to get its QR code and shareable link
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <Select 
                      value={selectedQRTeamId} 
                      onValueChange={(value) => {
                        setSelectedQRTeamId(value);
                        setLinkCopied(false);
                      }}
                      data-testid="select-qr-team"
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Choose a team" />
                      </SelectTrigger>
                      <SelectContent>
                        {companyTeams?.map((team) => (
                          <SelectItem key={team.id} value={team.id}>
                            {team.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    
                    {selectedQRTeamId && (
                      <div className="space-y-4">
                        {/* QR Code */}
                        <div className="flex flex-col items-center space-y-2">
                          {qrCodeData?.qrCode ? (
                            <div className="bg-white p-3 rounded-lg border">
                              <img 
                                src={qrCodeData.qrCode} 
                                alt="Team QR Code" 
                                className="w-24 h-24"
                                data-testid="img-team-qr"
                                onLoad={() => console.log('QR image loaded successfully')}
                                onError={(e) => {
                                  console.error('QR image failed to load:', e);
                                  console.error('QR data:', qrCodeData?.qrCode?.substring(0, 100));
                                }}
                              />
                            </div>
                          ) : (
                            <div className="flex items-center justify-center w-24 h-24 bg-muted rounded-lg">
                              <Loader2 className="h-4 w-4 animate-spin" />
                            </div>
                          )}
                          {companyTeams && (
                            <p className="text-xs text-muted-foreground text-center">
                              {companyTeams.find(t => t.id === selectedQRTeamId)?.name}
                            </p>
                          )}
                        </div>
                        
                        {/* Shareable Link */}
                        <div className="space-y-2">
                          <div className="flex items-center space-x-1">
                            <Link className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm font-medium">Shareable Link</span>
                          </div>
                          <div className="flex items-center space-x-2">
                            <Input
                              value={getShareableLink(selectedQRTeamId)}
                              readOnly
                              className="text-xs flex-1 min-w-0"
                              data-testid="input-shareable-link"
                            />
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => copyLinkToClipboard(selectedQRTeamId)}
                              data-testid="button-copy-link"
                              className="flex-shrink-0"
                            >
                              {linkCopied ? (
                                <Check className="h-3 w-3 text-green-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </Button>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Share this link to invite people to the team
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Admin-Only User Locations Map */}
            {(user?.role === 'company_admin' || user?.role === 'super_admin') && (
              <ErrorBoundary fallback={<div className="mb-4 p-4 rounded-lg bg-muted text-center text-sm text-muted-foreground">Map could not be loaded. Please reload the page.</div>}>
                <Suspense fallback={<div className="mb-4 h-[400px] rounded-lg bg-muted animate-pulse" />}>
                  <UserLocationsMap users={filteredUsers} onlineUsers={onlineUsers} />
                </Suspense>
              </ErrorBoundary>
            )}

            {/* Users Grid */}
            {filteredUsers.length === 0 ? (
              <Card>
                <CardContent className="p-4 sm:p-8">
                  <div className="text-center">
                    <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <h3 className="text-lg font-semibold text-foreground mb-2">
                      {searchQuery ? "No users found" : "No users yet"}
                    </h3>
                    <p className="text-muted-foreground">
                      {searchQuery 
                        ? "Try adjusting your search criteria" 
                        : "Users will appear here when they join your organization"
                      }
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                {filteredUsers.map((companyUser, index) => {
                  const isCurrentUser = companyUser.id === user?.id;
                  
                  return (
                    <Card 
                      key={companyUser.id} 
                      data-testid={`card-user-${index}`}
                      className="cursor-pointer hover:shadow-md transition-shadow"
                      onClick={() => setLocation(`/profile/${companyUser.id}`)}
                    >
                      <CardHeader className="pb-3">
                        <div className="flex items-center space-x-3">
                          <Avatar className="h-12 w-12">
                            <AvatarImage 
                              src={`/api/avatar/${companyUser.id}`} 
                              alt={companyUser.name}
                            />
                            <AvatarFallback className="text-sm font-medium">
                              {getUserInitials(companyUser.name)}
                            </AvatarFallback>
                          </Avatar>
                          
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center space-x-2">
                              <CardTitle className="text-lg font-semibold truncate" data-testid={`text-user-name-${index}`}>
                                {companyUser.name}
                              </CardTitle>
                              {isCurrentUser && (
                                <Badge variant="secondary" className="text-xs" data-testid={`badge-current-user-${index}`}>
                                  You
                                </Badge>
                              )}
                              {companyUser.role === "company_admin" && (
                                <Crown className="h-4 w-4 text-yellow-600" data-testid={`icon-admin-${index}`} />
                              )}
                            </div>
                            
                            <div className="flex items-center space-x-1 mt-1">
                              <Mail className="h-3 w-3 text-muted-foreground" />
                              <CardDescription className="truncate text-sm" data-testid={`text-user-email-${index}`}>
                                {companyUser.username}
                              </CardDescription>
                            </div>
                            {editingPhoneUserId === companyUser.id ? (
                              <div className="flex items-center space-x-1 mt-0.5" onClick={(e) => e.stopPropagation()}>
                                <Phone className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                                <Input
                                  value={editingPhoneValue}
                                  onChange={(e) => setEditingPhoneValue(e.target.value)}
                                  placeholder="+1 555 123 4567"
                                  className="h-6 text-xs w-[160px] px-1.5"
                                  autoFocus
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      updatePhoneMutation.mutate({ userId: companyUser.id, phoneNumber: editingPhoneValue });
                                    }
                                    if (e.key === 'Escape') {
                                      setEditingPhoneUserId(null);
                                      setEditingPhoneValue("");
                                    }
                                  }}
                                />
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-5 w-5 p-0"
                                  disabled={updatePhoneMutation.isPending}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updatePhoneMutation.mutate({ userId: companyUser.id, phoneNumber: editingPhoneValue });
                                  }}
                                >
                                  <Check className="h-3 w-3 text-green-600" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-5 w-5 p-0"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingPhoneUserId(null);
                                    setEditingPhoneValue("");
                                  }}
                                >
                                  <X className="h-3 w-3 text-muted-foreground" />
                                </Button>
                              </div>
                            ) : (
                              <div className="flex items-center space-x-1 mt-0.5 group/phone">
                                <Phone className="h-3 w-3 text-muted-foreground" />
                                {companyUser.phoneNumber ? (
                                  <CardDescription className="truncate text-sm" data-testid={`text-user-phone-${index}`}>
                                    {companyUser.phoneNumber}
                                  </CardDescription>
                                ) : (
                                  <CardDescription className="text-xs italic text-muted-foreground/60">
                                    No phone
                                  </CardDescription>
                                )}
                                {(user?.role === "company_admin" || user?.role === "super_admin") && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-4 w-4 p-0 opacity-0 group-hover/phone:opacity-100 transition-opacity"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditingPhoneUserId(companyUser.id);
                                      setEditingPhoneValue(companyUser.phoneNumber || "");
                                    }}
                                  >
                                    <Pencil className="h-2.5 w-2.5 text-muted-foreground" />
                                  </Button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </CardHeader>
                      
                      <CardContent className="pt-0">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <UserCheck className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm text-muted-foreground">Role</span>
                          </div>
                          
                          {user?.role === "company_admin" && !isCurrentUser ? (
                            <Select
                              value={companyUser.role || 'team_member'}
                              onValueChange={(newRole) => {
                                updateRoleMutation.mutate({ userId: companyUser.id, role: newRole });
                              }}
                              disabled={updateRoleMutation.isPending}
                            >
                              <SelectTrigger 
                                className="h-7 w-[130px] text-xs"
                                data-testid={`select-user-role-${index}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent onClick={(e) => e.stopPropagation()}>
                                <SelectItem value="company_admin">Company Admin</SelectItem>
                                <SelectItem value="team_leader">Team Leader</SelectItem>
                                <SelectItem value="team_member">Team Member</SelectItem>
                              </SelectContent>
                            </Select>
                          ) : (
                            <Badge 
                              variant={getRoleBadgeVariant(companyUser.role || 'team_member')}
                              className="text-xs"
                              data-testid={`badge-user-role-${index}`}
                            >
                              {formatRole(companyUser.role || 'team_member')}
                            </Badge>
                          )}
                        </div>
                        
                        {/* Presence and Last Online Information */}
                        <div className="mt-3 pt-3 border-t border-border space-y-2">
                          {/* Online Status */}
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-2">
                              <div className="flex items-center space-x-1">
                                <Circle className={`h-3 w-3 ${
                                  onlineUsers.has(companyUser.id) ? 'text-green-500 fill-green-500' : 'text-gray-400'
                                }`} />
                                <span className={`text-xs font-medium ${
                                  onlineUsers.has(companyUser.id) ? 'text-green-600 dark:text-green-400' : 'text-muted-foreground'
                                }`}>
                                  {onlineUsers.has(companyUser.id) ? 'Online' : 'Offline'}
                                </span>
                              </div>
                            </div>
                            
                            {/* Admin action buttons - only show for company admins/super admins and not for current user */}
                            {(user?.role === "company_admin" || user?.role === "super_admin") && !isCurrentUser && (
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setUserToResetPassword(companyUser);
                                    setShowResetPasswordDialog(true);
                                  }}
                                  className="h-8 w-8 p-0 text-muted-foreground hover:text-blue-600"
                                  data-testid={`button-reset-password-${index}`}
                                  title="Reset password"
                                >
                                  <Key className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setUserToDelete(companyUser);
                                    setShowDeleteDialog(true);
                                  }}
                                  className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                                  data-testid={`button-delete-user-${index}`}
                                  title="Delete user"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            )}
                          </div>
                          
                          {/* Last Online */}
                          <div className="flex items-center space-x-2">
                            <Clock className="h-3 w-3 text-muted-foreground" />
                            <span className="text-xs text-muted-foreground">
                              {onlineUsers.has(companyUser.id)
                                ? 'Currently online'
                                : (companyUser as any).lastLogin 
                                  ? `Last online ${formatLastSeen((companyUser as any).lastLogin)}`
                                  : (companyUser as any).lastSeen
                                    ? `Last seen ${formatLastSeen((companyUser as any).lastSeen)}`
                                    : companyUser.createdAt
                                      ? `Joined ${new Date(companyUser.createdAt).toLocaleDateString('en-US', {
                                          year: 'numeric',
                                          month: 'short',
                                          day: 'numeric'
                                        })}`
                                      : 'No activity data'
                              }
                            </span>
                          </div>

                          {/* Location */}
                          <div className="flex items-center space-x-2">
                            {companyUser.currentCity === 'NO_PERMISSION' ? (
                              <>
                                <ShieldAlert className="h-3 w-3 text-red-500" />
                                <span className="text-xs text-red-500 font-semibold">No Permission</span>
                              </>
                            ) : (companyUser.currentCity || companyUser.currentCountry) ? (
                              <>
                                <MapPin className="h-3 w-3 text-muted-foreground" />
                                <span className="text-xs text-muted-foreground">
                                  {companyUser.currentCity}{companyUser.currentCountry ? `, ${companyUser.currentCountry}` : ''}
                                </span>
                              </>
                            ) : (
                              <>
                                <MapPin className="h-3 w-3 text-muted-foreground" />
                                <span className="text-xs text-muted-foreground">Location unknown</span>
                              </>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Delete User Confirmation Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={(open) => {
        setShowDeleteDialog(open);
        if (!open) {
          setReassignSearchQuery("");
          setReassignDropdownOpen(false);
        }
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete User</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete {userToDelete?.name}? This action cannot be undone.
              All their assigned work (todos, issues, goals, and team leadership) will be reassigned to another user.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium">Reassign work to:</label>
              <div className="relative mt-2" data-testid="select-reassign-user">
                <button
                  type="button"
                  onClick={() => setReassignDropdownOpen(!reassignDropdownOpen)}
                  className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                >
                  <span className={reassignToUserId ? "text-foreground" : "text-muted-foreground"}>
                    {reassignToUserId
                      ? (() => {
                          const selected = companyUsers?.find(u => u.id === reassignToUserId);
                          return selected ? `${selected.name} (${selected.username})` : "Select a team member";
                        })()
                      : "Select a team member"}
                  </span>
                  <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
                </button>
                {reassignDropdownOpen && (
                  <div className="absolute z-50 mt-1 w-full rounded-md border bg-popover shadow-lg">
                    <div className="p-2">
                      <div className="flex items-center border rounded-md px-2">
                        <Search className="h-4 w-4 shrink-0 opacity-50 mr-2" />
                        <input
                          type="text"
                          placeholder="Search team members..."
                          value={reassignSearchQuery}
                          onChange={(e) => setReassignSearchQuery(e.target.value)}
                          className="flex h-9 w-full bg-transparent py-2 text-sm outline-none placeholder:text-muted-foreground"
                          autoFocus
                        />
                      </div>
                    </div>
                    <div className="max-h-48 overflow-y-auto p-1">
                      {companyUsers
                        ?.filter(u => u.id !== userToDelete?.id)
                        .filter(u => {
                          if (!reassignSearchQuery) return true;
                          const q = reassignSearchQuery.toLowerCase();
                          return u.name?.toLowerCase().includes(q) || u.username?.toLowerCase().includes(q);
                        })
                        .map((companyUser) => (
                          <button
                            key={companyUser.id}
                            type="button"
                            onClick={() => {
                              setReassignToUserId(companyUser.id);
                              setReassignDropdownOpen(false);
                              setReassignSearchQuery("");
                            }}
                            className={`flex w-full items-center rounded-sm px-2 py-1.5 text-sm cursor-pointer hover:bg-accent hover:text-accent-foreground ${
                              reassignToUserId === companyUser.id ? "bg-accent" : ""
                            }`}
                          >
                            <Check className={`mr-2 h-4 w-4 ${reassignToUserId === companyUser.id ? "opacity-100" : "opacity-0"}`} />
                            {companyUser.name} ({companyUser.username})
                          </button>
                        ))}
                      {companyUsers?.filter(u => u.id !== userToDelete?.id).filter(u => {
                        if (!reassignSearchQuery) return true;
                        const q = reassignSearchQuery.toLowerCase();
                        return u.name?.toLowerCase().includes(q) || u.username?.toLowerCase().includes(q);
                      }).length === 0 && (
                        <div className="py-6 text-center text-sm text-muted-foreground">No team member found.</div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="flex gap-3 mt-6">
            <Button
              variant="outline"
              onClick={() => setShowDeleteDialog(false)}
              className="flex-1"
              data-testid="button-cancel-delete"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (userToDelete && reassignToUserId) {
                  deleteUserMutation.mutate({ userId: userToDelete.id, reassignTo: reassignToUserId });
                }
              }}
              disabled={deleteUserMutation.isPending || !reassignToUserId}
              className="flex-1"
              data-testid="button-confirm-delete"
            >
              {deleteUserMutation.isPending ? "Deleting..." : "Delete User"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={showResetPasswordDialog} onOpenChange={(open) => {
        setShowResetPasswordDialog(open);
        if (!open) {
          setNewPassword("");
          setConfirmPassword("");
        }
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogDescription>
              Set a new password for {userToResetPassword?.name}. They will need to use this password to log in.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium">New Password</label>
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                className="mt-2"
                data-testid="input-new-password"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Confirm Password</label>
              <Input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="mt-2"
                data-testid="input-confirm-password"
              />
            </div>
            {newPassword && confirmPassword && newPassword !== confirmPassword && (
              <p className="text-sm text-destructive">Passwords do not match</p>
            )}
            {newPassword && newPassword.length < 6 && (
              <p className="text-sm text-destructive">Password must be at least 6 characters</p>
            )}
          </div>
          <div className="flex gap-3 mt-6">
            <Button
              variant="outline"
              onClick={() => {
                setShowResetPasswordDialog(false);
                setNewPassword("");
                setConfirmPassword("");
              }}
              className="flex-1"
              data-testid="button-cancel-reset-password"
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (userToResetPassword && newPassword && newPassword === confirmPassword) {
                  resetPasswordMutation.mutate({ userId: userToResetPassword.id, password: newPassword });
                }
              }}
              disabled={
                resetPasswordMutation.isPending || 
                !newPassword || 
                newPassword.length < 6 || 
                newPassword !== confirmPassword
              }
              className="flex-1"
              data-testid="button-confirm-reset-password"
            >
              {resetPasswordMutation.isPending ? "Resetting..." : "Reset Password"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
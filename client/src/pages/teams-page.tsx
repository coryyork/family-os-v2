import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Team, InsertTeam, User } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, Users, Settings, Crown, Loader2, Trash2, Lock, UserPlus, X, Edit2, Check, Copy, Download, Share2, Link2, QrCode, Search } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import QRCode from "qrcode";

const createTeamSchema = z.object({
  name: z.string().min(1, "Team name is required"),
  description: z.string().optional(),
  isPrivate: z.boolean().default(false),
});

type CreateTeamFormData = z.infer<typeof createTeamSchema>;

interface TeamWithMembers extends Team {
  memberCount?: number;
  members?: User[];
}

export default function TeamsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [selectedTeamId, setSelectedTeamId] = useState<string>(() => {
    // Initialize from localStorage if available
    return localStorage.getItem('selectedTeamId') || "";
  });
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showMembersDialog, setShowMembersDialog] = useState(false);
  const [selectedTeamForMembers, setSelectedTeamForMembers] = useState<string>("");
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [teamToDelete, setTeamToDelete] = useState<Team | null>(null);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [editingTeamName, setEditingTeamName] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Fetch all teams in the user's company
  const { data: teams, isLoading: teamsLoading } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  // Fetch all teams in the company (not just user's teams)
  const { data: companyTeams, isLoading: companyTeamsLoading } = useQuery<Team[]>({
    queryKey: ["/api/companies", user?.companyId, "teams"],
    enabled: !!user?.companyId,
  });

  // Get current team details first
  const currentTeam = companyTeams?.find(team => team.id === selectedTeamForMembers);

  // Check if current user is authorized to manage team members (admin or team leader)
  function isUserAuthorizedToManageTeam(): boolean {
    if (!user || !currentTeam) return false;
    return user.role === 'company_admin' || 
           (user.role === 'team_leader' && currentTeam.leaderId === user.id);
  }

  // Fetch team members for the selected team
  const { data: teamMembers, isLoading: membersLoading } = useQuery<User[]>({
    queryKey: ["/api/teams", selectedTeamForMembers, "members"],
    enabled: !!selectedTeamForMembers,
  });

  // Fetch available users that can be added to the team
  const { data: availableUsers, isLoading: availableUsersLoading } = useQuery<User[]>({
    queryKey: ["/api/teams", selectedTeamForMembers, "available-users"],
    enabled: !!selectedTeamForMembers && isUserAuthorizedToManageTeam(),
  });

  const [showAddMemberDialog, setShowAddMemberDialog] = useState(false);
  const [inviteQrCodeUrl, setInviteQrCodeUrl] = useState<string>("");
  const [addMemberTab, setAddMemberTab] = useState<string>("existing");

  const getInviteLink = () => {
    return `${window.location.origin}/team-invite/${selectedTeamForMembers}`;
  };

  useEffect(() => {
    if (showAddMemberDialog && selectedTeamForMembers) {
      const inviteUrl = getInviteLink();
      QRCode.toDataURL(inviteUrl, {
        width: 200,
        margin: 2,
        color: { dark: "#000000", light: "#ffffff" }
      }).then(setInviteQrCodeUrl).catch(console.error);
    }
  }, [showAddMemberDialog, selectedTeamForMembers]);

  const copyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(getInviteLink());
      toast({ title: "Link copied!", description: "Invite link copied to clipboard" });
    } catch {
      toast({ title: "Failed to copy", variant: "destructive" });
    }
  };

  const downloadQrCode = () => {
    if (!inviteQrCodeUrl) return;
    const link = document.createElement("a");
    link.download = `team-invite-qr-${selectedTeamForMembers}.png`;
    link.href = inviteQrCodeUrl;
    link.click();
    toast({ title: "QR Code downloaded!" });
  };

  const shareInvite = async (type: "link" | "qr") => {
    const inviteUrl = getInviteLink();
    const teamName = currentTeam?.name || "the team";
    
    if (navigator.share) {
      try {
        if (type === "link") {
          await navigator.share({
            title: `Join ${teamName}`,
            text: `You've been invited to join ${teamName}!`,
            url: inviteUrl,
          });
        } else if (type === "qr" && inviteQrCodeUrl) {
          const blob = await (await fetch(inviteQrCodeUrl)).blob();
          const file = new File([blob], "team-invite-qr.png", { type: "image/png" });
          await navigator.share({
            title: `Join ${teamName}`,
            text: `Scan this QR code to join ${teamName}`,
            files: [file],
          });
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          copyInviteLink();
        }
      }
    } else {
      copyInviteLink();
    }
  };
  const [selectedUserToAdd, setSelectedUserToAdd] = useState<string>("");

  const createTeamForm = useForm<CreateTeamFormData>({
    resolver: zodResolver(createTeamSchema),
    defaultValues: {
      name: "",
      description: "",
      isPrivate: false,
    },
  });

  const createTeamMutation = useMutation({
    mutationFn: async (data: CreateTeamFormData) => {
      const res = await apiRequest("POST", "/api/teams", data);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
      queryClient.invalidateQueries({ queryKey: ["/api/companies"] });
      setShowCreateDialog(false);
      createTeamForm.reset();
      toast({
        title: "Success",
        description: "Team created successfully",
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

  const deleteTeamMutation = useMutation({
    mutationFn: async (teamId: string) => {
      await apiRequest("DELETE", `/api/teams/${teamId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
      queryClient.invalidateQueries({ queryKey: ["/api/companies"] });
      setShowDeleteDialog(false);
      setTeamToDelete(null);
      toast({
        title: "Success",
        description: "Team deleted successfully",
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

  // Add team member mutation
  const addMemberMutation = useMutation({
    mutationFn: async ({ teamId, userId }: { teamId: string; userId: string }) => {
      await apiRequest("POST", `/api/teams/${teamId}/members`, { userId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamForMembers, "members"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamForMembers, "available-users"] });
      setShowAddMemberDialog(false);
      setSelectedUserToAdd("");
      toast({
        title: "Success",
        description: "Member added successfully",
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

  // Remove team member mutation
  const removeMemberMutation = useMutation({
    mutationFn: async ({ teamId, userId }: { teamId: string; userId: string }) => {
      await apiRequest("DELETE", `/api/teams/${teamId}/members/${userId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamForMembers, "members"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamForMembers, "available-users"] });
      toast({
        title: "Success",
        description: "Member removed successfully",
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

  // Update team mutation
  const updateTeamMutation = useMutation({
    mutationFn: async ({ teamId, updates }: { teamId: string; updates: Partial<Team> }) => {
      const res = await apiRequest("PATCH", `/api/teams/${teamId}`, updates);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
      queryClient.invalidateQueries({ queryKey: ["/api/companies"] });
      setEditingTeamId(null);
      setEditingTeamName("");
      toast({
        title: "Success",
        description: "Team updated successfully",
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

  const onCreateTeam = (data: CreateTeamFormData) => {
    createTeamMutation.mutate(data);
  };

  const startEditingTeam = (team: Team) => {
    setEditingTeamId(team.id);
    setEditingTeamName(team.name);
  };

  const cancelEditingTeam = () => {
    setEditingTeamId(null);
    setEditingTeamName("");
  };

  const saveTeamName = (teamId: string) => {
    if (editingTeamName.trim() && editingTeamName !== displayTeams.find(t => t.id === teamId)?.name) {
      updateTeamMutation.mutate({ 
        teamId, 
        updates: { name: editingTeamName.trim() } 
      });
    } else {
      cancelEditingTeam();
    }
  };

  const openMembersDialog = (teamId: string) => {
    setSelectedTeamForMembers(teamId);
    setShowMembersDialog(true);
  };

  const closeMembersDialog = () => {
    setSelectedTeamForMembers("");
    setShowMembersDialog(false);
  };

  const openDeleteDialog = (team: Team) => {
    setTeamToDelete(team);
    setShowDeleteDialog(true);
  };

  const closeDeleteDialog = () => {
    setShowDeleteDialog(false);
    setTeamToDelete(null);
  };

  // Handle team selection with persistence
  const handleTeamChange = (teamId: string) => {
    setSelectedTeamId(teamId);
    localStorage.setItem('selectedTeamId', teamId);
  };

  // Validate stored team on app load (but don't auto-select)
  useEffect(() => {
    console.log("Teams page validation - Teams:", teams?.length, "Loading:", teamsLoading, "Selected:", selectedTeamId);
    // Only validate if teams are fully loaded and we have a selected team
    if (!teamsLoading && teams?.length && selectedTeamId) {
      // Check if stored team still exists in user's teams
      const teamExists = teams.some(team => team.id === selectedTeamId);
      console.log("Teams page - Team exists check:", teamExists, "for team:", selectedTeamId);
      if (!teamExists) {
        console.log("Teams page - Clearing invalid team selection:", selectedTeamId, "Available teams:", teams.map(t => ({id: t.id, name: t.name})));
        // Clear invalid selection but don't auto-select
        setSelectedTeamId("");
        localStorage.removeItem('selectedTeamId');
      }
    }
  }, [teams?.length, teamsLoading]); // Add teamsLoading to prevent validation during loading

  if (teamsLoading || companyTeamsLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Filter teams based on privacy: show all public teams + private teams where user is a member
  const displayTeams = (companyTeams || teams || []).filter(team => {
    // If team is not private, show it
    if (!team.isPrivate) return true;
    
    // If team is private, only show if user is a member or leader
    const isUserMember = teams?.some(userTeam => userTeam.id === team.id);
    const isUserLeader = team.leaderId === user?.id;
    
    return isUserMember || isUserLeader;
  }).filter(team => {
    // Filter by search query
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return team.name.toLowerCase().includes(query) || 
           (team.description?.toLowerCase().includes(query) ?? false);
  });

  // Split teams into "My Teams" (member of) and "Other Teams" (not a member)
  const myTeams = displayTeams.filter(team => teams?.some(userTeam => userTeam.id === team.id));
  const otherTeams = displayTeams.filter(team => !teams?.some(userTeam => userTeam.id === team.id));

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
        
        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-6xl mx-auto space-y-6">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <h1 className="text-3xl font-bold text-foreground">Teams</h1>
                <p className="text-muted-foreground mt-1">
                  Manage teams and team members in your organization
                </p>
              </div>
              
              <div className="flex items-center gap-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                  <Input
                    placeholder="Search teams..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10 w-64"
                    data-testid="input-search-teams"
                  />
                </div>
              
              <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
                <DialogTrigger asChild>
                  <Button data-testid="button-create-team">
                    <Plus className="h-4 w-4 mr-2" />
                    Create Team
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Create New Team</DialogTitle>
                    <DialogDescription>
                      Create a new team in your organization
                    </DialogDescription>
                  </DialogHeader>
                  
                  <Form {...createTeamForm}>
                    <form onSubmit={createTeamForm.handleSubmit(onCreateTeam)} className="space-y-4">
                      <FormField
                        control={createTeamForm.control}
                        name="name"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Team Name</FormLabel>
                            <FormControl>
                              <Input 
                                placeholder="Enter team name" 
                                data-testid="input-team-name"
                                {...field} 
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      
                      <FormField
                        control={createTeamForm.control}
                        name="description"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Description (Optional)</FormLabel>
                            <FormControl>
                              <Textarea 
                                placeholder="Enter team description" 
                                data-testid="input-team-description"
                                {...field} 
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={createTeamForm.control}
                        name="isPrivate"
                        render={({ field }) => (
                          <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                            <div className="space-y-0.5">
                              <FormLabel className="text-base">Private Team</FormLabel>
                              <div className="text-sm text-muted-foreground">
                                Only team members can see this team
                              </div>
                            </div>
                            <FormControl>
                              <Switch
                                checked={field.value}
                                onCheckedChange={field.onChange}
                                data-testid="switch-team-private"
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      
                      <div className="flex justify-end space-x-2">
                        <Button 
                          type="button" 
                          variant="outline" 
                          onClick={() => setShowCreateDialog(false)}
                          data-testid="button-cancel-create-team"
                        >
                          Cancel
                        </Button>
                        <Button 
                          type="submit" 
                          disabled={createTeamMutation.isPending}
                          data-testid="button-submit-create-team"
                        >
                          {createTeamMutation.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                          ) : null}
                          Create Team
                        </Button>
                      </div>
                    </form>
                  </Form>
                </DialogContent>
              </Dialog>
              </div>
            </div>

            {displayTeams.length === 0 ? (
              <Card>
                <CardContent className="p-8">
                  <div className="text-center">
                    <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <h3 className="text-lg font-semibold text-foreground mb-2">No Teams Yet</h3>
                    <p className="text-muted-foreground mb-4">
                      Create your first team to start collaborating with your organization
                    </p>
                    <Button onClick={() => setShowCreateDialog(true)} data-testid="button-create-first-team">
                      <Plus className="h-4 w-4 mr-2" />
                      Create Your First Team
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-8">
                {/* My Teams Section */}
                {myTeams.length > 0 && (
                  <div>
                    <h2 className="text-xl font-semibold text-foreground mb-4 flex items-center gap-2">
                      <Users className="h-5 w-5 text-primary" />
                      My Teams
                      <Badge variant="secondary" className="ml-2">{myTeams.length}</Badge>
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {myTeams.map((team, index) => {
                        const isUserTeamLeader = team.leaderId === user?.id;
                        const isUserMember = true;
                        
                        return (
                          <Card key={team.id} data-testid={`card-my-team-${index}`} className="group hover:shadow-md transition-shadow border-primary/20">
                            <CardHeader className="pb-2">
                              {editingTeamId === team.id ? (
                                <div className="flex items-center gap-2">
                                  <Input
                                    value={editingTeamName}
                                    onChange={(e) => setEditingTeamName(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') saveTeamName(team.id);
                                      else if (e.key === 'Escape') cancelEditingTeam();
                                    }}
                                    className="h-9 flex-1"
                                    autoFocus
                                    data-testid={`input-edit-my-team-name-${index}`}
                                  />
                                  <Button size="icon" variant="ghost" onClick={() => saveTeamName(team.id)} disabled={updateTeamMutation.isPending} className="h-9 w-9" data-testid={`button-save-my-team-name-${index}`}>
                                    <Check className="h-4 w-4 text-green-600" />
                                  </Button>
                                  <Button size="icon" variant="ghost" onClick={cancelEditingTeam} disabled={updateTeamMutation.isPending} className="h-9 w-9" data-testid={`button-cancel-edit-my-team-name-${index}`}>
                                    <X className="h-4 w-4 text-destructive" />
                                  </Button>
                                </div>
                              ) : (
                                <>
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-2">
                                        <CardTitle className="text-lg font-semibold truncate" data-testid={`text-my-team-name-${index}`}>
                                          {team.name}
                                        </CardTitle>
                                        {team.isPrivate && (
                                          <Lock className="h-4 w-4 text-muted-foreground flex-shrink-0" data-testid={`icon-my-private-${index}`} />
                                        )}
                                        {(user?.role === 'company_admin' || isUserTeamLeader) && (
                                          <Button size="icon" variant="ghost" onClick={() => startEditingTeam(team)} className="h-6 w-6 opacity-0 group-hover:opacity-100 flex-shrink-0" data-testid={`button-edit-my-team-name-${index}`}>
                                            <Edit2 className="h-3 w-3" />
                                          </Button>
                                        )}
                                      </div>
                                      {team.description && (
                                        <CardDescription className="mt-1 line-clamp-2" data-testid={`text-my-team-description-${index}`}>
                                          {team.description}
                                        </CardDescription>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                                      <Button variant="ghost" size="icon" onClick={() => openMembersDialog(team.id)} className="h-8 w-8" title="Manage team" data-testid={`button-manage-my-members-${index}`}>
                                        <Settings className="h-4 w-4" />
                                      </Button>
                                      {user?.role === 'company_admin' && (
                                        <Button variant="ghost" size="icon" onClick={() => openDeleteDialog(team)} className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10" title="Delete team" data-testid={`button-delete-my-team-${index}`}>
                                          <Trash2 className="h-4 w-4" />
                                        </Button>
                                      )}
                                    </div>
                                  </div>
                                </>
                              )}
                            </CardHeader>
                            
                            <CardContent className="pt-2">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                                    <Users className="h-4 w-4" />
                                    <span>Team</span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {isUserTeamLeader && (
                                    <Badge className="text-xs bg-amber-100 text-amber-700 hover:bg-amber-100 border-amber-200" data-testid={`badge-my-leader-${index}`}>
                                      <Crown className="h-3 w-3 mr-1" />
                                      Leader
                                    </Badge>
                                  )}
                                  {isUserMember && !isUserTeamLeader && (
                                    <Badge variant="secondary" className="text-xs bg-green-50 text-green-700 hover:bg-green-50 border-green-200" data-testid={`badge-my-member-${index}`}>
                                      Member
                                    </Badge>
                                  )}
                                </div>
                              </div>
                              
                              {user?.role === 'company_admin' && isUserMember && !team.isPersonalSpace && (
                                <div className="flex items-center justify-between mt-3 pt-3 border-t">
                                  <div className="flex items-center gap-2 text-sm">
                                    <Lock className="h-4 w-4 text-muted-foreground" />
                                    <span className="text-muted-foreground">Private Team</span>
                                  </div>
                                  <Switch
                                    checked={team.isPrivate || false}
                                    onCheckedChange={(checked) => {
                                      updateTeamMutation.mutate({
                                        teamId: team.id,
                                        updates: { isPrivate: checked }
                                      });
                                    }}
                                    disabled={updateTeamMutation.isPending}
                                    data-testid={`switch-my-team-privacy-${index}`}
                                  />
                                </div>
                              )}
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Other Teams Section */}
                {otherTeams.length > 0 && (
                  <div>
                    <h2 className="text-xl font-semibold text-foreground mb-4 flex items-center gap-2">
                      <Users className="h-5 w-5 text-muted-foreground" />
                      Other Teams
                      <Badge variant="outline" className="ml-2">{otherTeams.length}</Badge>
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {otherTeams.map((team, index) => {
                        const isUserTeamLeader = team.leaderId === user?.id;
                        const isUserMember = false;
                        
                        return (
                          <Card key={team.id} data-testid={`card-other-team-${index}`} className="group hover:shadow-md transition-shadow">
                            <CardHeader className="pb-2">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <CardTitle className="text-lg font-semibold truncate" data-testid={`text-other-team-name-${index}`}>
                                      {team.name}
                                    </CardTitle>
                                    {team.isPrivate && (
                                      <Lock className="h-4 w-4 text-muted-foreground flex-shrink-0" data-testid={`icon-other-private-${index}`} />
                                    )}
                                  </div>
                                  {team.description && (
                                    <CardDescription className="mt-1 line-clamp-2" data-testid={`text-other-team-description-${index}`}>
                                      {team.description}
                                    </CardDescription>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <Button variant="ghost" size="icon" onClick={() => openMembersDialog(team.id)} className="h-8 w-8" title="View team" data-testid={`button-view-other-members-${index}`}>
                                    <Settings className="h-4 w-4" />
                                  </Button>
                                  {user?.role === 'company_admin' && (
                                    <Button variant="ghost" size="icon" onClick={() => openDeleteDialog(team)} className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10" title="Delete team" data-testid={`button-delete-other-team-${index}`}>
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  )}
                                </div>
                              </div>
                            </CardHeader>
                            
                            <CardContent className="pt-2">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                                    <Users className="h-4 w-4" />
                                    <span>Team</span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <Badge variant="outline" className="text-xs text-muted-foreground" data-testid={`badge-other-not-member-${index}`}>
                                    Not a member
                                  </Badge>
                                </div>
                              </div>
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Team Members Management Dialog */}
      <Dialog open={showMembersDialog} onOpenChange={closeMembersDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Manage Team Members</DialogTitle>
            <DialogDescription>
              Add or remove members from this team
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            
            {/* Add Member Section - only for authorized users, not for personal spaces */}
            {isUserAuthorizedToManageTeam() && availableUsers && availableUsers.length > 0 && !currentTeam?.isPersonalSpace && (
              <div className="border-b pb-4">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-medium text-foreground">Add New Member</h4>
                  <Button
                    size="sm"
                    onClick={() => setShowAddMemberDialog(true)}
                    data-testid="button-add-member"
                  >
                    <UserPlus className="h-4 w-4 mr-2" />
                    Add Member
                  </Button>
                </div>
              </div>
            )}

            {membersLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : teamMembers && teamMembers.length > 0 ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-medium text-foreground">Current Members</h4>
                  <span className="text-sm text-muted-foreground">{teamMembers.length} member{teamMembers.length !== 1 ? 's' : ''}</span>
                </div>
                <div 
                  className="max-h-[280px] overflow-y-auto pr-3"
                  style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
                >
                <div className="space-y-3">
                {teamMembers.map((member, index) => (
                  <div 
                    key={member.id} 
                    className="flex items-center justify-between p-3 bg-muted rounded-lg"
                    data-testid={`member-item-${index}`}
                  >
                    <div className="flex items-center space-x-3">
                      <Avatar className="h-8 w-8">
                        <AvatarFallback className="text-xs">
                          {member.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <div className="flex items-center space-x-2">
                          <p className="font-medium text-foreground" data-testid={`text-member-name-${index}`}>
                            {member.name}
                          </p>
                          {member.id === currentTeam?.leaderId && (
                            <span title="Team Leader">
                              <Crown className="h-4 w-4 text-yellow-500" />
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground" data-testid={`text-member-email-${index}`}>
                          {member.username}
                        </p>
                      </div>
                    </div>
                    
                    <div className="flex items-center space-x-2">
                      <Badge variant="outline" className="text-xs">
                        {member.role}
                      </Badge>
                      {/* Remove member button - only for authorized users and not for team leader or self */}
                      {isUserAuthorizedToManageTeam() && 
                       member.id !== currentTeam?.leaderId && 
                       member.id !== user?.id && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeMemberMutation.mutate({ 
                            teamId: selectedTeamForMembers, 
                            userId: member.id 
                          })}
                          disabled={removeMemberMutation.isPending}
                          className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                          title="Remove member"
                          data-testid={`button-remove-member-${index}`}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
                </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-8">
                <Users className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                <p className="text-muted-foreground">No members in this team</p>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Member Dialog */}
      <Dialog open={showAddMemberDialog} onOpenChange={(open) => {
        setShowAddMemberDialog(open);
        if (!open) {
          setAddMemberTab("existing");
          setSelectedUserToAdd("");
        }
      }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Team Member</DialogTitle>
            <DialogDescription>
              Add an existing user or invite someone new to join {currentTeam?.name}
            </DialogDescription>
          </DialogHeader>
          
          <Tabs value={addMemberTab} onValueChange={setAddMemberTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="existing" className="flex items-center gap-2" data-testid="tab-existing-user">
                <Users className="h-4 w-4" />
                Existing User
              </TabsTrigger>
              <TabsTrigger value="invite" className="flex items-center gap-2" data-testid="tab-invite-new">
                <UserPlus className="h-4 w-4" />
                Invite New
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value="existing" className="mt-4">
              <div className="space-y-4">
                {availableUsersLoading ? (
                  <div className="flex items-center justify-center py-4">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : availableUsers && availableUsers.length > 0 ? (
                  <Select value={selectedUserToAdd} onValueChange={setSelectedUserToAdd}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a user to add" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableUsers.map((user) => (
                        <SelectItem key={user.id} value={user.id}>
                          <div className="flex items-center space-x-2">
                            <span className="font-medium">{user.name}</span>
                            <span className="text-sm text-muted-foreground">({user.username})</span>
                            <Badge variant="outline" className="text-xs ml-2">
                              {user.role}
                            </Badge>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="text-center py-4">
                    <Users className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                    <p className="text-muted-foreground text-sm">No available users to add</p>
                    <p className="text-muted-foreground text-xs mt-1">Use the "Invite New" tab to send an invitation</p>
                  </div>
                )}
              </div>

              <div className="flex gap-3 mt-6">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowAddMemberDialog(false);
                    setSelectedUserToAdd("");
                  }}
                  className="flex-1"
                  data-testid="button-cancel-add-member"
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => {
                    if (selectedUserToAdd) {
                      addMemberMutation.mutate({ 
                        teamId: selectedTeamForMembers, 
                        userId: selectedUserToAdd 
                      });
                    }
                  }}
                  disabled={!selectedUserToAdd || addMemberMutation.isPending}
                  className="flex-1"
                  data-testid="button-confirm-add-member"
                >
                  {addMemberMutation.isPending ? "Adding..." : "Add Member"}
                </Button>
              </div>
            </TabsContent>
            
            <TabsContent value="invite" className="mt-4">
              <div className="space-y-6">
                <div className="space-y-3">
                  <label className="text-sm font-medium flex items-center gap-2">
                    <Link2 className="h-4 w-4" />
                    Shareable Invite Link
                  </label>
                  <div className="flex gap-2">
                    <Input 
                      value={getInviteLink()} 
                      readOnly 
                      className="text-sm bg-muted"
                      data-testid="input-invite-link"
                    />
                    <Button 
                      variant="outline" 
                      size="icon" 
                      onClick={copyInviteLink}
                      title="Copy link"
                      data-testid="button-copy-link"
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                    <Button 
                      variant="outline" 
                      size="icon" 
                      onClick={() => shareInvite("link")}
                      title="Share link"
                      data-testid="button-share-link"
                    >
                      <Share2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                
                <div className="space-y-3">
                  <label className="text-sm font-medium flex items-center gap-2">
                    <QrCode className="h-4 w-4" />
                    QR Code
                  </label>
                  <div className="flex flex-col items-center gap-4">
                    {inviteQrCodeUrl ? (
                      <div className="p-4 bg-white rounded-lg border shadow-sm">
                        <img 
                          src={inviteQrCodeUrl} 
                          alt="Team invite QR code" 
                          className="w-48 h-48"
                          data-testid="img-qr-code"
                        />
                      </div>
                    ) : (
                      <div className="w-48 h-48 bg-muted rounded-lg flex items-center justify-center">
                        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                      </div>
                    )}
                    <div className="flex gap-2">
                      <Button 
                        variant="outline" 
                        onClick={downloadQrCode}
                        disabled={!inviteQrCodeUrl}
                        className="flex items-center gap-2"
                        data-testid="button-download-qr"
                      >
                        <Download className="h-4 w-4" />
                        Download
                      </Button>
                      <Button 
                        variant="outline" 
                        onClick={() => shareInvite("qr")}
                        disabled={!inviteQrCodeUrl}
                        className="flex items-center gap-2"
                        data-testid="button-share-qr"
                      >
                        <Share2 className="h-4 w-4" />
                        Share
                      </Button>
                    </div>
                  </div>
                </div>
                
                <p className="text-xs text-muted-foreground text-center">
                  Share this link or QR code with anyone you'd like to invite. They'll be able to create an account and join the team.
                </p>
              </div>
              
              <div className="flex gap-3 mt-6">
                <Button
                  variant="outline"
                  onClick={() => setShowAddMemberDialog(false)}
                  className="flex-1"
                  data-testid="button-close-invite"
                >
                  Close
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      {/* Delete Team Confirmation Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={closeDeleteDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Team</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete "{teamToDelete?.name}"? This action cannot be undone.
              All team data including members, goals, todos, and issues will be permanently removed.
            </DialogDescription>
          </DialogHeader>
          
          <div className="flex gap-3 mt-6">
            <Button
              variant="outline"
              onClick={closeDeleteDialog}
              className="flex-1"
              data-testid="button-cancel-delete"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (teamToDelete) {
                  deleteTeamMutation.mutate(teamToDelete.id);
                }
              }}
              disabled={deleteTeamMutation.isPending}
              className="flex-1"
              data-testid="button-confirm-delete"
            >
              {deleteTeamMutation.isPending ? "Deleting..." : "Delete Team"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
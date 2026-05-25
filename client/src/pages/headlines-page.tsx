import { useState } from "react";
import { useSearch } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useDeepLinkOrgSwitch } from "@/hooks/use-deep-link-org-switch";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Headline, HeadlineWithTeamStatuses, Team } from "../../../shared/schema";

type HeadlineWithCreator = HeadlineWithTeamStatuses & { createdBy: { id: string; name: string } };
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Newspaper, Plus, Trash2, Edit2, Users, Check, Archive, RotateCcw, Filter, ChevronDown, ChevronRight } from "lucide-react";
import { format } from "date-fns";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

function linkifyText(text: string) {
  const urlRegex = /(https?:\/\/[^\s]+|www\.[^\s]+)/g;
  const parts = text.split(urlRegex);
  return parts.map((part, i) => {
    if (/^(https?:\/\/|www\.)\S+/.test(part)) {
      const href = part.startsWith("http") ? part : `https://${part}`;
      return (
        <a
          key={i}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline hover:text-primary/80"
          onClick={(e) => e.stopPropagation()}
        >
          {part}
        </a>
      );
    }
    return part;
  });
}

export default function HeadlinesPage({ embedded = false, teamId: propTeamId }: { embedded?: boolean; teamId?: string } = {}) {
  const { user } = useAuth();
  const { selectedTeamId: ctxTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const selectedTeamId = propTeamId || ctxTeamId;
  const { toast } = useToast();
  
  // Form states
  const [newHeadlineTitle, setNewHeadlineTitle] = useState("");
  const [newHeadlineDescription, setNewHeadlineDescription] = useState("");
  const [selectedTeams, setSelectedTeams] = useState<string[]>([]);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isArchivedOpen, setIsArchivedOpen] = useState(false);

  // Get all company teams for headline creation
  // This allows any user to post headlines to any team in the organisation
  const { data: visibleTeams, isLoading: visibleTeamsLoading } = useQuery<Team[]>({
    queryKey: ["/api/teams/company-teams"],
    enabled: !!user,
  });

  // Get headlines created by current user (always include archived for separate section)
  const { data: userHeadlines, isLoading: userHeadlinesLoading } = useQuery<HeadlineWithCreator[]>({
    queryKey: ["/api/headlines", "user"],
    queryFn: async () => {
      const res = await fetch(`/api/headlines?includeArchived=true`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch headlines");
      return res.json();
    },
    enabled: !!user,
  });

  // Get headlines for selected teams (always include archived for separate section)
  const { data: teamHeadlines, isLoading: teamHeadlinesLoading } = useQuery<HeadlineWithCreator[]>({
    queryKey: ["/api/headlines", "team", selectedTeamId],
    queryFn: async () => {
      const res = await fetch(`/api/headlines?teams=${selectedTeamId}&includeArchived=true`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch team headlines");
      return res.json();
    },
    enabled: !!selectedTeamId && selectedTeamId !== "ALL",
  });

  // Per-team status helper — falls back to the aggregate status when a per-team
  // value isn't present (legacy data or single-team headlines).
  const statusForTeam = (h: HeadlineWithCreator, teamId?: string | null): string => {
    if (teamId && teamId !== "ALL") {
      const s = h.teamStatuses?.[teamId];
      if (s) return s;
    }
    return h.status || 'active';
  };

  // For "My Headlines" a headline counts as active only while it is still
  // active for at least one team it was posted to. Done-only or archived
  // headlines drop into the archived/history section.
  const isActiveForAnyTeam = (h: HeadlineWithCreator): boolean => {
    const statuses = h.teamStatuses ? Object.values(h.teamStatuses) : [];
    if (statuses.length > 0) return statuses.some(s => s === 'active');
    return (h.status || 'active') === 'active';
  };
  const isArchivedForAllTeams = (h: HeadlineWithCreator): boolean => {
    const statuses = h.teamStatuses ? Object.values(h.teamStatuses) : [];
    if (statuses.length > 0) return statuses.every(s => s === 'archived');
    return h.status === 'archived';
  };

  const activeUserHeadlines = userHeadlines?.filter(h => isActiveForAnyTeam(h)) || [];
  const archivedUserHeadlines = userHeadlines?.filter(h => !isActiveForAnyTeam(h)) || [];
  const activeTeamHeadlines = teamHeadlines?.filter(h => statusForTeam(h, selectedTeamId) !== 'archived') || [];
  const archivedTeamHeadlines = teamHeadlines?.filter(h => statusForTeam(h, selectedTeamId) === 'archived') || [];

  // If a deep link points at a specific headline (?highlight=<id>) that lives in
  // a different org the user belongs to, auto-switch the active org so the list
  // can show it.
  const searchString = useSearch();
  const highlightHeadlineId = new URLSearchParams(searchString).get('highlight');
  const headlinesLoaded =
    !!user && !userHeadlinesLoading &&
    (!selectedTeamId || selectedTeamId === "ALL" || !teamHeadlinesLoading);
  const highlightedHeadlineMissing =
    !!highlightHeadlineId &&
    headlinesLoaded &&
    !(userHeadlines ?? []).some(h => h.id === highlightHeadlineId) &&
    !(teamHeadlines ?? []).some(h => h.id === highlightHeadlineId);
  useDeepLinkOrgSwitch({
    entityType: "headline",
    entityId: highlightHeadlineId,
    hasError: highlightedHeadlineMissing,
  });

  // Create headline mutation
  const createHeadlineMutation = useMutation({
    mutationFn: async (data: { title: string; description: string; teamIds: string[] }) => {
      return apiRequest("POST", "/api/headlines", data);
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Headline created successfully",
      });
      setNewHeadlineTitle("");
      setNewHeadlineDescription("");
      setSelectedTeams([]);
      setIsFormOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/api/headlines"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create headline",
        variant: "destructive",
      });
    },
  });

  // Delete headline mutation
  const deleteHeadlineMutation = useMutation({
    mutationFn: async (headlineId: string) => {
      return apiRequest("DELETE", `/api/headlines/${headlineId}`);
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Headline deleted successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/headlines"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete headline",
        variant: "destructive",
      });
    },
  });

  // Update headline status mutation. Pass either `teamId` to change status for a
  // single team (any team member can do this) or `allTeams: true` to apply to
  // every team the headline is posted to (creator only).
  const updateStatusMutation = useMutation({
    mutationFn: async ({ headlineId, status, teamId, allTeams }: { headlineId: string; status: 'active' | 'done' | 'archived'; teamId?: string; allTeams?: boolean }) => {
      const body: any = { status };
      if (allTeams) body.allTeams = true;
      else if (teamId) body.teamId = teamId;
      return apiRequest("PATCH", `/api/headlines/${headlineId}/status`, body);
    },
    onSuccess: (_, { status }) => {
      toast({
        title: "Success",
        description: `Headline marked as ${status}`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/headlines"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update headline status",
        variant: "destructive",
      });
    },
  });

  const handleCreateHeadline = () => {
    if (!newHeadlineTitle.trim()) {
      toast({
        title: "Error",
        description: "Please enter a headline title",
        variant: "destructive",
      });
      return;
    }

    if (selectedTeams.length === 0) {
      toast({
        title: "Error", 
        description: "Please select at least one team",
        variant: "destructive",
      });
      return;
    }

    createHeadlineMutation.mutate({
      title: newHeadlineTitle,
      description: newHeadlineDescription,
      teamIds: selectedTeams,
    });
  };

  const handleTeamSelection = (teamId: string, checked: boolean) => {
    if (checked) {
      setSelectedTeams(prev => [...prev, teamId]);
    } else {
      setSelectedTeams(prev => prev.filter(id => id !== teamId));
    }
  };

  const getTeamNames = (teamIds: string[]) => {
    return teamIds.map(id => {
      // Look up in visible teams first, then fall back to user's teams
      const team = visibleTeams?.find(t => t.id === id) || teams?.find(t => t.id === id);
      return team?.name || "Unknown Team";
    }).join(", ");
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'done':
        return { variant: 'default' as const, text: 'Done', color: 'bg-green-500' };
      case 'archived':
        return { variant: 'secondary' as const, text: 'Archived', color: 'bg-gray-500' };
      default:
        return { variant: 'outline' as const, text: 'Active', color: 'bg-blue-500' };
    }
  };

  const handleStatusUpdate = (
    headlineId: string,
    status: 'active' | 'done' | 'archived',
    opts: { teamId?: string; allTeams?: boolean } = {},
  ) => {
    updateStatusMutation.mutate({ headlineId, status, ...opts });
  };

  if (teamsLoading) {
    if (embedded) {
      return (
        <div className="flex items-center justify-center h-full">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      );
    }
    return (
      <div className="flex h-screen bg-background">
        <Sidebar user={user} teams={[]} selectedTeamId="" onTeamChange={() => {}} />
        <div className="flex-1 flex flex-col">
          <Header teams={[]} selectedTeamId="" onTeamChange={() => {}} />
          <main className="flex-1 p-6">
            <div className="flex items-center justify-center h-64">
              <div className="text-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
                <p className="mt-2 text-muted-foreground">Loading...</p>
              </div>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className={embedded ? "h-full" : "flex h-screen bg-background"}>
      {!embedded && (
        <Sidebar 
          user={user} 
          teams={teams || []} 
          selectedTeamId={selectedTeamId} 
          onTeamChange={handleTeamChange} 
        />
      )}
      <div className={embedded ? "h-full flex flex-col" : "flex-1 flex flex-col overflow-hidden"}>
        {!embedded && (
          <Header 
            teams={teams || []}
            selectedTeamId={selectedTeamId}
            onTeamChange={handleTeamChange}
          />
        )}
        <main className="flex-1 overflow-auto p-4 md:p-6">
          <div className="max-w-7xl mx-auto space-y-6">
            {/* Page Header */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <Newspaper className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-card-foreground" data-testid="text-page-title">
                    Headlines
                  </h1>
                  <p className="text-muted-foreground">
                    Create and manage team announcements and updates
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 self-start md:self-auto">
                <Button 
                  onClick={() => setIsFormOpen(!isFormOpen)} 
                  data-testid="button-create-headline"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Create Headline
                </Button>
              </div>
            </div>

            {/* Create Headline Form */}
            {isFormOpen && (
              <Card data-testid="card-create-headline-form">
                <CardHeader>
                  <CardTitle>Create New Headline</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <label className="text-sm font-medium text-card-foreground mb-2 block">
                      Title
                    </label>
                    <Input
                      value={newHeadlineTitle}
                      onChange={(e) => setNewHeadlineTitle(e.target.value)}
                      placeholder="Enter headline title"
                      data-testid="input-headline-title"
                    />
                  </div>
                  
                  <div>
                    <label className="text-sm font-medium text-card-foreground mb-2 block">
                      Description (Optional)
                    </label>
                    <Textarea
                      value={newHeadlineDescription}
                      onChange={(e) => setNewHeadlineDescription(e.target.value)}
                      placeholder="Enter headline description"
                      rows={3}
                      data-testid="textarea-headline-description"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium text-card-foreground mb-3 block">
                      Select Teams
                    </label>
                    <div className="space-y-3">
                      <div className="flex items-center space-x-2 pb-2 border-b border-border">
                        <Checkbox
                          id="select-all-teams"
                          checked={visibleTeams && visibleTeams.length > 0 && selectedTeams.length === visibleTeams.length}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setSelectedTeams(visibleTeams?.map(t => t.id) || []);
                            } else {
                              setSelectedTeams([]);
                            }
                          }}
                          data-testid="checkbox-select-all-teams"
                        />
                        <label 
                          htmlFor="select-all-teams" 
                          className="text-sm font-medium text-card-foreground cursor-pointer"
                        >
                          Select All Teams
                        </label>
                      </div>
                      {visibleTeamsLoading ? (
                        <div className="flex items-center justify-center py-4">
                          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary"></div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                          {visibleTeams?.map((team) => (
                            <div key={team.id} className="flex items-center space-x-2">
                              <Checkbox
                                id={`team-${team.id}`}
                                checked={selectedTeams.includes(team.id)}
                                onCheckedChange={(checked) => handleTeamSelection(team.id, checked as boolean)}
                                data-testid={`checkbox-team-${team.id}`}
                              />
                              <label 
                                htmlFor={`team-${team.id}`} 
                                className="text-sm text-card-foreground cursor-pointer"
                              >
                                {team.name}
                              </label>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      onClick={handleCreateHeadline}
                      disabled={createHeadlineMutation.isPending}
                      data-testid="button-submit-headline"
                    >
                      {createHeadlineMutation.isPending ? "Creating..." : "Create Headline"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setIsFormOpen(false)}
                      data-testid="button-cancel-headline"
                    >
                      Cancel
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Headlines for Current Team */}
            {selectedTeamId && selectedTeamId !== "ALL" && (
              <div>
                <h2 className="text-lg font-semibold text-card-foreground mb-4 flex items-center gap-2">
                  <Users className="w-5 h-5" />
                  Team Headlines
                </h2>
                {teamHeadlinesLoading ? (
                  <div className="flex items-center justify-center h-32">
                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
                  </div>
                ) : (
                  <div className="grid gap-4">
                    {activeTeamHeadlines.length > 0 ? (
                      activeTeamHeadlines.map((headline) => (
                        <Card key={headline.id} data-testid={`card-headline-${headline.id}`}>
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between">
                              <div className="flex-1 min-w-0">
                                <h3 className="font-semibold text-card-foreground mb-2" data-testid={`text-headline-title-${headline.id}`}>
                                  {linkifyText(headline.title)}
                                </h3>
                                {headline.description && (
                                  <p className="text-muted-foreground mb-3" data-testid={`text-headline-description-${headline.id}`}>
                                    {linkifyText(headline.description)}
                                  </p>
                                )}
                                <div className="flex items-center gap-4 text-sm text-muted-foreground">
                                  <span data-testid={`text-headline-author-${headline.id}`}>
                                    By {headline.createdBy.name}
                                  </span>
                                  <span data-testid={`text-headline-date-${headline.id}`}>
                                    {headline.createdAt ? format(new Date(headline.createdAt), "MMM dd, yyyy") : "Unknown date"}
                                  </span>
                                  <Badge variant="secondary" data-testid={`badge-headline-teams-${headline.id}`}>
                                    {getTeamNames(headline.teamIds)}
                                  </Badge>
                                  <Badge 
                                    variant={getStatusBadge(statusForTeam(headline, selectedTeamId)).variant}
                                    data-testid={`badge-headline-status-${headline.id}`}
                                  >
                                    {getStatusBadge(statusForTeam(headline, selectedTeamId)).text}
                                  </Badge>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 ml-4">
                                {(() => {
                                  const teamStatus = statusForTeam(headline, selectedTeamId);
                                  return (
                                    <>
                                      {teamStatus !== 'done' && teamStatus !== 'archived' && (
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => handleStatusUpdate(headline.id, 'done', { teamId: selectedTeamId })}
                                          disabled={updateStatusMutation.isPending}
                                          data-testid={`button-mark-done-${headline.id}`}
                                          title="Mark as done for this team"
                                        >
                                          <Check className="w-4 h-4" />
                                        </Button>
                                      )}
                                      {teamStatus !== 'archived' && (
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => handleStatusUpdate(headline.id, 'archived', { teamId: selectedTeamId })}
                                          disabled={updateStatusMutation.isPending}
                                          data-testid={`button-archive-${headline.id}`}
                                          title="Archive for this team"
                                        >
                                          <Archive className="w-4 h-4" />
                                        </Button>
                                      )}
                                      {teamStatus === 'archived' && (
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => handleStatusUpdate(headline.id, 'active', { teamId: selectedTeamId })}
                                          disabled={updateStatusMutation.isPending}
                                          data-testid={`button-restore-${headline.id}`}
                                          title="Restore for this team"
                                        >
                                          <RotateCcw className="w-4 h-4" />
                                        </Button>
                                      )}
                                    </>
                                  );
                                })()}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))
                    ) : (
                      <Card>
                        <CardContent className="p-8 text-center">
                          <Newspaper className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                          <p className="text-muted-foreground">No headlines for this team yet.</p>
                        </CardContent>
                      </Card>
                    )}
                  </div>
                )}
                
                {/* Archived Team Headlines */}
                {archivedTeamHeadlines.length > 0 && (
                  <Collapsible open={isArchivedOpen} onOpenChange={setIsArchivedOpen} className="mt-4">
                    <CollapsibleTrigger asChild>
                      <Button variant="ghost" className="w-full justify-start gap-2 mb-4">
                        {isArchivedOpen ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                        <Archive className="w-4 h-4" />
                        <span>Archived Team Headlines ({archivedTeamHeadlines.length})</span>
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <div className="grid gap-4">
                        {archivedTeamHeadlines.map((headline) => (
                          <Card key={headline.id} className="opacity-60" data-testid={`card-archived-team-headline-${headline.id}`}>
                            <CardContent className="p-4">
                              <div className="flex items-start justify-between">
                                <div className="flex-1 min-w-0">
                                  <h3 className="font-semibold text-muted-foreground mb-2 line-through">
                                    {linkifyText(headline.title)}
                                  </h3>
                                  {headline.description && (
                                    <p className="text-muted-foreground mb-3 line-through">
                                      {linkifyText(headline.description)}
                                    </p>
                                  )}
                                  <div className="flex items-center gap-4 text-sm text-muted-foreground">
                                    <span>By {headline.createdBy.name}</span>
                                    <span>
                                      {headline.createdAt ? format(new Date(headline.createdAt), "MMM dd, yyyy") : "Unknown date"}
                                    </span>
                                    <Badge variant="secondary">
                                      {getTeamNames(headline.teamIds)}
                                    </Badge>
                                    <Badge variant="secondary">
                                      Archived
                                    </Badge>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 ml-4">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleStatusUpdate(headline.id, 'active', { teamId: selectedTeamId })}
                                    disabled={updateStatusMutation.isPending}
                                    title="Restore for this team"
                                  >
                                    <RotateCcw className="w-4 h-4" />
                                  </Button>
                                </div>
                              </div>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
                )}
              </div>
            )}

            {/* My Headlines */}
            <div>
              <h2 className="text-lg font-semibold text-card-foreground mb-4">My Headlines</h2>
              {userHeadlinesLoading ? (
                <div className="flex items-center justify-center h-32">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
                </div>
              ) : (
                <div className="grid gap-4">
                  {activeUserHeadlines.length > 0 ? (
                    activeUserHeadlines.map((headline) => (
                      <Card key={headline.id} data-testid={`card-my-headline-${headline.id}`}>
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between">
                            <div className="flex-1 min-w-0">
                              <h3 className="font-semibold text-card-foreground mb-2" data-testid={`text-my-headline-title-${headline.id}`}>
                                {linkifyText(headline.title)}
                              </h3>
                              {headline.description && (
                                <p className="text-muted-foreground mb-3" data-testid={`text-my-headline-description-${headline.id}`}>
                                  {linkifyText(headline.description)}
                                </p>
                              )}
                              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                                <span data-testid={`text-my-headline-date-${headline.id}`}>
                                  {headline.createdAt ? format(new Date(headline.createdAt), "MMM dd, yyyy") : "Unknown date"}
                                </span>
                                <Badge 
                                  variant={getStatusBadge(headline.status || 'active').variant}
                                  data-testid={`badge-my-headline-status-${headline.id}`}
                                >
                                  Overall: {getStatusBadge(headline.status || 'active').text}
                                </Badge>
                              </div>
                              {/* Per-team status breakdown — shows how each team
                                  the headline was posted to has marked it. */}
                              <div
                                className="flex flex-wrap gap-1 mt-2"
                                data-testid={`per-team-statuses-${headline.id}`}
                              >
                                {(headline.teamIds || []).map((tid) => {
                                  const team = visibleTeams?.find(t => t.id === tid) || teams?.find(t => t.id === tid);
                                  const tStatus = headline.teamStatuses?.[tid] || headline.status || 'active';
                                  const badge = getStatusBadge(tStatus);
                                  return (
                                    <Badge
                                      key={tid}
                                      variant={badge.variant}
                                      className="text-[10px] px-1.5 py-0"
                                      data-testid={`per-team-status-${headline.id}-${tid}`}
                                    >
                                      {team?.name || "Unknown Team"} • {badge.text}
                                    </Badge>
                                  );
                                })}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 ml-4">
                              {/* My Headlines: creator-only "all teams" actions.
                                  Availability is driven by per-team state. */}
                              {(() => {
                                const statuses = headline.teamStatuses
                                  ? Object.values(headline.teamStatuses)
                                  : [headline.status || 'active'];
                                const isActiveSomewhere = statuses.some(s => s === 'active');
                                return isActiveSomewhere;
                              })() && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleStatusUpdate(headline.id, 'done', { allTeams: true })}
                                  disabled={updateStatusMutation.isPending}
                                  data-testid={`button-mark-done-my-${headline.id}`}
                                  title="Mark as done for all teams"
                                >
                                  <Check className="w-4 h-4" />
                                </Button>
                              )}
                              {!isArchivedForAllTeams(headline) && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleStatusUpdate(headline.id, 'archived', { allTeams: true })}
                                  disabled={updateStatusMutation.isPending}
                                  data-testid={`button-archive-my-${headline.id}`}
                                  title="Archive for all teams"
                                >
                                  <Archive className="w-4 h-4" />
                                </Button>
                              )}
                              {isArchivedForAllTeams(headline) && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleStatusUpdate(headline.id, 'active', { allTeams: true })}
                                  disabled={updateStatusMutation.isPending}
                                  data-testid={`button-restore-my-${headline.id}`}
                                  title="Restore for all teams"
                                >
                                  <RotateCcw className="w-4 h-4" />
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => deleteHeadlineMutation.mutate(headline.id)}
                                disabled={deleteHeadlineMutation.isPending}
                                data-testid={`button-delete-headline-${headline.id}`}
                                title="Delete"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))
                  ) : (
                    <Card>
                      <CardContent className="p-8 text-center">
                        <Newspaper className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                        <p className="text-muted-foreground">You haven't created any headlines yet.</p>
                        <Button 
                          onClick={() => setIsFormOpen(true)} 
                          className="mt-4"
                          data-testid="button-create-first-headline"
                        >
                          Create Your First Headline
                        </Button>
                      </CardContent>
                    </Card>
                  )}
                </div>
              )}
            </div>

            {/* Archived Headlines Section */}
            {archivedUserHeadlines.length > 0 && (
              <Collapsible open={isArchivedOpen} onOpenChange={setIsArchivedOpen}>
                <CollapsibleTrigger asChild>
                  <Button variant="ghost" className="w-full justify-start gap-2 mb-4">
                    {isArchivedOpen ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                    <Archive className="w-4 h-4" />
                    <span>Archived Headlines ({archivedUserHeadlines.length})</span>
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className="grid gap-4">
                    {archivedUserHeadlines.map((headline) => (
                      <Card key={headline.id} className="opacity-60" data-testid={`card-archived-headline-${headline.id}`}>
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between">
                            <div className="flex-1 min-w-0">
                              <h3 className="font-semibold text-muted-foreground mb-2 line-through" data-testid={`text-archived-headline-title-${headline.id}`}>
                                {linkifyText(headline.title)}
                              </h3>
                              {headline.description && (
                                <p className="text-muted-foreground mb-3 line-through" data-testid={`text-archived-headline-description-${headline.id}`}>
                                  {linkifyText(headline.description)}
                                </p>
                              )}
                              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                                <span data-testid={`text-archived-headline-date-${headline.id}`}>
                                  {headline.createdAt ? format(new Date(headline.createdAt), "MMM dd, yyyy") : "Unknown date"}
                                </span>
                                <Badge variant="secondary" data-testid={`badge-archived-headline-teams-${headline.id}`}>
                                  {getTeamNames(headline.teamIds)}
                                </Badge>
                                <Badge variant="secondary">
                                  Archived
                                </Badge>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 ml-4">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleStatusUpdate(headline.id, 'active', { allTeams: true })}
                                disabled={updateStatusMutation.isPending}
                                data-testid={`button-restore-archived-${headline.id}`}
                                title="Restore for all teams"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => deleteHeadlineMutation.mutate(headline.id)}
                                disabled={deleteHeadlineMutation.isPending}
                                data-testid={`button-delete-archived-${headline.id}`}
                                title="Delete"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </CollapsibleContent>
              </Collapsible>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
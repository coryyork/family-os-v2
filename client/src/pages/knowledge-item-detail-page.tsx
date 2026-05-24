import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, useLocation } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { sanitizeHTML } from "@/lib/sanitize-html";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useDeepLinkOrgSwitch } from "@/hooks/use-deep-link-org-switch";
import { RichTextEditor } from "@/components/rich-text-editor";
import { 
  FileText, 
  HelpCircle, 
  Building2, 
  Users, 
  Lock,
  Edit,
  Brain,
  Eye,
  RefreshCw,
  GraduationCap,
  ArrowLeft,
  Share2,
  Check,
  X
} from "lucide-react";
import type { AIKnowledgeItem, User, Team } from "@shared/schema";
import { User as UserIcon } from "lucide-react";
import { useState } from "react";

interface AIKnowledgeItemWithTeams extends AIKnowledgeItem {
  teamIds: string[];
}

interface FormData {
  title: string;
  content: string;
  type: "faq" | "document" | "training";
  teamIds: string[];
  scope: "company" | "team" | "private";
  ownerId: string;
}

function resolveObjectPath(path: string | null | undefined): string {
  if (!path) return "";
  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }
  return `/api/objects/${encodeURIComponent(path)}`;
}

export default function KnowledgeItemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { user } = useAuth();
  const { teams, selectedTeamId, setSelectedTeamId } = useTeam();
  const [copied, setCopied] = useState(false);
  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [formData, setFormData] = useState<FormData>({
    title: "",
    content: "",
    type: "document",
    teamIds: [],
    scope: "company",
    ownerId: "",
  });

  const handleTeamChange = (teamId: string) => {
    setSelectedTeamId(teamId);
  };

  const { data: item, isLoading, error } = useQuery<AIKnowledgeItemWithTeams>({
    queryKey: ["/api/ai/knowledge", id],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/ai/knowledge/${id}`);
      return await res.json();
    },
    enabled: !!id,
    retry: 1,
  });

  // Auto-switch active org if this knowledge item lives in a different one
  // the user belongs to (e.g. opened from a notification or pasted deep link).
  useDeepLinkOrgSwitch({
    entityType: "knowledge",
    entityId: id,
    hasError: !!error,
  });

  const { data: companyUsers = [] } = useQuery<User[]>({
    queryKey: ["/api/company-users"],
  });

  const { data: knowledgeItems = [] } = useQuery<AIKnowledgeItem[]>({
    queryKey: ["/api/ai/knowledge-all"],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/ai/knowledge?scope=company&withTeams=true`);
      return await res.json();
    },
    enabled: mode === 'edit',
  });

  const { data: processMaps = [] } = useQuery<any[]>({
    queryKey: ["/api/process-maps-list"],
    queryFn: async () => {
      try {
        const res = await apiRequest("GET", `/api/process-maps`);
        return await res.json();
      } catch {
        return [];
      }
    },
    enabled: mode === 'edit',
  });

  const saveMutation = useMutation({
    mutationFn: async (data: { id: string; item: any }) => {
      const res = await apiRequest("PUT", `/api/ai/knowledge/${data.id}`, data.item);
      return await res.json();
    },
    onSuccess: () => {
      toast({ title: "Saved!", description: "Knowledge item updated successfully." });
      queryClient.invalidateQueries({ queryKey: ["/api/ai/knowledge", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/ai/knowledge"] });
      setMode('view');
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to save changes.",
        variant: "destructive",
      });
    },
  });

  const getOwnerName = (ownerId: string | null | undefined) => {
    if (!ownerId) return "Unassigned";
    const owner = companyUsers.find(u => u.id === ownerId);
    return owner?.name || "Unknown";
  };

  const getTeamName = (teamId: string) => {
    const team = teams?.find((t: Team) => t.id === teamId);
    return team?.name || "Unknown Team";
  };

  const handleMentionClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.classList.contains('knowledge-mention') || target.closest('.knowledge-mention')) {
      const mentionElement = target.classList.contains('knowledge-mention') ? target : target.closest('.knowledge-mention') as HTMLElement;
      const itemId = mentionElement?.getAttribute('data-id');
      if (itemId) {
        setLocation(`/knowledge-base/${itemId}`);
      }
    }
    if (target.classList.contains('process-map-mention') || target.closest('.process-map-mention')) {
      const mentionElement = target.classList.contains('process-map-mention') ? target : target.closest('.process-map-mention') as HTMLElement;
      const mapId = mentionElement?.getAttribute('data-id');
      if (mapId) {
        setLocation(`/process-maps/${mapId}`);
      }
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast({
        title: "Link copied!",
        description: "The shareable link has been copied to your clipboard.",
      });
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      toast({
        title: "Failed to copy",
        description: "Could not copy link to clipboard.",
        variant: "destructive",
      });
    }
  };

  const handleSwitchToEdit = () => {
    if (item) {
      setFormData({
        title: item.title,
        content: item.content,
        type: item.type as "faq" | "document" | "training",
        teamIds: item.teamIds || [],
        scope: item.scope as "company" | "team" | "private",
        ownerId: item.ownerId || "",
      });
      setMode('edit');
    }
  };

  const handleSave = () => {
    if (!id) return;
    saveMutation.mutate({
      id,
      item: {
        title: formData.title,
        content: formData.content,
        scope: formData.scope,
        teamIds: formData.scope === "team" ? formData.teamIds : undefined,
        ownerId: formData.ownerId,
      },
    });
  };

  if (!user) {
    return null;
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar 
        user={user} 
        teams={teams || []} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={handleTeamChange}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          teams={teams || []}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
          user={user}
        />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="container max-w-4xl mx-auto">
            <div className="mb-6 flex items-center justify-between">
              <Button
                variant="ghost"
                onClick={() => setLocation("/knowledge-base")}
                className="gap-2"
                data-testid="button-back-to-knowledge-base"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Knowledge Base
              </Button>
              
              <div className="flex items-center gap-2">
                {mode === 'edit' ? (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => setMode('view')}
                      className="gap-2"
                    >
                      <X className="h-4 w-4" />
                      Cancel
                    </Button>
                    <Button
                      onClick={handleSave}
                      className="gap-2"
                      disabled={
                        !formData.title ||
                        !formData.content ||
                        saveMutation.isPending ||
                        (formData.scope === "team" && formData.teamIds.length === 0)
                      }
                    >
                      <Check className="h-4 w-4" />
                      {saveMutation.isPending ? "Saving..." : "Save"}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      onClick={handleShare}
                      className="gap-2"
                      data-testid="button-share-knowledge-item"
                    >
                      {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
                      {copied ? "Copied!" : "Share"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={handleSwitchToEdit}
                      className="gap-2"
                      data-testid="button-edit-knowledge-item"
                    >
                      <Edit className="h-4 w-4" />
                      Edit
                    </Button>
                  </>
                )}
              </div>
            </div>

            {isLoading ? (
              <Card>
                <CardContent className="p-6">
                  <Skeleton className="h-8 w-3/4 mb-4" />
                  <Skeleton className="h-4 w-1/2 mb-6" />
                  <Skeleton className="h-64 w-full" />
                </CardContent>
              </Card>
            ) : error || !item ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <Brain className="h-12 w-12 mx-auto mb-4 opacity-50 text-muted-foreground" />
                  <h2 className="text-xl font-semibold mb-2">Knowledge Item Not Found</h2>
                  <p className="text-muted-foreground mb-4">
                    This knowledge item may have been deleted or you don't have access to view it.
                  </p>
                  <Button onClick={() => setLocation("/knowledge-base")}>
                    Go to Knowledge Base
                  </Button>
                </CardContent>
              </Card>
            ) : mode === 'edit' ? (
              <Card>
                <CardContent className="p-6">
                  <div className="grid gap-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="grid gap-2">
                        <Label htmlFor="detail-type">Type</Label>
                        <Select
                          value={formData.type}
                          onValueChange={(value: "faq" | "document" | "training") =>
                            setFormData({ ...formData, type: value })
                          }
                          disabled
                        >
                          <SelectTrigger id="detail-type">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="faq">
                              <div className="flex items-center gap-2">
                                <HelpCircle className="h-4 w-4" />
                                FAQ
                              </div>
                            </SelectItem>
                            <SelectItem value="document">
                              <div className="flex items-center gap-2">
                                <FileText className="h-4 w-4" />
                                Document
                              </div>
                            </SelectItem>
                            <SelectItem value="training">
                              <div className="flex items-center gap-2">
                                <GraduationCap className="h-4 w-4" />
                                Training
                              </div>
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="detail-scope">Visibility Scope</Label>
                        <Select
                          value={formData.scope}
                          onValueChange={(value: "company" | "team" | "private") => {
                            setFormData({ 
                              ...formData, 
                              scope: value,
                              teamIds: value === "team" ? formData.teamIds : []
                            });
                          }}
                        >
                          <SelectTrigger id="detail-scope">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="company">
                              <div className="flex items-center gap-2">
                                <Building2 className="h-4 w-4" />
                                Company
                              </div>
                            </SelectItem>
                            <SelectItem value="team">
                              <div className="flex items-center gap-2">
                                <Users className="h-4 w-4" />
                                Team
                              </div>
                            </SelectItem>
                            <SelectItem value="private">
                              <div className="flex items-center gap-2">
                                <Lock className="h-4 w-4" />
                                Private
                              </div>
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="detail-title">Title</Label>
                      <Input
                        id="detail-title"
                        value={formData.title}
                        onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                        placeholder="Enter a descriptive title..."
                      />
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="detail-content">Content</Label>
                      <RichTextEditor
                        content={formData.content}
                        onChange={(content) => setFormData({ ...formData, content })}
                        placeholder="Enter the information or document content... Use @ to mention knowledge items or process maps."
                        knowledgeItems={knowledgeItems?.map((ki: AIKnowledgeItem) => ({
                          id: ki.id,
                          title: ki.title,
                        })) || []}
                        processMaps={processMaps || []}
                      />
                    </div>

                    {formData.scope === "team" && teams && teams.length > 0 && (
                      <div className="grid gap-2">
                        <Label>Teams</Label>
                        <p className="text-sm text-muted-foreground mb-2">
                          Select which teams should have access to this knowledge item
                        </p>
                        <div className="border rounded-md p-3 max-h-40 overflow-y-auto space-y-2">
                          {teams.filter((team: any) => !team.isPrivate).map((team: any) => (
                            <div key={team.id} className="flex items-center space-x-2">
                              <Checkbox
                                id={`detail-team-${team.id}`}
                                checked={formData.teamIds.includes(team.id)}
                                onCheckedChange={(checked) => {
                                  if (checked) {
                                    setFormData({ ...formData, teamIds: [...formData.teamIds, team.id] });
                                  } else {
                                    setFormData({ ...formData, teamIds: formData.teamIds.filter(tid => tid !== team.id) });
                                  }
                                }}
                              />
                              <label
                                htmlFor={`detail-team-${team.id}`}
                                className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                              >
                                {team.name}
                              </label>
                            </div>
                          ))}
                        </div>
                        {formData.teamIds.length === 0 && (
                          <p className="text-sm text-amber-600 dark:text-amber-400">
                            Please select at least one team
                          </p>
                        )}
                      </div>
                    )}

                    <div className="grid gap-2">
                      <Label htmlFor="detail-owner">Owner</Label>
                      <Select
                        value={formData.ownerId}
                        onValueChange={(value) => setFormData({ ...formData, ownerId: value })}
                      >
                        <SelectTrigger id="detail-owner">
                          <SelectValue placeholder="Select an owner..." />
                        </SelectTrigger>
                        <SelectContent>
                          {companyUsers.map((u) => (
                            <SelectItem key={u.id} value={u.id}>
                              <div className="flex items-center gap-2">
                                <UserIcon className="h-4 w-4" />
                                {u.name}
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="p-6">
                  <div className="flex items-start gap-4 mb-6">
                    {item.coverImagePath && (
                      <div className="flex-shrink-0">
                        <img
                          src={resolveObjectPath(item.coverImagePath)}
                          alt={item.title}
                          className="w-32 h-32 object-cover rounded-lg border"
                          data-testid="img-detail-cover"
                        />
                      </div>
                    )}
                    
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        {item.type === "faq" ? (
                          <HelpCircle className="h-6 w-6 text-muted-foreground" />
                        ) : item.type === "training" ? (
                          <GraduationCap className="h-6 w-6 text-muted-foreground" />
                        ) : (
                          <FileText className="h-6 w-6 text-muted-foreground" />
                        )}
                        <h1 className="text-2xl font-bold" data-testid="text-knowledge-title">{item.title}</h1>
                      </div>
                      
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="text-xs">
                          {item.type.toUpperCase()}
                        </Badge>
                        <Badge variant="outline" className="text-xs">
                          {item.scope === "company" ? (
                            <><Building2 className="h-3 w-3 mr-1" />Company</>
                          ) : item.scope === "team" ? (
                            <><Users className="h-3 w-3 mr-1" />Team</>
                          ) : (
                            <><Lock className="h-3 w-3 mr-1" />Private</>
                          )}
                        </Badge>
                        <Badge 
                          variant="outline" 
                          className="text-xs bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300"
                        >
                          <Eye className="h-3 w-3 mr-1" />
                          {item.viewCount || 0} views
                        </Badge>
                        <Badge 
                          variant="outline" 
                          className="text-xs bg-purple-50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-700 text-purple-700 dark:text-purple-300"
                        >
                          <RefreshCw className="h-3 w-3 mr-1" />
                          {item.updateCount || 0} updates
                        </Badge>
                      </div>
                    </div>
                  </div>
                  
                  <div 
                    className="prose prose-sm dark:prose-invert max-w-none p-6 bg-muted/30 rounded-lg mb-6"
                    dangerouslySetInnerHTML={{ __html: sanitizeHTML(item.content) }}
                    onClick={handleMentionClick}
                    data-testid="text-knowledge-content"
                  />
                  
                  <div className="flex flex-wrap gap-3 pt-4 border-t">
                    {item.teamIds && item.teamIds.length > 0 && (
                      item.teamIds.map((teamId: string) => (
                        <Badge 
                          key={teamId}
                          variant="outline" 
                          className="text-xs bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-700 text-blue-700 dark:text-blue-300"
                        >
                          <Users className="h-3 w-3 mr-1" />
                          {getTeamName(teamId)}
                        </Badge>
                      ))
                    )}
                    <Badge 
                      variant="outline" 
                      className="text-xs bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-700 text-amber-700 dark:text-amber-300"
                    >
                      <UserIcon className="h-3 w-3 mr-1" />
                      Owner: {getOwnerName(item.ownerId)}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      Added {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : 'Unknown'}
                    </span>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

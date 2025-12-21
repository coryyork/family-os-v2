import { useQuery } from "@tanstack/react-query";
import { useParams, useLocation } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { sanitizeHTML } from "@/lib/sanitize-html";
import { apiRequest } from "@/lib/queryClient";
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
  Copy,
  Check
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { AIKnowledgeItem, User, Team } from "@shared/schema";
import { User as UserIcon } from "lucide-react";
import { useState } from "react";

interface AIKnowledgeItemWithTeams extends AIKnowledgeItem {
  teamIds: string[];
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
  });

  const { data: companyUsers = [] } = useQuery<User[]>({
    queryKey: ["/api/company-users"],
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

  const handleEdit = () => {
    setLocation(`/knowledge-base?edit=${id}`);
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
                  onClick={handleEdit}
                  className="gap-2"
                  data-testid="button-edit-knowledge-item"
                >
                  <Edit className="h-4 w-4" />
                  Edit
                </Button>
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

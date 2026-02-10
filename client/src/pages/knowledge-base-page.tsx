import { useState } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { RichTextEditor } from "@/components/rich-text-editor";
import { sanitizeHTML } from "@/lib/sanitize-html";
import { 
  Plus, 
  FileText, 
  HelpCircle, 
  Building2, 
  Users, 
  Lock,
  Trash2,
  Edit,
  Brain,
  Search,
  Eye,
  RefreshCw,
  History,
  RotateCcw,
  GraduationCap,
  MessageSquare,
  Send,
  Image,
  Upload,
  CheckSquare,
  AlertCircle,
  X,
  Maximize2,
  Share2,
  Copy,
  Check
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { TrendingUp, Clock } from "lucide-react";
import type { AIKnowledgeItem, AIKnowledgeItemVersion, AIKnowledgeItemComment, User } from "@shared/schema";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { User as UserIcon } from "lucide-react";

interface KnowledgeFormData {
  title: string;
  content: string;
  type: "faq" | "document" | "training";
  teamIds: string[];
  scope: "company" | "team" | "private";
  ownerId: string;
  coverImagePath?: string;
}

// Separate component for comments to ensure proper query scoping per item
function KnowledgeItemComments({ knowledgeItemId, currentUserId }: { knowledgeItemId: string; currentUserId: string }) {
  const { toast } = useToast();
  const [newComment, setNewComment] = useState("");
  
  // Fetch comments for this specific item
  const { data: comments = [], isLoading } = useQuery<(AIKnowledgeItemComment & { user: User })[]>({
    queryKey: ["/api/ai/knowledge", knowledgeItemId, "comments"],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/ai/knowledge/${knowledgeItemId}/comments`);
      return await res.json();
    },
  });
  
  // Add comment mutation
  const addCommentMutation = useMutation({
    mutationFn: async (content: string) => {
      const res = await apiRequest("POST", `/api/ai/knowledge/${knowledgeItemId}/comments`, { content });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ai/knowledge", knowledgeItemId, "comments"] });
      setNewComment("");
      toast({ title: "Comment added", description: "Your comment has been posted." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to add comment.", variant: "destructive" });
    },
  });
  
  // Delete comment mutation
  const deleteCommentMutation = useMutation({
    mutationFn: async (commentId: string) => {
      const res = await apiRequest("DELETE", `/api/ai/knowledge/comments/${commentId}`);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ai/knowledge", knowledgeItemId, "comments"] });
      toast({ title: "Comment deleted", description: "Your comment has been removed." });
    },
  });
  
  const handleAddComment = () => {
    if (newComment.trim()) {
      addCommentMutation.mutate(newComment);
    }
  };
  
  return (
    <div className="border-t mt-4 pt-4" data-testid={`comments-section-${knowledgeItemId}`}>
      <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
        <MessageSquare className="h-4 w-4" />
        Comments
      </h4>
      
      {/* Comment input */}
      <div className="flex gap-2 mb-4">
        <Textarea
          placeholder="Add a comment..."
          value={newComment}
          onChange={(e) => setNewComment(e.target.value)}
          className="min-h-[60px] resize-none"
          data-testid={`input-comment-${knowledgeItemId}`}
        />
        <Button
          onClick={handleAddComment}
          disabled={!newComment.trim() || addCommentMutation.isPending}
          size="icon"
          data-testid={`button-submit-comment-${knowledgeItemId}`}
        >
          <Send className="h-4 w-4" />
        </Button>
      </div>
      
      {/* Comments list */}
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading comments...</p>
      ) : comments.length === 0 ? (
        <p className="text-sm text-muted-foreground">No comments yet. Be the first to comment!</p>
      ) : (
        <div className="space-y-3 max-h-64 overflow-y-auto">
          {comments.map((comment) => (
            <div key={comment.id} className="flex gap-3 p-3 rounded-lg bg-muted/50" data-testid={`comment-${comment.id}`}>
              <Avatar className="h-8 w-8">
                <AvatarFallback className="text-xs">
                  {comment.user?.name?.split(' ').map(n => n[0]).join('').toUpperCase() || '?'}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{comment.user?.name || 'Unknown'}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      {comment.createdAt ? new Date(comment.createdAt).toLocaleDateString() : ''}
                    </span>
                    {comment.userId === currentUserId && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => deleteCommentMutation.mutate(comment.id)}
                        data-testid={`button-delete-comment-${comment.id}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                </div>
                <p className="text-sm mt-1">{comment.content}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Component for clickable views badge with popover showing view history
function ViewsBadge({ itemId, viewCount }: { itemId: string; viewCount: number }) {
  const [isOpen, setIsOpen] = useState(false);
  
  // Fetch view history when popover is opened
  const { data: views = [], isLoading } = useQuery<Array<{ id: string; userId: string; userName: string; userEmail: string; viewedAt: string }>>({
    queryKey: ["/api/ai/knowledge", itemId, "views"],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/ai/knowledge/${itemId}/views`);
      return await res.json();
    },
    enabled: isOpen,
  });

  // Group views by user and get most recent view time
  const groupedViews = views.reduce((acc, view) => {
    if (!acc[view.userId]) {
      acc[view.userId] = {
        userName: view.userName,
        userEmail: view.userEmail,
        viewCount: 0,
        lastViewed: view.viewedAt,
      };
    }
    acc[view.userId].viewCount++;
    if (new Date(view.viewedAt) > new Date(acc[view.userId].lastViewed)) {
      acc[view.userId].lastViewed = view.viewedAt;
    }
    return acc;
  }, {} as Record<string, { userName: string; userEmail: string; viewCount: number; lastViewed: string }>);

  const sortedViewers = Object.entries(groupedViews)
    .sort(([, a], [, b]) => new Date(b.lastViewed).getTime() - new Date(a.lastViewed).getTime());

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Badge 
          variant="outline" 
          className="text-xs bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 cursor-pointer hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors"
          data-testid={`badge-views-clickable-${itemId}`}
        >
          <Eye className="h-3 w-3 mr-1" />
          {viewCount || 0} views
        </Badge>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="start">
        <div className="p-3 border-b">
          <h4 className="font-semibold text-sm flex items-center gap-2">
            <Eye className="h-4 w-4" />
            View History
          </h4>
          <p className="text-xs text-muted-foreground mt-1">
            {viewCount} total {viewCount === 1 ? 'view' : 'views'}
          </p>
        </div>
        <ScrollArea className="max-h-64">
          {isLoading ? (
            <div className="p-3 space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : sortedViewers.length === 0 ? (
            <div className="p-3 text-center text-sm text-muted-foreground">
              No views recorded yet
            </div>
          ) : (
            <div className="p-2 space-y-1">
              {sortedViewers.map(([userId, data]) => (
                <div key={userId} className="flex items-center gap-2 p-2 rounded-md hover:bg-muted/50">
                  <Avatar className="h-7 w-7">
                    <AvatarFallback className="text-xs">
                      {data.userName?.split(' ').map(n => n[0]).join('').toUpperCase() || '?'}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{data.userName}</p>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {new Date(data.lastViewed).toLocaleString()}
                      {data.viewCount > 1 && (
                        <span className="ml-1">({data.viewCount}x)</span>
                      )}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}

// Extended type for items with team associations and analytics
interface AIKnowledgeItemWithTeams extends AIKnowledgeItem {
  teamIds?: string[];
  viewCount?: number;
  updateCount?: number;
  lastViewedAt?: string | Date | null;
  ownerId?: string | null;
}

export default function KnowledgeBasePage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, handleTeamChange } = useTeam();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  
  const [activeTab, setActiveTab] = useState<"company" | "team" | "private">("company");
  const [linkCopied, setLinkCopied] = useState(false);
  const [knowledgeTeamId, setKnowledgeTeamId] = useState<string>("");
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AIKnowledgeItem | null>(null);
  const [viewingItem, setViewingItem] = useState<AIKnowledgeItemWithTeams | null>(null);
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
  const [viewDialogMode, setViewDialogMode] = useState<'view' | 'edit'>('view');
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false);
  const [selectedItemForHistory, setSelectedItemForHistory] = useState<AIKnowledgeItemWithTeams | null>(null);
  const [expandedCommentsId, setExpandedCommentsId] = useState<string | null>(null);
  const [formData, setFormData] = useState<KnowledgeFormData>({
    title: "",
    content: "",
    type: "faq",
    teamIds: [],
    scope: "company",
    ownerId: "",
    coverImagePath: ""
  });
  const [coverImageFile, setCoverImageFile] = useState<File | null>(null);
  const [coverImagePreview, setCoverImagePreview] = useState<string>("");
  const [uploadingCoverImage, setUploadingCoverImage] = useState(false);
  const [createTodoDialogOpen, setCreateTodoDialogOpen] = useState(false);
  const [createIssueDialogOpen, setCreateIssueDialogOpen] = useState(false);
  const [selectedItemForAction, setSelectedItemForAction] = useState<AIKnowledgeItemWithTeams | null>(null);
  const [selectedTeamIdForTodo, setSelectedTeamIdForTodo] = useState("");
  const [selectedTeamIdForIssue, setSelectedTeamIdForIssue] = useState("");
  
  // Fetch company users for owner selection
  const { data: companyUsers = [] } = useQuery<Array<{ id: string; name: string; email: string }>>({
    queryKey: ["/api/company-users"],
    queryFn: async () => {
      const res = await apiRequest("GET", "/api/company-users");
      return await res.json();
    },
  });
  
  // Fetch knowledge items based on scope (with team associations)
  const { data: knowledgeItems, isLoading: itemsLoading } = useQuery<AIKnowledgeItemWithTeams[]>({
    queryKey: ["/api/ai/knowledge", { scope: activeTab, teamId: knowledgeTeamId, withTeams: "true" }],
    queryFn: async () => {
      const params = new URLSearchParams({ scope: activeTab, withTeams: "true" });
      if (activeTab === "team" && knowledgeTeamId) {
        params.append("teamId", knowledgeTeamId);
      }
      const res = await apiRequest("GET", `/api/ai/knowledge?${params}`);
      return await res.json();
    },
  });
  
  // Fetch process maps for @ mentions
  const { data: processMaps } = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ["/api/process-maps"],
  });
  
  // Fetch trending knowledge items
  const { data: trendingItems = [] } = useQuery<Array<{ id: string; title: string; viewCount: number; type: string }>>({
    queryKey: ["/api/ai/knowledge-trending"],
    queryFn: async () => {
      const res = await apiRequest("GET", "/api/ai/knowledge-trending?limit=5");
      return await res.json();
    },
  });
  
  // Create/Update knowledge item mutation
  const saveKnowledgeItemMutation = useMutation({
    mutationFn: async (data: { id?: string; item: any }) => {
      if (data.id) {
        const res = await apiRequest("PATCH", `/api/ai/knowledge/${data.id}`, data.item);
        return await res.json();
      } else {
        const res = await apiRequest("POST", "/api/ai/knowledge", data.item);
        return await res.json();
      }
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/ai/knowledge"] });
      setIsAddDialogOpen(false);
      if (viewDialogMode === 'edit' && viewingItem && variables.id) {
        setViewingItem({
          ...viewingItem,
          ...variables.item,
          updateCount: (viewingItem.updateCount || 0) + 1,
        });
        setViewDialogMode('view');
      }
      setEditingItem(null);
      setFormData({ title: "", content: "", type: "faq", teamIds: [], scope: "company", ownerId: user?.id || "", coverImagePath: "" });
      setCoverImageFile(null);
      setCoverImagePreview("");
      toast({
        title: variables.id ? "Item updated" : "Item created",
        description: variables.id ? "Knowledge item has been updated." : "New knowledge item has been added.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to save knowledge item. Please try again.",
        variant: "destructive",
      });
    },
  });
  
  // Delete knowledge item mutation
  const deleteKnowledgeItemMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("DELETE", `/api/ai/knowledge/${id}`);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ai/knowledge"] });
      toast({
        title: "Item deleted",
        description: "Knowledge item has been removed.",
      });
    },
  });
  
  // Track view mutation
  const trackViewMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("POST", `/api/ai/knowledge/${id}/view`);
      return await res.json();
    },
    onSuccess: () => {
      // Silently refresh to update view counts
      queryClient.invalidateQueries({ queryKey: ["/api/ai/knowledge"] });
    },
  });
  
  // Fetch version history for selected item
  const { data: versions, isLoading: versionsLoading } = useQuery<AIKnowledgeItemVersion[]>({
    queryKey: ["/api/ai/knowledge", selectedItemForHistory?.id, "versions"],
    queryFn: async () => {
      if (!selectedItemForHistory?.id) return [];
      const res = await fetch(`/api/ai/knowledge/${selectedItemForHistory.id}/versions`);
      if (!res.ok) throw new Error("Failed to fetch versions");
      return await res.json();
    },
    enabled: !!selectedItemForHistory?.id && historyDialogOpen,
  });
  
  // Restore version mutation
  const restoreVersionMutation = useMutation({
    mutationFn: async (versionId: string) => {
      const res = await apiRequest("POST", `/api/ai/knowledge/versions/${versionId}/restore`);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ai/knowledge"] });
      setHistoryDialogOpen(false);
      setSelectedItemForHistory(null);
      toast({
        title: "Version restored",
        description: "Knowledge item has been restored to the selected version.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to restore version. Please try again.",
        variant: "destructive",
      });
    },
  });
  
  // Upload cover image mutation
  const uploadCoverImageMutation = useMutation({
    mutationFn: async ({ itemId, file }: { itemId: string; file: File }) => {
      // Get upload URL
      const urlRes = await apiRequest("POST", `/api/ai/knowledge/${itemId}/cover-image/upload-url`);
      const { uploadURL } = await urlRes.json();
      
      // Upload the file
      await fetch(uploadURL, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type },
      });
      
      // Save the cover image path
      const saveRes = await apiRequest("POST", `/api/ai/knowledge/${itemId}/cover-image`, {
        coverImagePath: uploadURL.split("?")[0],
      });
      return await saveRes.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/ai/knowledge"] });
      setCoverImageFile(null);
      if (data?.coverImagePath) {
        setFormData(prev => ({ ...prev, coverImagePath: data.coverImagePath }));
        setCoverImagePreview(""); // Clear preview so it uses formData with resolveObjectPath
      }
      toast({
        title: "Cover image uploaded",
        description: "The cover image has been saved.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to upload cover image.",
        variant: "destructive",
      });
    },
  });

  // Create todo from knowledge item mutation
  const createTodoMutation = useMutation({
    mutationFn: async (data: { knowledgeItemId: string; teamId: string; title?: string; description?: string; assigneeId?: string; priority?: string }) => {
      const res = await apiRequest("POST", `/api/ai/knowledge/${data.knowledgeItemId}/create-todo`, data);
      return await res.json();
    },
    onSuccess: () => {
      setCreateTodoDialogOpen(false);
      setSelectedItemForAction(null);
      setSelectedTeamIdForTodo("");
      toast({
        title: "Todo created",
        description: "A new todo has been created from this knowledge item.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create todo.",
        variant: "destructive",
      });
    },
  });

  // Create issue from knowledge item mutation
  const createIssueMutation = useMutation({
    mutationFn: async (data: { knowledgeItemId: string; teamId: string; title?: string; description?: string; assigneeId?: string; priority?: string }) => {
      const res = await apiRequest("POST", `/api/ai/knowledge/${data.knowledgeItemId}/create-issue`, data);
      return await res.json();
    },
    onSuccess: () => {
      setCreateIssueDialogOpen(false);
      setSelectedItemForAction(null);
      setSelectedTeamIdForIssue("");
      toast({
        title: "Issue created",
        description: "A new issue has been created from this knowledge item.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create issue.",
        variant: "destructive",
      });
    },
  });

  // Handle cover image selection
  const handleCoverImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        toast({
          title: "Invalid file type",
          description: "Please select an image file.",
          variant: "destructive",
        });
        return;
      }
      setCoverImageFile(file);
      setCoverImagePreview(URL.createObjectURL(file));
    }
  };

  // Handle cover image upload
  const handleUploadCoverImage = async (itemId: string) => {
    if (!coverImageFile) return;
    setUploadingCoverImage(true);
    try {
      await uploadCoverImageMutation.mutateAsync({ itemId, file: coverImageFile });
    } finally {
      setUploadingCoverImage(false);
    }
  };

  const handleViewHistory = (item: AIKnowledgeItemWithTeams) => {
    setSelectedItemForHistory(item);
    setHistoryDialogOpen(true);
  };
  
  const handleRestoreVersion = (versionId: string) => {
    if (confirm("Are you sure you want to restore this version? The current content will be saved as a new version.")) {
      restoreVersionMutation.mutate(versionId);
    }
  };
  
  const handleSaveKnowledgeItem = () => {
    // Use formData.scope for both create and edit
    const scope = editingItem ? formData.scope : activeTab;
    
    // Prepare the item data with teamIds and ownerId
    const item = {
      title: formData.title,
      content: formData.content,
      type: formData.type,
      scope: scope,
      teamIds: scope === "team" ? formData.teamIds : undefined,
      ownerId: formData.ownerId || user?.id,
    };
    
    // When editing, include scope, teamIds, and ownerId in updates
    const updateData = editingItem ? {
      title: formData.title,
      content: formData.content,
      scope: formData.scope,
      teamIds: formData.scope === "team" ? formData.teamIds : undefined,
      ownerId: formData.ownerId,
    } : item;
    
    saveKnowledgeItemMutation.mutate({
      id: editingItem?.id,
      item: updateData,
    });
  };
  
  const handleViewItem = (item: AIKnowledgeItemWithTeams) => {
    trackViewMutation.mutate(item.id);
    setViewingItem({
      ...item,
      viewCount: (item.viewCount || 0) + 1,
      lastViewedAt: new Date().toISOString()
    });
    setViewDialogMode('view');
    setIsViewDialogOpen(true);
  };
  
  const handleEditItem = (item: AIKnowledgeItemWithTeams) => {
    // Don't track view when editing - only track when saving
    setEditingItem(item);
    setFormData({
      title: item.title,
      content: item.content,
      type: item.type as "faq" | "document" | "training",
      teamIds: item.teamIds || [],
      scope: item.scope as "company" | "team" | "private",
      ownerId: item.ownerId || "",
      coverImagePath: item.coverImagePath || "",
    });
    setCoverImageFile(null);
    setCoverImagePreview(resolveObjectPath(item.coverImagePath));
    setIsAddDialogOpen(true);
  };
  
  const handleSwitchToEdit = () => {
    if (viewingItem) {
      const cachedItems = queryClient.getQueryData<AIKnowledgeItemWithTeams[]>(["/api/ai/knowledge", { scope: activeTab, teamId: knowledgeTeamId, withTeams: "true" }]);
      const freshItem = cachedItems?.find(item => item.id === viewingItem.id) || viewingItem;
      
      setEditingItem(freshItem);
      setFormData({
        title: freshItem.title,
        content: freshItem.content,
        type: freshItem.type as "faq" | "document" | "training",
        teamIds: freshItem.teamIds || [],
        scope: freshItem.scope as "company" | "team" | "private",
        ownerId: freshItem.ownerId || "",
        coverImagePath: freshItem.coverImagePath || "",
      });
      setCoverImageFile(null);
      setCoverImagePreview(resolveObjectPath(freshItem.coverImagePath));
      setViewDialogMode('edit');
    }
  };
  
  const handleOpenCreateTodo = (item: AIKnowledgeItemWithTeams) => {
    setSelectedItemForAction(item);
    setSelectedTeamIdForTodo("");
    setCreateTodoDialogOpen(true);
  };
  
  const handleOpenCreateIssue = (item: AIKnowledgeItemWithTeams) => {
    setSelectedItemForAction(item);
    setSelectedTeamIdForIssue("");
    setCreateIssueDialogOpen(true);
  };
  
  // Helper to resolve object storage path consistently
  const resolveObjectPath = (path: string | null | undefined): string => {
    if (!path) return "";
    return path.startsWith('/objects/') ? path : `/objects/${path.replace(/^objects\//, '')}`;
  };
  
  const handleDeleteItem = (id: string) => {
    if (confirm("Are you sure you want to delete this knowledge item?")) {
      deleteKnowledgeItemMutation.mutate(id);
    }
  };

  const handleMentionClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.classList.contains('mention')) {
      const mentionId = target.getAttribute('data-id');
      if (mentionId && knowledgeItems) {
        const mentionedItem = knowledgeItems.find((item: AIKnowledgeItem) => item.id === mentionId);
        if (mentionedItem) {
          handleEditItem(mentionedItem);
        }
      }
    }
  };
  
  const getScopeIcon = (scope: string) => {
    switch (scope) {
      case "company":
        return <Building2 className="h-4 w-4" />;
      case "team":
        return <Users className="h-4 w-4" />;
      case "private":
        return <Lock className="h-4 w-4" />;
      default:
        return null;
    }
  };
  
  // Helper function to get team name from team ID
  const getTeamName = (teamId: string): string => {
    const team = teams?.find((t: any) => t.id === teamId);
    return team?.name || 'Unknown Team';
  };
  
  // Helper function to get owner name from owner ID
  const getOwnerName = (ownerId: string | null | undefined): string => {
    if (!ownerId) return 'Unassigned';
    const owner = companyUsers.find((u) => u.id === ownerId);
    return owner?.name || 'Unknown User';
  };
  
  function renderKnowledgeItems(scope: string): JSX.Element {
    if (itemsLoading) {
      return (
        <div className="space-y-2">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      );
    }
    
    const items = knowledgeItems as AIKnowledgeItemWithTeams[] | null;
    if (!items || items.length === 0) {
      return (
        <div className="text-center py-8 text-muted-foreground">
          <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
          <p>No knowledge items yet</p>
          <p className="text-sm mt-2">
            Add information to help your AI assistant understand your {scope === "private" ? "preferences" : scope}
          </p>
        </div>
      );
    }
    
    // Filter items based on search query
    const filteredItems = searchQuery.trim() 
      ? items.filter((item) => 
          item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          item.content.toLowerCase().includes(searchQuery.toLowerCase())
        )
      : items;
    
    if (filteredItems.length === 0) {
      return (
        <div className="text-center py-8 text-muted-foreground">
          <Search className="h-12 w-12 mx-auto mb-4 opacity-50" />
          <p>No results found for "{searchQuery}"</p>
          <p className="text-sm mt-2">
            Try a different search term
          </p>
        </div>
      );
    }
    
    return (
      <div className="space-y-2">
        {filteredItems.map((item: AIKnowledgeItemWithTeams) => (
          <Card 
            key={item.id} 
            className="p-3 sm:p-4 cursor-pointer hover:bg-muted/50 transition-colors" 
            data-testid={`card-knowledge-${item.id}`}
            onClick={() => handleViewItem(item)}
          >
            <div className="flex items-start gap-3 sm:gap-4">
              {/* Cover Image */}
              {item.coverImagePath && (
                <div className="flex-shrink-0">
                  <img
                    src={resolveObjectPath(item.coverImagePath)}
                    alt={item.title}
                    className="w-16 h-16 sm:w-24 sm:h-24 object-cover rounded-lg border"
                    data-testid={`img-cover-${item.id}`}
                  />
                </div>
              )}
              {!item.coverImagePath && (
                <div className="flex-shrink-0 w-16 h-16 sm:w-24 sm:h-24 bg-muted rounded-lg border flex items-center justify-center">
                  <Image className="h-6 w-6 sm:h-8 sm:w-8 text-muted-foreground opacity-50" />
                </div>
              )}
              
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1 sm:gap-2 mb-1 flex-wrap">
                  {item.type === "faq" ? (
                    <HelpCircle className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
                  ) : item.type === "training" ? (
                    <GraduationCap className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
                  )}
                  <h3 className="font-medium text-sm sm:text-base line-clamp-1">{item.title}</h3>
                  <Badge variant="secondary" className="text-[10px] sm:text-xs">
                    {item.type.toUpperCase()}
                  </Badge>
                </div>
                <div 
                  className="text-xs sm:text-sm text-muted-foreground line-clamp-2 sm:line-clamp-3 prose prose-sm prose-invert max-w-none"
                  dangerouslySetInnerHTML={{ __html: sanitizeHTML(item.content) }}
                  onClick={handleMentionClick}
                />
                <div className="flex items-center gap-2 sm:gap-3 mt-2 flex-wrap">
                  <p className="text-[10px] sm:text-xs text-muted-foreground">
                    Added {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : 'Unknown'}
                    <span className="hidden sm:inline">
                      {item.updatedAt && item.updatedAt !== item.createdAt && (
                        <span className="ml-2">
                          · Updated {new Date(item.updatedAt).toLocaleDateString()}
                        </span>
                      )}
                    </span>
                  </p>
                  
                  {/* Analytics badges - hidden on mobile */}
                  <div className="hidden sm:flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    <ViewsBadge itemId={item.id} viewCount={item.viewCount || 0} />
                    <Badge 
                      variant="outline" 
                      className="text-xs bg-purple-50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-700 text-purple-700 dark:text-purple-300"
                      data-testid={`badge-updates-${item.id}`}
                    >
                      <RefreshCw className="h-3 w-3 mr-1" />
                      {item.updateCount || 0} updates
                    </Badge>
                  </div>
                  
                  {/* Team badges - show first only on mobile */}
                  {item.teamIds && item.teamIds.length > 0 && (
                    <div className="hidden sm:flex items-center gap-1 flex-wrap">
                      {item.teamIds.map((teamId: string) => (
                        <Badge 
                          key={teamId} 
                          variant="outline" 
                          className="text-xs bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-700 text-blue-700 dark:text-blue-300"
                          data-testid={`badge-team-${teamId}`}
                        >
                          <Users className="h-3 w-3 mr-1" />
                          {getTeamName(teamId)}
                        </Badge>
                      ))}
                    </div>
                  )}
                  
                  {/* Owner badge - hidden on mobile */}
                  <Badge 
                    variant="outline" 
                    className="hidden sm:flex text-xs bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-700 text-amber-700 dark:text-amber-300"
                    data-testid={`badge-owner-${item.id}`}
                  >
                    <UserIcon className="h-3 w-3 mr-1" />
                    Owner: {getOwnerName(item.ownerId)}
                  </Badge>
                </div>
              </div>
              {/* Action buttons - show fewer on mobile */}
              <div className="flex items-center gap-0.5 sm:gap-1 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                <Button
                  variant="ghost"
                  size="icon"
                  className="hidden sm:flex h-8 w-8"
                  onClick={() => handleOpenCreateTodo(item)}
                  title="Create todo from this item"
                  data-testid={`button-create-todo-${item.id}`}
                >
                  <CheckSquare className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="hidden sm:flex h-8 w-8"
                  onClick={() => handleOpenCreateIssue(item)}
                  title="Create issue from this item"
                  data-testid={`button-create-issue-${item.id}`}
                >
                  <AlertCircle className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="hidden sm:flex h-8 w-8"
                  onClick={() => {
                    setExpandedCommentsId(expandedCommentsId === item.id ? null : item.id);
                  }}
                  title="View comments"
                  data-testid={`button-comments-${item.id}`}
                >
                  <MessageSquare className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="hidden sm:flex h-8 w-8"
                  onClick={() => handleViewHistory(item)}
                  title="View version history"
                  data-testid={`button-history-${item.id}`}
                >
                  <History className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 sm:h-8 sm:w-8"
                  onClick={() => handleViewItem(item)}
                  title="View this item"
                  data-testid={`button-view-${item.id}`}
                >
                  <Eye className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 sm:h-8 sm:w-8"
                  onClick={() => handleEditItem(item)}
                  title="Edit this item"
                  data-testid={`button-edit-${item.id}`}
                >
                  <Edit className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="hidden sm:flex h-8 w-8"
                  onClick={() => handleDeleteItem(item.id)}
                  title="Delete this item"
                  data-testid={`button-delete-${item.id}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
            
            {/* Collapsible Comments Section */}
            {expandedCommentsId === item.id && (
              <KnowledgeItemComments 
                knowledgeItemId={item.id} 
                currentUserId={user?.id || ""} 
              />
            )}
          </Card>
        ))}
      </div>
    );
  }
  
  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar 
        user={user!} 
        teams={teams || []} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={handleTeamChange}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          teams={teams || []}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
          user={user || undefined}
        />
        
        <main className="flex-1 overflow-y-auto p-3 sm:p-6">
          <div className="container max-w-6xl mx-auto">
            <div className="mb-4 sm:mb-8">
              <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2">
                <Brain className="h-6 w-6 sm:h-8 sm:w-8" />
                Knowledge Base
              </h1>
              <p className="text-sm sm:text-base text-muted-foreground mt-1 sm:mt-2">
                Teach your AI assistant about your company, teams, and personal preferences.
              </p>
            </div>
            
            {/* Trending Knowledge Section */}
            {trendingItems.length > 0 && (
              <Card className="mb-6">
                <CardHeader className="py-3">
                  <CardTitle className="text-sm flex items-center gap-2 text-muted-foreground">
                    <TrendingUp className="h-4 w-4" />
                    Trending Knowledge
                  </CardTitle>
                </CardHeader>
                <CardContent className="py-0 pb-3">
                  <div className="flex flex-wrap gap-2">
                    {trendingItems.map((item) => (
                      <Badge
                        key={item.id}
                        variant="outline"
                        className="cursor-pointer hover:bg-muted transition-colors py-1.5 px-3"
                        onClick={() => {
                          const fullItem = knowledgeItems?.find(k => k.id === item.id);
                          if (fullItem) {
                            handleViewItem(fullItem);
                          } else {
                            setLocation(`/knowledge-base/${item.id}`);
                          }
                        }}
                        data-testid={`trending-item-${item.id}`}
                      >
                        <Eye className="h-3 w-3 mr-1.5 text-emerald-600" />
                        <span className="font-medium">{item.title}</span>
                        <span className="ml-1.5 text-muted-foreground text-xs">
                          ({item.viewCount})
                        </span>
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
      
      {/* Knowledge Base Card */}
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                AI Knowledge Management
              </CardTitle>
              <CardDescription>
                Add information that your AI assistant can reference when helping you
              </CardDescription>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search knowledge..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 w-full sm:w-64"
                  data-testid="input-search-knowledge"
                />
              </div>
            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
              <DialogTrigger asChild>
                <Button
                  onClick={() => {
                    setEditingItem(null);
                    setFormData({ title: "", content: "", type: "faq", teamIds: knowledgeTeamId ? [knowledgeTeamId] : [], scope: activeTab, ownerId: user?.id || "" });
                  }}
                  data-testid="button-add-knowledge"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add Knowledge
                </Button>
              </DialogTrigger>
              <DialogContent className="w-[95vw] max-w-5xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>
                    {editingItem ? "Edit" : "Add"} Knowledge Item
                  </DialogTitle>
                  <DialogDescription className="hidden sm:block">
                    Add information that your AI assistant can reference when helping you. Use @ to mention other knowledge items.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="type">Type</Label>
                      <Select
                        value={formData.type}
                        onValueChange={(value: "faq" | "document" | "training") =>
                          setFormData({ ...formData, type: value })
                        }
                        disabled={!!editingItem}
                      >
                        <SelectTrigger id="type" data-testid="select-knowledge-type">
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
                    
                    {editingItem && (
                      <div className="grid gap-2">
                        <Label htmlFor="scope">Visibility Scope</Label>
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
                          <SelectTrigger id="scope" data-testid="select-knowledge-scope">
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
                    )}
                  </div>
                  
                  <div className="grid gap-2">
                    <Label htmlFor="title">Title</Label>
                    <Input
                      id="title"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      placeholder="Enter a descriptive title..."
                      data-testid="input-knowledge-title"
                    />
                  </div>
                  
                  <div className="grid gap-2">
                    <Label htmlFor="content">Content</Label>
                    <RichTextEditor
                      content={formData.content}
                      onChange={(content) => setFormData({ ...formData, content })}
                      placeholder="Enter the information or document content... Use @ to mention knowledge items or process maps."
                      knowledgeItems={knowledgeItems?.map((item: AIKnowledgeItem) => ({
                        id: item.id,
                        title: item.title,
                      })) || []}
                      processMaps={processMaps || []}
                    />
                  </div>
                  
                  {/* Team Selection - show when scope is team (either from activeTab for new items or formData.scope for edits) */}
                  {((editingItem ? formData.scope === "team" : activeTab === "team")) && teams && teams.length > 0 && (
                    <div className="grid gap-2">
                      <Label>Teams</Label>
                      <p className="text-sm text-muted-foreground mb-2">
                        Select which teams should have access to this knowledge item
                      </p>
                      <div className="border rounded-md p-3 max-h-40 overflow-y-auto space-y-2">
                        {teams.filter((team: any) => !team.isPrivate).map((team: any) => (
                          <div key={team.id} className="flex items-center space-x-2">
                            <Checkbox
                              id={`team-${team.id}`}
                              checked={formData.teamIds.includes(team.id)}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  setFormData({ ...formData, teamIds: [...formData.teamIds, team.id] });
                                } else {
                                  setFormData({ ...formData, teamIds: formData.teamIds.filter(id => id !== team.id) });
                                }
                              }}
                              data-testid={`checkbox-team-${team.id}`}
                            />
                            <label
                              htmlFor={`team-${team.id}`}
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
                  
                  {/* Owner Selection */}
                  <div className="grid gap-2">
                    <Label htmlFor="owner">Owner</Label>
                    <Select
                      value={formData.ownerId}
                      onValueChange={(value) => setFormData({ ...formData, ownerId: value })}
                    >
                      <SelectTrigger id="owner" data-testid="select-knowledge-owner">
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
                  
                  {/* Cover Image Upload - only show when editing */}
                  {editingItem && (
                    <div className="grid gap-2">
                      <Label>Cover Image</Label>
                      <div className="flex items-start gap-4">
                        {/* Preview */}
                        <div className="flex-shrink-0">
                          {(coverImagePreview || formData.coverImagePath) ? (
                            <div className="relative">
                              <img
                                src={coverImagePreview || resolveObjectPath(formData.coverImagePath)}
                                alt="Cover preview"
                                className="w-24 h-24 object-cover rounded-lg border"
                              />
                              <Button
                                variant="destructive"
                                size="icon"
                                className="absolute -top-2 -right-2 h-6 w-6"
                                onClick={() => {
                                  setCoverImageFile(null);
                                  setCoverImagePreview("");
                                  setFormData({ ...formData, coverImagePath: "" });
                                }}
                                data-testid="button-remove-cover-image"
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            </div>
                          ) : (
                            <div className="w-24 h-24 bg-muted rounded-lg border flex items-center justify-center">
                              <Image className="h-8 w-8 text-muted-foreground opacity-50" />
                            </div>
                          )}
                        </div>
                        
                        {/* Upload controls */}
                        <div className="flex flex-col gap-2">
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleCoverImageSelect}
                            className="hidden"
                            id="cover-image-input"
                            data-testid="input-cover-image"
                          />
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => document.getElementById('cover-image-input')?.click()}
                            data-testid="button-select-cover-image"
                          >
                            <Upload className="h-4 w-4 mr-2" />
                            Select Image
                          </Button>
                          {coverImageFile && (
                            <Button
                              size="sm"
                              onClick={() => handleUploadCoverImage(editingItem.id)}
                              disabled={uploadingCoverImage}
                              data-testid="button-upload-cover-image"
                            >
                              {uploadingCoverImage ? "Uploading..." : "Upload Image"}
                            </Button>
                          )}
                          <p className="text-xs text-muted-foreground">
                            Recommended: 400x400px or larger
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                  
                  {/* Comments Section - only show when editing */}
                  {editingItem && user?.id && (
                    <KnowledgeItemComments 
                      knowledgeItemId={editingItem.id} 
                      currentUserId={user.id} 
                    />
                  )}
                </div>
                <DialogFooter>
                  <Button
                    onClick={handleSaveKnowledgeItem}
                    disabled={
                      !formData.title || 
                      !formData.content || 
                      saveKnowledgeItemMutation.isPending ||
                      ((editingItem ? formData.scope === "team" : activeTab === "team") && formData.teamIds.length === 0)
                    }
                    data-testid="button-save-knowledge"
                  >
                    {saveKnowledgeItemMutation.isPending ? "Saving..." : (editingItem ? "Update" : "Add")}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            
            {/* VIEW/EDIT Mode Dialog */}
            <Dialog open={isViewDialogOpen} onOpenChange={(open) => {
              setIsViewDialogOpen(open);
              if (!open) {
                setViewingItem(null);
                setViewDialogMode('view');
              }
            }}>
              <DialogContent className="w-[95vw] max-w-4xl max-h-[90vh] flex flex-col">
                <DialogHeader className="flex-shrink-0">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="min-w-0">
                      <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
                        {viewDialogMode === 'edit' ? (
                          <>
                            <Edit className="h-4 w-4 sm:h-5 sm:w-5 flex-shrink-0" />
                            <span className="truncate">Editing: {viewingItem?.title}</span>
                          </>
                        ) : (
                          <>
                            {viewingItem?.type === "faq" ? (
                              <HelpCircle className="h-4 w-4 sm:h-5 sm:w-5 flex-shrink-0" />
                            ) : viewingItem?.type === "training" ? (
                              <GraduationCap className="h-4 w-4 sm:h-5 sm:w-5 flex-shrink-0" />
                            ) : (
                              <FileText className="h-4 w-4 sm:h-5 sm:w-5 flex-shrink-0" />
                            )}
                            <span className="truncate">{viewingItem?.title}</span>
                          </>
                        )}
                      </DialogTitle>
                      <DialogDescription className="flex items-center gap-2 mt-1">
                        <Badge variant="secondary" className="text-xs">
                          {viewingItem?.type?.toUpperCase()}
                        </Badge>
                        <Badge variant="outline" className="text-xs">
                          {viewingItem?.scope === "company" ? (
                            <><Building2 className="h-3 w-3 mr-1" />Company</>
                          ) : viewingItem?.scope === "team" ? (
                            <><Users className="h-3 w-3 mr-1" />Team</>
                          ) : (
                            <><Lock className="h-3 w-3 mr-1" />Private</>
                          )}
                        </Badge>
                      </DialogDescription>
                    </div>
                    <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
                      {viewDialogMode === 'view' && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 px-2 sm:px-3"
                            onClick={async () => {
                              const url = `${window.location.origin}/knowledge-base/${viewingItem?.id}`;
                              try {
                                await navigator.clipboard.writeText(url);
                                setLinkCopied(true);
                                toast({
                                  title: "Link copied!",
                                  description: "The shareable link has been copied to your clipboard.",
                                });
                                setTimeout(() => setLinkCopied(false), 2000);
                              } catch (err) {
                                toast({
                                  title: "Failed to copy",
                                  description: "Could not copy link to clipboard.",
                                  variant: "destructive",
                                });
                              }
                            }}
                            data-testid="button-share-view"
                          >
                            {linkCopied ? <Check className="h-4 w-4 sm:mr-2" /> : <Share2 className="h-4 w-4 sm:mr-2" />}
                            <span className="hidden sm:inline">{linkCopied ? "Copied!" : "Share"}</span>
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="hidden sm:flex h-8"
                            onClick={() => {
                              setIsViewDialogOpen(false);
                              setLocation(`/knowledge-base/${viewingItem?.id}`);
                            }}
                            data-testid="button-fullscreen-view"
                          >
                            <Maximize2 className="h-4 w-4 mr-2" />
                            Full Screen
                          </Button>
                        </>
                      )}
                      {viewDialogMode === 'edit' ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 px-2 sm:px-3"
                          onClick={() => setViewDialogMode('view')}
                        >
                          <Eye className="h-4 w-4 sm:mr-2" />
                          <span className="hidden sm:inline">Preview</span>
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 px-2 sm:px-3"
                          onClick={handleSwitchToEdit}
                          data-testid="button-switch-to-edit"
                        >
                          <Edit className="h-4 w-4 sm:mr-2" />
                          <span className="hidden sm:inline">Edit</span>
                        </Button>
                      )}
                    </div>
                  </div>
                </DialogHeader>
                
                <div className="flex-1 min-h-0 overflow-y-auto pr-1">
                  {viewDialogMode === 'edit' ? (
                    <div className="grid gap-4 py-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="grid gap-2">
                          <Label htmlFor="view-type">Type</Label>
                          <Select
                            value={formData.type}
                            onValueChange={(value: "faq" | "document" | "training") =>
                              setFormData({ ...formData, type: value })
                            }
                            disabled
                          >
                            <SelectTrigger id="view-type">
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
                          <Label htmlFor="view-scope">Visibility Scope</Label>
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
                            <SelectTrigger id="view-scope">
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
                        <Label htmlFor="view-title">Title</Label>
                        <Input
                          id="view-title"
                          value={formData.title}
                          onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                          placeholder="Enter a descriptive title..."
                        />
                      </div>
                      
                      <div className="grid gap-2">
                        <Label htmlFor="view-content">Content</Label>
                        <RichTextEditor
                          content={formData.content}
                          onChange={(content) => setFormData({ ...formData, content })}
                          placeholder="Enter the information or document content... Use @ to mention knowledge items or process maps."
                          knowledgeItems={knowledgeItems?.map((item: AIKnowledgeItem) => ({
                            id: item.id,
                            title: item.title,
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
                                  id={`view-team-${team.id}`}
                                  checked={formData.teamIds.includes(team.id)}
                                  onCheckedChange={(checked) => {
                                    if (checked) {
                                      setFormData({ ...formData, teamIds: [...formData.teamIds, team.id] });
                                    } else {
                                      setFormData({ ...formData, teamIds: formData.teamIds.filter(id => id !== team.id) });
                                    }
                                  }}
                                />
                                <label
                                  htmlFor={`view-team-${team.id}`}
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
                        <Label htmlFor="view-owner">Owner</Label>
                        <Select
                          value={formData.ownerId}
                          onValueChange={(value) => setFormData({ ...formData, ownerId: value })}
                        >
                          <SelectTrigger id="view-owner">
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
                      
                      {editingItem && (
                        <div className="grid gap-2">
                          <Label>Cover Image</Label>
                          <div className="flex items-start gap-4">
                            <div className="flex-shrink-0">
                              {(coverImagePreview || formData.coverImagePath) ? (
                                <div className="relative">
                                  <img
                                    src={coverImagePreview || resolveObjectPath(formData.coverImagePath)}
                                    alt="Cover preview"
                                    className="w-24 h-24 object-cover rounded-lg border"
                                  />
                                  <Button
                                    variant="destructive"
                                    size="icon"
                                    className="absolute -top-2 -right-2 h-6 w-6"
                                    onClick={() => {
                                      setCoverImageFile(null);
                                      setCoverImagePreview("");
                                      setFormData({ ...formData, coverImagePath: "" });
                                    }}
                                  >
                                    <X className="h-3 w-3" />
                                  </Button>
                                </div>
                              ) : (
                                <div className="w-24 h-24 bg-muted rounded-lg border flex items-center justify-center">
                                  <Image className="h-8 w-8 text-muted-foreground opacity-50" />
                                </div>
                              )}
                            </div>
                            <div className="flex flex-col gap-2">
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleCoverImageSelect}
                                className="hidden"
                                id="view-cover-image-input"
                              />
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => document.getElementById('view-cover-image-input')?.click()}
                              >
                                <Upload className="h-4 w-4 mr-2" />
                                Select Image
                              </Button>
                              {coverImageFile && (
                                <Button
                                  size="sm"
                                  onClick={() => handleUploadCoverImage(editingItem.id)}
                                  disabled={uploadingCoverImage}
                                >
                                  {uploadingCoverImage ? "Uploading..." : "Upload Image"}
                                </Button>
                              )}
                              <p className="text-xs text-muted-foreground">
                                Recommended: 400x400px or larger
                              </p>
                            </div>
                          </div>
                        </div>
                      )}
                      
                      {editingItem && user?.id && (
                        <KnowledgeItemComments 
                          knowledgeItemId={editingItem.id} 
                          currentUserId={user.id} 
                        />
                      )}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {viewingItem?.coverImagePath && (
                        <div className="flex justify-center">
                          <img
                            src={resolveObjectPath(viewingItem.coverImagePath)}
                            alt={viewingItem.title}
                            className="max-w-md max-h-64 object-cover rounded-lg border"
                            data-testid="img-view-cover"
                          />
                        </div>
                      )}
                      
                      <div 
                        className="prose prose-sm dark:prose-invert max-w-none p-4 bg-muted/30 rounded-lg"
                        dangerouslySetInnerHTML={{ __html: sanitizeHTML(viewingItem?.content || "") }}
                        onClick={handleMentionClick}
                        data-testid="view-content"
                      />
                      
                      <div className="flex flex-wrap gap-3 pt-4 border-t">
                        <Badge 
                          variant="outline" 
                          className="text-xs bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300"
                        >
                          <Eye className="h-3 w-3 mr-1" />
                          {viewingItem?.viewCount || 0} views
                        </Badge>
                        <Badge 
                          variant="outline" 
                          className="text-xs bg-purple-50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-700 text-purple-700 dark:text-purple-300"
                        >
                          <RefreshCw className="h-3 w-3 mr-1" />
                          {viewingItem?.updateCount || 0} updates
                        </Badge>
                        {viewingItem?.teamIds && viewingItem.teamIds.length > 0 && (
                          viewingItem.teamIds.map((teamId: string) => (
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
                          Owner: {getOwnerName(viewingItem?.ownerId)}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          Added {viewingItem?.createdAt ? new Date(viewingItem.createdAt).toLocaleDateString() : 'Unknown'}
                        </span>
                      </div>
                      
                      {viewingItem && user?.id && (
                        <KnowledgeItemComments 
                          knowledgeItemId={viewingItem.id} 
                          currentUserId={user.id} 
                        />
                      )}
                    </div>
                  )}
                </div>
                
                <DialogFooter className="flex-shrink-0">
                  {viewDialogMode === 'edit' ? (
                    <div className="flex gap-2 w-full justify-end">
                      <Button variant="outline" onClick={() => setViewDialogMode('view')}>
                        Cancel
                      </Button>
                      <Button
                        onClick={handleSaveKnowledgeItem}
                        disabled={
                          !formData.title || 
                          !formData.content || 
                          saveKnowledgeItemMutation.isPending ||
                          (formData.scope === "team" && formData.teamIds.length === 0)
                        }
                      >
                        {saveKnowledgeItemMutation.isPending ? "Saving..." : "Save Changes"}
                      </Button>
                    </div>
                  ) : (
                    <Button variant="outline" onClick={() => setIsViewDialogOpen(false)}>
                      Close
                    </Button>
                  )}
                </DialogFooter>
              </DialogContent>
            </Dialog>
            
            {/* Version History Dialog */}
            <Dialog open={historyDialogOpen} onOpenChange={setHistoryDialogOpen}>
              <DialogContent className="max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <History className="h-5 w-5" />
                    Version History
                  </DialogTitle>
                  <DialogDescription>
                    {selectedItemForHistory?.title} - View and restore previous versions
                  </DialogDescription>
                </DialogHeader>
                
                <ScrollArea className="flex-1 pr-4">
                  {versionsLoading ? (
                    <div className="space-y-3">
                      {[1, 2, 3].map((i) => (
                        <Skeleton key={i} className="h-24 w-full" />
                      ))}
                    </div>
                  ) : !versions || versions.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <History className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p>No version history available</p>
                      <p className="text-sm mt-2">
                        Versions are created when you update the content or title
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {versions.map((version, index) => (
                        <Card key={version.id} className="p-4" data-testid={`card-version-${version.id}`}>
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-2">
                                <Badge variant="secondary" className="text-xs">
                                  Version {version.versionNumber}
                                </Badge>
                                {index === 0 && (
                                  <Badge variant="outline" className="text-xs">
                                    Previous
                                  </Badge>
                                )}
                              </div>
                              <h4 className="font-medium text-sm truncate">{version.title}</h4>
                              <div 
                                className="text-xs text-muted-foreground line-clamp-2 mt-1 prose prose-sm prose-invert max-w-none"
                                dangerouslySetInnerHTML={{ __html: sanitizeHTML(version.content) }}
                              />
                              <p className="text-xs text-muted-foreground mt-2">
                                Saved {version.createdAt ? new Date(version.createdAt).toLocaleString() : 'Unknown'}
                              </p>
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleRestoreVersion(version.id)}
                              disabled={restoreVersionMutation.isPending}
                              data-testid={`button-restore-${version.id}`}
                            >
                              <RotateCcw className="h-3 w-3 mr-1" />
                              Restore
                            </Button>
                          </div>
                        </Card>
                      ))}
                    </div>
                  )}
                </ScrollArea>
                
                <DialogFooter>
                  <Button variant="outline" onClick={() => setHistoryDialogOpen(false)}>
                    Close
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            
            {/* Create Todo Dialog */}
            <Dialog open={createTodoDialogOpen} onOpenChange={(open) => {
              setCreateTodoDialogOpen(open);
              if (!open) {
                setSelectedItemForAction(null);
                setSelectedTeamIdForTodo("");
              }
            }}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <CheckSquare className="h-5 w-5" />
                    Create Todo from Knowledge Item
                  </DialogTitle>
                  <DialogDescription>
                    Create a new todo based on: {selectedItemForAction?.title}
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid gap-2">
                    <Label htmlFor="todo-team">Team *</Label>
                    <Select
                      value={selectedTeamIdForTodo}
                      onValueChange={setSelectedTeamIdForTodo}
                    >
                      <SelectTrigger id="todo-team" data-testid="select-todo-team">
                        <SelectValue placeholder="Select a team..." />
                      </SelectTrigger>
                      <SelectContent>
                        {teams && teams.map((team: any) => (
                          <SelectItem key={team.id} value={team.id}>
                            {team.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      Select a team to create the todo. The todo will be created with default values and you can edit it afterwards.
                    </p>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setCreateTodoDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    onClick={() => {
                      if (selectedItemForAction && selectedTeamIdForTodo) {
                        createTodoMutation.mutate({
                          knowledgeItemId: selectedItemForAction.id,
                          teamId: selectedTeamIdForTodo,
                        });
                      }
                    }}
                    disabled={!selectedTeamIdForTodo || createTodoMutation.isPending}
                    data-testid="button-confirm-create-todo"
                  >
                    {createTodoMutation.isPending ? "Creating..." : "Create Todo"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            
            {/* Create Issue Dialog */}
            <Dialog open={createIssueDialogOpen} onOpenChange={(open) => {
              setCreateIssueDialogOpen(open);
              if (!open) {
                setSelectedItemForAction(null);
                setSelectedTeamIdForIssue("");
              }
            }}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <AlertCircle className="h-5 w-5" />
                    Create Issue from Knowledge Item
                  </DialogTitle>
                  <DialogDescription>
                    Create a new issue based on: {selectedItemForAction?.title}
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid gap-2">
                    <Label htmlFor="issue-team">Team *</Label>
                    <Select
                      value={selectedTeamIdForIssue}
                      onValueChange={setSelectedTeamIdForIssue}
                    >
                      <SelectTrigger id="issue-team" data-testid="select-issue-team">
                        <SelectValue placeholder="Select a team..." />
                      </SelectTrigger>
                      <SelectContent>
                        {teams && teams.map((team: any) => (
                          <SelectItem key={team.id} value={team.id}>
                            {team.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      Select a team to create the issue. The issue will be created with default values and you can edit it afterwards.
                    </p>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setCreateIssueDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    onClick={() => {
                      if (selectedItemForAction && selectedTeamIdForIssue) {
                        createIssueMutation.mutate({
                          knowledgeItemId: selectedItemForAction.id,
                          teamId: selectedTeamIdForIssue,
                        });
                      }
                    }}
                    disabled={!selectedTeamIdForIssue || createIssueMutation.isPending}
                    data-testid="button-confirm-create-issue"
                  >
                    {createIssueMutation.isPending ? "Creating..." : "Create Issue"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)}>
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="company" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm px-1.5 sm:px-3">
                <Building2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                Company
              </TabsTrigger>
              <TabsTrigger value="team" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm px-1.5 sm:px-3">
                <Users className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                Team
              </TabsTrigger>
              <TabsTrigger value="private" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm px-1.5 sm:px-3">
                <Lock className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                Private
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value="company" className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Knowledge shared across your entire company
              </p>
              {renderKnowledgeItems("company")}
            </TabsContent>
            
            <TabsContent value="team" className="space-y-4">
              {teams && Array.isArray(teams) && teams.length > 0 ? (
                <div className="space-y-2">
                  <Label>Select Team</Label>
                  <Select
                    value={knowledgeTeamId || "all"}
                    onValueChange={(value) => setKnowledgeTeamId(value === "all" ? "" : value)}
                  >
                    <SelectTrigger data-testid="select-team">
                      <SelectValue placeholder="Choose a team" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">
                        <div className="flex items-center gap-2">
                          <Users className="h-4 w-4" />
                          All Teams
                        </div>
                      </SelectItem>
                      {teams && teams.map((team: any) => (
                        <SelectItem key={team.id} value={team.id}>
                          {team.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
              <p className="text-sm text-muted-foreground">
                {knowledgeTeamId ? "Knowledge shared within a specific team" : "Knowledge shared across all teams"}
              </p>
              {renderKnowledgeItems("team")}
            </TabsContent>
            
            <TabsContent value="private" className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Your personal knowledge, only visible to you
              </p>
              {renderKnowledgeItems("private")}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
          </div>
        </main>
      </div>
    </div>
  );
}
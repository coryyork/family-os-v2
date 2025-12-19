import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Plus, Edit, Trash2, Upload, Share2, Eye, Copy, MoreHorizontal, FileEdit, Link2, ExternalLink, Check, X, Clock, GitBranch, Users, UserPlus } from "lucide-react";
import { format } from "date-fns";
import { useLocation } from "wouter";

interface Draft {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  status: string;
  isPublished: boolean;
  shareToken?: string;
  sharePermission?: string;
  createdById: string;
  createdBy?: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
}

interface SharedDraft extends Draft {
  sharePermission: string;
}

interface DraftUserShare {
  id: string;
  draftId: string;
  userId: string;
  sharedById: string;
  permission: string;
  sharedAt: string;
  user: { id: string; name: string; email: string };
  sharedBy: { id: string; name: string };
}

interface OrgUser {
  id: string;
  name: string;
  email: string;
}

export default function AccountabilityChartDraftsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isShareDialogOpen, setIsShareDialogOpen] = useState(false);
  const [isUserShareDialogOpen, setIsUserShareDialogOpen] = useState(false);
  const [selectedDraft, setSelectedDraft] = useState<Draft | null>(null);
  const [newDraftName, setNewDraftName] = useState("");
  const [newDraftDescription, setNewDraftDescription] = useState("");
  const [copyFromLive, setCopyFromLive] = useState(false);
  const [sharePermission, setSharePermission] = useState<string>("view");
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [userSharePermission, setUserSharePermission] = useState<string>("view");
  const [activeTab, setActiveTab] = useState("my-drafts");

  const { data: drafts, isLoading } = useQuery<Draft[]>({
    queryKey: ["/api/accountability-drafts"],
  });

  const { data: sharedWithMe, isLoading: isLoadingShared } = useQuery<SharedDraft[]>({
    queryKey: ["/api/accountability-drafts/shared-with-me"],
  });

  const { data: orgUsers } = useQuery<OrgUser[]>({
    queryKey: ["/api/users"],
    enabled: isUserShareDialogOpen,
  });

  const { data: draftShares } = useQuery<DraftUserShare[]>({
    queryKey: ["/api/accountability-drafts", selectedDraft?.id, "user-shares"],
    enabled: !!selectedDraft && isUserShareDialogOpen,
  });

  const createDraftMutation = useMutation({
    mutationFn: async (data: { name: string; description?: string; copyFromLive?: boolean }) => {
      const res = await apiRequest("POST", "/api/accountability-drafts", data);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts"] });
      setIsCreateDialogOpen(false);
      setNewDraftName("");
      setNewDraftDescription("");
      setCopyFromLive(false);
      toast({ title: "Draft created successfully" });
    },
    onError: () => {
      toast({ title: "Failed to create draft", variant: "destructive" });
    },
  });

  const updateDraftMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<Draft> }) => {
      const res = await apiRequest("PATCH", `/api/accountability-drafts/${id}`, data);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts"] });
      setIsEditDialogOpen(false);
      setSelectedDraft(null);
      toast({ title: "Draft updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update draft", variant: "destructive" });
    },
  });

  const deleteDraftMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/accountability-drafts/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts"] });
      toast({ title: "Draft deleted successfully" });
    },
    onError: () => {
      toast({ title: "Failed to delete draft", variant: "destructive" });
    },
  });

  const publishDraftMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("POST", `/api/accountability-drafts/${id}/publish`);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/org-chart"] });
      toast({ title: "Draft published! Live chart has been updated." });
    },
    onError: () => {
      toast({ title: "Failed to publish draft", variant: "destructive" });
    },
  });

  const shareDraftMutation = useMutation({
    mutationFn: async ({ id, permission }: { id: string; permission: string | null }) => {
      const res = await apiRequest("POST", `/api/accountability-drafts/${id}/share`, { permission });
      return await res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts"] });
      if (data.shareUrl) {
        navigator.clipboard.writeText(`${window.location.origin}${data.shareUrl}`);
        toast({ title: "Share link copied to clipboard!" });
      } else {
        toast({ title: "Sharing disabled" });
      }
      setIsShareDialogOpen(false);
      setSelectedDraft(null);
    },
    onError: () => {
      toast({ title: "Failed to update sharing", variant: "destructive" });
    },
  });

  const shareWithUsersMutation = useMutation({
    mutationFn: async ({ draftId, userIds, permission }: { draftId: string; userIds: string[]; permission: string }) => {
      const res = await apiRequest("POST", `/api/accountability-drafts/${draftId}/user-shares`, { userIds, permission });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts", selectedDraft?.id, "user-shares"] });
      toast({ title: "Draft shared with selected users" });
      setSelectedUsers([]);
    },
    onError: () => {
      toast({ title: "Failed to share with users", variant: "destructive" });
    },
  });

  const unshareWithUserMutation = useMutation({
    mutationFn: async ({ draftId, userId }: { draftId: string; userId: string }) => {
      await apiRequest("DELETE", `/api/accountability-drafts/${draftId}/user-shares/${userId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts", selectedDraft?.id, "user-shares"] });
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts/shared-with-me"] });
      toast({ title: "Access removed" });
    },
    onError: () => {
      toast({ title: "Failed to remove access", variant: "destructive" });
    },
  });

  const handleCreateDraft = () => {
    if (!newDraftName.trim()) return;
    createDraftMutation.mutate({
      name: newDraftName.trim(),
      description: newDraftDescription.trim() || undefined,
      copyFromLive,
    });
  };

  const handleUpdateDraft = () => {
    if (!selectedDraft || !newDraftName.trim()) return;
    updateDraftMutation.mutate({
      id: selectedDraft.id,
      data: {
        name: newDraftName.trim(),
        description: newDraftDescription.trim() || undefined,
      },
    });
  };

  const handleShare = () => {
    if (!selectedDraft) return;
    shareDraftMutation.mutate({
      id: selectedDraft.id,
      permission: sharePermission,
    });
  };

  const handleDisableSharing = () => {
    if (!selectedDraft) return;
    shareDraftMutation.mutate({
      id: selectedDraft.id,
      permission: null,
    });
  };

  const copyShareLink = (draft: Draft) => {
    if (draft.shareToken) {
      navigator.clipboard.writeText(`${window.location.origin}/share/accountability/${draft.shareToken}`);
      toast({ title: "Share link copied to clipboard!" });
    }
  };

  const openEditDialog = (draft: Draft) => {
    setSelectedDraft(draft);
    setNewDraftName(draft.name);
    setNewDraftDescription(draft.description || "");
    setIsEditDialogOpen(true);
  };

  const openUserShareDialog = (draft: Draft) => {
    setSelectedDraft(draft);
    setSelectedUsers([]);
    setUserSharePermission("view");
    setIsUserShareDialogOpen(true);
  };

  const handleShareWithUsers = () => {
    if (!selectedDraft || selectedUsers.length === 0) return;
    shareWithUsersMutation.mutate({
      draftId: selectedDraft.id,
      userIds: selectedUsers,
      permission: userSharePermission,
    });
  };

  const toggleUserSelection = (userId: string) => {
    setSelectedUsers(prev => 
      prev.includes(userId) 
        ? prev.filter(id => id !== userId)
        : [...prev, userId]
    );
  };

  const getAvailableUsers = () => {
    if (!orgUsers) return [];
    const sharedUserIds = draftShares?.map(s => s.userId) || [];
    return orgUsers.filter(u => 
      u.id !== user?.id && // Exclude current user
      u.id !== selectedDraft?.createdById && // Exclude draft creator
      !sharedUserIds.includes(u.id) // Exclude already shared users
    );
  };

  const openShareDialog = (draft: Draft) => {
    setSelectedDraft(draft);
    setSharePermission(draft.sharePermission || "view");
    setIsShareDialogOpen(true);
  };

  const getStatusBadge = (draft: Draft) => {
    if (draft.isPublished) {
      return <Badge variant="default" className="bg-green-500" data-testid={`badge-published-${draft.id}`}><Check className="w-3 h-3 mr-1" />Published</Badge>;
    }
    return <Badge variant="secondary" data-testid={`badge-draft-${draft.id}`}><FileEdit className="w-3 h-3 mr-1" />Draft</Badge>;
  };

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <Header />
        <main className="flex-1 p-6 bg-gray-50 dark:bg-gray-900 overflow-auto">
          <div className="max-w-6xl mx-auto">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h1 className="text-2xl font-bold flex items-center gap-2" data-testid="page-title">
                  <GitBranch className="w-6 h-6" />
                  Accountability Chart Drafts
                </h1>
                <p className="text-muted-foreground mt-1">
                  Create and manage draft versions of your accountability chart before publishing
                </p>
              </div>
              <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
                <DialogTrigger asChild>
                  <Button data-testid="button-create-draft">
                    <Plus className="w-4 h-4 mr-2" />
                    New Draft
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Create New Draft</DialogTitle>
                    <DialogDescription>
                      Create a new draft to experiment with your accountability chart structure
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="draft-name">Draft Name</Label>
                      <Input
                        id="draft-name"
                        value={newDraftName}
                        onChange={(e) => setNewDraftName(e.target.value)}
                        placeholder="e.g., Q2 Restructure"
                        data-testid="input-draft-name"
                      />
                    </div>
                    <div>
                      <Label htmlFor="draft-description">Description (optional)</Label>
                      <Textarea
                        id="draft-description"
                        value={newDraftDescription}
                        onChange={(e) => setNewDraftDescription(e.target.value)}
                        placeholder="Describe the purpose of this draft..."
                        data-testid="input-draft-description"
                      />
                    </div>
                    <div className="flex items-center space-x-2">
                      <Switch
                        id="copy-from-live"
                        checked={copyFromLive}
                        onCheckedChange={setCopyFromLive}
                        data-testid="switch-copy-from-live"
                      />
                      <Label htmlFor="copy-from-live" className="cursor-pointer">
                        Copy from current live chart
                      </Label>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setIsCreateDialogOpen(false)}>
                      Cancel
                    </Button>
                    <Button 
                      onClick={handleCreateDraft} 
                      disabled={!newDraftName.trim() || createDraftMutation.isPending}
                      data-testid="button-create-draft-submit"
                    >
                      {createDraftMutation.isPending ? "Creating..." : "Create Draft"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="mb-4">
                <TabsTrigger value="my-drafts" data-testid="tab-my-drafts">
                  My Drafts
                  {drafts && drafts.length > 0 && (
                    <Badge variant="secondary" className="ml-2">{drafts.length}</Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value="shared-with-me" data-testid="tab-shared-with-me">
                  <Users className="w-4 h-4 mr-1" />
                  Shared with Me
                  {sharedWithMe && sharedWithMe.length > 0 && (
                    <Badge variant="secondary" className="ml-2">{sharedWithMe.length}</Badge>
                  )}
                </TabsTrigger>
              </TabsList>

              <TabsContent value="my-drafts">
                {isLoading ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {[1, 2, 3].map((i) => (
                      <Card key={i} className="animate-pulse">
                        <CardHeader>
                          <div className="h-5 bg-gray-200 dark:bg-gray-700 rounded w-3/4"></div>
                          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/2 mt-2"></div>
                        </CardHeader>
                        <CardContent>
                          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full"></div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                ) : drafts?.length === 0 ? (
                  <Card className="p-12 text-center">
                    <div className="flex flex-col items-center gap-4">
                      <GitBranch className="w-12 h-12 text-muted-foreground" />
                      <div>
                        <h3 className="text-lg font-semibold">No drafts yet</h3>
                        <p className="text-muted-foreground">
                      Create your first draft to start experimenting with your accountability chart
                    </p>
                  </div>
                  <Button onClick={() => setIsCreateDialogOpen(true)} data-testid="button-create-first-draft">
                    <Plus className="w-4 h-4 mr-2" />
                    Create First Draft
                  </Button>
                </div>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {drafts?.map((draft) => (
                  <Card key={draft.id} className="hover:shadow-lg transition-shadow" data-testid={`card-draft-${draft.id}`}>
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <CardTitle className="text-lg flex items-center gap-2" data-testid={`text-draft-name-${draft.id}`}>
                            {draft.name}
                          </CardTitle>
                          {draft.description && (
                            <CardDescription className="mt-1">{draft.description}</CardDescription>
                          )}
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" data-testid={`button-menu-${draft.id}`}>
                              <MoreHorizontal className="w-4 h-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => navigate(`/accountability-chart/draft/${draft.id}`)} data-testid={`menu-edit-${draft.id}`}>
                              <Edit className="w-4 h-4 mr-2" />
                              Edit Chart
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openEditDialog(draft)} data-testid={`menu-rename-${draft.id}`}>
                              <FileEdit className="w-4 h-4 mr-2" />
                              Rename
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openShareDialog(draft)} data-testid={`menu-share-${draft.id}`}>
                              <Share2 className="w-4 h-4 mr-2" />
                              Share Link
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openUserShareDialog(draft)} data-testid={`menu-share-users-${draft.id}`}>
                              <UserPlus className="w-4 h-4 mr-2" />
                              Share with Users
                            </DropdownMenuItem>
                            {draft.shareToken && (
                              <DropdownMenuItem onClick={() => copyShareLink(draft)} data-testid={`menu-copy-link-${draft.id}`}>
                                <Copy className="w-4 h-4 mr-2" />
                                Copy Link
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <DropdownMenuItem 
                                  onSelect={(e) => e.preventDefault()}
                                  className="text-blue-600"
                                  data-testid={`menu-publish-${draft.id}`}
                                >
                                  <Upload className="w-4 h-4 mr-2" />
                                  Publish to Live
                                </DropdownMenuItem>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Publish Draft?</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    This will replace your current live accountability chart with this draft. 
                                    This action cannot be undone. Are you sure you want to publish "{draft.name}"?
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => publishDraftMutation.mutate(draft.id)}
                                    className="bg-blue-600 hover:bg-blue-700"
                                    data-testid={`button-confirm-publish-${draft.id}`}
                                  >
                                    {publishDraftMutation.isPending ? "Publishing..." : "Publish"}
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                            <DropdownMenuSeparator />
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <DropdownMenuItem 
                                  onSelect={(e) => e.preventDefault()}
                                  className="text-red-600"
                                  data-testid={`menu-delete-${draft.id}`}
                                >
                                  <Trash2 className="w-4 h-4 mr-2" />
                                  Delete
                                </DropdownMenuItem>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Delete Draft?</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    This will permanently delete the draft "{draft.name}". This action cannot be undone.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => deleteDraftMutation.mutate(draft.id)}
                                    className="bg-red-600 hover:bg-red-700"
                                    data-testid={`button-confirm-delete-${draft.id}`}
                                  >
                                    Delete
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-center justify-between mb-3">
                        {getStatusBadge(draft)}
                        {draft.shareToken && (
                          <Badge variant="outline" className="text-blue-600">
                            <Link2 className="w-3 h-3 mr-1" />
                            Shared ({draft.sharePermission})
                          </Badge>
                        )}
                      </div>
                      <div className="text-sm text-muted-foreground space-y-1">
                        <div className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          Updated {format(new Date(draft.updatedAt), "MMM d, yyyy")}
                        </div>
                        {draft.createdBy && (
                          <div>Created by {draft.createdBy.name}</div>
                        )}
                      </div>
                      <div className="mt-4 flex gap-2">
                        <Button 
                          variant="outline" 
                          size="sm" 
                          className="flex-1"
                          onClick={() => navigate(`/accountability-chart/draft/${draft.id}`)}
                          data-testid={`button-view-${draft.id}`}
                        >
                          <Eye className="w-4 h-4 mr-1" />
                          View & Edit
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
              </TabsContent>

              <TabsContent value="shared-with-me">
                {isLoadingShared ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {[1, 2].map((i) => (
                      <Card key={i} className="animate-pulse">
                        <CardHeader>
                          <div className="h-5 bg-gray-200 dark:bg-gray-700 rounded w-3/4"></div>
                          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/2 mt-2"></div>
                        </CardHeader>
                        <CardContent>
                          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full"></div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                ) : sharedWithMe?.length === 0 ? (
                  <Card className="p-12 text-center">
                    <div className="flex flex-col items-center gap-4">
                      <Users className="w-12 h-12 text-muted-foreground" />
                      <div>
                        <h3 className="text-lg font-semibold">No shared drafts</h3>
                        <p className="text-muted-foreground">
                          Drafts that others share with you will appear here
                        </p>
                      </div>
                    </div>
                  </Card>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {sharedWithMe?.map((draft) => (
                      <Card key={draft.id} className="hover:shadow-lg transition-shadow" data-testid={`card-shared-draft-${draft.id}`}>
                        <CardHeader className="pb-2">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <CardTitle className="text-lg flex items-center gap-2" data-testid={`text-shared-draft-name-${draft.id}`}>
                                {draft.name}
                              </CardTitle>
                              {draft.description && (
                                <CardDescription className="mt-1">{draft.description}</CardDescription>
                              )}
                            </div>
                            <Badge variant="outline" className="text-purple-600">
                              <Users className="w-3 h-3 mr-1" />
                              {draft.sharePermission === 'edit' ? 'Can Edit' : 'View Only'}
                            </Badge>
                          </div>
                        </CardHeader>
                        <CardContent>
                          <div className="text-sm text-muted-foreground space-y-1">
                            <div className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              Updated {format(new Date(draft.updatedAt), "MMM d, yyyy")}
                            </div>
                            {draft.createdBy && (
                              <div>Shared by {draft.createdBy.name}</div>
                            )}
                          </div>
                          <div className="mt-4 flex gap-2">
                            <Button 
                              variant="outline" 
                              size="sm" 
                              className="flex-1"
                              onClick={() => navigate(`/accountability-chart/draft/${draft.id}`)}
                              data-testid={`button-view-shared-${draft.id}`}
                            >
                              <Eye className="w-4 h-4 mr-1" />
                              {draft.sharePermission === 'edit' ? 'View & Edit' : 'View'}
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </div>
        </main>
      </div>

      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Draft</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="edit-draft-name">Draft Name</Label>
              <Input
                id="edit-draft-name"
                value={newDraftName}
                onChange={(e) => setNewDraftName(e.target.value)}
                data-testid="input-edit-draft-name"
              />
            </div>
            <div>
              <Label htmlFor="edit-draft-description">Description</Label>
              <Textarea
                id="edit-draft-description"
                value={newDraftDescription}
                onChange={(e) => setNewDraftDescription(e.target.value)}
                data-testid="input-edit-draft-description"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditDialogOpen(false)}>Cancel</Button>
            <Button 
              onClick={handleUpdateDraft}
              disabled={!newDraftName.trim() || updateDraftMutation.isPending}
              data-testid="button-save-draft"
            >
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isShareDialogOpen} onOpenChange={setIsShareDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Share Draft</DialogTitle>
            <DialogDescription>
              Generate a link to share this draft with others
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Permission Level</Label>
              <Select value={sharePermission} onValueChange={setSharePermission}>
                <SelectTrigger data-testid="select-share-permission">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="view">View Only</SelectItem>
                  <SelectItem value="edit">Can Edit</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {selectedDraft?.shareToken && (
              <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-lg">
                <Label className="text-sm text-muted-foreground">Current Share Link</Label>
                <div className="flex items-center gap-2 mt-1">
                  <code className="flex-1 text-sm truncate">
                    {`${window.location.origin}/share/accountability/${selectedDraft.shareToken}`}
                  </code>
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => copyShareLink(selectedDraft)}
                    data-testid="button-copy-share-link"
                  >
                    <Copy className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            {selectedDraft?.shareToken && (
              <Button 
                variant="outline" 
                onClick={handleDisableSharing}
                disabled={shareDraftMutation.isPending}
                data-testid="button-disable-sharing"
              >
                Disable Sharing
              </Button>
            )}
            <Button 
              onClick={handleShare}
              disabled={shareDraftMutation.isPending}
              data-testid="button-generate-share-link"
            >
              {selectedDraft?.shareToken ? "Update Sharing" : "Generate Link"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isUserShareDialogOpen} onOpenChange={setIsUserShareDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Share with Team Members</DialogTitle>
            <DialogDescription>
              Select users from your organization to share this draft with
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Permission Level</Label>
              <Select value={userSharePermission} onValueChange={setUserSharePermission}>
                <SelectTrigger data-testid="select-user-share-permission">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="view">View Only</SelectItem>
                  <SelectItem value="edit">Can Edit</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {draftShares && draftShares.length > 0 && (
              <div>
                <Label className="text-sm text-muted-foreground mb-2 block">Currently shared with</Label>
                <div className="space-y-2 max-h-32 overflow-y-auto">
                  {draftShares.map((share) => (
                    <div key={share.id} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-800 rounded" data-testid={`shared-user-${share.userId}`}>
                      <div className="flex items-center gap-2">
                        <Avatar className="w-6 h-6">
                          <AvatarFallback className="text-xs">{share.user.name?.charAt(0) || 'U'}</AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="text-sm font-medium">{share.user.name}</div>
                          <div className="text-xs text-muted-foreground">{share.permission === 'edit' ? 'Can Edit' : 'View Only'}</div>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => unshareWithUserMutation.mutate({ draftId: selectedDraft!.id, userId: share.userId })}
                        disabled={unshareWithUserMutation.isPending}
                        data-testid={`button-remove-share-${share.userId}`}
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <Label className="text-sm text-muted-foreground mb-2 block">Add team members</Label>
              <ScrollArea className="h-48 border rounded-lg p-2">
                {getAvailableUsers().length === 0 ? (
                  <div className="text-sm text-muted-foreground text-center py-4">
                    No more users available to share with
                  </div>
                ) : (
                  <div className="space-y-1">
                    {getAvailableUsers().map((orgUser) => (
                      <div 
                        key={orgUser.id} 
                        className={`flex items-center gap-3 p-2 rounded cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 ${
                          selectedUsers.includes(orgUser.id) ? 'bg-blue-50 dark:bg-blue-900/20' : ''
                        }`}
                        onClick={() => toggleUserSelection(orgUser.id)}
                        data-testid={`user-option-${orgUser.id}`}
                      >
                        <Checkbox 
                          checked={selectedUsers.includes(orgUser.id)}
                          onCheckedChange={() => toggleUserSelection(orgUser.id)}
                        />
                        <Avatar className="w-8 h-8">
                          <AvatarFallback>{orgUser.name?.charAt(0) || 'U'}</AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="text-sm font-medium">{orgUser.name}</div>
                          <div className="text-xs text-muted-foreground">{orgUser.email}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsUserShareDialogOpen(false)}>
              Cancel
            </Button>
            <Button 
              onClick={handleShareWithUsers}
              disabled={selectedUsers.length === 0 || shareWithUsersMutation.isPending}
              data-testid="button-share-with-users"
            >
              <UserPlus className="w-4 h-4 mr-2" />
              {shareWithUsersMutation.isPending ? "Sharing..." : `Share with ${selectedUsers.length} user${selectedUsers.length !== 1 ? 's' : ''}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

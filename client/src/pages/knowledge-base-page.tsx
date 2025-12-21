import { useState } from "react";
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
  FolderPlus,
  FolderOpen,
  MoreHorizontal,
  RotateCcw,
  X
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AIKnowledgeItem, KnowledgeCollectionWithCount } from "@shared/schema";

interface KnowledgeFormData {
  title: string;
  content: string;
  type: "faq" | "document";
  teamIds: string[];
  scope: "company" | "team" | "private";
}

export default function KnowledgeBasePage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, handleTeamChange } = useTeam();
  const { toast } = useToast();
  
  const [activeTab, setActiveTab] = useState<"company" | "team" | "private">("company");
  const [knowledgeTeamId, setKnowledgeTeamId] = useState<string>("");
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AIKnowledgeItem | null>(null);
  const [formData, setFormData] = useState<KnowledgeFormData>({
    title: "",
    content: "",
    type: "faq",
    teamIds: [],
    scope: "company"
  });
  
  // Collections state
  const [isCollectionDialogOpen, setIsCollectionDialogOpen] = useState(false);
  const [editingCollection, setEditingCollection] = useState<KnowledgeCollectionWithCount | null>(null);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [collectionFormData, setCollectionFormData] = useState<{ 
    name: string; 
    description: string; 
    scope: "company" | "team" | "private";
    teamId: string;
  }>({ name: "", description: "", scope: "company", teamId: "" });
  const [showDeletedCollections, setShowDeletedCollections] = useState(false);
  
  // Extended type for items with team associations
  interface AIKnowledgeItemWithTeams extends AIKnowledgeItem {
    teamIds?: string[];
  }
  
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ai/knowledge"] });
      setIsAddDialogOpen(false);
      setEditingItem(null);
      setFormData({ title: "", content: "", type: "faq", teamIds: [], scope: "company" });
      toast({
        title: editingItem ? "Item updated" : "Item created",
        description: editingItem ? "Knowledge item has been updated." : "New knowledge item has been added.",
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
  
  // Collections query - filtered by current scope
  const { data: collections, isLoading: collectionsLoading } = useQuery<KnowledgeCollectionWithCount[]>({
    queryKey: ["/api/knowledge/collections", { scope: activeTab, teamId: knowledgeTeamId, includeDeleted: showDeletedCollections }],
    queryFn: async () => {
      const params = new URLSearchParams({ scope: activeTab });
      if (showDeletedCollections) params.append("includeDeleted", "true");
      if (activeTab === "team" && knowledgeTeamId) {
        params.append("teamId", knowledgeTeamId);
      }
      const res = await apiRequest("GET", `/api/knowledge/collections?${params}`);
      return await res.json();
    },
  });
  
  // Collection items query (when a collection is selected)
  const { data: collectionItems, isLoading: collectionItemsLoading } = useQuery<AIKnowledgeItemWithTeams[]>({
    queryKey: ["/api/knowledge/collections", selectedCollectionId, "items"],
    queryFn: async () => {
      if (!selectedCollectionId) return [];
      const res = await apiRequest("GET", `/api/knowledge/collections/${selectedCollectionId}/items`);
      return await res.json();
    },
    enabled: !!selectedCollectionId,
  });
  
  // Create/Update collection mutation
  const saveCollectionMutation = useMutation({
    mutationFn: async (data: { id?: string; name: string; description?: string; scope?: string; teamId?: string }) => {
      if (data.id) {
        const res = await apiRequest("PATCH", `/api/knowledge/collections/${data.id}`, { name: data.name, description: data.description });
        return await res.json();
      } else {
        const res = await apiRequest("POST", "/api/knowledge/collections", { 
          name: data.name, 
          description: data.description,
          scope: data.scope,
          teamId: data.teamId,
        });
        return await res.json();
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/knowledge/collections"] });
      setIsCollectionDialogOpen(false);
      setEditingCollection(null);
      setCollectionFormData({ name: "", description: "", scope: "company", teamId: "" });
      toast({
        title: editingCollection ? "Collection updated" : "Collection created",
        description: editingCollection ? "Collection has been updated." : "New collection has been created.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to save collection.",
        variant: "destructive",
      });
    },
  });
  
  // Delete collection mutation
  const deleteCollectionMutation = useMutation({
    mutationFn: async ({ id, permanent }: { id: string; permanent?: boolean }) => {
      const params = permanent ? "?permanent=true" : "";
      const res = await apiRequest("DELETE", `/api/knowledge/collections/${id}${params}`);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/knowledge/collections"] });
      setSelectedCollectionId(null);
      toast({
        title: "Collection deleted",
        description: "Collection has been moved to trash.",
      });
    },
  });
  
  // Restore collection mutation
  const restoreCollectionMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("POST", `/api/knowledge/collections/${id}/restore`);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/knowledge/collections"] });
      toast({
        title: "Collection restored",
        description: "Collection has been restored.",
      });
    },
  });
  
  const handleSaveCollection = () => {
    saveCollectionMutation.mutate({
      id: editingCollection?.id,
      name: collectionFormData.name,
      description: collectionFormData.description || undefined,
      scope: collectionFormData.scope,
      teamId: collectionFormData.scope === 'team' ? collectionFormData.teamId : undefined,
    });
  };
  
  const handleEditCollection = (collection: KnowledgeCollectionWithCount & { scope?: string; teamId?: string }) => {
    setEditingCollection(collection);
    setCollectionFormData({ 
      name: collection.name, 
      description: collection.description || "",
      scope: (collection.scope as "company" | "team" | "private") || "company",
      teamId: collection.teamId || "",
    });
    setIsCollectionDialogOpen(true);
  };
  
  const handleSaveKnowledgeItem = () => {
    // Use formData.scope for both create and edit
    const scope = editingItem ? formData.scope : activeTab;
    
    // Prepare the item data with teamIds
    const item = {
      title: formData.title,
      content: formData.content,
      type: formData.type,
      scope: scope,
      teamIds: scope === "team" ? formData.teamIds : undefined,
    };
    
    // When editing, include scope and teamIds in updates
    const updateData = editingItem ? {
      title: formData.title,
      content: formData.content,
      scope: formData.scope,
      teamIds: formData.scope === "team" ? formData.teamIds : undefined,
    } : item;
    
    saveKnowledgeItemMutation.mutate({
      id: editingItem?.id,
      item: updateData,
    });
  };
  
  const handleEditItem = (item: AIKnowledgeItemWithTeams) => {
    setEditingItem(item);
    setFormData({
      title: item.title,
      content: item.content,
      type: item.type as "faq" | "document",
      teamIds: item.teamIds || [],
      scope: item.scope as "company" | "team" | "private",
    });
    setIsAddDialogOpen(true);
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
    
    return (
      <div className="space-y-2">
        {items.map((item: AIKnowledgeItemWithTeams) => (
          <Card key={item.id} className="p-4" data-testid={`card-knowledge-${item.id}`}>
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  {item.type === "faq" ? (
                    <HelpCircle className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <FileText className="h-4 w-4 text-muted-foreground" />
                  )}
                  <h3 className="font-medium">{item.title}</h3>
                  <Badge variant="secondary" className="text-xs">
                    {item.type.toUpperCase()}
                  </Badge>
                </div>
                <div 
                  className="text-sm text-muted-foreground line-clamp-3 prose prose-sm prose-invert max-w-none"
                  dangerouslySetInnerHTML={{ __html: sanitizeHTML(item.content) }}
                  onClick={handleMentionClick}
                />
                <div className="flex items-center gap-2 mt-2 flex-wrap">
                  <p className="text-xs text-muted-foreground">
                    Added {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : 'Unknown'}
                  </p>
                  {item.teamIds && item.teamIds.length > 0 && (
                    <div className="flex items-center gap-1 flex-wrap">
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
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleEditItem(item)}
                  data-testid={`button-edit-${item.id}`}
                >
                  <Edit className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleDeleteItem(item.id)}
                  data-testid={`button-delete-${item.id}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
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
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="container max-w-6xl mx-auto">
            <div className="mb-8">
              <h1 className="text-3xl font-bold flex items-center gap-2">
                <Brain className="h-8 w-8" />
                Knowledge Base
              </h1>
              <p className="text-muted-foreground mt-2">
                Teach your AI assistant about your company, teams, and personal preferences.
              </p>
            </div>
            
            {/* Collections Section */}
            <Card className="mb-6">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <FolderOpen className="h-5 w-5" />
                      {activeTab === 'company' ? 'Company' : activeTab === 'team' ? 'Team' : 'Private'} Collections
                    </CardTitle>
                    <CardDescription>
                      Organize your {activeTab === 'company' ? 'company-wide' : activeTab === 'team' ? 'team' : 'private'} knowledge items into collections
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowDeletedCollections(!showDeletedCollections)}
                      data-testid="button-toggle-deleted-collections"
                    >
                      {showDeletedCollections ? "Hide Trash" : "Show Trash"}
                    </Button>
                    <Dialog open={isCollectionDialogOpen} onOpenChange={setIsCollectionDialogOpen}>
                      <DialogTrigger asChild>
                        <Button
                          onClick={() => {
                            setEditingCollection(null);
                            setCollectionFormData({ 
                              name: "", 
                              description: "", 
                              scope: activeTab,
                              teamId: activeTab === 'team' && knowledgeTeamId ? knowledgeTeamId : "",
                            });
                          }}
                          data-testid="button-create-collection"
                        >
                          <FolderPlus className="h-4 w-4 mr-2" />
                          New Collection
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>
                            {editingCollection ? "Edit Collection" : "Create Collection"}
                          </DialogTitle>
                          <DialogDescription>
                            {editingCollection ? "Update your collection details." : "Create a new collection to organize your knowledge items."}
                          </DialogDescription>
                        </DialogHeader>
                        <div className="grid gap-4 py-4">
                          <div className="grid gap-2">
                            <Label htmlFor="collection-name">Name</Label>
                            <Input
                              id="collection-name"
                              value={collectionFormData.name}
                              onChange={(e) => setCollectionFormData({ ...collectionFormData, name: e.target.value })}
                              placeholder="Collection name..."
                              data-testid="input-collection-name"
                            />
                          </div>
                          <div className="grid gap-2">
                            <Label htmlFor="collection-description">Description (optional)</Label>
                            <Input
                              id="collection-description"
                              value={collectionFormData.description}
                              onChange={(e) => setCollectionFormData({ ...collectionFormData, description: e.target.value })}
                              placeholder="Brief description..."
                              data-testid="input-collection-description"
                            />
                          </div>
                          
                          {/* Show current scope indicator */}
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            {getScopeIcon(collectionFormData.scope)}
                            <span>
                              This collection will be visible in the{' '}
                              <span className="font-medium">
                                {collectionFormData.scope === 'company' ? 'Company' : 
                                 collectionFormData.scope === 'team' ? 'Team' : 'Private'}
                              </span>{' '}
                              section
                            </span>
                          </div>
                          
                          {/* Team selector for team scope */}
                          {collectionFormData.scope === 'team' && teams && teams.length > 0 && (
                            <div className="grid gap-2">
                              <Label htmlFor="collection-team">Team</Label>
                              <Select
                                value={collectionFormData.teamId}
                                onValueChange={(value) => setCollectionFormData({ ...collectionFormData, teamId: value })}
                              >
                                <SelectTrigger data-testid="select-collection-team">
                                  <SelectValue placeholder="Select a team" />
                                </SelectTrigger>
                                <SelectContent>
                                  {teams.filter((team: any) => !team.isPrivate).map((team: any) => (
                                    <SelectItem key={team.id} value={team.id}>
                                      {team.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          )}
                        </div>
                        <DialogFooter>
                          <Button
                            onClick={handleSaveCollection}
                            disabled={
                              !collectionFormData.name || 
                              saveCollectionMutation.isPending ||
                              (collectionFormData.scope === 'team' && !collectionFormData.teamId)
                            }
                            data-testid="button-save-collection"
                          >
                            {saveCollectionMutation.isPending ? "Saving..." : (editingCollection ? "Update" : "Create")}
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {collectionsLoading ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                    <Skeleton className="h-32" />
                    <Skeleton className="h-32" />
                    <Skeleton className="h-32" />
                  </div>
                ) : !collections || collections.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <FolderOpen className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>No collections yet</p>
                    <p className="text-sm mt-2">Create your first collection to organize knowledge items</p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                      {collections.filter(c => !c.isDeleted).map((collection) => (
                        <Card 
                          key={collection.id} 
                          className={`cursor-pointer transition-all hover:shadow-md ${selectedCollectionId === collection.id ? 'ring-2 ring-primary' : ''}`}
                          onClick={() => setSelectedCollectionId(selectedCollectionId === collection.id ? null : collection.id)}
                          data-testid={`card-collection-${collection.id}`}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between mb-2">
                              <FolderOpen className="h-8 w-8 text-primary" />
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                                  <Button variant="ghost" size="icon" className="h-6 w-6" data-testid={`button-collection-menu-${collection.id}`}>
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleEditCollection(collection); }}>
                                    <Edit className="h-4 w-4 mr-2" />
                                    Edit
                                  </DropdownMenuItem>
                                  <DropdownMenuItem 
                                    className="text-destructive" 
                                    onClick={(e) => { e.stopPropagation(); deleteCollectionMutation.mutate({ id: collection.id }); }}
                                  >
                                    <Trash2 className="h-4 w-4 mr-2" />
                                    Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                            <h3 className="font-medium truncate">{collection.name}</h3>
                            {collection.description && (
                              <p className="text-xs text-muted-foreground truncate mt-1">{collection.description}</p>
                            )}
                            <Badge variant="secondary" className="mt-2">
                              {collection.itemCount} {collection.itemCount === 1 ? 'item' : 'items'}
                            </Badge>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                    
                    {/* Deleted collections */}
                    {showDeletedCollections && collections.filter(c => c.isDeleted).length > 0 && (
                      <div className="mt-6">
                        <h4 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
                          <Trash2 className="h-4 w-4" />
                          Trash
                        </h4>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                          {collections.filter(c => c.isDeleted).map((collection) => (
                            <Card 
                              key={collection.id} 
                              className="opacity-60"
                              data-testid={`card-deleted-collection-${collection.id}`}
                            >
                              <CardContent className="p-4">
                                <div className="flex items-start justify-between mb-2">
                                  <FolderOpen className="h-8 w-8 text-muted-foreground" />
                                  <div className="flex gap-1">
                                    <Button 
                                      variant="ghost" 
                                      size="icon" 
                                      className="h-6 w-6"
                                      onClick={() => restoreCollectionMutation.mutate(collection.id)}
                                      data-testid={`button-restore-collection-${collection.id}`}
                                    >
                                      <RotateCcw className="h-4 w-4" />
                                    </Button>
                                    <Button 
                                      variant="ghost" 
                                      size="icon" 
                                      className="h-6 w-6 text-destructive"
                                      onClick={() => {
                                        if (confirm("Permanently delete this collection? This cannot be undone.")) {
                                          deleteCollectionMutation.mutate({ id: collection.id, permanent: true });
                                        }
                                      }}
                                      data-testid={`button-permanent-delete-collection-${collection.id}`}
                                    >
                                      <X className="h-4 w-4" />
                                    </Button>
                                  </div>
                                </div>
                                <h3 className="font-medium truncate">{collection.name}</h3>
                                <Badge variant="secondary" className="mt-2">
                                  {collection.itemCount} {collection.itemCount === 1 ? 'item' : 'items'}
                                </Badge>
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
                
                {/* Selected collection items */}
                {selectedCollectionId && (
                  <div className="mt-6 border-t pt-6">
                    <div className="flex items-center justify-between mb-4">
                      <h4 className="font-medium">
                        Items in "{collections?.find(c => c.id === selectedCollectionId)?.name}"
                      </h4>
                      <Button variant="ghost" size="sm" onClick={() => setSelectedCollectionId(null)}>
                        <X className="h-4 w-4 mr-2" />
                        Close
                      </Button>
                    </div>
                    {collectionItemsLoading ? (
                      <div className="space-y-2">
                        <Skeleton className="h-16 w-full" />
                        <Skeleton className="h-16 w-full" />
                      </div>
                    ) : !collectionItems || collectionItems.length === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-4">No items in this collection</p>
                    ) : (
                      <div className="space-y-2">
                        {collectionItems.map((item) => (
                          <Card key={item.id} className="p-3" data-testid={`card-collection-item-${item.id}`}>
                            <div className="flex items-center gap-2">
                              {item.type === "faq" ? (
                                <HelpCircle className="h-4 w-4 text-muted-foreground" />
                              ) : (
                                <FileText className="h-4 w-4 text-muted-foreground" />
                              )}
                              <span className="font-medium">{item.title}</span>
                              <Badge variant="secondary" className="text-xs ml-auto">{item.type.toUpperCase()}</Badge>
                            </div>
                          </Card>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
      
      {/* Knowledge Base Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                AI Knowledge Management
              </CardTitle>
              <CardDescription>
                Add information that your AI assistant can reference when helping you
              </CardDescription>
            </div>
            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
              <DialogTrigger asChild>
                <Button
                  onClick={() => {
                    setEditingItem(null);
                    setFormData({ title: "", content: "", type: "faq", teamIds: knowledgeTeamId ? [knowledgeTeamId] : [], scope: activeTab });
                  }}
                  data-testid="button-add-knowledge"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add Knowledge
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>
                    {editingItem ? "Edit" : "Add"} Knowledge Item
                  </DialogTitle>
                  <DialogDescription>
                    Add information that your AI assistant can reference when helping you. Use @ to mention other knowledge items.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="type">Type</Label>
                      <Select
                        value={formData.type}
                        onValueChange={(value: "faq" | "document") =>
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
                      placeholder="Enter the information or document content... Use @ to mention other knowledge items."
                      knowledgeItems={knowledgeItems?.map((item: AIKnowledgeItem) => ({
                        id: item.id,
                        title: item.title,
                      })) || []}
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
          </div>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={(v) => {
            setActiveTab(v as any);
            setSelectedCollectionId(null); // Clear selected collection when switching tabs
          }}>
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="company" className="flex items-center gap-2">
                <Building2 className="h-4 w-4" />
                Company
              </TabsTrigger>
              <TabsTrigger value="team" className="flex items-center gap-2">
                <Users className="h-4 w-4" />
                Team
              </TabsTrigger>
              <TabsTrigger value="private" className="flex items-center gap-2">
                <Lock className="h-4 w-4" />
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
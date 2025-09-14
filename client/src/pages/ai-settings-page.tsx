import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { 
  Bot, 
  Plus, 
  FileText, 
  HelpCircle, 
  Building2, 
  Users, 
  Lock,
  Trash2,
  Edit,
  Upload,
  Volume2,
  MessageSquare,
  Settings
} from "lucide-react";
import type { AIKnowledgeItem, AISettings } from "@shared/schema";

interface KnowledgeFormData {
  title: string;
  content: string;
  type: "faq" | "document";
}

export default function AISettingsPage() {
  const { user } = useAuth();
  
  // Fetch teams
  const { data: teams } = useQuery({
    queryKey: ["/api/teams"],
  });
  const { toast } = useToast();
  
  const [activeTab, setActiveTab] = useState<"company" | "team" | "private">("company");
  const [selectedTeamId, setSelectedTeamId] = useState<string>("");
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AIKnowledgeItem | null>(null);
  const [formData, setFormData] = useState<KnowledgeFormData>({
    title: "",
    content: "",
    type: "faq"
  });
  
  // Fetch AI settings
  const { data: settings, isLoading: settingsLoading } = useQuery({
    queryKey: ["/api/ai/settings"],
  });
  
  // Fetch knowledge items based on scope
  const { data: knowledgeItems, isLoading: itemsLoading } = useQuery({
    queryKey: ["/api/ai/knowledge", { scope: activeTab, teamId: selectedTeamId }],
    queryFn: async () => {
      const params = new URLSearchParams({ scope: activeTab });
      if (activeTab === "team" && selectedTeamId) {
        params.append("teamId", selectedTeamId);
      }
      const res = await apiRequest("GET", `/api/ai/knowledge?${params}`);
      return await res.json();
    },
  });
  
  // Update settings mutation
  const updateSettingsMutation = useMutation({
    mutationFn: async (updates: Partial<AISettings>) => {
      const res = await apiRequest("PUT", "/api/ai/settings", updates);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ai/settings"] });
      toast({
        title: "Settings updated",
        description: "Your AI settings have been saved.",
      });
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
      setFormData({ title: "", content: "", type: "faq" });
      toast({
        title: editingItem ? "Item updated" : "Item created",
        description: editingItem ? "Knowledge item has been updated." : "New knowledge item has been added.",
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
  
  const handleSaveKnowledgeItem = () => {
    const item = {
      ...formData,
      scope: activeTab,
      teamId: activeTab === "team" ? selectedTeamId : undefined,
    };
    
    saveKnowledgeItemMutation.mutate({
      id: editingItem?.id,
      item: editingItem ? formData : item,
    });
  };
  
  const handleEditItem = (item: AIKnowledgeItem) => {
    setEditingItem(item);
    setFormData({
      title: item.title,
      content: item.content,
      type: item.type as "faq" | "document",
    });
    setIsAddDialogOpen(true);
  };
  
  const handleDeleteItem = (id: string) => {
    if (confirm("Are you sure you want to delete this knowledge item?")) {
      deleteKnowledgeItemMutation.mutate(id);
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
  
  return (
    <div className="container max-w-6xl mx-auto py-8 px-4">
      <div className="mb-8">
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <Bot className="h-8 w-8" />
          AI Assistant Settings
        </h1>
        <p className="text-muted-foreground mt-2">
          Configure Zero, your AI assistant, and manage the knowledge base.
        </p>
      </div>
      
      {/* Settings Card */}
      <Card className="mb-8">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5" />
            Assistant Configuration
          </CardTitle>
          <CardDescription>
            Customize how Zero works for you
          </CardDescription>
        </CardHeader>
        <CardContent>
          {settingsLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <Label htmlFor="enable-voice" className="flex items-center gap-2">
                    <Volume2 className="h-4 w-4" />
                    Enable Voice Chat
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    Allow voice conversations with Zero using your microphone
                  </p>
                </div>
                <Switch
                  id="enable-voice"
                  checked={(settings as AISettings | null)?.enableVoice ?? true}
                  onCheckedChange={(checked) =>
                    updateSettingsMutation.mutate({ enableVoice: checked })
                  }
                  data-testid="toggle-voice"
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="preferred-voice">Preferred Voice</Label>
                <Select
                  value={(settings as AISettings | null)?.preferredVoice || "alloy"}
                  onValueChange={(value) =>
                    updateSettingsMutation.mutate({ preferredVoice: value })
                  }
                  disabled={!(settings as AISettings | null)?.enableVoice}
                >
                  <SelectTrigger id="preferred-voice" data-testid="select-voice">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="alloy">Alloy (Neutral)</SelectItem>
                    <SelectItem value="echo">Echo (Male)</SelectItem>
                    <SelectItem value="fable">Fable (British)</SelectItem>
                    <SelectItem value="onyx">Onyx (Deep)</SelectItem>
                    <SelectItem value="nova">Nova (Female)</SelectItem>
                    <SelectItem value="shimmer">Shimmer (Soft)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <Label htmlFor="allow-write" className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4" />
                    Allow Zero to Modify Data
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    Let Zero create and update tasks, goals, and other items on your behalf
                  </p>
                </div>
                <Switch
                  id="allow-write"
                  checked={(settings as AISettings | null)?.allowZeroWrite ?? true}
                  onCheckedChange={(checked) =>
                    updateSettingsMutation.mutate({ allowZeroWrite: checked })
                  }
                  data-testid="toggle-write-access"
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="custom-name">Assistant Name</Label>
                <Input
                  id="custom-name"
                  placeholder="Give your AI assistant a name (e.g., Alex, Jamie, Zero)..."
                  value={(settings as AISettings | null)?.customName || "Zero"}
                  onChange={(e) =>
                    updateSettingsMutation.mutate({ customName: e.target.value })
                  }
                  data-testid="input-custom-name"
                />
                <p className="text-xs text-muted-foreground">
                  This is how your AI assistant will introduce itself in conversations
                </p>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="custom-intro">Custom Conversation Intro</Label>
                <Textarea
                  id="custom-intro"
                  placeholder={`Customize how ${(settings as AISettings | null)?.customName || "your AI assistant"} greets you at the start of each conversation...`}
                  value={(settings as AISettings | null)?.customIntro || ""}
                  onChange={(e) =>
                    updateSettingsMutation.mutate({ customIntro: e.target.value })
                  }
                  className="min-h-[80px]"
                  data-testid="input-custom-intro"
                />
                <p className="text-xs text-muted-foreground">
                  This message will be used when Zero starts a new conversation with you
                </p>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="system-prompt">Custom Instructions</Label>
                <Textarea
                  id="system-prompt"
                  placeholder="Add any specific instructions for how Zero should behave or respond..."
                  value={(settings as AISettings | null)?.systemPrompt || ""}
                  onChange={(e) =>
                    updateSettingsMutation.mutate({ systemPrompt: e.target.value })
                  }
                  className="min-h-[100px]"
                  data-testid="input-system-prompt"
                />
                <p className="text-xs text-muted-foreground">
                  These instructions will be included in every conversation with Zero
                </p>
              </div>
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
                Knowledge Base
              </CardTitle>
              <CardDescription>
                Teach Zero about your company, teams, and personal preferences
              </CardDescription>
            </div>
            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
              <DialogTrigger asChild>
                <Button
                  onClick={() => {
                    setEditingItem(null);
                    setFormData({ title: "", content: "", type: "faq" });
                  }}
                  data-testid="button-add-knowledge"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add Knowledge
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[525px]">
                <DialogHeader>
                  <DialogTitle>
                    {editingItem ? "Edit" : "Add"} Knowledge Item
                  </DialogTitle>
                  <DialogDescription>
                    Add information that Zero can reference when helping you
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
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
                  
                  <div className="grid gap-2">
                    <Label htmlFor="title">Title</Label>
                    <Input
                      id="title"
                      value={formData.title}
                      onChange={(e) =>
                        setFormData({ ...formData, title: e.target.value })
                      }
                      placeholder="e.g., How to submit expenses"
                      data-testid="input-knowledge-title"
                    />
                  </div>
                  
                  <div className="grid gap-2">
                    <Label htmlFor="content">Content</Label>
                    <Textarea
                      id="content"
                      value={formData.content}
                      onChange={(e) =>
                        setFormData({ ...formData, content: e.target.value })
                      }
                      placeholder={
                        formData.type === "faq"
                          ? "Explain the process or answer..."
                          : "Paste or write the document content..."
                      }
                      className="min-h-[200px]"
                      data-testid="textarea-knowledge-content"
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => setIsAddDialogOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleSaveKnowledgeItem}
                    disabled={!formData.title || !formData.content}
                    data-testid="button-save-knowledge"
                  >
                    {editingItem ? "Update" : "Save"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)}>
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
                    value={selectedTeamId}
                    onValueChange={setSelectedTeamId}
                  >
                    <SelectTrigger data-testid="select-team">
                      <SelectValue placeholder="Choose a team" />
                    </SelectTrigger>
                    <SelectContent>
                      {teams.map((team: any) => (
                        <SelectItem key={team.id} value={team.id}>
                          {team.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
              <p className="text-sm text-muted-foreground">
                Knowledge shared within a specific team
              </p>
              {selectedTeamId && renderKnowledgeItems("team")}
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
  );
  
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
    
    const items = knowledgeItems as AIKnowledgeItem[] | null;
    if (!items || items.length === 0) {
      return (
        <div className="text-center py-8 text-muted-foreground">
          <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
          <p>No knowledge items yet</p>
          <p className="text-sm mt-2">
            Add information to help Zero understand your {scope === "private" ? "preferences" : scope}
          </p>
        </div>
      );
    }
    
    return (
      <div className="space-y-2">
        {items.map((item: AIKnowledgeItem) => (
          <Card key={item.id} className="p-4">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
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
                <p className="text-sm text-muted-foreground line-clamp-2">
                  {item.content}
                </p>
                <p className="text-xs text-muted-foreground mt-2">
                  Added {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : 'Unknown'}
                </p>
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
}
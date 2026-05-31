import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useLocation } from "wouter";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Award, Plus, Trash2, UserPlus, Loader2, Edit, Users, X, Upload, Image } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { Helmet } from "react-helmet-async";
import type { Badge as BadgeType, User } from "@shared/schema";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB

const ICON_OPTIONS = [
  { value: "award", label: "Award" },
  { value: "star", label: "Star" },
  { value: "trophy", label: "Trophy" },
  { value: "medal", label: "Medal" },
  { value: "crown", label: "Crown" },
  { value: "zap", label: "Lightning" },
  { value: "heart", label: "Heart" },
  { value: "target", label: "Target" },
  { value: "flame", label: "Flame" },
  { value: "rocket", label: "Rocket" },
];

const COLOR_OPTIONS = [
  { value: "#FFD700", label: "Gold" },
  { value: "#C0C0C0", label: "Silver" },
  { value: "#CD7F32", label: "Bronze" },
  { value: "#4F46E5", label: "Indigo" },
  { value: "#10B981", label: "Emerald" },
  { value: "#EF4444", label: "Red" },
  { value: "#F59E0B", label: "Amber" },
  { value: "#8B5CF6", label: "Purple" },
  { value: "#EC4899", label: "Pink" },
  { value: "#06B6D4", label: "Cyan" },
];

interface BadgeRecipient {
  user: Pick<User, 'id' | 'name' | 'profilePhotoPath'>;
  userBadge: {
    id: string;
    userId: string;
    badgeId: string;
    awardedAt: string | null;
    note: string | null;
  };
}

function BadgeIcon({ icon, color, size = "md", imagePath, badgeId }: { icon: string; color: string; size?: "sm" | "md" | "lg"; imagePath?: string | null; badgeId?: string }) {
  const sizeClass = size === "sm" ? "h-6 w-6" : size === "lg" ? "h-12 w-12" : "h-8 w-8";
  const containerSize = size === "sm" ? "w-10 h-10" : size === "lg" ? "w-20 h-20" : "w-14 h-14";
  const imgSize = size === "sm" ? "w-8 h-8" : size === "lg" ? "w-16 h-16" : "w-12 h-12";
  
  // If badge has a custom image, display it
  if (imagePath && badgeId) {
    return (
      <div 
        className={`${containerSize} rounded-full flex items-center justify-center overflow-hidden`}
        style={{ backgroundColor: `${color}20` }}
      >
        <img 
          src={`/api/badges/${badgeId}/image`} 
          alt="Badge" 
          className={`${imgSize} object-cover rounded-full`}
        />
      </div>
    );
  }
  
  return (
    <div 
      className={`${containerSize} rounded-full flex items-center justify-center`}
      style={{ backgroundColor: `${color}20` }}
    >
      <Award className={sizeClass} style={{ color }} />
    </div>
  );
}

export default function BadgesPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, handleTeamChange } = useTeam();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [selectedBadge, setSelectedBadge] = useState<BadgeType | null>(null);
  
  const [newBadge, setNewBadge] = useState({ name: "", description: "", icon: "award", color: "#FFD700" });
  const [assignUserId, setAssignUserId] = useState("");
  const [assignNote, setAssignNote] = useState("");
  
  // Image upload state
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const isAdmin = user?.role === "company_admin";

  useEffect(() => {
    if (user && !isAdmin) {
      setLocation('/dashboard');
    }
  }, [user, isAdmin, setLocation]);

  const { data: badges = [], isLoading: badgesLoading } = useQuery<BadgeType[]>({
    queryKey: ["/api/badges"],
    enabled: !!user && isAdmin,
  });

  const { data: companyUsers = [] } = useQuery<Array<{ id: string; name: string; email: string }>>({
    queryKey: ["/api/companies/users"],
    enabled: assignDialogOpen && isAdmin,
  });

  const { data: recipients = [], isLoading: recipientsLoading } = useQuery<BadgeRecipient[]>({
    queryKey: ["/api/badges", selectedBadge?.id, "recipients"],
    enabled: !!selectedBadge?.id && (editDialogOpen || assignDialogOpen) && isAdmin,
  });

  const createBadgeMutation = useMutation({
    mutationFn: async (data: typeof newBadge) => {
      return await apiRequest("POST", "/api/badges", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/badges"] });
      setCreateDialogOpen(false);
      setNewBadge({ name: "", description: "", icon: "award", color: "#FFD700" });
      toast({ title: "Badge created successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to create badge", description: error.message, variant: "destructive" });
    },
  });

  const updateBadgeMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<BadgeType> }) => {
      return await apiRequest("PATCH", `/api/badges/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/badges"] });
      setEditDialogOpen(false);
      toast({ title: "Badge updated successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to update badge", description: error.message, variant: "destructive" });
    },
  });

  const deleteBadgeMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("DELETE", `/api/badges/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/badges"] });
      setDeleteDialogOpen(false);
      setSelectedBadge(null);
      toast({ title: "Badge deleted successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to delete badge", description: error.message, variant: "destructive" });
    },
  });

  const assignBadgeMutation = useMutation({
    mutationFn: async ({ badgeId, userId, note }: { badgeId: string; userId: string; note: string }) => {
      return await apiRequest("POST", `/api/badges/${badgeId}/assign/${userId}`, { note });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/badges", selectedBadge?.id, "recipients"] });
      setAssignUserId("");
      setAssignNote("");
      toast({ title: "Badge assigned successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to assign badge", description: error.message, variant: "destructive" });
    },
  });

  const revokeBadgeMutation = useMutation({
    mutationFn: async ({ badgeId, userId }: { badgeId: string; userId: string }) => {
      return await apiRequest("DELETE", `/api/badges/${badgeId}/revoke/${userId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/badges", selectedBadge?.id, "recipients"] });
      toast({ title: "Badge revoked successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to revoke badge", description: error.message, variant: "destructive" });
    },
  });

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    if (!file.type.startsWith('image/')) {
      toast({ title: "Please select an image file", variant: "destructive" });
      return;
    }
    
    if (file.size > MAX_IMAGE_SIZE) {
      toast({ title: "Image must be less than 5MB", variant: "destructive" });
      return;
    }
    
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = () => setImagePreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const uploadBadgeImage = async (badgeId: string) => {
    if (!imageFile) return;
    
    try {
      // Get upload URL
      const uploadResponse = await apiRequest("POST", "/api/badges/upload-url");
      const { uploadURL } = await uploadResponse.json();
      
      // Upload the file
      await fetch(uploadURL, {
        method: 'PUT',
        body: imageFile,
        headers: { 'Content-Type': imageFile.type },
      });
      
      // Save the image metadata
      await apiRequest("PUT", `/api/badges/${badgeId}/image`, { imageURL: uploadURL });
    } catch (error) {
      console.error("Failed to upload badge image:", error);
      throw error;
    }
  };

  const handleCreateBadge = async () => {
    if (!newBadge.name.trim()) {
      toast({ title: "Badge name is required", variant: "destructive" });
      return;
    }
    
    setIsUploading(true);
    try {
      // Create the badge first
      const response = await apiRequest("POST", "/api/badges", newBadge);
      const createdBadge = await response.json();
      
      // Upload image if selected
      if (imageFile) {
        await uploadBadgeImage(createdBadge.id);
      }
      
      queryClient.invalidateQueries({ queryKey: ["/api/badges"] });
      setCreateDialogOpen(false);
      setNewBadge({ name: "", description: "", icon: "award", color: "#FFD700" });
      setImageFile(null);
      setImagePreview(null);
      toast({ title: "Badge created successfully" });
    } catch (error: any) {
      toast({ title: "Failed to create badge", description: error.message, variant: "destructive" });
    } finally {
      setIsUploading(false);
    }
  };

  const handleAssignBadge = () => {
    if (!assignUserId || !selectedBadge) return;
    assignBadgeMutation.mutate({
      badgeId: selectedBadge.id,
      userId: assignUserId,
      note: assignNote,
    });
  };

  if (!isAdmin) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Helmet>
        <title>Badges | Family OS</title>
        <meta name="description" content="Create and manage badges for your team members" />
      </Helmet>
      
      <Sidebar 
        user={user} 
        teams={teams || []} 
        selectedTeamId={selectedTeamId || ""} 
        onTeamChange={handleTeamChange}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          teams={teams || []}
          selectedTeamId={selectedTeamId || ""}
          onTeamChange={handleTeamChange}
          user={user || undefined}
        />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="container mx-auto max-w-6xl">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h1 className="text-3xl font-bold flex items-center gap-3">
                  <Award className="h-8 w-8 text-yellow-500" />
                  Badges
                </h1>
                <p className="text-muted-foreground mt-1">Create badges and award them to team members</p>
              </div>
              <Button onClick={() => setCreateDialogOpen(true)} data-testid="button-create-badge">
                <Plus className="h-4 w-4 mr-2" />
                Create Badge
              </Button>
            </div>

            {badgesLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : badges.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <Award className="h-16 w-16 text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold mb-2">No badges yet</h3>
                  <p className="text-muted-foreground text-center mb-4">
                    Create your first badge to start recognizing team members
                  </p>
                  <Button onClick={() => setCreateDialogOpen(true)}>
                    <Plus className="h-4 w-4 mr-2" />
                    Create Badge
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {badges.map((badge) => (
                  <Card 
                    key={badge.id} 
                    className="hover:shadow-md transition-shadow cursor-pointer"
                    onClick={() => {
                      setSelectedBadge(badge);
                      setEditDialogOpen(true);
                    }}
                    data-testid={`badge-card-${badge.id}`}
                  >
                    <CardContent className="pt-6">
                      <div className="flex items-start gap-4">
                        <BadgeIcon icon={badge.icon || "award"} color={badge.color || "#FFD700"} imagePath={badge.imagePath} badgeId={badge.id} />
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-lg truncate">{badge.name}</h3>
                          {badge.description && (
                            <p className="text-sm text-muted-foreground line-clamp-2">{badge.description}</p>
                          )}
                        </div>
                      </div>
                      <div className="mt-4 flex items-center justify-between">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedBadge(badge);
                            setAssignDialogOpen(true);
                          }}
                          data-testid={`button-assign-badge-${badge.id}`}
                        >
                          <UserPlus className="h-4 w-4 mr-2" />
                          Assign
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedBadge(badge);
                            setDeleteDialogOpen(true);
                          }}
                          className="text-destructive hover:text-destructive"
                          data-testid={`button-delete-badge-${badge.id}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Create Badge Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create New Badge</DialogTitle>
            <DialogDescription>Design a badge to recognize team achievements</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="flex justify-center">
              {imagePreview ? (
                <div className="relative">
                  <div 
                    className="w-20 h-20 rounded-full flex items-center justify-center overflow-hidden"
                    style={{ backgroundColor: `${newBadge.color}20` }}
                  >
                    <img src={imagePreview} alt="Preview" className="w-16 h-16 object-cover rounded-full" />
                  </div>
                  <button
                    type="button"
                    onClick={() => { setImageFile(null); setImagePreview(null); }}
                    className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-destructive text-white flex items-center justify-center text-xs"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <BadgeIcon icon={newBadge.icon} color={newBadge.color} size="lg" />
              )}
            </div>
            
            {/* Image Upload */}
            <div className="space-y-2">
              <Label>Custom Graphic (optional)</Label>
              <div className="flex items-center gap-2">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageSelect}
                  className="hidden"
                  id="badge-image-upload"
                  data-testid="input-badge-image"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => document.getElementById('badge-image-upload')?.click()}
                  className="flex items-center gap-2"
                >
                  <Upload className="h-4 w-4" />
                  {imageFile ? 'Change Image' : 'Upload Image'}
                </Button>
                {imageFile && (
                  <span className="text-sm text-muted-foreground truncate max-w-32">
                    {imageFile.name}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">Max 5MB. Leave empty to use icon.</p>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="badge-name">Name</Label>
              <Input
                id="badge-name"
                value={newBadge.name}
                onChange={(e) => setNewBadge({ ...newBadge, name: e.target.value })}
                placeholder="e.g., Top Performer"
                data-testid="input-badge-name"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="badge-description">Description</Label>
              <Textarea
                id="badge-description"
                value={newBadge.description}
                onChange={(e) => setNewBadge({ ...newBadge, description: e.target.value })}
                placeholder="What is this badge awarded for?"
                rows={2}
                data-testid="input-badge-description"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Icon</Label>
                <Select value={newBadge.icon} onValueChange={(v) => setNewBadge({ ...newBadge, icon: v })}>
                  <SelectTrigger data-testid="select-badge-icon">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ICON_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Color</Label>
                <Select value={newBadge.color} onValueChange={(v) => setNewBadge({ ...newBadge, color: v })}>
                  <SelectTrigger data-testid="select-badge-color">
                    <SelectValue>
                      <div className="flex items-center gap-2">
                        <div className="w-4 h-4 rounded-full" style={{ backgroundColor: newBadge.color }} />
                        {COLOR_OPTIONS.find(c => c.value === newBadge.color)?.label}
                      </div>
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {COLOR_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        <div className="flex items-center gap-2">
                          <div className="w-4 h-4 rounded-full" style={{ backgroundColor: opt.value }} />
                          {opt.label}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
            <Button 
              onClick={handleCreateBadge} 
              disabled={isUploading}
              data-testid="button-save-badge"
            >
              {isUploading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Create Badge
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Badge Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Badge Details</DialogTitle>
            <DialogDescription>View and edit badge settings</DialogDescription>
          </DialogHeader>
          {selectedBadge && (
            <Tabs defaultValue="details">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="details">Details</TabsTrigger>
                <TabsTrigger value="recipients">Recipients</TabsTrigger>
              </TabsList>
              <TabsContent value="details" className="space-y-4 py-4">
                <div className="flex justify-center">
                  <BadgeIcon icon={selectedBadge.icon || "award"} color={selectedBadge.color || "#FFD700"} size="lg" imagePath={selectedBadge.imagePath} badgeId={selectedBadge.id} />
                </div>
                
                {/* Image Upload for Edit */}
                <div className="space-y-2">
                  <Label>Custom Graphic</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (!file.type.startsWith('image/')) {
                          toast({ title: "Please select an image file", variant: "destructive" });
                          return;
                        }
                        if (file.size > MAX_IMAGE_SIZE) {
                          toast({ title: "Image must be less than 5MB", variant: "destructive" });
                          return;
                        }
                        
                        setIsUploading(true);
                        try {
                          const uploadResponse = await apiRequest("POST", "/api/badges/upload-url");
                          const { uploadURL } = await uploadResponse.json();
                          await fetch(uploadURL, {
                            method: 'PUT',
                            body: file,
                            headers: { 'Content-Type': file.type },
                          });
                          await apiRequest("PUT", `/api/badges/${selectedBadge.id}/image`, { imageURL: uploadURL });
                          queryClient.invalidateQueries({ queryKey: ["/api/badges"] });
                          toast({ title: "Badge image updated" });
                        } catch (error: any) {
                          toast({ title: "Failed to upload image", description: error.message, variant: "destructive" });
                        } finally {
                          setIsUploading(false);
                        }
                      }}
                      className="hidden"
                      id="edit-badge-image-upload"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isUploading}
                      onClick={() => document.getElementById('edit-badge-image-upload')?.click()}
                      className="flex items-center gap-2"
                    >
                      {isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                      {selectedBadge.imagePath ? 'Change Image' : 'Upload Image'}
                    </Button>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Name</Label>
                  <Input
                    value={selectedBadge.name}
                    onChange={(e) => setSelectedBadge({ ...selectedBadge, name: e.target.value })}
                    data-testid="input-edit-badge-name"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Description</Label>
                  <Textarea
                    value={selectedBadge.description || ""}
                    onChange={(e) => setSelectedBadge({ ...selectedBadge, description: e.target.value })}
                    rows={2}
                    data-testid="input-edit-badge-description"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Icon</Label>
                    <Select 
                      value={selectedBadge.icon || "award"} 
                      onValueChange={(v) => setSelectedBadge({ ...selectedBadge, icon: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ICON_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Color</Label>
                    <Select 
                      value={selectedBadge.color || "#FFD700"} 
                      onValueChange={(v) => setSelectedBadge({ ...selectedBadge, color: v })}
                    >
                      <SelectTrigger>
                        <SelectValue>
                          <div className="flex items-center gap-2">
                            <div className="w-4 h-4 rounded-full" style={{ backgroundColor: selectedBadge.color || "#FFD700" }} />
                            {COLOR_OPTIONS.find(c => c.value === (selectedBadge.color || "#FFD700"))?.label}
                          </div>
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {COLOR_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            <div className="flex items-center gap-2">
                              <div className="w-4 h-4 rounded-full" style={{ backgroundColor: opt.value }} />
                              {opt.label}
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button 
                  className="w-full"
                  onClick={() => updateBadgeMutation.mutate({ id: selectedBadge.id, data: selectedBadge })}
                  disabled={updateBadgeMutation.isPending}
                  data-testid="button-update-badge"
                >
                  {updateBadgeMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Save Changes
                </Button>
              </TabsContent>
              <TabsContent value="recipients" className="py-4">
                {recipientsLoading ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : recipients.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Users className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>No recipients yet</p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {recipients.map((r) => (
                      <div key={r.userBadge.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/50">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={r.user.profilePhotoPath || undefined} />
                            <AvatarFallback>{r.user.name.charAt(0)}</AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-medium text-sm">{r.user.name}</p>
                            {r.userBadge.awardedAt && (
                              <p className="text-xs text-muted-foreground">
                                {format(new Date(r.userBadge.awardedAt), 'MMM d, yyyy')}
                              </p>
                            )}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => revokeBadgeMutation.mutate({ badgeId: selectedBadge.id, userId: r.user.id })}
                          disabled={revokeBadgeMutation.isPending}
                          className="text-destructive hover:text-destructive"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          )}
        </DialogContent>
      </Dialog>

      {/* Assign Badge Dialog */}
      <Dialog open={assignDialogOpen} onOpenChange={setAssignDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Assign Badge</DialogTitle>
            <DialogDescription>Award "{selectedBadge?.name}" to a team member</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="flex justify-center">
              {selectedBadge && (
                <BadgeIcon icon={selectedBadge.icon || "award"} color={selectedBadge.color || "#FFD700"} imagePath={selectedBadge.imagePath} badgeId={selectedBadge.id} size="lg" />
              )}
            </div>
            <div className="space-y-2">
              <Label>Team Member</Label>
              <Select value={assignUserId} onValueChange={setAssignUserId}>
                <SelectTrigger data-testid="select-assign-user">
                  <SelectValue placeholder="Select a team member" />
                </SelectTrigger>
                <SelectContent>
                  {companyUsers
                    .filter(u => !recipients.some(r => r.user.id === u.id))
                    .map((u) => (
                      <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Note (optional)</Label>
              <Textarea
                value={assignNote}
                onChange={(e) => setAssignNote(e.target.value)}
                placeholder="Why are they receiving this badge?"
                rows={2}
                data-testid="input-assign-note"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignDialogOpen(false)}>Cancel</Button>
            <Button 
              onClick={handleAssignBadge} 
              disabled={!assignUserId || assignBadgeMutation.isPending}
              data-testid="button-confirm-assign"
            >
              {assignBadgeMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Assign Badge
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Badge Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Badge</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{selectedBadge?.name}"? This will also remove it from all users who have earned it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => selectedBadge && deleteBadgeMutation.mutate(selectedBadge.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteBadgeMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

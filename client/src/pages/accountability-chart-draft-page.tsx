import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useRoute, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Plus, Edit, Trash2, Upload, ArrowLeft, ChevronDown, ChevronRight, Eye, Users, ZoomIn, ZoomOut, RotateCcw, GitBranch, AlertTriangle } from "lucide-react";

interface DraftSeat {
  id: string;
  draftId: string;
  title: string;
  assignedUserId?: string | null;
  assignedUser?: { id: string; name: string };
  parentSeatId?: string | null;
  order: number;
  roles?: DraftRole[];
  childSeats?: DraftSeat[];
}

interface DraftRole {
  id: string;
  seatId: string;
  title: string;
  description?: string;
  order: number;
}

interface Draft {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  status: string;
  isPublished: boolean;
  createdById: string;
  createdBy?: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
  seats: DraftSeat[];
}

interface User {
  id: string;
  name: string;
  email: string;
}

export default function AccountabilityChartDraftPage() {
  const [, params] = useRoute("/accountability-chart/draft/:draftId");
  const draftId = params?.draftId;
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  
  const [isEditMode, setIsEditMode] = useState(true);
  const [zoomLevel, setZoomLevel] = useState(0.8);
  const [collapsedSeats, setCollapsedSeats] = useState<Set<string>>(new Set());
  const [editingSeat, setEditingSeat] = useState<DraftSeat | null>(null);
  const [isAddingSeat, setIsAddingSeat] = useState(false);
  const [parentSeatForNew, setParentSeatForNew] = useState<string | null>(null);
  const [editSeatForm, setEditSeatForm] = useState({ title: "", assignedUserId: "" });
  const [newRoleForm, setNewRoleForm] = useState({ title: "", description: "" });
  const [isAddingRole, setIsAddingRole] = useState(false);
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);

  const { data: teams } = useQuery<any[]>({
    queryKey: ["/api/teams"],
  });

  const { data: draft, isLoading, error } = useQuery<Draft>({
    queryKey: ["/api/accountability-drafts", draftId],
    enabled: !!draftId,
  });

  const { data: companyUsers } = useQuery<User[]>({
    queryKey: ["/api/companies", user?.companyId, "users"],
    enabled: !!user?.companyId,
  });

  const handleTeamChange = (teamId: string) => {
    setSelectedTeamId(teamId);
  };

  const createSeatMutation = useMutation({
    mutationFn: async (data: { title: string; assignedUserId?: string; parentSeatId?: string | null }) => {
      const res = await apiRequest("POST", `/api/accountability-drafts/${draftId}/seats`, data);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts", draftId] });
      setIsAddingSeat(false);
      setParentSeatForNew(null);
      setEditSeatForm({ title: "", assignedUserId: "" });
      toast({ title: "Seat created successfully" });
    },
    onError: () => {
      toast({ title: "Failed to create seat", variant: "destructive" });
    },
  });

  const updateSeatMutation = useMutation({
    mutationFn: async ({ seatId, data }: { seatId: string; data: Partial<DraftSeat> }) => {
      const res = await apiRequest("PATCH", `/api/accountability-drafts/${draftId}/seats/${seatId}`, data);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts", draftId] });
      setEditingSeat(null);
      toast({ title: "Seat updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update seat", variant: "destructive" });
    },
  });

  const deleteSeatMutation = useMutation({
    mutationFn: async (seatId: string) => {
      const res = await apiRequest("DELETE", `/api/accountability-drafts/${draftId}/seats/${seatId}`);
      return res.status === 204 ? { success: true } : await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts", draftId] });
      toast({ title: "Seat deleted successfully" });
    },
    onError: () => {
      toast({ title: "Failed to delete seat", variant: "destructive" });
    },
  });

  const createRoleMutation = useMutation({
    mutationFn: async ({ seatId, data }: { seatId: string; data: { title: string; description?: string } }) => {
      const res = await apiRequest("POST", `/api/accountability-drafts/${draftId}/seats/${seatId}/roles`, data);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts", draftId] });
      setIsAddingRole(false);
      setNewRoleForm({ title: "", description: "" });
      toast({ title: "Role added successfully" });
    },
    onError: () => {
      toast({ title: "Failed to add role", variant: "destructive" });
    },
  });

  const deleteRoleMutation = useMutation({
    mutationFn: async (roleId: string) => {
      const res = await apiRequest("DELETE", `/api/accountability-drafts/${draftId}/roles/${roleId}`);
      return res.status === 204 ? { success: true } : await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts", draftId] });
      toast({ title: "Role deleted successfully" });
    },
    onError: () => {
      toast({ title: "Failed to delete role", variant: "destructive" });
    },
  });

  const publishDraftMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/accountability-drafts/${draftId}/publish`);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/org-chart"] });
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts"] });
      toast({ title: "Draft published to live chart successfully" });
      navigate("/accountability-chart");
    },
    onError: () => {
      toast({ title: "Failed to publish draft", variant: "destructive" });
    },
  });

  const handleZoomIn = () => setZoomLevel(prev => Math.min(prev + 0.1, 2));
  const handleZoomOut = () => setZoomLevel(prev => Math.max(prev - 0.1, 0.4));
  const handleZoomReset = () => setZoomLevel(0.8);

  const toggleCollapse = (seatId: string) => {
    setCollapsedSeats(prev => {
      const next = new Set(prev);
      if (next.has(seatId)) {
        next.delete(seatId);
      } else {
        next.add(seatId);
      }
      return next;
    });
  };

  const isSeatCollapsed = (seatId: string) => collapsedSeats.has(seatId);

  const buildHierarchy = (seats: DraftSeat[]): DraftSeat[] => {
    const seatMap = new Map<string, DraftSeat>();
    const rootSeats: DraftSeat[] = [];

    seats.forEach(seat => {
      seatMap.set(seat.id, { ...seat, childSeats: [] });
    });

    seats.forEach(seat => {
      const seatWithChildren = seatMap.get(seat.id)!;
      if (seat.parentSeatId && seatMap.has(seat.parentSeatId)) {
        const parent = seatMap.get(seat.parentSeatId)!;
        parent.childSeats = parent.childSeats || [];
        parent.childSeats.push(seatWithChildren);
      } else {
        rootSeats.push(seatWithChildren);
      }
    });

    const sortSeats = (seats: DraftSeat[]) => {
      seats.sort((a, b) => a.order - b.order);
      seats.forEach(seat => {
        if (seat.childSeats?.length) {
          sortSeats(seat.childSeats);
        }
      });
    };
    sortSeats(rootSeats);

    return rootSeats;
  };

  const handleAddSeat = () => {
    if (!editSeatForm.title.trim()) return;
    createSeatMutation.mutate({
      title: editSeatForm.title.trim(),
      assignedUserId: editSeatForm.assignedUserId || undefined,
      parentSeatId: parentSeatForNew,
    });
  };

  const handleUpdateSeat = () => {
    if (!editingSeat || !editSeatForm.title.trim()) return;
    updateSeatMutation.mutate({
      seatId: editingSeat.id,
      data: {
        title: editSeatForm.title.trim(),
        assignedUserId: editSeatForm.assignedUserId || null,
      },
    });
  };

  const handleAddRole = () => {
    if (!editingSeat || !newRoleForm.title.trim()) return;
    createRoleMutation.mutate({
      seatId: editingSeat.id,
      data: {
        title: newRoleForm.title.trim(),
        description: newRoleForm.description.trim() || undefined,
      },
    });
  };

  const renderSeatCard = (seat: DraftSeat, level: number = 0, isLast: boolean = false) => {
    const hasChildren = seat.childSeats && seat.childSeats.length > 0;
    const isCollapsed = isSeatCollapsed(seat.id);

    return (
      <div key={seat.id} className="flex flex-col items-center">
        <Card 
          className="w-48 min-w-[12rem] cursor-pointer hover:shadow-md transition-shadow border-2"
          onClick={() => {
            if (isEditMode) {
              setEditingSeat(seat);
              setEditSeatForm({
                title: seat.title,
                assignedUserId: seat.assignedUserId || "",
              });
            }
          }}
          data-testid={`seat-card-${seat.id}`}
        >
          <CardHeader className="p-3 pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold truncate flex-1">
                {seat.title}
              </CardTitle>
              {hasChildren && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-5 w-5 p-0 ml-1"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleCollapse(seat.id);
                  }}
                >
                  {isCollapsed ? (
                    <ChevronRight className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-3 pt-0">
            {seat.assignedUser ? (
              <div className="flex items-center gap-2">
                <Avatar className="h-6 w-6">
                  <AvatarFallback className="text-xs">
                    {seat.assignedUser.name?.charAt(0) || '?'}
                  </AvatarFallback>
                </Avatar>
                <span className="text-xs text-muted-foreground truncate">
                  {seat.assignedUser.name}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <div className="h-6 w-6 rounded-full bg-gray-200 dark:bg-gray-700 flex items-center justify-center">
                  <Users className="h-3 w-3 text-muted-foreground" />
                </div>
                <span className="text-xs text-muted-foreground italic">Unassigned</span>
              </div>
            )}
            {seat.roles && seat.roles.length > 0 && (
              <div className="mt-2 space-y-1">
                {seat.roles.slice(0, 2).map(role => (
                  <div key={role.id} className="text-xs text-muted-foreground truncate">
                    • {role.title}
                  </div>
                ))}
                {seat.roles.length > 2 && (
                  <div className="text-xs text-muted-foreground">
                    +{seat.roles.length - 2} more
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {isEditMode && (
          <div className="flex justify-center mb-1 mt-1">
            <Button
              variant="outline"
              size="sm"
              className="h-5 w-5 p-0 rounded-full border-dashed hover:bg-muted"
              onClick={() => {
                setParentSeatForNew(seat.id);
                setIsAddingSeat(true);
                setEditSeatForm({ title: "", assignedUserId: "" });
              }}
              data-testid={`button-add-child-${seat.id}`}
            >
              <Plus className="h-3 w-3" />
            </Button>
          </div>
        )}

        {hasChildren && !isCollapsed && (
          <div className="flex flex-col items-center animate-in slide-in-from-top-2 duration-300">
            <div className="w-px h-2 bg-border"></div>
            <div className="flex gap-3 justify-center overflow-x-auto min-w-0">
              {seat.childSeats!.map((childSeat, index) => (
                <div key={childSeat.id} className="flex flex-col items-center">
                  {renderSeatCard(childSeat, level + 1, index === seat.childSeats!.length - 1)}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  if (isLoading) {
    return (
      <div className="flex h-screen overflow-hidden bg-background">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
            <p>Loading draft...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error || !draft) {
    return (
      <div className="flex h-screen overflow-hidden bg-background">
        <Sidebar 
          user={user} 
          teams={teams || []} 
          selectedTeamId={selectedTeamId} 
          onTeamChange={handleTeamChange}
        />
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header />
          <div className="flex-1 flex items-center justify-center">
            <Card className="p-8 text-center max-w-md">
              <AlertTriangle className="w-12 h-12 text-yellow-500 mx-auto mb-4" />
              <h2 className="text-xl font-semibold mb-2">Draft Not Found</h2>
              <p className="text-muted-foreground mb-4">
                This draft may have been deleted or you don't have permission to access it.
              </p>
              <Button onClick={() => navigate("/accountability-chart")} variant="outline">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Accountability Chart
              </Button>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  const hierarchicalSeats = buildHierarchy(draft.seats || []);

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar 
        user={user} 
        teams={teams || []} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={handleTeamChange}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header />
        
        <div className="px-6 py-4 border-b border-border">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => navigate("/accountability-chart")}
                data-testid="button-back"
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </Button>
              <div className="flex items-center gap-2">
                <GitBranch className="h-5 w-5 text-primary" />
                <div>
                  <h1 className="text-xl font-bold tracking-tight" data-testid="text-draft-title">
                    {draft.name}
                  </h1>
                  <p className="text-sm text-muted-foreground">Draft</p>
                </div>
              </div>
            </div>
            <div className="flex items-center space-x-3">
              <div className="flex items-center space-x-1 border rounded-md p-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleZoomOut}
                  disabled={zoomLevel <= 0.4}
                  data-testid="button-zoom-out"
                  className="h-8 w-8 p-0"
                >
                  <ZoomOut className="h-4 w-4" />
                </Button>
                <span className="text-xs font-medium px-2 min-w-[3rem] text-center">
                  {Math.round(zoomLevel * 100)}%
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleZoomReset}
                  data-testid="button-zoom-reset"
                  className="h-8 w-8 p-0"
                >
                  <RotateCcw className="h-3 w-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleZoomIn}
                  disabled={zoomLevel >= 2}
                  data-testid="button-zoom-in"
                  className="h-8 w-8 p-0"
                >
                  <ZoomIn className="h-4 w-4" />
                </Button>
              </div>
              
              <Button
                variant={isEditMode ? "default" : "outline"}
                onClick={() => setIsEditMode(!isEditMode)}
                data-testid="button-toggle-edit-mode"
              >
                {isEditMode ? (
                  <>
                    <Eye className="h-4 w-4 mr-2" />
                    View Mode
                  </>
                ) : (
                  <>
                    <Edit className="h-4 w-4 mr-2" />
                    Edit Mode
                  </>
                )}
              </Button>
              
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button className="bg-blue-600 hover:bg-blue-700" data-testid="button-publish">
                    <Upload className="h-4 w-4 mr-2" />
                    Publish to Live
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Publish Draft?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will replace your current live accountability chart with this draft.
                      This action cannot be undone. Are you sure?
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() => publishDraftMutation.mutate()}
                      className="bg-blue-600 hover:bg-blue-700"
                    >
                      {publishDraftMutation.isPending ? "Publishing..." : "Publish"}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        </div>
        
        <main className="flex-1 overflow-auto p-6">
          {hierarchicalSeats.length === 0 ? (
            <div className="flex flex-col items-center justify-center min-h-[50vh] text-center">
              <Users className="h-16 w-16 text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium mb-2">No Positions Yet</h3>
              <p className="text-muted-foreground mb-6 max-w-md">
                Start building your draft chart by adding the first position.
              </p>
              <Button 
                onClick={() => {
                  setParentSeatForNew(null);
                  setIsAddingSeat(true);
                  setEditSeatForm({ title: "", assignedUserId: "" });
                }} 
                data-testid="button-add-first-seat"
              >
                <Plus className="h-4 w-4 mr-2" />
                Add First Position
              </Button>
            </div>
          ) : (
            <div className="min-w-max mx-auto">
              <div 
                className="flex flex-col space-y-3 py-4 transition-transform duration-200 origin-top"
                style={{ transform: `scale(${zoomLevel})` }}
              >
                {isEditMode && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setParentSeatForNew(null);
                      setIsAddingSeat(true);
                      setEditSeatForm({ title: "", assignedUserId: "" });
                    }}
                    className="mb-2"
                    data-testid="button-add-root-seat"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Add Root Position
                  </Button>
                )}
                {hierarchicalSeats.map((seat, index) => renderSeatCard(seat, 0, index === hierarchicalSeats.length - 1))}
              </div>
            </div>
          )}
        </main>
      </div>

      <Dialog open={!!editingSeat} onOpenChange={() => {
        setEditingSeat(null);
        setIsAddingRole(false);
        setNewRoleForm({ title: "", description: "" });
      }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Position</DialogTitle>
            <DialogDescription>
              Update position details and manage roles.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <Label htmlFor="seat-title">Position Title</Label>
              <Input
                id="seat-title"
                value={editSeatForm.title}
                onChange={(e) => setEditSeatForm(prev => ({ ...prev, title: e.target.value }))}
                placeholder="Enter position title"
                data-testid="input-seat-title"
              />
            </div>
            
            <div>
              <Label htmlFor="assigned-user">Assigned User</Label>
              <Select
                value={editSeatForm.assignedUserId || "unassigned"}
                onValueChange={(value) => setEditSeatForm(prev => ({ ...prev, assignedUserId: value === "unassigned" ? "" : value }))}
              >
                <SelectTrigger data-testid="select-assigned-user">
                  <SelectValue placeholder="Select user" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {companyUsers?.map((user) => (
                    <SelectItem key={user.id} value={user.id}>
                      {user.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            {editingSeat && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <Label>Roles & Responsibilities</Label>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsAddingRole(true)}
                    data-testid="button-add-role"
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    Add Role
                  </Button>
                </div>
                
                {isAddingRole && (
                  <div className="space-y-2 p-3 border rounded-lg mb-3">
                    <Input
                      placeholder="Role title"
                      value={newRoleForm.title}
                      onChange={(e) => setNewRoleForm(prev => ({ ...prev, title: e.target.value }))}
                      data-testid="input-role-title"
                    />
                    <Textarea
                      placeholder="Role description (optional)"
                      value={newRoleForm.description}
                      onChange={(e) => setNewRoleForm(prev => ({ ...prev, description: e.target.value }))}
                      data-testid="input-role-description"
                    />
                    <div className="flex gap-2">
                      <Button size="sm" onClick={handleAddRole} data-testid="button-save-role">
                        Save
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setIsAddingRole(false);
                          setNewRoleForm({ title: "", description: "" });
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
                
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {editingSeat.roles?.map(role => (
                    <div key={role.id} className="flex items-center justify-between p-2 bg-muted rounded">
                      <div>
                        <p className="text-sm font-medium">{role.title}</p>
                        {role.description && (
                          <p className="text-xs text-muted-foreground">{role.description}</p>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => deleteRoleMutation.mutate(role.id)}
                        className="h-7 w-7 p-0 text-red-600 hover:text-red-700"
                        data-testid={`button-delete-role-${role.id}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          
          <DialogFooter className="flex justify-between">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" size="sm" data-testid="button-delete-seat">
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete Position?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will delete this position and all positions under it. This cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => {
                      if (editingSeat) {
                        deleteSeatMutation.mutate(editingSeat.id);
                        setEditingSeat(null);
                      }
                    }}
                    className="bg-red-600 hover:bg-red-700"
                  >
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setEditingSeat(null)}>
                Cancel
              </Button>
              <Button onClick={handleUpdateSeat} disabled={updateSeatMutation.isPending} data-testid="button-save-seat">
                {updateSeatMutation.isPending ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isAddingSeat} onOpenChange={() => {
        setIsAddingSeat(false);
        setParentSeatForNew(null);
        setEditSeatForm({ title: "", assignedUserId: "" });
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add New Position</DialogTitle>
            <DialogDescription>
              {parentSeatForNew ? "Add a position under the selected seat" : "Add a new root position"}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <Label htmlFor="new-seat-title">Position Title</Label>
              <Input
                id="new-seat-title"
                value={editSeatForm.title}
                onChange={(e) => setEditSeatForm(prev => ({ ...prev, title: e.target.value }))}
                placeholder="Enter position title"
                data-testid="input-new-seat-title"
              />
            </div>
            
            <div>
              <Label htmlFor="new-assigned-user">Assigned User</Label>
              <Select
                value={editSeatForm.assignedUserId || "unassigned"}
                onValueChange={(value) => setEditSeatForm(prev => ({ ...prev, assignedUserId: value === "unassigned" ? "" : value }))}
              >
                <SelectTrigger data-testid="select-new-assigned-user">
                  <SelectValue placeholder="Select user" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {companyUsers?.map((user) => (
                    <SelectItem key={user.id} value={user.id}>
                      {user.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setIsAddingSeat(false);
              setParentSeatForNew(null);
              setEditSeatForm({ title: "", assignedUserId: "" });
            }}>
              Cancel
            </Button>
            <Button 
              onClick={handleAddSeat} 
              disabled={!editSeatForm.title.trim() || createSeatMutation.isPending}
              data-testid="button-create-seat"
            >
              {createSeatMutation.isPending ? "Creating..." : "Create Position"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

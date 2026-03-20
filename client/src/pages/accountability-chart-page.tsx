import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Edit, Plus, Trash2, Users, Eye, Save, X, UserPlus, MoreHorizontal, ZoomIn, ZoomOut, RotateCcw, Move, ChevronDown, ChevronUp, AlertTriangle, GitBranch, Upload, Share2, Copy, FileEdit, Clock, Search } from "lucide-react";
import UniversalNewItemDialog from "@/components/forms/universal-new-item-dialog";
import { useLocation } from "wouter";
import { format } from "date-fns";
import type { OrgChartSeat, OrgChartRole, User, Company, InsertOrgChartSeat, InsertOrgChartRole } from "@shared/schema";

// Draft interface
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

// Extended seat interface with relations
interface AssignedUser extends Pick<User, 'id' | 'name'> {
  isPrimary: boolean;
  profilePhotoPath?: string | null;
}

interface SeatWithDetails extends OrgChartSeat {
  assignedUser?: User;
  assignedUsers?: AssignedUser[];
  roles?: OrgChartRole[];
  childSeats?: SeatWithDetails[];
}

export default function AccountabilityChartPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [activeTab, setActiveTab] = useState("primary-chart");
  const [isEditMode, setIsEditMode] = useState(false);
  const [editingSeat, setEditingSeat] = useState<SeatWithDetails | null>(null);
  const [isAddingSeat, setIsAddingSeat] = useState(false);
  const [parentSeatForNew, setParentSeatForNew] = useState<string | null>(null);
  const [editSeatForm, setEditSeatForm] = useState({ title: "", assignedUserIds: [] as string[] });
  const [newRoleForm, setNewRoleForm] = useState({ title: "", description: "" });
  const [isAddingRole, setIsAddingRole] = useState(false);
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [editRoleForm, setEditRoleForm] = useState({ title: "", description: "" });
  const [zoomLevel, setZoomLevel] = useState(1);
  const [movingSeat, setMovingSeat] = useState<SeatWithDetails | null>(null);
  const [newParentId, setNewParentId] = useState<string>("");
  const [collapsedSeats, setCollapsedSeats] = useState<Set<string>>(new Set());
  const [hasInitializedCollapse, setHasInitializedCollapse] = useState(false);
  
  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  
  // Issue creation state
  const [isCreatingIssue, setIsCreatingIssue] = useState(false);
  const [issueCreationSeat, setIssueCreationSeat] = useState<SeatWithDetails | null>(null);
  
  // Draft state
  const [isCreateDraftOpen, setIsCreateDraftOpen] = useState(false);
  const [newDraftName, setNewDraftName] = useState("");
  const [newDraftDescription, setNewDraftDescription] = useState("");
  const [copyFromLive, setCopyFromLive] = useState(false);

  // Share with users state
  const [isUserShareDialogOpen, setIsUserShareDialogOpen] = useState(false);
  const [shareDraft, setShareDraft] = useState<Draft | null>(null);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [userSharePermission, setUserSharePermission] = useState<string>("view");

  // Fetch org chart data for current user's company
  const { data: orgChart, isLoading } = useQuery<SeatWithDetails[]>({
    queryKey: ["/api/org-chart", user?.companyId],
    enabled: !!user?.companyId,
  });

  // Fetch company users for assignee selection  
  const { data: companyUsers } = useQuery<User[]>({
    queryKey: ["/api/companies", user?.companyId, "users"],
    enabled: !!user?.companyId,
  });
  
  // Fetch drafts for current user
  const { data: drafts, isLoading: draftsLoading } = useQuery<Draft[]>({
    queryKey: ["/api/accountability-drafts"],
    enabled: activeTab === "drafts",
  });
  
  // Fetch drafts shared with current user
  const { data: sharedWithMe, isLoading: sharedLoading } = useQuery<SharedDraft[]>({
    queryKey: ["/api/accountability-drafts/shared-with-me"],
    enabled: activeTab === "drafts",
  });

  // Fetch current shares for the selected draft (when share dialog is open)
  const { data: draftShares } = useQuery<DraftUserShare[]>({
    queryKey: ["/api/accountability-drafts", shareDraft?.id, "user-shares"],
    enabled: !!shareDraft && isUserShareDialogOpen,
  });
  
  // Helper function to build hierarchical structure (defined before useMemo that uses it)
  const buildHierarchy = (seats: SeatWithDetails[]): SeatWithDetails[] => {
    const seatMap = new Map<string, SeatWithDetails>();
    const rootSeats: SeatWithDetails[] = [];

    // First pass: create map and initialize childSeats arrays
    seats.forEach(seat => {
      seatMap.set(seat.id, { ...seat, childSeats: [] });
    });

    // Second pass: build hierarchy
    seats.forEach(seat => {
      if (seat.parentSeatId) {
        const parent = seatMap.get(seat.parentSeatId);
        const child = seatMap.get(seat.id);
        if (parent && child) {
          parent.childSeats!.push(child);
        }
      } else {
        const rootSeat = seatMap.get(seat.id);
        if (rootSeat) {
          rootSeats.push(rootSeat);
        }
      }
    });

    return rootSeats;
  };
  
  // Build hierarchical seats for collapse initialization (must be before the effect that uses it)
  const hierarchicalSeatsForInit = useMemo(() => orgChart ? buildHierarchy(orgChart) : [], [orgChart]);
  
  // Initialize all seats as collapsed by default for easier navigation
  useEffect(() => {
    if (hierarchicalSeatsForInit && hierarchicalSeatsForInit.length > 0) {
      const getAllParentSeatIds = (seats: SeatWithDetails[]): string[] => {
        const ids: string[] = [];
        for (const seat of seats) {
          if (seat.childSeats && seat.childSeats.length > 0) {
            ids.push(seat.id);
            ids.push(...getAllParentSeatIds(seat.childSeats));
          }
        }
        return ids;
      };
      const allParentIds = getAllParentSeatIds(hierarchicalSeatsForInit);
      // Only initialize if not yet done or if we need to add new parent seats
      if (!hasInitializedCollapse) {
        setCollapsedSeats(new Set(allParentIds));
        setHasInitializedCollapse(true);
      } else {
        // For subsequent loads, add any new parent seats to collapsed set (preserve user's expanded state)
        setCollapsedSeats(prev => {
          const newSet = new Set(prev);
          for (const id of allParentIds) {
            if (!prev.has(id)) {
              // This is a newly added parent seat, collapse it by default
              newSet.add(id);
            }
          }
          return newSet;
        });
      }
    }
  }, [hierarchicalSeatsForInit, hasInitializedCollapse]);
  
  // Create draft mutation
  const createDraftMutation = useMutation({
    mutationFn: async (data: { name: string; description?: string; copyFromLive?: boolean }) => {
      const res = await apiRequest("POST", "/api/accountability-drafts", data);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts"] });
      setIsCreateDraftOpen(false);
      setNewDraftName("");
      setNewDraftDescription("");
      setCopyFromLive(false);
      toast({ title: "Draft created successfully" });
    },
    onError: () => {
      toast({ title: "Failed to create draft", variant: "destructive" });
    },
  });
  
  // Delete draft mutation
  const deleteDraftMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("DELETE", `/api/accountability-drafts/${id}`);
      return res.status === 204 ? { success: true } : await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts"] });
      toast({ title: "Draft deleted successfully" });
    },
    onError: () => {
      toast({ title: "Failed to delete draft", variant: "destructive" });
    },
  });

  // Share draft with users mutations
  const shareWithUsersMutation = useMutation({
    mutationFn: async ({ draftId, userIds, permission }: { draftId: string; userIds: string[]; permission: string }) => {
      const res = await apiRequest("POST", `/api/accountability-drafts/${draftId}/user-shares`, { userIds, permission });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts", shareDraft?.id, "user-shares"] });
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
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts", shareDraft?.id, "user-shares"] });
      queryClient.invalidateQueries({ queryKey: ["/api/accountability-drafts/shared-with-me"] });
      toast({ title: "Access removed" });
    },
    onError: () => {
      toast({ title: "Failed to remove access", variant: "destructive" });
    },
  });

  const openUserShareDialog = (draft: Draft) => {
    setShareDraft(draft);
    setSelectedUsers([]);
    setUserSharePermission("view");
    setIsUserShareDialogOpen(true);
  };

  const handleShareWithUsers = () => {
    if (!shareDraft || selectedUsers.length === 0) return;
    shareWithUsersMutation.mutate({
      draftId: shareDraft.id,
      userIds: selectedUsers,
      permission: userSharePermission,
    });
  };

  const toggleUserSelection = (userId: string) => {
    setSelectedUsers(prev =>
      prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
    );
  };

  const getAvailableUsersForShare = () => {
    if (!companyUsers) return [];
    const sharedUserIds = draftShares?.map(s => s.userId) || [];
    return companyUsers.filter(u =>
      u.id !== shareDraft?.createdById &&
      !sharedUserIds.includes(u.id)
    );
  };

  // Create seat mutation
  const createSeatMutation = useMutation({
    mutationFn: async (seatData: InsertOrgChartSeat) => {
      const res = await apiRequest("POST", "/api/org-chart/seats", seatData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/org-chart", user?.companyId] });
      setIsAddingSeat(false);
      setEditSeatForm({ title: "", assignedUserIds: [] });
      setParentSeatForNew(null);
      toast({ title: "Seat created successfully" });
    },
    onError: () => {
      toast({ title: "Failed to create seat", variant: "destructive" });
    },
  });

  // Update seat mutation
  const updateSeatMutation = useMutation({
    mutationFn: async ({ seatId, data }: { seatId: string; data: Partial<InsertOrgChartSeat> }) => {
      const res = await apiRequest("PATCH", `/api/org-chart/seats/${seatId}`, data);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/org-chart", user?.companyId] });
      setEditingSeat(null);
      setEditSeatForm({ title: "", assignedUserIds: [] });
      setEditingRoleId(null);
      setEditRoleForm({ title: "", description: "" });
      toast({ title: "Seat updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update seat", variant: "destructive" });
    },
  });

  // Delete seat mutation
  const deleteSeatMutation = useMutation({
    mutationFn: async (seatId: string) => {
      const res = await apiRequest("DELETE", `/api/org-chart/seats/${seatId}`);
      // 204 No Content responses don't have a body to parse
      if (res.status === 204) {
        return { success: true };
      }
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/org-chart", user?.companyId] });
      toast({ title: "Seat deleted successfully" });
    },
    onError: () => {
      toast({ title: "Failed to delete seat", variant: "destructive" });
    },
  });

  // Add role mutation
  const addRoleMutation = useMutation({
    mutationFn: async ({ seatId, roleData }: { seatId: string; roleData: InsertOrgChartRole }) => {
      const res = await apiRequest("POST", `/api/org-chart/seats/${seatId}/roles`, roleData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/org-chart", user?.companyId] });
      setIsAddingRole(false);
      setNewRoleForm({ title: "", description: "" });
      toast({ title: "Role added successfully" });
    },
    onError: () => {
      toast({ title: "Failed to add role", variant: "destructive" });
    },
  });

  // Delete role mutation
  const deleteRoleMutation = useMutation({
    mutationFn: async (roleId: string) => {
      await apiRequest("DELETE", `/api/org-chart/roles/${roleId}`);
      return { success: true };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/org-chart", user?.companyId] });
      toast({ title: "Role deleted successfully" });
    },
    onError: () => {
      toast({ title: "Failed to delete role", variant: "destructive" });
    },
  });

  // Update role mutation
  const updateRoleMutation = useMutation({
    mutationFn: async ({ roleId, data }: { roleId: string; data: { title?: string; description?: string } }) => {
      const res = await apiRequest("PATCH", `/api/org-chart/roles/${roleId}`, data);
      return await res.json();
    },
    onSuccess: (updatedRole: OrgChartRole) => {
      queryClient.invalidateQueries({ queryKey: ["/api/org-chart", user?.companyId] });
      // Also update the local editingSeat state so UI reflects changes immediately
      if (editingSeat) {
        setEditingSeat({
          ...editingSeat,
          roles: editingSeat.roles?.map((role) =>
            role.id === updatedRole.id ? updatedRole : role
          ),
        });
      }
      setEditingRoleId(null);
      setEditRoleForm({ title: "", description: "" });
      toast({ title: "Role updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update role", variant: "destructive" });
    },
  });

  // Helper function to get user initials
  const getUserInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  // Helper function to get assigned user for a seat
  const getAssignedUser = (seat: SeatWithDetails) => {
    // First check the assignedUsers array (new format), then fall back to assignedUserId (legacy)
    if (seat.assignedUsers && seat.assignedUsers.length > 0) {
      return seat.assignedUsers[0];
    }
    return companyUsers?.find(user => user.id === seat.assignedUserId);
  };

  // Search matching function - checks if a seat matches the search query
  const seatMatchesSearch = (seat: SeatWithDetails, query: string): boolean => {
    if (!query.trim()) return true;
    
    const lowerQuery = query.toLowerCase().trim();
    
    // Check seat title
    if (seat.title && seat.title.toLowerCase().includes(lowerQuery)) return true;
    
    // Check assigned user name
    const assignedUser = getAssignedUser(seat);
    if (assignedUser?.name && assignedUser.name.toLowerCase().includes(lowerQuery)) return true;
    
    // Check role titles and descriptions
    if (seat.roles?.some(role => {
      const titleMatch = role.title && role.title.toLowerCase().includes(lowerQuery);
      const descMatch = role.description && role.description.toLowerCase().includes(lowerQuery);
      return titleMatch || descMatch;
    })) return true;
    
    return false;
  };
  
  // Check if a seat or any of its descendants match the search
  const seatOrDescendantsMatch = (seat: SeatWithDetails, query: string): boolean => {
    if (seatMatchesSearch(seat, query)) return true;
    if (seat.childSeats?.some(child => seatOrDescendantsMatch(child, query))) return true;
    return false;
  };
  
  // Get the set of seat IDs that match or have matching descendants (for filtering)
  const getMatchingSeatIds = (seats: SeatWithDetails[], query: string): Set<string> => {
    const matchingIds = new Set<string>();
    
    const collectMatchingIds = (seat: SeatWithDetails): boolean => {
      const directMatch = seatMatchesSearch(seat, query);
      const childMatches = seat.childSeats?.map(child => collectMatchingIds(child)) || [];
      const hasMatchingDescendant = childMatches.some(m => m);
      
      if (directMatch || hasMatchingDescendant) {
        matchingIds.add(seat.id);
        return true;
      }
      return false;
    };
    
    seats.forEach(seat => collectMatchingIds(seat));
    return matchingIds;
  };

  // Handle create default seats if none exist
  const handleCreateDefaultSeats = () => {
    const visionaryData: InsertOrgChartSeat = {
      title: "Visionary",
      companyId: user!.companyId,
      assignedUserId: null,
      parentSeatId: null,
      sortOrder: 0,
    };
    
    createSeatMutation.mutate(visionaryData);
    
    // Create integrator seat as a separate call
    setTimeout(() => {
      const integratorData: InsertOrgChartSeat = {
        title: "Integrator",
        companyId: user!.companyId,
        assignedUserId: null,
        parentSeatId: null,
        sortOrder: 1,
      };
      createSeatMutation.mutate(integratorData);
    }, 1000);
  };

  // Handle edit seat
  const handleEditSeat = (seat: SeatWithDetails) => {
    setEditingSeat(seat);
    const userIds = seat.assignedUsers?.map(u => u.id) || (seat.assignedUserId ? [seat.assignedUserId] : []);
    setEditSeatForm({
      title: seat.title,
      assignedUserIds: userIds,
    });
  };

  // Handle save seat
  const handleSaveSeat = async () => {
    if (!editingSeat) return;
    
    // Capture form values before any mutations that might reset them
    const seatId = editingSeat.id;
    const title = editSeatForm.title;
    const assignedUserIds = [...editSeatForm.assignedUserIds];
    
    try {
      // Update seat title first
      await updateSeatMutation.mutateAsync({
        seatId,
        data: { title },
      });
      
      // Update seat assignments via the new API
      const response = await apiRequest("PUT", `/api/org-chart/seats/${seatId}/assignments`, {
        userIds: assignedUserIds,
      });
      
      if (!response.ok) {
        throw new Error("Failed to update seat assignments");
      }
      
      await queryClient.invalidateQueries({ queryKey: ["/api/org-chart", user?.companyId] });
      setEditingSeat(null);
      toast({ title: "Seat updated successfully" });
    } catch (error) {
      toast({ title: "Failed to save seat", variant: "destructive" });
    }
  };

  // Handle add new seat
  const handleAddSeat = async () => {
    if (!editSeatForm.title) return;
    
    // Capture form values before any mutations that might reset them
    const title = editSeatForm.title;
    const assignedUserIds = [...editSeatForm.assignedUserIds];
    const parentId = parentSeatForNew;
    
    try {
      const newSeat = await createSeatMutation.mutateAsync({
        title,
        companyId: user!.companyId,
        assignedUserId: assignedUserIds[0] || null,
        parentSeatId: parentId,
        sortOrder: 0,
      });
      
      // Set assignments if multiple users selected
      if (assignedUserIds.length > 1 && newSeat?.id) {
        const response = await apiRequest("PUT", `/api/org-chart/seats/${newSeat.id}/assignments`, {
          userIds: assignedUserIds,
        });
        
        if (!response.ok) {
          throw new Error("Failed to set seat assignments");
        }
        
        await queryClient.invalidateQueries({ queryKey: ["/api/org-chart", user?.companyId] });
      }
    } catch (error) {
      toast({ title: "Failed to create seat", variant: "destructive" });
    }
  };

  // Handle add role
  const handleAddRole = () => {
    if (!editingSeat || !newRoleForm.title) return;
    
    addRoleMutation.mutate({
      seatId: editingSeat.id,
      roleData: {
        seatId: editingSeat.id,
        title: newRoleForm.title,
        description: newRoleForm.description,
        sortOrder: 0,
      },
    });
  };

  // Zoom functions
  const handleZoomIn = () => {
    setZoomLevel(prev => Math.min(prev + 0.2, 2)); // Max zoom 200%
  };

  const handleZoomOut = () => {
    setZoomLevel(prev => Math.max(prev - 0.2, 0.4)); // Min zoom 40%
  };

  const handleZoomReset = () => {
    setZoomLevel(1); // Reset to 100%
  };

  // Handle move seat (change parent)
  const handleMoveSeat = (seat: SeatWithDetails) => {
    setMovingSeat(seat);
    setNewParentId(seat.parentSeatId || "root");
  };

  // Handle save seat move
  const handleSaveSeatMove = () => {
    if (!movingSeat) return;
    
    updateSeatMutation.mutate({
      seatId: movingSeat.id,
      data: {
        parentSeatId: newParentId === "root" ? null : newParentId,
      },
    });
    
    setMovingSeat(null);
    setNewParentId("");
  };

  // Handle create issue from seat
  const handleCreateIssueFromSeat = (seat: SeatWithDetails) => {
    setIssueCreationSeat(seat);
    setIsCreatingIssue(true);
  };

  // Handle issue creation success
  const handleIssueCreationSuccess = () => {
    setIsCreatingIssue(false);
    setIssueCreationSeat(null);
    toast({ title: "Issue created successfully from seat" });
  };

  // Get available parent seats (exclude current seat and its descendants)
  const getAvailableParentSeats = (currentSeat: SeatWithDetails): SeatWithDetails[] => {
    if (!orgChart) return [];
    
    const isDescendant = (seat: SeatWithDetails, ancestorId: string): boolean => {
      if (seat.id === ancestorId) return true;
      if (seat.childSeats) {
        return seat.childSeats.some(child => isDescendant(child, ancestorId));
      }
      return false;
    };
    
    const flattenSeats = (seats: SeatWithDetails[]): SeatWithDetails[] => {
      const result: SeatWithDetails[] = [];
      for (const seat of seats) {
        result.push(seat);
        if (seat.childSeats) {
          result.push(...flattenSeats(seat.childSeats));
        }
      }
      return result;
    };
    
    return flattenSeats(orgChart).filter(seat => 
      seat.id !== currentSeat.id && !isDescendant(seat, currentSeat.id)
    );
  };

  // Handle collapse/expand seat
  const toggleSeatCollapse = (seatId: string) => {
    setCollapsedSeats(prev => {
      const newSet = new Set(prev);
      if (newSet.has(seatId)) {
        newSet.delete(seatId);
      } else {
        newSet.add(seatId);
      }
      return newSet;
    });
  };

  const isSeatCollapsed = (seatId: string) => collapsedSeats.has(seatId);

  // Render seat card component with hierarchy connections
  const renderSeatCard = (seat: SeatWithDetails, level: number = 0, isLast: boolean = false) => {
    // If searching, skip seats that don't match and have no matching descendants
    if (isSearching && matchingSeatIds && !matchingSeatIds.has(seat.id)) {
      return null;
    }
    
    const assignedUser = getAssignedUser(seat);
    
    // Check if this seat directly matches the search (for highlighting)
    const isDirectMatch = isSearching && seatMatchesSearch(seat, searchQuery);
    
    return (
      <div key={seat.id} className="flex flex-col items-center">
        {/* Connection line from parent (except for root seats) */}
        {level > 0 && (
          <div className="flex flex-col items-center">
            <div className="w-px h-3 bg-border"></div>
            <div className="w-1.5 h-1.5 bg-foreground rounded-full mb-1"></div>
          </div>
        )}
        
        {/* Seat Card - Compact Design with search highlight */}
        <Card className={`relative w-48 shadow-sm ${isDirectMatch ? 'border-2 border-orange-500 ring-2 ring-orange-200 dark:ring-orange-900' : 'border-border'} ${isEditMode ? 'hover:shadow-md cursor-pointer transition-all duration-200' : ''} mb-1`}>
          {/* Edit/Menu Icons - More compact */}
          {isEditMode && (
            <div className="absolute top-1 right-1 flex space-x-0.5 z-10">
              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0 hover:bg-muted"
                onClick={() => handleEditSeat(seat)}
                data-testid={`button-edit-seat-${seat.id}`}
              >
                <Edit className="h-3 w-3" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0 hover:bg-muted"
                onClick={() => handleMoveSeat(seat)}
                data-testid={`button-move-seat-${seat.id}`}
              >
                <Move className="h-3 w-3" />
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0 hover:bg-muted"
                    data-testid={`button-menu-seat-${seat.id}`}
                  >
                    <MoreHorizontal className="h-3 w-3" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onClick={() => {
                      setParentSeatForNew(seat.id);
                      setIsAddingSeat(true);
                      setEditSeatForm({ title: "", assignedUserIds: [] });
                    }}
                    data-testid={`menu-add-child-seat-${seat.id}`}
                  >
                    <Plus className="h-3 w-3 mr-2" />
                    Add Child Seat
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => handleCreateIssueFromSeat(seat)}
                    data-testid={`menu-create-issue-${seat.id}`}
                  >
                    <AlertTriangle className="h-3 w-3 mr-2" />
                    Create Issue
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="text-destructive"
                    onClick={() => deleteSeatMutation.mutate(seat.id)}
                    data-testid={`menu-delete-seat-${seat.id}`}
                  >
                    <Trash2 className="h-3 w-3 mr-2" />
                    Delete Seat
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
          
          <CardContent className="pt-3 pb-2 px-3">
            {/* Profile Photos - Support multiple users */}
            <div className="flex justify-center mb-2">
              {seat.assignedUsers && seat.assignedUsers.length > 1 ? (
                <div className="flex -space-x-2">
                  {seat.assignedUsers.slice(0, 3).map((au, idx) => (
                    <Avatar key={au.id} className="h-8 w-8 border-2 border-background" style={{ zIndex: 3 - idx }}>
                      <AvatarImage src={au.profilePhotoPath || undefined} />
                      <AvatarFallback className="text-[10px] font-medium">
                        {getUserInitials(au.name)}
                      </AvatarFallback>
                    </Avatar>
                  ))}
                  {seat.assignedUsers.length > 3 && (
                    <Avatar className="h-8 w-8 border-2 border-background">
                      <AvatarFallback className="text-[10px] font-medium bg-muted">
                        +{seat.assignedUsers.length - 3}
                      </AvatarFallback>
                    </Avatar>
                  )}
                </div>
              ) : (
                <Avatar className="h-10 w-10">
                  <AvatarImage src={assignedUser?.profilePhotoPath || undefined} />
                  <AvatarFallback className="text-xs font-medium">
                    {assignedUser ? getUserInitials(assignedUser.name) : <Users className="h-5 w-5" />}
                  </AvatarFallback>
                </Avatar>
              )}
            </div>
            
            {/* Name and Title - Compact */}
            <div className="text-center mb-2">
              <h3 className="font-semibold text-sm text-foreground leading-tight">
                {seat.assignedUsers && seat.assignedUsers.length > 1
                  ? seat.assignedUsers.map(u => u.name.split(' ')[0]).join(', ')
                  : (assignedUser ? assignedUser.name : "Unassigned")}
              </h3>
              <p className="text-xs text-muted-foreground">{seat.title}</p>
            </div>
            
            {/* Roles and Responsibilities - Compact list */}
            <div>
              <h4 className="text-xs font-semibold text-foreground mb-1">Roles and Responsibilities</h4>
              {seat.roles && seat.roles.length > 0 ? (
                <ul className="space-y-1">
                  {seat.roles.map((role) => (
                    <li key={role.id} className="flex items-start group">
                      <div className="w-1 h-1 bg-foreground rounded-full mt-1.5 mr-1.5 flex-shrink-0"></div>
                      <div className="flex-1 min-w-0">
                        <span className="text-xs text-foreground leading-tight">{role.title}</span>
                        {role.description && (
                          <p className="text-[10px] text-muted-foreground leading-tight mt-0.5 hidden group-hover:block">{role.description}</p>
                        )}
                        {isEditMode && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-4 w-4 p-0 ml-1 opacity-0 group-hover:opacity-100 transition-opacity inline-flex"
                            onClick={() => deleteRoleMutation.mutate(role.id)}
                            data-testid={`button-delete-role-${role.id}`}
                          >
                            <X className="h-2.5 w-2.5" />
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground italic">No roles defined</p>
              )}
            </div>
            
            {/* Collapse/Expand Button for seats with children */}
            {seat.childSeats && seat.childSeats.length > 0 && (
              <div className="flex justify-center mt-2">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-5 w-5 p-0 rounded-full hover:bg-muted"
                  onClick={() => toggleSeatCollapse(seat.id)}
                  data-testid={`button-toggle-collapse-${seat.id}`}
                >
                  {isSeatCollapsed(seat.id) ? (
                    <ChevronDown className="h-3 w-3" />
                  ) : (
                    <ChevronUp className="h-3 w-3" />
                  )}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
        
        {/* Add Child Seat Button - Smaller */}
        {isEditMode && (
          <div className="flex justify-center mb-1">
            <Button
              variant="outline"
              size="sm"
              className="h-5 w-5 p-0 rounded-full border-dashed hover:bg-muted"
              onClick={() => {
                setParentSeatForNew(seat.id);
                setIsAddingSeat(true);
                setEditSeatForm({ title: "", assignedUserIds: [] });
              }}
              data-testid={`button-add-child-${seat.id}`}
            >
              <Plus className="h-3 w-3" />
            </Button>
          </div>
        )}
        
        {/* Child seats with connecting lines */}
        {seat.childSeats && seat.childSeats.length > 0 && !isSeatCollapsed(seat.id) && (
          (() => {
            // Filter child seats based on search when searching
            const visibleChildren = isSearching && matchingSeatIds 
              ? seat.childSeats.filter(child => matchingSeatIds.has(child.id))
              : seat.childSeats;
            
            if (visibleChildren.length === 0) return null;
            
            return (
              <div className="flex flex-col items-center animate-in slide-in-from-top-2 duration-300">
                {/* Downward connection line */}
                <div className="w-px h-2 bg-border"></div>
                
                {/* Child seats container - Tighter gap */}
                <div className="flex gap-3 justify-center overflow-x-auto min-w-0">
                  {visibleChildren.map((childSeat, index) => (
                    <div key={childSeat.id} className="flex flex-col items-center">
                      {renderSeatCard(childSeat, level + 1, index === visibleChildren.length - 1)}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()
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
            <p>Loading org chart...</p>
          </div>
        </div>
      </div>
    );
  }

  // Get matching seat IDs for search filtering
  const matchingSeatIds = searchQuery.trim() 
    ? getMatchingSeatIds(hierarchicalSeatsForInit, searchQuery)
    : null;
  
  // Check if we're actively searching
  const isSearching = searchQuery.trim().length > 0;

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
          <div className="flex items-center justify-between mb-4">
            <h1 className="text-2xl font-bold tracking-tight" data-testid="text-page-title">
              Accountability Chart
            </h1>
            {activeTab === "primary-chart" && (
              <div className="flex items-center space-x-3">
                {/* Search Input */}
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="text"
                    placeholder="Search users, roles..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 w-56 h-8 text-sm"
                    data-testid="input-search-chart"
                  />
                  {searchQuery && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="absolute right-1 top-1/2 transform -translate-y-1/2 h-5 w-5 p-0"
                      onClick={() => setSearchQuery("")}
                      data-testid="button-clear-search"
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  )}
                </div>
                
                {/* Zoom Controls */}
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
              </div>
            )}
            {activeTab === "drafts" && (
              <Dialog open={isCreateDraftOpen} onOpenChange={setIsCreateDraftOpen}>
                <DialogTrigger asChild>
                  <Button data-testid="button-create-new-draft" className="bg-orange-500 hover:bg-orange-600">
                    Create new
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
                    <Button variant="outline" onClick={() => setIsCreateDraftOpen(false)}>
                      Cancel
                    </Button>
                    <Button 
                      onClick={() => createDraftMutation.mutate({
                        name: newDraftName.trim(),
                        description: newDraftDescription.trim() || undefined,
                        copyFromLive
                      })} 
                      disabled={!newDraftName.trim() || createDraftMutation.isPending}
                      data-testid="button-create-draft-submit"
                    >
                      {createDraftMutation.isPending ? "Creating..." : "Create Draft"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
          </div>
          
          {/* Tabs */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList>
              <TabsTrigger value="primary-chart" data-testid="tab-primary-chart">
                Primary Chart
              </TabsTrigger>
              <TabsTrigger value="drafts" data-testid="tab-drafts">
                Drafts
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        
        {activeTab === "primary-chart" && (
        <main className="flex-1 overflow-auto p-6">
          {hierarchicalSeatsForInit.length === 0 ? (
            <div className="flex flex-col items-center justify-center min-h-[50vh] text-center">
              <Users className="h-16 w-16 text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium mb-2">No Organization Chart</h3>
              <p className="text-muted-foreground mb-6 max-w-md">
                Start building your accountability chart by creating the foundational seats: Visionary and Integrator.
              </p>
              <Button onClick={handleCreateDefaultSeats} data-testid="button-create-default-seats">
                <Plus className="h-4 w-4 mr-2" />
                Create Default Seats
              </Button>
            </div>
          ) : isSearching && matchingSeatIds && matchingSeatIds.size === 0 ? (
            <div className="flex flex-col items-center justify-center min-h-[50vh] text-center">
              <Search className="h-16 w-16 text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium mb-2">No Results Found</h3>
              <p className="text-muted-foreground mb-6 max-w-md">
                No seats, users, or roles match "{searchQuery}". Try a different search term.
              </p>
              <Button 
                variant="outline"
                onClick={() => setSearchQuery("")}
                data-testid="button-clear-search-results"
              >
                <X className="h-4 w-4 mr-2" />
                Clear Search
              </Button>
            </div>
          ) : (
            <div className="min-w-max mx-auto">
              <div 
                className="flex flex-col space-y-3 py-4 transition-transform duration-200 origin-top"
                style={{ transform: `scale(${zoomLevel})` }}
              >
                {/* Search results count */}
                {isSearching && matchingSeatIds && (
                  <div className="mb-2 text-sm text-muted-foreground">
                    Showing {matchingSeatIds.size} matching seat{matchingSeatIds.size === 1 ? '' : 's'}
                  </div>
                )}
                {hierarchicalSeatsForInit.map((seat, index) => renderSeatCard(seat, 0, index === hierarchicalSeatsForInit.length - 1))}
              </div>
            </div>
          )}
        </main>
        )}
        
        {/* Drafts Tab Content */}
        {activeTab === "drafts" && (
          <main className="flex-1 overflow-auto p-6 bg-gray-50 dark:bg-gray-900">
            <div className="max-w-5xl mx-auto space-y-8">
              {/* My Charts Section */}
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        My Charts
                        {drafts && drafts.length > 0 && (
                          <Badge variant="secondary">{drafts.length}</Badge>
                        )}
                      </CardTitle>
                      <CardDescription>Charts that you've created</CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  {draftsLoading ? (
                    <div className="text-center py-8 text-muted-foreground">Loading...</div>
                  ) : drafts?.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <GitBranch className="w-12 h-12 mx-auto mb-2 opacity-50" />
                      <p>No drafts yet. Create your first draft to get started.</p>
                    </div>
                  ) : (
                    <div className="divide-y">
                      <div className="grid grid-cols-[1fr_auto_auto] gap-4 pb-2 text-sm text-muted-foreground">
                        <span>Title</span>
                        <span>Created</span>
                        <span className="w-8"></span>
                      </div>
                      {drafts?.map((draft) => (
                        <div 
                          key={draft.id} 
                          className="grid grid-cols-[1fr_auto_auto] gap-4 py-3 items-center hover:bg-muted/50 rounded cursor-pointer"
                          onClick={() => navigate(`/accountability-chart/draft/${draft.id}`)}
                          data-testid={`draft-row-${draft.id}`}
                        >
                          <span className="font-medium">{draft.name}</span>
                          <div className="text-sm text-muted-foreground text-right">
                            <div>{format(new Date(draft.createdAt), 'MMM d')}</div>
                            <div className="text-xs">{format(new Date(draft.createdAt), 'yyyy')}</div>
                          </div>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                              <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/accountability-chart/draft/${draft.id}`);
                              }}>
                                <Edit className="w-4 h-4 mr-2" />
                                Edit Chart
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={(e) => {
                                e.stopPropagation();
                                openUserShareDialog(draft);
                              }}>
                                <UserPlus className="w-4 h-4 mr-2" />
                                Share with Users
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <DropdownMenuItem 
                                    onSelect={(e) => e.preventDefault()}
                                    className="text-red-600"
                                  >
                                    <Trash2 className="w-4 h-4 mr-2" />
                                    Delete
                                  </DropdownMenuItem>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Delete Draft?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                      This will permanently delete "{draft.name}". This action cannot be undone.
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                    <AlertDialogAction
                                      onClick={() => deleteDraftMutation.mutate(draft.id)}
                                      className="bg-red-600 hover:bg-red-700"
                                    >
                                      Delete
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
              
              {/* Shared With Me Section */}
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        Shared With Me
                        {sharedWithMe && sharedWithMe.length > 0 && (
                          <Badge variant="secondary">{sharedWithMe.length}</Badge>
                        )}
                      </CardTitle>
                      <CardDescription>Charts that have been shared with you</CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  {sharedLoading ? (
                    <div className="text-center py-8 text-muted-foreground">Loading...</div>
                  ) : sharedWithMe?.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <Users className="w-12 h-12 mx-auto mb-2 opacity-50" />
                      <p>No charts have been shared with you yet.</p>
                    </div>
                  ) : (
                    <div className="divide-y">
                      <div className="grid grid-cols-[1fr_auto_auto_auto] gap-4 pb-2 text-sm text-muted-foreground">
                        <span>Title</span>
                        <span>Owner</span>
                        <span>Created</span>
                        <span className="w-8"></span>
                      </div>
                      {sharedWithMe?.map((draft) => (
                        <div 
                          key={draft.id} 
                          className="grid grid-cols-[1fr_auto_auto_auto] gap-4 py-3 items-center hover:bg-muted/50 rounded cursor-pointer"
                          onClick={() => navigate(`/accountability-chart/draft/${draft.id}`)}
                          data-testid={`shared-draft-row-${draft.id}`}
                        >
                          <span className="font-medium">{draft.name}</span>
                          <div className="flex items-center gap-2">
                            <Avatar className="h-6 w-6">
                              <AvatarFallback className="text-xs">
                                {draft.createdBy?.name?.charAt(0) || '?'}
                              </AvatarFallback>
                            </Avatar>
                            <span className="text-sm text-muted-foreground">
                              {draft.createdBy?.name || 'Unassigned'}
                            </span>
                          </div>
                          <div className="text-sm text-muted-foreground text-right">
                            <div>{format(new Date(draft.createdAt), 'MMM d')}</div>
                            <div className="text-xs">{format(new Date(draft.createdAt), 'yyyy')}</div>
                          </div>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-8 w-8 p-0"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/accountability-chart/draft/${draft.id}`);
                            }}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </main>
        )}
      </div>
      
      {/* Edit Seat Dialog */}
      <Dialog open={!!editingSeat} onOpenChange={() => {
        setEditingSeat(null);
        setEditingRoleId(null);
        setEditRoleForm({ title: "", description: "" });
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Seat</DialogTitle>
            <DialogDescription>
              Update the seat details and manage roles and responsibilities.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <Label htmlFor="seat-title">Seat Title</Label>
              <Input
                id="seat-title"
                value={editSeatForm.title}
                onChange={(e) => setEditSeatForm(prev => ({ ...prev, title: e.target.value }))}
                placeholder="Enter seat title"
                data-testid="input-seat-title"
              />
            </div>
            
            <div>
              <Label>Assigned Users</Label>
              <p className="text-xs text-muted-foreground mb-2">Select one or more users to assign to this seat</p>
              <div className="max-h-32 overflow-y-auto border rounded-md p-2 space-y-1">
                {companyUsers?.map((compUser) => (
                  <label key={compUser.id} className="flex items-center gap-2 py-1 px-2 hover:bg-muted rounded cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editSeatForm.assignedUserIds.includes(compUser.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setEditSeatForm(prev => ({ ...prev, assignedUserIds: [...prev.assignedUserIds, compUser.id] }));
                        } else {
                          setEditSeatForm(prev => ({ ...prev, assignedUserIds: prev.assignedUserIds.filter(id => id !== compUser.id) }));
                        }
                      }}
                      className="h-4 w-4 rounded border-gray-300"
                      data-testid={`checkbox-user-${compUser.id}`}
                    />
                    <span className="text-sm">{compUser.name}</span>
                  </label>
                ))}
              </div>
              {editSeatForm.assignedUserIds.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {editSeatForm.assignedUserIds.map(userId => {
                    const selectedUser = companyUsers?.find(u => u.id === userId);
                    return selectedUser ? (
                      <Badge key={userId} variant="secondary" className="text-xs">
                        {selectedUser.name}
                        <button
                          type="button"
                          className="ml-1 hover:text-destructive"
                          onClick={() => setEditSeatForm(prev => ({ ...prev, assignedUserIds: prev.assignedUserIds.filter(id => id !== userId) }))}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ) : null;
                  })}
                </div>
              )}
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
                      data-testid="textarea-role-description"
                    />
                    <div className="flex space-x-2">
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
                        data-testid="button-cancel-role"
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
                
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {editingSeat.roles?.map((role) => (
                    <div key={role.id} className="p-2 border rounded">
                      {editingRoleId === role.id ? (
                        <div className="space-y-2">
                          <Input
                            placeholder="Role title"
                            value={editRoleForm.title}
                            onChange={(e) => setEditRoleForm(prev => ({ ...prev, title: e.target.value }))}
                            data-testid={`input-edit-role-title-${role.id}`}
                          />
                          <Textarea
                            placeholder="Role description (optional)"
                            value={editRoleForm.description}
                            onChange={(e) => setEditRoleForm(prev => ({ ...prev, description: e.target.value }))}
                            data-testid={`textarea-edit-role-description-${role.id}`}
                          />
                          <div className="flex space-x-2">
                            <Button
                              size="sm"
                              onClick={() => {
                                if (editRoleForm.title) {
                                  updateRoleMutation.mutate({
                                    roleId: role.id,
                                    data: {
                                      title: editRoleForm.title,
                                      description: editRoleForm.description || undefined,
                                    },
                                  });
                                }
                              }}
                              disabled={!editRoleForm.title || updateRoleMutation.isPending}
                              data-testid={`button-save-edit-role-${role.id}`}
                            >
                              <Save className="h-3 w-3 mr-1" />
                              Save
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setEditingRoleId(null);
                                setEditRoleForm({ title: "", description: "" });
                              }}
                              data-testid={`button-cancel-edit-role-${role.id}`}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <p className="font-medium text-sm">{role.title}</p>
                            {role.description && (
                              <p className="text-xs text-muted-foreground">{role.description}</p>
                            )}
                          </div>
                          <div className="flex items-center space-x-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setEditingRoleId(role.id);
                                setEditRoleForm({
                                  title: role.title,
                                  description: role.description || "",
                                });
                              }}
                              data-testid={`button-edit-role-${role.id}`}
                            >
                              <Edit className="h-3 w-3" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => deleteRoleMutation.mutate(role.id)}
                              data-testid={`button-delete-role-${role.id}`}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setEditingSeat(null);
              setEditingRoleId(null);
              setEditRoleForm({ title: "", description: "" });
            }}>
              Cancel
            </Button>
            <Button onClick={handleSaveSeat} data-testid="button-save-seat">
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Add Seat Dialog */}
      <Dialog open={isAddingSeat} onOpenChange={() => setIsAddingSeat(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add New Seat</DialogTitle>
            <DialogDescription>
              Create a new seat in the organizational chart.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <Label htmlFor="new-seat-title">Seat Title</Label>
              <Input
                id="new-seat-title"
                value={editSeatForm.title}
                onChange={(e) => setEditSeatForm(prev => ({ ...prev, title: e.target.value }))}
                placeholder="Enter seat title"
                data-testid="input-new-seat-title"
              />
            </div>
            
            <div>
              <Label>Assigned Users</Label>
              <p className="text-xs text-muted-foreground mb-2">Select one or more users to assign to this seat</p>
              <div className="max-h-32 overflow-y-auto border rounded-md p-2 space-y-1">
                {companyUsers?.map((compUser) => (
                  <label key={compUser.id} className="flex items-center gap-2 py-1 px-2 hover:bg-muted rounded cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editSeatForm.assignedUserIds.includes(compUser.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setEditSeatForm(prev => ({ ...prev, assignedUserIds: [...prev.assignedUserIds, compUser.id] }));
                        } else {
                          setEditSeatForm(prev => ({ ...prev, assignedUserIds: prev.assignedUserIds.filter(id => id !== compUser.id) }));
                        }
                      }}
                      className="h-4 w-4 rounded border-gray-300"
                      data-testid={`checkbox-new-user-${compUser.id}`}
                    />
                    <span className="text-sm">{compUser.name}</span>
                  </label>
                ))}
              </div>
              {editSeatForm.assignedUserIds.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {editSeatForm.assignedUserIds.map(userId => {
                    const selectedUser = companyUsers?.find(u => u.id === userId);
                    return selectedUser ? (
                      <Badge key={userId} variant="secondary" className="text-xs">
                        {selectedUser.name}
                        <button
                          type="button"
                          className="ml-1 hover:text-destructive"
                          onClick={() => setEditSeatForm(prev => ({ ...prev, assignedUserIds: prev.assignedUserIds.filter(id => id !== userId) }))}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ) : null;
                  })}
                </div>
              )}
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddingSeat(false)}>
              Cancel
            </Button>
            <Button onClick={handleAddSeat} data-testid="button-create-seat">
              Create Seat
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Move Seat Dialog */}
      <Dialog open={!!movingSeat} onOpenChange={() => setMovingSeat(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Move Seat</DialogTitle>
            <DialogDescription>
              Change the parent seat for "{movingSeat?.title}". Select a new parent seat or choose "Root Level" to make it a top-level seat.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <Label htmlFor="new-parent">New Parent Seat</Label>
              <Select
                value={newParentId}
                onValueChange={setNewParentId}
              >
                <SelectTrigger data-testid="select-new-parent">
                  <SelectValue placeholder="Select parent seat" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="root">Root Level (No Parent)</SelectItem>
                  {movingSeat && getAvailableParentSeats(movingSeat).map((seat) => (
                    <SelectItem key={seat.id} value={seat.id}>
                      {seat.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setMovingSeat(null)}>
              Cancel
            </Button>
            <Button onClick={handleSaveSeatMove} data-testid="button-save-move">
              Move Seat
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Issue Creation Dialog */}
      <UniversalNewItemDialog
        isOpen={isCreatingIssue}
        onClose={() => setIsCreatingIssue(false)}
        onSuccess={handleIssueCreationSuccess}
        defaultType="issue"
        selectedTeamId={selectedTeamId}
        defaultAssigneeId={issueCreationSeat?.assignedUserId || undefined}
      />

      {/* Share Draft with Users Dialog */}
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
                <SelectTrigger>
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
                    <div key={share.id} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-800 rounded">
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
                        onClick={() => unshareWithUserMutation.mutate({ draftId: shareDraft!.id, userId: share.userId })}
                        disabled={unshareWithUserMutation.isPending}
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
                {getAvailableUsersForShare().length === 0 ? (
                  <div className="text-sm text-muted-foreground text-center py-4">
                    No more users available to share with
                  </div>
                ) : (
                  <div className="space-y-1">
                    {getAvailableUsersForShare().map((compUser) => (
                      <div
                        key={compUser.id}
                        className={`flex items-center gap-3 p-2 rounded cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 ${
                          selectedUsers.includes(compUser.id) ? 'bg-blue-50 dark:bg-blue-900/20' : ''
                        }`}
                        onClick={() => toggleUserSelection(compUser.id)}
                      >
                        <Checkbox
                          checked={selectedUsers.includes(compUser.id)}
                          onCheckedChange={() => toggleUserSelection(compUser.id)}
                        />
                        <Avatar className="w-8 h-8">
                          <AvatarFallback>{compUser.name?.charAt(0) || 'U'}</AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="text-sm font-medium">{compUser.name}</div>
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
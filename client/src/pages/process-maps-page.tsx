import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useLocation } from "wouter";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, ArrowRight, Check, Eye, Calendar } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { ProcessMap, InsertProcessMap, OrgChartSeat, Team } from "@shared/schema";

const PROCESS_TEMPLATES = {
  ecommerce: {
    name: "E-commerce Order Fulfillment",
    description: "Complete order processing from cart to delivery",
    stages: [
      { name: "Cart Checkout", description: "Customer completes purchase", slaValue: 5, slaUnit: "minutes" as const, touchpoints: ["Website", "Email"], emotions: ["Excited", "Anxious"], painPoints: ["Payment errors", "Unclear shipping costs"] },
      { name: "Payment Processing", description: "Verify and process payment", slaValue: 2, slaUnit: "minutes" as const, touchpoints: ["Payment Gateway"], emotions: ["Hopeful", "Worried"], painPoints: ["Payment declined", "Security concerns"] },
      { name: "Order Confirmation", description: "Send order confirmation", slaValue: 10, slaUnit: "minutes" as const, touchpoints: ["Email", "SMS"], emotions: ["Relieved", "Happy"], painPoints: ["No confirmation received"] },
      { name: "Warehouse Picking", description: "Pick items from inventory", slaValue: 4, slaUnit: "hours" as const, touchpoints: ["Warehouse System"], emotions: ["Anticipation"], painPoints: ["Out of stock", "Wrong items"] },
      { name: "Packing & Shipping", description: "Pack and ship order", slaValue: 1, slaUnit: "days" as const, touchpoints: ["Shipping Carrier"], emotions: ["Excited"], painPoints: ["Packaging damage", "Delayed shipping"] },
      { name: "Delivery", description: "Deliver to customer", slaValue: 5, slaUnit: "days" as const, touchpoints: ["Courier", "Tracking"], emotions: ["Eager", "Impatient"], painPoints: ["Late delivery", "Package lost"] },
    ],
  },
  saas: {
    name: "SaaS Customer Onboarding",
    description: "New user signup to product activation",
    stages: [
      { name: "Sign Up", description: "Create account and verify email", slaValue: 5, slaUnit: "minutes" as const, touchpoints: ["Website", "Email"], emotions: ["Curious", "Hopeful"], painPoints: ["Complex form", "Email verification delay"] },
      { name: "Welcome & Setup", description: "Initial account configuration", slaValue: 30, slaUnit: "minutes" as const, touchpoints: ["Onboarding Email", "In-app Guide"], emotions: ["Overwhelmed", "Motivated"], painPoints: ["Too many options", "Unclear next steps"] },
      { name: "First Value", description: "Complete first meaningful action", slaValue: 2, slaUnit: "hours" as const, touchpoints: ["Product Tour", "Support Chat"], emotions: ["Confused", "Accomplished"], painPoints: ["Feature discovery", "Learning curve"] },
      { name: "Integration Setup", description: "Connect external tools", slaValue: 1, slaUnit: "days" as const, touchpoints: ["API Docs", "Integration Wizard"], emotions: ["Frustrated", "Determined"], painPoints: ["Complex setup", "Missing documentation"] },
      { name: "Team Invitation", description: "Invite team members", slaValue: 2, slaUnit: "days" as const, touchpoints: ["Invite Email", "Dashboard"], emotions: ["Collaborative"], painPoints: ["Permission confusion", "Invite not received"] },
      { name: "Full Activation", description: "Regular product usage", slaValue: 7, slaUnit: "days" as const, touchpoints: ["Usage Emails", "Success Team"], emotions: ["Confident", "Satisfied"], painPoints: ["Feature gaps", "Support needs"] },
    ],
  },
  support: {
    name: "Customer Support Ticket",
    description: "Issue resolution workflow from ticket to closure",
    stages: [
      { name: "Ticket Submission", description: "Customer submits issue", slaValue: 1, slaUnit: "minutes" as const, touchpoints: ["Support Form", "Email", "Chat"], emotions: ["Frustrated", "Urgent"], painPoints: ["Form complexity", "No immediate response"] },
      { name: "Triage & Assignment", description: "Categorize and assign to agent", slaValue: 15, slaUnit: "minutes" as const, touchpoints: ["Ticket System"], emotions: ["Waiting"], painPoints: ["Wrong assignment", "Duplicate tickets"] },
      { name: "First Response", description: "Initial acknowledgment", slaValue: 1, slaUnit: "hours" as const, touchpoints: ["Email", "Portal"], emotions: ["Hopeful", "Impatient"], painPoints: ["Generic response", "Long wait"] },
      { name: "Investigation", description: "Troubleshoot and diagnose", slaValue: 4, slaUnit: "hours" as const, touchpoints: ["Phone", "Screen Share"], emotions: ["Anxious", "Collaborative"], painPoints: ["Repeat information", "No progress"] },
      { name: "Resolution", description: "Implement fix or workaround", slaValue: 1, slaUnit: "days" as const, touchpoints: ["Email", "Knowledge Base"], emotions: ["Relieved"], painPoints: ["Incomplete fix", "Unclear instructions"] },
      { name: "Follow-up", description: "Confirm resolution", slaValue: 2, slaUnit: "days" as const, touchpoints: ["Survey", "Email"], emotions: ["Satisfied", "Indifferent"], painPoints: ["Too many surveys", "No response needed"] },
    ],
  },
};

export default function ProcessMapsPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, handleTeamChange } = useTeam();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [newProcessName, setNewProcessName] = useState("");
  const [newProcessDescription, setNewProcessDescription] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");
  const [selectedOwningSeatId, setSelectedOwningSeatId] = useState<string>("");
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [processToDelete, setProcessToDelete] = useState<string | null>(null);

  const { data: processMaps = [], isLoading } = useQuery<ProcessMap[]>({
    queryKey: ["/api/teams", selectedTeamId, "process-maps"],
    enabled: !!selectedTeamId,
  });

  const { data: orgChartSeats = [] } = useQuery<OrgChartSeat[]>({
    queryKey: ["/api/org-chart/seats"],
    enabled: !!user?.companyId,
  });

  const { data: viewStats = [] } = useQuery<{ processMapId: string; viewCount: number }[]>({
    queryKey: ["/api/process-maps/view-stats"],
    enabled: !!user?.companyId,
  });

  const getViewCount = (processMapId: string) => {
    const stat = viewStats.find(s => s.processMapId === processMapId);
    return stat?.viewCount || 0;
  };

  const formatRelativeDate = (date: Date | string | null) => {
    if (!date) return 'Never';
    const d = new Date(date);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
    return d.toLocaleDateString();
  };

  const createProcessMutation = useMutation({
    mutationFn: async (data: InsertProcessMap) => {
      return apiRequest("POST", "/api/process-maps", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "process-maps"] });
      setIsCreateDialogOpen(false);
      setNewProcessName("");
      setNewProcessDescription("");
      toast({
        title: "Success",
        description: "Process map created successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create process map",
        variant: "destructive",
      });
    },
  });

  const deleteProcessMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/process-maps/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "process-maps"] });
      setDeleteDialogOpen(false);
      setProcessToDelete(null);
      toast({
        title: "Success",
        description: "Process map deleted successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete process map",
        variant: "destructive",
      });
    },
  });

  const toggleTeamSelection = (teamId: string) => {
    setSelectedTeamIds(prev => 
      prev.includes(teamId) 
        ? prev.filter(id => id !== teamId)
        : [...prev, teamId]
    );
  };

  const handleCreateProcess = async () => {
    if (!newProcessName.trim()) {
      toast({
        title: "Error",
        description: "Please enter a name for the process",
        variant: "destructive",
      });
      return;
    }

    if (!selectedOwningSeatId) {
      toast({
        title: "Error",
        description: "Please select a seat that will own this process",
        variant: "destructive",
      });
      return;
    }

    if (selectedTeamIds.length === 0) {
      toast({
        title: "Error",
        description: "Please select at least one team for this process",
        variant: "destructive",
      });
      return;
    }

    setIsCreating(true);
    
    try {
      const response = await apiRequest("POST", "/api/process-maps", {
        name: newProcessName.trim(),
        description: newProcessDescription.trim() || null,
        teamId: selectedTeamIds[0], // Backward compatible - use first team
        teamIds: selectedTeamIds, // New multi-team support
        owningSeatId: selectedOwningSeatId,
      });
      
      const processMap = await response.json();
      
      // If a template is selected, create stages from template
      if (selectedTemplate && selectedTemplate !== "none" && PROCESS_TEMPLATES[selectedTemplate as keyof typeof PROCESS_TEMPLATES]) {
        const template = PROCESS_TEMPLATES[selectedTemplate as keyof typeof PROCESS_TEMPLATES];
        
        try {
          // Create stages sequentially with proper ordering
          for (let i = 0; i < template.stages.length; i++) {
            const stage = template.stages[i];
            await apiRequest("POST", "/api/process-stages", {
              processMapId: processMap.id,
              name: stage.name,
              description: stage.description,
              seatId: null,
              stageOrder: i,
              slaValue: stage.slaValue,
              slaUnit: stage.slaUnit,
              touchpoints: stage.touchpoints,
              emotions: stage.emotions,
              painPoints: stage.painPoints,
            });
          }
        } catch (stageError) {
          // If stage creation fails, delete the process map to avoid partial state
          const deleteResponse = await apiRequest("DELETE", `/api/process-maps/${processMap.id}`);
          if (!deleteResponse.ok) {
            console.error("Failed to cleanup process map after stage creation error");
          }
          throw new Error("Failed to create template stages. Please try again.");
        }
      }
      
      // Only proceed with success flow if everything completed
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "process-maps"] });
      setIsCreateDialogOpen(false);
      setNewProcessName("");
      setNewProcessDescription("");
      setSelectedTemplate("");
      setSelectedOwningSeatId("");
      setSelectedTeamIds([]);
      setIsCreating(false);
      
      toast({
        title: "Success",
        description: selectedTemplate && selectedTemplate !== "none" ? "Process map created with template stages" : "Process map created successfully",
      });
      
      // Navigate to the detail page
      setLocation(`/process-maps/${processMap.id}`);
    } catch (error) {
      setIsCreating(false);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to create process map",
        variant: "destructive",
      });
    }
  };

  const handleTemplateChange = (templateKey: string) => {
    setSelectedTemplate(templateKey);
    if (templateKey && PROCESS_TEMPLATES[templateKey as keyof typeof PROCESS_TEMPLATES]) {
      const template = PROCESS_TEMPLATES[templateKey as keyof typeof PROCESS_TEMPLATES];
      setNewProcessName(template.name);
      setNewProcessDescription(template.description);
    } else {
      setNewProcessName("");
      setNewProcessDescription("");
    }
  };

  const handleDeleteProcess = (id: string) => {
    setProcessToDelete(id);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = () => {
    if (processToDelete) {
      deleteProcessMutation.mutate(processToDelete);
    }
  };

  const handleOpenProcess = (id: string) => {
    setLocation(`/process-maps/${id}`);
  };

  if (!selectedTeamId) {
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
            user={user || undefined}
          />
          
          <main className="flex-1 overflow-y-auto bg-white dark:bg-gray-950 p-8">
            <div className="max-w-4xl mx-auto text-center">
              <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-4">Select a Team</h2>
              <p className="text-gray-600 dark:text-gray-400">Please select a team from the sidebar to view and manage process maps.</p>
            </div>
          </main>
        </div>
      </div>
    );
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
          user={user || undefined}
        />
        
        <main className="flex-1 overflow-y-auto bg-white dark:bg-gray-950 p-8">
          <div className="max-w-6xl mx-auto">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">Process Mapper</h1>
                <p className="text-gray-600 dark:text-gray-400 mt-1">
                  Map and optimize your team's processes with visual workflows
                </p>
              </div>
              <Button 
                onClick={() => setIsCreateDialogOpen(true)}
                data-testid="button-create-process"
              >
                <Plus className="h-4 w-4 mr-2" />
                New Process
              </Button>
            </div>

            {isLoading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-32 bg-gray-100 dark:bg-gray-800 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : processMaps.length === 0 ? (
              <Card className="border-dashed" data-testid="card-empty-state">
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <div className="rounded-full bg-gray-100 dark:bg-gray-800 p-4 mb-4">
                    <ArrowRight className="h-8 w-8 text-gray-400" />
                  </div>
                  <h3 className="text-lg font-semibold mb-2 text-gray-900 dark:text-gray-100">No processes yet</h3>
                  <p className="text-gray-600 dark:text-gray-400 text-center mb-4 max-w-md">
                    Create your first process map to visualize and optimize your team's workflows
                  </p>
                  <Button onClick={() => setIsCreateDialogOpen(true)} data-testid="button-create-first-process">
                    <Plus className="h-4 w-4 mr-2" />
                    Create Process Map
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4">
                {processMaps.map((process) => (
                  <Card 
                    key={process.id} 
                    className="hover:shadow-md transition-shadow cursor-pointer group"
                    data-testid={`card-process-${process.id}`}
                  >
                    <CardHeader className="pb-4">
                      <div className="flex items-start justify-between">
                        <div className="flex-1" onClick={() => handleOpenProcess(process.id)}>
                          <CardTitle className="text-xl mb-2 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors" data-testid={`text-process-name-${process.id}`}>
                            {process.name}
                          </CardTitle>
                          {process.description && (
                            <CardDescription data-testid={`text-process-description-${process.id}`}>
                              {process.description}
                            </CardDescription>
                          )}
                          <div className="flex flex-wrap gap-2 mt-3">
                            {process.teamIds?.map((teamId) => {
                              const teamName = teams?.find(t => t.id === teamId)?.name;
                              return teamName ? (
                                <span key={teamId} className="inline-block px-2 py-1 text-xs bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 rounded" data-testid={`badge-team-${teamId}`}>
                                  {teamName}
                                </span>
                              ) : null;
                            })}
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteProcess(process.id);
                          }}
                          className="text-gray-400 hover:text-red-600 dark:hover:text-red-400"
                          data-testid={`button-delete-process-${process.id}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4 text-sm text-gray-500 dark:text-gray-400">
                          <div className="flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            <span>Updated {formatRelativeDate(process.updatedAt)}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <Eye className="h-3.5 w-3.5" />
                            <span>{getViewCount(process.id)} views</span>
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenProcess(process.id)}
                          data-testid={`button-open-process-${process.id}`}
                        >
                          Open Process
                          <ArrowRight className="h-4 w-4 ml-2" />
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

      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogContent data-testid="dialog-create-process">
          <DialogHeader>
            <DialogTitle>Create New Process Map</DialogTitle>
            <DialogDescription>
              Define a new process for your team to map and optimize
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="template">Quick Start Template (Optional)</Label>
              <Select value={selectedTemplate} onValueChange={handleTemplateChange}>
                <SelectTrigger id="template" data-testid="select-template">
                  <SelectValue placeholder="Start from scratch or use a template..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none" data-testid="option-no-template">Start from scratch</SelectItem>
                  <SelectItem value="ecommerce" data-testid="option-template-ecommerce">E-commerce Order Fulfillment</SelectItem>
                  <SelectItem value="saas" data-testid="option-template-saas">SaaS Customer Onboarding</SelectItem>
                  <SelectItem value="support" data-testid="option-template-support">Customer Support Ticket</SelectItem>
                </SelectContent>
              </Select>
              {selectedTemplate && selectedTemplate !== "none" && (
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Template will create a process with pre-configured stages, SLAs, and touchpoints
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="owning-seat">Process Owner (Seat)</Label>
              <Select value={selectedOwningSeatId} onValueChange={setSelectedOwningSeatId}>
                <SelectTrigger id="owning-seat" data-testid="select-owning-seat">
                  <SelectValue placeholder="Select the seat that will own this process..." />
                </SelectTrigger>
                <SelectContent>
                  {orgChartSeats.map((seat) => (
                    <SelectItem key={seat.id} value={seat.id} data-testid={`option-seat-${seat.id}`}>
                      {seat.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                This seat will own and be accountable for the entire process
              </p>
            </div>
            <div className="space-y-2">
              <Label>Map to Teams</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-start text-left font-normal"
                    data-testid="button-select-teams"
                  >
                    {selectedTeamIds.length === 0
                      ? "Select teams for this process..."
                      : `${selectedTeamIds.length} team${selectedTeamIds.length > 1 ? 's' : ''} selected`}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-full p-0" align="start">
                  <div className="p-2 space-y-1 max-h-48 overflow-y-auto" onWheel={(e) => e.stopPropagation()}>
                    {teams?.map((team) => (
                      <div
                        key={team.id}
                        className="flex items-center space-x-2 p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded cursor-pointer"
                        onClick={() => toggleTeamSelection(team.id)}
                        data-testid={`checkbox-team-${team.id}`}
                      >
                        <Checkbox
                          checked={selectedTeamIds.includes(team.id)}
                          onCheckedChange={() => toggleTeamSelection(team.id)}
                        />
                        <span className="flex-1 text-sm">{team.name}</span>
                        {selectedTeamIds.includes(team.id) && (
                          <Check className="h-4 w-4 text-blue-600" />
                        )}
                      </div>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                This process will be available to all selected teams
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="process-name">Process Name</Label>
              <Input
                id="process-name"
                placeholder="e.g., Customer Onboarding, Product Launch"
                value={newProcessName}
                onChange={(e) => setNewProcessName(e.target.value)}
                data-testid="input-process-name"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="process-description">Description (Optional)</Label>
              <Textarea
                id="process-description"
                placeholder="Describe the purpose and scope of this process..."
                value={newProcessDescription}
                onChange={(e) => setNewProcessDescription(e.target.value)}
                rows={3}
                data-testid="input-process-description"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setIsCreateDialogOpen(false);
                setNewProcessName("");
                setNewProcessDescription("");
                setSelectedTemplate("");
                setSelectedOwningSeatId("");
                setSelectedTeamIds([]);
              }}
              data-testid="button-cancel-create"
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreateProcess}
              disabled={isCreating}
              data-testid="button-submit-create"
            >
              {isCreating ? (selectedTemplate && selectedTemplate !== "none" ? "Creating with template..." : "Creating...") : "Create Process"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent data-testid="dialog-delete-confirm">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Process Map</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this process map? This will also delete all associated stages. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-red-600 hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-800"
              data-testid="button-confirm-delete"
            >
              {deleteProcessMutation.isPending ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

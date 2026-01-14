import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Settings, Plus, Edit, Trash2, ArrowLeft, Target, AlertTriangle, User, Calendar, X, Delete, Search } from "lucide-react";
import { FollowButton } from "@/components/follow-button";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { Link, useSearch } from "wouter";
import { ScorecardLineItem } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { cn } from "@/lib/utils";

// Formula token types for building formulas
type FormulaToken = 
  | { type: 'metric'; id: string; title: string }
  | { type: 'number'; value: number }
  | { type: 'operator'; value: '+' | '-' | '*' | '/' }
  | { type: 'parenthesis'; value: '(' | ')' };

export default function ScorecardLineItemsPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, handleTeamChange } = useTeam();
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showPulseDialog, setShowPulseDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [editingItem, setEditingItem] = useState<ScorecardLineItem | null>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [editingGoals, setEditingGoals] = useState<Record<string, string>>({});
  const [editFormData, setEditFormData] = useState({
    title: "",
    description: "",
    teamId: "",
    ownerId: "",
    unitType: "number",
    periodInterval: "weekly",
    orientationRule: "greater_than_or_equal",
    goalValue: "",
    source: "",
    calculationMethodology: "",
    showTotal: true,
    showAverage: true,
    showGoal: true,
    isFormula: false,
    formula: [] as FormulaToken[],
    allowManualOverride: false,
  });
  
  // Get highlight parameter from URL
  const searchString = useSearch();
  const highlightId = new URLSearchParams(searchString).get('highlight');
  const highlightedRef = useRef<HTMLDivElement>(null);
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(highlightId);
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    teamId: "",
    ownerId: "",
    unitType: "number",
    periodInterval: "weekly",
    orientationRule: "greater_than_or_equal",
    goalValue: "",
    source: "",
    calculationMethodology: "",
    showTotal: true,
    showAverage: true,
    showGoal: true,
    isFormula: false,
    formula: [] as FormulaToken[],
    allowManualOverride: false,
  });

  const [pulseFormData, setPulseFormData] = useState({
    title: "",
    description: "",
    teamId: "",
    ownerId: "",
    unitType: "number",
    orientationRule: "greater_than_or_equal",
    goalValue: "",
  });

  // Check if user is admin
  const isAdmin = user?.role === 'company_admin';
  
  // Filter by user state (for admins only)
  const [filterByUserId, setFilterByUserId] = useState<string>("all");
  
  // Filter by period interval
  const [filterByPeriod, setFilterByPeriod] = useState<string>("all");
  
  // Search filter
  const [searchQuery, setSearchQuery] = useState<string>("");
  
  // Fetch line items - admins see ALL company line items (no filtering), regular users see only their own
  const { data: lineItems = [], isLoading } = useQuery<Array<ScorecardLineItem & { owner?: { id: string; name: string; email: string } }>>({
    queryKey: isAdmin ? ['/api/company/all-scorecard-line-items'] : [`/api/users/${user?.id}/scorecard-line-items`],
    enabled: !!user?.id,
  });
  
  // Filter line items by selected user, period, and search query
  const filteredLineItems = lineItems.filter(item => {
    // Filter by user (admins only)
    if (isAdmin && filterByUserId !== "all" && item.ownerId !== filterByUserId) {
      return false;
    }
    // Filter by period interval
    if (filterByPeriod !== "all" && item.periodInterval !== filterByPeriod) {
      return false;
    }
    // Filter by search query (title or description)
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      const matchesTitle = item.title?.toLowerCase().includes(query);
      const matchesDescription = item.description?.toLowerCase().includes(query);
      if (!matchesTitle && !matchesDescription) {
        return false;
      }
    }
    return true;
  });

  // Set default owner when user is loaded
  useEffect(() => {
    if (user?.id) {
      setFormData(prev => ({ ...prev, ownerId: prev.ownerId || user.id }));
      setPulseFormData(prev => ({ ...prev, ownerId: prev.ownerId || user.id }));
    }
  }, [user?.id]);

  // Scroll to highlighted item when loaded and data is ready
  useEffect(() => {
    if (highlightId && lineItems.length > 0) {
      // Check if the highlighted item exists in the loaded data
      const itemExists = lineItems.some(item => item.id === highlightId);
      if (itemExists) {
        setHighlightedItemId(highlightId);
        // Delay scroll to allow DOM to render
        const scrollTimeout = setTimeout(() => {
          if (highlightedRef.current) {
            highlightedRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 300);
        // Clear highlight after 3 seconds
        const clearHighlightTimeout = setTimeout(() => {
          setHighlightedItemId(null);
        }, 3000);
        return () => {
          clearTimeout(scrollTimeout);
          clearTimeout(clearHighlightTimeout);
        };
      }
    }
  }, [highlightId, lineItems]);

  const unitTypeOptions = [
    { value: "number", label: "Number" },
    { value: "currency", label: "Currency" },
    { value: "percentage", label: "Percentage" },
    { value: "yes_no", label: "Yes/No" },
    { value: "time", label: "Time" },
    { value: "total", label: "Total (default)" },
  ];

  const orientationRuleOptions = [
    { value: "greater_than_or_equal", label: "Greater than or equal to goal" },
    { value: "less_than_or_equal", label: "Less than or equal to goal" },
    { value: "equal_to", label: "Equal to goal" },
  ];

  const periodIntervalOptions = [
    { value: "daily", label: "Daily" },
    { value: "weekly", label: "Weekly" },
    { value: "monthly", label: "Monthly" },
    { value: "quarterly", label: "Quarterly" },
    { value: "annual", label: "Annual" },
  ];

  const getUnitTypeColor = (unitType: string) => {
    const colors = {
      number: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300",
      currency: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300",
      percentage: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300",
      yes_no: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-300",
      time: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300",
      total: "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-300",
    };
    return colors[unitType as keyof typeof colors] || colors.number;
  };

  const resetForm = () => {
    setFormData({
      title: "",
      description: "",
      teamId: "",
      ownerId: user?.id ?? "",
      unitType: "number",
      periodInterval: "weekly",
      orientationRule: "greater_than_or_equal",
      goalValue: "",
      source: "",
      calculationMethodology: "",
      showTotal: true,
      showAverage: true,
      showGoal: true,
    });
  };

  // Fetch company users for owner dropdown
  const { data: companyUsers = [] } = useQuery<Array<{ id: string; name: string; email: string }>>({
    queryKey: ["/api/companies/users"],
    enabled: !!user,
  });
  
  // Helper to invalidate line items cache for both admin and user views
  const invalidateLineItemsCache = () => {
    queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/scorecard-line-items`] });
    queryClient.invalidateQueries({ queryKey: ['/api/company/accessible-scorecard-line-items'] });
    queryClient.invalidateQueries({ queryKey: ['/api/company/all-scorecard-line-items'] });
  };

  // Create line item mutation
  const createLineItemMutation = useMutation({
    mutationFn: async (data: any) => {
      return await apiRequest("POST", "/api/scorecard-line-items", data);
    },
    onSuccess: () => {
      invalidateLineItemsCache();
      toast({
        title: "Success",
        description: "Measurable created successfully",
      });
      resetForm();
      setShowCreateDialog(false);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create measurable",
        variant: "destructive",
      });
    },
  });
  
  // Delete line item mutation
  const deleteLineItemMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("DELETE", `/api/scorecard-line-items/${id}`);
    },
    onSuccess: () => {
      invalidateLineItemsCache();
      toast({
        title: "Success",
        description: "Measurable deleted successfully (removed from all scorecards)",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete measurable",
        variant: "destructive",
      });
    },
  });

  // Update line item owner mutation
  const updateOwnerMutation = useMutation({
    mutationFn: async ({ id, ownerId }: { id: string; ownerId: string }) => {
      return await apiRequest("PATCH", `/api/scorecard-line-items/${id}`, { ownerId });
    },
    onSuccess: () => {
      invalidateLineItemsCache();
      toast({
        title: "Success",
        description: "Owner changed successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to change owner",
        variant: "destructive",
      });
    },
  });

  // Update line item team mutation
  const updateTeamMutation = useMutation({
    mutationFn: async ({ id, teamId }: { id: string; teamId: string | null }) => {
      return await apiRequest("PATCH", `/api/scorecard-line-items/${id}`, { teamId });
    },
    onSuccess: () => {
      invalidateLineItemsCache();
      toast({
        title: "Success",
        description: "Team changed successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to change team",
        variant: "destructive",
      });
    },
  });

  // Update line item goal mutation
  const updateGoalMutation = useMutation({
    mutationFn: async ({ id, goalValue }: { id: string; goalValue: string }) => {
      return await apiRequest("PATCH", `/api/scorecard-line-items/${id}`, { goalValue });
    },
    onSuccess: () => {
      invalidateLineItemsCache();
      toast({
        title: "Success",
        description: "Goal updated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update goal",
        variant: "destructive",
      });
    },
  });

  // Update line item mutation (comprehensive edit)
  const updateLineItemMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      return await apiRequest("PATCH", `/api/scorecard-line-items/${id}`, data);
    },
    onSuccess: () => {
      invalidateLineItemsCache();
      toast({
        title: "Success",
        description: "Measurable updated successfully",
      });
      setShowEditDialog(false);
      setEditingItem(null);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update measurable",
        variant: "destructive",
      });
    },
  });

  // Handler to open edit dialog with item data
  const handleEditItem = (item: ScorecardLineItem) => {
    setEditingItem(item);
    setEditFormData({
      title: item.title || "",
      description: item.description || "",
      teamId: item.teamId || "",
      ownerId: item.ownerId || "",
      unitType: item.unitType || "number",
      periodInterval: item.periodInterval || "weekly",
      orientationRule: item.orientationRule || "greater_than_or_equal",
      goalValue: item.goalValue || "",
      source: item.source || "",
      calculationMethodology: item.calculationMethodology || "",
      showTotal: item.showTotal !== false,
      showAverage: item.showAverage !== false,
      showGoal: item.showGoal !== false,
      isFormula: item.isFormula || false,
      formula: (item.formula as FormulaToken[]) || [],
      allowManualOverride: item.allowManualOverride || false,
    });
    setShowEditDialog(true);
  };

  // Handler to save edit
  const handleSaveEdit = () => {
    if (!editingItem) return;
    updateLineItemMutation.mutate({
      id: editingItem.id,
      data: {
        title: editFormData.title,
        description: editFormData.description || null,
        teamId: editFormData.teamId || null,
        ownerId: editFormData.ownerId,
        unitType: editFormData.unitType,
        periodInterval: editFormData.periodInterval,
        orientationRule: editFormData.orientationRule,
        goalValue: editFormData.goalValue || null,
        source: editFormData.source || null,
        calculationMethodology: editFormData.calculationMethodology || null,
        showTotal: editFormData.showTotal,
        showAverage: editFormData.showAverage,
        showGoal: editFormData.showGoal,
        isFormula: editFormData.isFormula,
        formula: editFormData.isFormula ? editFormData.formula : null,
        allowManualOverride: editFormData.allowManualOverride,
      },
    });
  };

  // Create pulse metric mutation
  const createPulseMetricMutation = useMutation({
    mutationFn: async (data: any) => {
      return await apiRequest("POST", "/api/pulse-metrics", data);
    },
    onSuccess: () => {
      invalidateLineItemsCache();
      toast({
        title: "Success",
        description: "Pulse metric created successfully with all time periods",
      });
      setPulseFormData({
        title: "",
        description: "",
        teamId: "",
        ownerId: user?.id ?? "",
        unitType: "number",
        orientationRule: "greater_than_or_equal",
        goalValue: "",
      });
      setShowPulseDialog(false);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create pulse metric",
        variant: "destructive",
      });
    },
  });

  // Erase all scorecards and measurables mutation (admin only)
  const eraseAllMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest("POST", "/api/admin/erase-all-scorecards-and-measurables", {});
    },
    onSuccess: (data: any) => {
      // Invalidate all scorecard-related queries
      invalidateLineItemsCache();
      queryClient.invalidateQueries({ queryKey: ['/api/scorecards'] });
      queryClient.invalidateQueries({ queryKey: ['/api/scorecard-entries'] });
      
      // Invalidate team-level scorecard queries for all teams
      teams?.forEach(team => {
        queryClient.invalidateQueries({ queryKey: [`/api/teams/${team.id}/scorecards`] });
        queryClient.invalidateQueries({ queryKey: [`/api/teams/${team.id}`] });
      });
      
      // Invalidate dashboard stats that might include scorecard data
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/dashboard-stats`] });
      
      toast({
        title: "Success",
        description: `Erased ${data.lineItemsDeleted} measurables, ${data.scorecardsDeleted} scorecards, ${data.assignmentsDeleted} assignments, and ${data.entriesDeleted} entries`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to erase data",
        variant: "destructive",
      });
    },
  });
  
  const handleCreate = () => {
    if (!formData.title.trim()) {
      toast({
        title: "Error",
        description: "Please enter a title",
        variant: "destructive",
      });
      return;
    }
    
    if (!formData.ownerId) {
      toast({
        title: "Error",
        description: "Please select an owner",
        variant: "destructive",
      });
      return;
    }
    
    // Convert empty string teamId to null to avoid foreign key constraint violation
    createLineItemMutation.mutate({
      ...formData,
      teamId: formData.teamId || null,
    });
  };

  const handleCreatePulse = () => {
    if (!pulseFormData.title.trim()) {
      toast({
        title: "Error",
        description: "Please enter a title for the pulse metric",
        variant: "destructive",
      });
      return;
    }
    
    if (!pulseFormData.ownerId) {
      toast({
        title: "Error",
        description: "Please select an owner",
        variant: "destructive",
      });
      return;
    }
    
    // Convert empty string teamId to null to avoid foreign key constraint violation
    createPulseMetricMutation.mutate({
      ...pulseFormData,
      teamId: pulseFormData.teamId || null,
    });
  };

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
        
        <main className="flex-1 overflow-y-auto">
          <div className="space-y-6 p-4 md:p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <Link href="/scorecards">
                  <Button variant="ghost" size="sm" data-testid="button-back-to-scorecards">
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Back to Scorecards
                  </Button>
                </Link>
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <div className="flex items-center space-x-3">
                <Settings className="h-6 w-6 md:h-8 md:w-8 text-primary flex-shrink-0" />
                <div>
                  <h1 className="text-xl md:text-3xl font-bold tracking-tight">Scorecard Line Items</h1>
                  <p className="text-sm md:text-base text-muted-foreground">Manage reusable measurables for your scorecards</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                {/* Search input */}
                <div className="relative flex-1 min-w-[150px] max-w-[200px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9"
                    data-testid="input-search-metrics"
                  />
                </div>
                
                {/* Period filter */}
                <Select value={filterByPeriod} onValueChange={setFilterByPeriod}>
                  <SelectTrigger className="w-[120px] md:w-[140px]" data-testid="select-filter-by-period">
                    <Calendar className="h-4 w-4 mr-1 md:mr-2 flex-shrink-0" />
                    <SelectValue placeholder="Period" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Periods</SelectItem>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="quarterly">Quarterly</SelectItem>
                    <SelectItem value="annual">Annual</SelectItem>
                  </SelectContent>
                </Select>
                
                {/* User filter for admins */}
                {isAdmin && (
                  <Select value={filterByUserId} onValueChange={setFilterByUserId}>
                    <SelectTrigger className="w-[140px] md:w-[180px]" data-testid="select-filter-by-user">
                      <User className="h-4 w-4 mr-1 md:mr-2 flex-shrink-0" />
                      <SelectValue placeholder="User" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Users</SelectItem>
                      {companyUsers.map(u => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <Dialog open={showPulseDialog} onOpenChange={setShowPulseDialog}>
                  <DialogTrigger asChild>
                    <Button variant="outline" size="sm" className="md:size-default" data-testid="button-create-pulse-metric">
                      <Target className="h-4 w-4 md:mr-2" />
                      <span className="hidden md:inline">Create Pulse Metric</span>
                    </Button>
                  </DialogTrigger>
                  {/* Pulse Metric Dialog Content */}
                  <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
                    <DialogHeader>
                      <DialogTitle>Create Pulse Metric</DialogTitle>
                      <DialogDescription>
                        Create a pulse metric that automatically tracks daily, weekly, monthly, quarterly, and annual values. You'll only need to update the daily value, and the other periods will roll up automatically.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-6 overflow-y-auto flex-1 pr-2">
                      <div className="space-y-2">
                        <Label htmlFor="pulse-title">Title</Label>
                        <Input
                          id="pulse-title"
                          placeholder="Enter pulse metric title..."
                          value={pulseFormData.title}
                          onChange={(e) => setPulseFormData({ ...pulseFormData, title: e.target.value })}
                          data-testid="input-pulse-title"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="pulse-description">Description (Optional)</Label>
                        <Textarea
                          id="pulse-description"
                          placeholder="Add a description..."
                          value={pulseFormData.description}
                          onChange={(e) => setPulseFormData({ ...pulseFormData, description: e.target.value })}
                          data-testid="textarea-pulse-description"
                          rows={3}
                        />
                      </div>

                      {/* Team */}
                      <div className="space-y-2">
                        <Label htmlFor="pulse-teamId">Team (Optional)</Label>
                        <Select value={pulseFormData.teamId} onValueChange={(value) => setPulseFormData({ ...pulseFormData, teamId: value })}>
                          <SelectTrigger data-testid="select-pulse-team">
                            <SelectValue placeholder="Select a team..." />
                          </SelectTrigger>
                          <SelectContent>
                            {teams?.map(team => (
                              <SelectItem key={team.id} value={team.id}>
                                {team.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Owner */}
                      <div className="space-y-2">
                        <Label htmlFor="pulse-ownerId">Owner</Label>
                        <Select value={pulseFormData.ownerId} onValueChange={(value) => setPulseFormData({ ...pulseFormData, ownerId: value })}>
                          <SelectTrigger data-testid="select-pulse-owner">
                            <SelectValue placeholder="Select an owner..." />
                          </SelectTrigger>
                          <SelectContent>
                            {companyUsers.map(user => (
                              <SelectItem key={user.id} value={user.id}>
                                {user.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="pulse-unitType">Unit</Label>
                        <Select value={pulseFormData.unitType} onValueChange={(value) => setPulseFormData({ ...pulseFormData, unitType: value })}>
                          <SelectTrigger data-testid="select-pulse-unit-type">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {unitTypeOptions.map(option => (
                              <SelectItem key={option.value} value={option.value}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="pulse-orientationRule">Orientation rule</Label>
                        <Select value={pulseFormData.orientationRule} onValueChange={(value) => setPulseFormData({ ...pulseFormData, orientationRule: value })}>
                          <SelectTrigger data-testid="select-pulse-orientation-rule">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {orientationRuleOptions.map(option => (
                              <SelectItem key={option.value} value={option.value}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="pulse-goalValue">Daily Goal (Optional)</Label>
                        <Input
                          id="pulse-goalValue"
                          placeholder="Enter daily goal value..."
                          value={pulseFormData.goalValue}
                          onChange={(e) => setPulseFormData({ ...pulseFormData, goalValue: e.target.value })}
                          data-testid="input-pulse-goal-value"
                        />
                        <p className="text-xs text-muted-foreground">
                          Goals calculated based on working days: Weekly (×5), Monthly (×20), Quarterly (×60), Annual (×250)
                        </p>
                      </div>
                    </div>
                    <div className="flex justify-end space-x-2 pt-4 border-t mt-4">
                      <Button
                        variant="outline"
                        onClick={() => {
                          setPulseFormData({
                            title: "",
                            description: "",
                            teamId: "",
                            ownerId: "",
                            unitType: "number",
                            orientationRule: "greater_than_or_equal",
                            goalValue: "",
                          });
                          setShowPulseDialog(false);
                        }}
                        data-testid="button-cancel-pulse"
                      >
                        Cancel
                      </Button>
                      <Button
                        onClick={handleCreatePulse}
                        disabled={!pulseFormData.title.trim() || createPulseMetricMutation.isPending}
                        data-testid="button-save-pulse"
                      >
                        {createPulseMetricMutation.isPending ? "Creating..." : "Create Pulse Metric"}
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
                <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="md:size-default" data-testid="button-create-line-item">
                      <Plus className="h-4 w-4 md:mr-2" />
                      <span className="hidden md:inline">Create Measurable</span>
                    </Button>
                  </DialogTrigger>
                <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
                  <DialogHeader>
                    <DialogTitle>Create Measurable</DialogTitle>
                    <DialogDescription>
                      Create a new measurable line item that can be reused across multiple scorecards.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-6 overflow-y-auto flex-1 pr-2">
                    {/* Title */}
                    <div className="space-y-2">
                      <Label htmlFor="title">Title</Label>
                      <Input
                        id="title"
                        placeholder="Enter measurable title..."
                        value={formData.title}
                        onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                        data-testid="input-line-item-title"
                      />
                    </div>

                    {/* Description */}
                    <div className="space-y-2">
                      <Label htmlFor="description">Description (Optional)</Label>
                      <Textarea
                        id="description"
                        placeholder="Add a description..."
                        value={formData.description}
                        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                        data-testid="textarea-line-item-description"
                        rows={3}
                      />
                    </div>

                    {/* Team */}
                    <div className="space-y-2">
                      <Label htmlFor="teamId">Team (Optional)</Label>
                      <Select value={formData.teamId} onValueChange={(value) => setFormData({ ...formData, teamId: value })}>
                        <SelectTrigger data-testid="select-line-item-team">
                          <SelectValue placeholder="Select a team..." />
                        </SelectTrigger>
                        <SelectContent>
                          {teams?.map(team => (
                            <SelectItem key={team.id} value={team.id}>
                              {team.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Owner */}
                    <div className="space-y-2">
                      <Label htmlFor="ownerId">Owner</Label>
                      <Select value={formData.ownerId} onValueChange={(value) => setFormData({ ...formData, ownerId: value })}>
                        <SelectTrigger data-testid="select-line-item-owner">
                          <SelectValue placeholder="Select an owner..." />
                        </SelectTrigger>
                        <SelectContent>
                          {companyUsers.map(user => (
                            <SelectItem key={user.id} value={user.id}>
                              {user.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Unit Type */}
                    <div className="space-y-2">
                      <Label htmlFor="unitType">Unit</Label>
                      <Select value={formData.unitType} onValueChange={(value) => setFormData({ ...formData, unitType: value })}>
                        <SelectTrigger data-testid="select-line-item-unit-type">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {unitTypeOptions.map(option => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Period Interval */}
                    <div className="space-y-2">
                      <Label htmlFor="periodInterval">Period</Label>
                      <Select value={formData.periodInterval} onValueChange={(value) => setFormData({ ...formData, periodInterval: value })}>
                        <SelectTrigger data-testid="select-line-item-period-interval">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {periodIntervalOptions.map(option => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Orientation Rule */}
                    <div className="space-y-2">
                      <Label htmlFor="orientationRule">Orientation rule</Label>
                      <Select value={formData.orientationRule} onValueChange={(value) => setFormData({ ...formData, orientationRule: value })}>
                        <SelectTrigger data-testid="select-line-item-orientation-rule">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {orientationRuleOptions.map(option => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Goal Value */}
                    <div className="space-y-2">
                      <Label htmlFor="goalValue">Value</Label>
                      <Input
                        id="goalValue"
                        placeholder="Enter goal value..."
                        value={formData.goalValue}
                        onChange={(e) => setFormData({ ...formData, goalValue: e.target.value })}
                        data-testid="input-line-item-goal-value"
                      />
                    </div>

                    {/* Source */}
                    <div className="space-y-2">
                      <Label htmlFor="source">Source (Optional)</Label>
                      <Input
                        id="source"
                        placeholder="Where does this data come from? (e.g., CRM, spreadsheet, manual entry)"
                        value={formData.source}
                        onChange={(e) => setFormData({ ...formData, source: e.target.value })}
                        data-testid="input-line-item-source"
                      />
                    </div>

                    {/* Calculation Methodology */}
                    <div className="space-y-2">
                      <Label htmlFor="calculationMethodology">Calculation Methodology (Optional)</Label>
                      <Textarea
                        id="calculationMethodology"
                        placeholder="How is this metric calculated?"
                        value={formData.calculationMethodology}
                        onChange={(e) => setFormData({ ...formData, calculationMethodology: e.target.value })}
                        data-testid="textarea-line-item-calculation-methodology"
                        rows={3}
                      />
                    </div>

                    {/* Formula Builder Section */}
                    <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label className="text-sm font-medium flex items-center gap-2">
                            <span className={cn(
                              "w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold",
                              formData.isFormula ? "bg-orange-500 text-white" : "bg-muted text-muted-foreground"
                            )}>
                              {formData.isFormula ? "✓" : ""}
                            </span>
                            Enable Formula Builder
                          </Label>
                          <p className="text-xs text-muted-foreground">
                            Build a custom formula with other Measurables
                          </p>
                        </div>
                        <Switch
                          checked={formData.isFormula}
                          onCheckedChange={(checked) => setFormData({ ...formData, isFormula: checked, formula: checked ? formData.formula : [] })}
                          data-testid="switch-line-item-is-formula"
                        />
                      </div>

                      {formData.isFormula && (
                        <div className="space-y-4">
                          {/* Formula Builder Buttons */}
                          <div className="flex flex-wrap gap-2">
                            <Popover>
                              <PopoverTrigger asChild>
                                <Button variant="outline" size="sm" data-testid="button-add-measurable">
                                  Measurable
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-80 p-0" align="start">
                                <Command>
                                  <CommandInput placeholder="Search measurables..." />
                                  <CommandList>
                                    <CommandEmpty>No measurables found.</CommandEmpty>
                                    <CommandGroup>
                                      {lineItems
                                        .filter(item => item.id !== editingItem?.id && item.periodInterval === formData.periodInterval)
                                        .map(item => (
                                          <CommandItem
                                            key={item.id}
                                            onSelect={() => {
                                              setFormData({
                                                ...formData,
                                                formula: [...formData.formula, { type: 'metric', id: item.id, title: item.title }]
                                              });
                                            }}
                                          >
                                            {item.title}
                                          </CommandItem>
                                        ))}
                                    </CommandGroup>
                                  </CommandList>
                                </Command>
                              </PopoverContent>
                            </Popover>
                            <Popover>
                              <PopoverTrigger asChild>
                                <Button variant="outline" size="sm" data-testid="button-add-number">
                                  Number
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-40" align="start">
                                <Input
                                  type="number"
                                  placeholder="Enter number"
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      const value = parseFloat((e.target as HTMLInputElement).value);
                                      if (!isNaN(value)) {
                                        setFormData({
                                          ...formData,
                                          formula: [...formData.formula, { type: 'number', value }]
                                        });
                                        (e.target as HTMLInputElement).value = '';
                                      }
                                    }
                                  }}
                                  data-testid="input-formula-number"
                                />
                              </PopoverContent>
                            </Popover>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setFormData({ ...formData, formula: [...formData.formula, { type: 'operator', value: '+' }] })}
                              data-testid="button-add-plus"
                            >
                              +
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setFormData({ ...formData, formula: [...formData.formula, { type: 'operator', value: '-' }] })}
                              data-testid="button-add-minus"
                            >
                              −
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setFormData({ ...formData, formula: [...formData.formula, { type: 'operator', value: '*' }] })}
                              data-testid="button-add-multiply"
                            >
                              ×
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setFormData({ ...formData, formula: [...formData.formula, { type: 'operator', value: '/' }] })}
                              data-testid="button-add-divide"
                            >
                              ÷
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setFormData({ ...formData, formula: [...formData.formula, { type: 'parenthesis', value: '(' }] })}
                              data-testid="button-add-open-paren"
                            >
                              (
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setFormData({ ...formData, formula: [...formData.formula, { type: 'parenthesis', value: ')' }] })}
                              data-testid="button-add-close-paren"
                            >
                              )
                            </Button>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setFormData({ ...formData, formula: formData.formula.slice(0, -1) })}
                              disabled={formData.formula.length === 0}
                              data-testid="button-formula-backspace"
                            >
                              <Delete className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setFormData({ ...formData, formula: [] })}
                              disabled={formData.formula.length === 0}
                              data-testid="button-formula-clear"
                            >
                              C
                            </Button>
                          </div>

                          {/* Formula Display */}
                          <div className="min-h-[80px] p-3 border rounded-md bg-background">
                            {formData.formula.length === 0 ? (
                              <p className="text-muted-foreground text-sm">
                                Build a formula by adding a Measurable, number, or operator...
                              </p>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {formData.formula.map((token, index) => (
                                  <span
                                    key={index}
                                    className={cn(
                                      "px-2 py-1 rounded text-sm",
                                      token.type === 'metric' && "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
                                      token.type === 'number' && "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
                                      token.type === 'operator' && "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200 font-mono",
                                      token.type === 'parenthesis' && "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200 font-mono"
                                    )}
                                  >
                                    {token.type === 'metric' ? token.title : 
                                     token.type === 'number' ? token.value : 
                                     token.type === 'operator' ? (token.value === '*' ? '×' : token.value === '/' ? '÷' : token.value === '-' ? '−' : token.value) :
                                     token.value}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          {formData.formula.length === 0 && formData.isFormula && (
                            <p className="text-sm text-destructive flex items-center gap-2">
                              <AlertTriangle className="h-4 w-4" />
                              Build a formula by adding a Measurable, number, or operator. Edit inline as needed...
                            </p>
                          )}

                          {/* Allow Manual Override */}
                          <div className="flex items-center justify-between pt-2 border-t">
                            <div className="space-y-0.5">
                              <Label className="text-sm font-medium">Allow manual override</Label>
                              <p className="text-xs text-muted-foreground">
                                Allow manually entered scores to override any calculated scores.
                              </p>
                            </div>
                            <Switch
                              checked={formData.allowManualOverride}
                              onCheckedChange={(checked) => setFormData({ ...formData, allowManualOverride: checked })}
                              data-testid="switch-line-item-allow-override"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Columns Configuration */}
                    <div className="space-y-4">
                      <Label>Columns</Label>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="space-y-0.5">
                            <Label htmlFor="showTotal" className="text-sm font-medium">
                              Show Total
                            </Label>
                            <p className="text-xs text-muted-foreground">
                              This column shows the sum total of all the data points in this row.
                            </p>
                          </div>
                          <Switch
                            id="showTotal"
                            checked={formData.showTotal}
                            onCheckedChange={(checked) => setFormData({ ...formData, showTotal: checked })}
                            data-testid="switch-line-item-show-total"
                          />
                        </div>
                        <div className="flex items-center justify-between">
                          <div className="space-y-0.5">
                            <Label htmlFor="showAverage" className="text-sm font-medium">
                              Show Average
                            </Label>
                            <p className="text-xs text-muted-foreground">
                              This column shows the average of all the data points in this row.
                            </p>
                          </div>
                          <Switch
                            id="showAverage"
                            checked={formData.showAverage}
                            onCheckedChange={(checked) => setFormData({ ...formData, showAverage: checked })}
                            data-testid="switch-line-item-show-average"
                          />
                        </div>
                        <div className="flex items-center justify-between">
                          <div className="space-y-0.5">
                            <Label htmlFor="showGoal" className="text-sm font-medium">
                              Show Goal
                            </Label>
                            <p className="text-xs text-muted-foreground">
                              This column shows the intended goal of this measurable. You can choose to hide it for measurables you wish to just monitor.
                            </p>
                          </div>
                          <Switch
                            id="showGoal"
                            checked={formData.showGoal}
                            onCheckedChange={(checked) => setFormData({ ...formData, showGoal: checked })}
                            data-testid="switch-line-item-show-goal"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end space-x-2 pt-4 border-t mt-4">
                    <Button
                      variant="outline"
                      onClick={() => {
                        resetForm();
                        setShowCreateDialog(false);
                      }}
                      data-testid="button-cancel-line-item"
                    >
                      Cancel
                    </Button>
                    <Button
                      onClick={handleCreate}
                      disabled={!formData.title.trim()}
                      data-testid="button-save-line-item"
                    >
                      Create Measurable
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
              
              {/* Edit Measurable Dialog */}
              <Dialog open={showEditDialog} onOpenChange={(open) => {
                setShowEditDialog(open);
                if (!open) setEditingItem(null);
              }}>
                <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
                  <DialogHeader>
                    <DialogTitle>Edit Measurable</DialogTitle>
                    <DialogDescription>
                      Update the details of this measurable line item.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-6 overflow-y-auto flex-1 pr-2">
                    {/* Title */}
                    <div className="space-y-2">
                      <Label htmlFor="edit-title">Title</Label>
                      <Input
                        id="edit-title"
                        placeholder="Enter measurable title..."
                        value={editFormData.title}
                        onChange={(e) => setEditFormData({ ...editFormData, title: e.target.value })}
                        data-testid="input-edit-line-item-title"
                      />
                    </div>

                    {/* Description */}
                    <div className="space-y-2">
                      <Label htmlFor="edit-description">Description (Optional)</Label>
                      <Textarea
                        id="edit-description"
                        placeholder="Add a description..."
                        value={editFormData.description}
                        onChange={(e) => setEditFormData({ ...editFormData, description: e.target.value })}
                        data-testid="textarea-edit-line-item-description"
                        rows={3}
                      />
                    </div>

                    {/* Team */}
                    <div className="space-y-2">
                      <Label htmlFor="edit-teamId">Team (Optional)</Label>
                      <Select value={editFormData.teamId || "none"} onValueChange={(value) => setEditFormData({ ...editFormData, teamId: value === "none" ? "" : value })}>
                        <SelectTrigger data-testid="select-edit-line-item-team">
                          <SelectValue placeholder="Select a team..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No team</SelectItem>
                          {teams?.map(team => (
                            <SelectItem key={team.id} value={team.id}>
                              {team.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Owner */}
                    <div className="space-y-2">
                      <Label htmlFor="edit-ownerId">Owner</Label>
                      <Select value={editFormData.ownerId} onValueChange={(value) => setEditFormData({ ...editFormData, ownerId: value })}>
                        <SelectTrigger data-testid="select-edit-line-item-owner">
                          <SelectValue placeholder="Select an owner..." />
                        </SelectTrigger>
                        <SelectContent>
                          {companyUsers.map(user => (
                            <SelectItem key={user.id} value={user.id}>
                              {user.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Unit Type */}
                    <div className="space-y-2">
                      <Label htmlFor="edit-unitType">Unit</Label>
                      <Select value={editFormData.unitType} onValueChange={(value) => setEditFormData({ ...editFormData, unitType: value })}>
                        <SelectTrigger data-testid="select-edit-line-item-unit-type">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {unitTypeOptions.map(option => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Period Interval */}
                    <div className="space-y-2">
                      <Label htmlFor="edit-periodInterval">Period</Label>
                      <Select value={editFormData.periodInterval} onValueChange={(value) => setEditFormData({ ...editFormData, periodInterval: value })}>
                        <SelectTrigger data-testid="select-edit-line-item-period-interval">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {periodIntervalOptions.map(option => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Orientation Rule */}
                    <div className="space-y-2">
                      <Label htmlFor="edit-orientationRule">Orientation Rule</Label>
                      <Select value={editFormData.orientationRule} onValueChange={(value) => setEditFormData({ ...editFormData, orientationRule: value })}>
                        <SelectTrigger data-testid="select-edit-line-item-orientation-rule">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {orientationRuleOptions.map(option => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Goal Value */}
                    <div className="space-y-2">
                      <Label htmlFor="edit-goalValue">Goal Value</Label>
                      <Input
                        id="edit-goalValue"
                        placeholder="Enter goal value..."
                        value={editFormData.goalValue}
                        onChange={(e) => setEditFormData({ ...editFormData, goalValue: e.target.value })}
                        data-testid="input-edit-line-item-goal-value"
                      />
                    </div>

                    {/* Source */}
                    <div className="space-y-2">
                      <Label htmlFor="edit-source">Source (Optional)</Label>
                      <Input
                        id="edit-source"
                        placeholder="Where does this data come from? (e.g., CRM, spreadsheet, manual entry)"
                        value={editFormData.source}
                        onChange={(e) => setEditFormData({ ...editFormData, source: e.target.value })}
                        data-testid="input-edit-line-item-source"
                      />
                    </div>

                    {/* Calculation Methodology */}
                    <div className="space-y-2">
                      <Label htmlFor="edit-calculationMethodology">Calculation Methodology (Optional)</Label>
                      <Textarea
                        id="edit-calculationMethodology"
                        placeholder="How is this metric calculated?"
                        value={editFormData.calculationMethodology}
                        onChange={(e) => setEditFormData({ ...editFormData, calculationMethodology: e.target.value })}
                        data-testid="textarea-edit-line-item-calculation-methodology"
                        rows={3}
                      />
                    </div>

                    {/* Formula Builder Section */}
                    <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label className="text-sm font-medium flex items-center gap-2">
                            <span className={cn(
                              "w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold",
                              editFormData.isFormula ? "bg-orange-500 text-white" : "bg-muted text-muted-foreground"
                            )}>
                              {editFormData.isFormula ? "✓" : ""}
                            </span>
                            Enable Formula Builder
                          </Label>
                          <p className="text-xs text-muted-foreground">
                            Build a custom formula with other Measurables
                          </p>
                        </div>
                        <Switch
                          checked={editFormData.isFormula}
                          onCheckedChange={(checked) => setEditFormData({ ...editFormData, isFormula: checked, formula: checked ? editFormData.formula : [] })}
                          data-testid="switch-edit-line-item-is-formula"
                        />
                      </div>

                      {editFormData.isFormula && (
                        <div className="space-y-4">
                          {/* Formula Builder Buttons */}
                          <div className="flex flex-wrap gap-2">
                            <Popover>
                              <PopoverTrigger asChild>
                                <Button variant="outline" size="sm" data-testid="button-edit-add-measurable">
                                  Measurable
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-80 p-0" align="start">
                                <Command>
                                  <CommandInput placeholder="Search measurables..." />
                                  <CommandList>
                                    <CommandEmpty>No measurables found.</CommandEmpty>
                                    <CommandGroup>
                                      {lineItems
                                        .filter(item => item.id !== editingItem?.id && item.periodInterval === editFormData.periodInterval)
                                        .map(item => (
                                          <CommandItem
                                            key={item.id}
                                            onSelect={() => {
                                              setEditFormData({
                                                ...editFormData,
                                                formula: [...editFormData.formula, { type: 'metric', id: item.id, title: item.title }]
                                              });
                                            }}
                                          >
                                            {item.title}
                                          </CommandItem>
                                        ))}
                                    </CommandGroup>
                                  </CommandList>
                                </Command>
                              </PopoverContent>
                            </Popover>
                            <Popover>
                              <PopoverTrigger asChild>
                                <Button variant="outline" size="sm" data-testid="button-edit-add-number">
                                  Number
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-40" align="start">
                                <Input
                                  type="number"
                                  placeholder="Enter number"
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      const value = parseFloat((e.target as HTMLInputElement).value);
                                      if (!isNaN(value)) {
                                        setEditFormData({
                                          ...editFormData,
                                          formula: [...editFormData.formula, { type: 'number', value }]
                                        });
                                        (e.target as HTMLInputElement).value = '';
                                      }
                                    }
                                  }}
                                  data-testid="input-edit-formula-number"
                                />
                              </PopoverContent>
                            </Popover>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setEditFormData({ ...editFormData, formula: [...editFormData.formula, { type: 'operator', value: '+' }] })}
                              data-testid="button-edit-add-plus"
                            >
                              +
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setEditFormData({ ...editFormData, formula: [...editFormData.formula, { type: 'operator', value: '-' }] })}
                              data-testid="button-edit-add-minus"
                            >
                              −
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setEditFormData({ ...editFormData, formula: [...editFormData.formula, { type: 'operator', value: '*' }] })}
                              data-testid="button-edit-add-multiply"
                            >
                              ×
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setEditFormData({ ...editFormData, formula: [...editFormData.formula, { type: 'operator', value: '/' }] })}
                              data-testid="button-edit-add-divide"
                            >
                              ÷
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setEditFormData({ ...editFormData, formula: [...editFormData.formula, { type: 'parenthesis', value: '(' }] })}
                              data-testid="button-edit-add-open-paren"
                            >
                              (
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setEditFormData({ ...editFormData, formula: [...editFormData.formula, { type: 'parenthesis', value: ')' }] })}
                              data-testid="button-edit-add-close-paren"
                            >
                              )
                            </Button>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setEditFormData({ ...editFormData, formula: editFormData.formula.slice(0, -1) })}
                              disabled={editFormData.formula.length === 0}
                              data-testid="button-edit-formula-backspace"
                            >
                              <Delete className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setEditFormData({ ...editFormData, formula: [] })}
                              disabled={editFormData.formula.length === 0}
                              data-testid="button-edit-formula-clear"
                            >
                              C
                            </Button>
                          </div>

                          {/* Formula Display */}
                          <div className="min-h-[80px] p-3 border rounded-md bg-background">
                            {editFormData.formula.length === 0 ? (
                              <p className="text-muted-foreground text-sm">
                                Build a formula by adding a Measurable, number, or operator...
                              </p>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {editFormData.formula.map((token, index) => (
                                  <span
                                    key={index}
                                    className={cn(
                                      "px-2 py-1 rounded text-sm",
                                      token.type === 'metric' && "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
                                      token.type === 'number' && "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
                                      token.type === 'operator' && "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200 font-mono",
                                      token.type === 'parenthesis' && "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200 font-mono"
                                    )}
                                  >
                                    {token.type === 'metric' ? token.title : 
                                     token.type === 'number' ? token.value : 
                                     token.type === 'operator' ? (token.value === '*' ? '×' : token.value === '/' ? '÷' : token.value === '-' ? '−' : token.value) :
                                     token.value}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          {editFormData.formula.length === 0 && editFormData.isFormula && (
                            <p className="text-sm text-destructive flex items-center gap-2">
                              <AlertTriangle className="h-4 w-4" />
                              Build a formula by adding a Measurable, number, or operator. Edit inline as needed...
                            </p>
                          )}

                          {/* Allow Manual Override */}
                          <div className="flex items-center justify-between pt-2 border-t">
                            <div className="space-y-0.5">
                              <Label className="text-sm font-medium">Allow manual override</Label>
                              <p className="text-xs text-muted-foreground">
                                Allow manually entered scores to override any calculated scores.
                              </p>
                            </div>
                            <Switch
                              checked={editFormData.allowManualOverride}
                              onCheckedChange={(checked) => setEditFormData({ ...editFormData, allowManualOverride: checked })}
                              data-testid="switch-edit-line-item-allow-override"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Columns Configuration */}
                    <div className="space-y-4">
                      <Label>Columns</Label>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="space-y-0.5">
                            <Label htmlFor="edit-showTotal" className="text-sm font-medium">
                              Show Total
                            </Label>
                            <p className="text-xs text-muted-foreground">
                              This column shows the sum total of all the data points in this row.
                            </p>
                          </div>
                          <Switch
                            id="edit-showTotal"
                            checked={editFormData.showTotal}
                            onCheckedChange={(checked) => setEditFormData({ ...editFormData, showTotal: checked })}
                            data-testid="switch-edit-line-item-show-total"
                          />
                        </div>
                        <div className="flex items-center justify-between">
                          <div className="space-y-0.5">
                            <Label htmlFor="edit-showAverage" className="text-sm font-medium">
                              Show Average
                            </Label>
                            <p className="text-xs text-muted-foreground">
                              This column shows the average of all the data points in this row.
                            </p>
                          </div>
                          <Switch
                            id="edit-showAverage"
                            checked={editFormData.showAverage}
                            onCheckedChange={(checked) => setEditFormData({ ...editFormData, showAverage: checked })}
                            data-testid="switch-edit-line-item-show-average"
                          />
                        </div>
                        <div className="flex items-center justify-between">
                          <div className="space-y-0.5">
                            <Label htmlFor="edit-showGoal" className="text-sm font-medium">
                              Show Goal
                            </Label>
                            <p className="text-xs text-muted-foreground">
                              This column shows the intended goal of this measurable.
                            </p>
                          </div>
                          <Switch
                            id="edit-showGoal"
                            checked={editFormData.showGoal}
                            onCheckedChange={(checked) => setEditFormData({ ...editFormData, showGoal: checked })}
                            data-testid="switch-edit-line-item-show-goal"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end space-x-2 pt-4 border-t mt-4">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setShowEditDialog(false);
                        setEditingItem(null);
                      }}
                      data-testid="button-cancel-edit-line-item"
                    >
                      Cancel
                    </Button>
                    <Button
                      onClick={handleSaveEdit}
                      disabled={!editFormData.title.trim() || updateLineItemMutation.isPending}
                      data-testid="button-save-edit-line-item"
                    >
                      {updateLineItemMutation.isPending ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
              
              {/* Company Admin only Erase All button */}
              {user?.role === 'company_admin' && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button 
                      variant="destructive" 
                      data-testid="button-erase-all-scorecards"
                    >
                      <AlertTriangle className="h-4 w-4 mr-2" />
                      Erase All
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This will permanently delete <strong>all scorecards and measurables</strong> for your company, including:
                        <ul className="list-disc list-inside mt-2 space-y-1">
                          <li>All scorecard line items (measurables)</li>
                          <li>All scorecards</li>
                          <li>All scorecard assignments</li>
                          <li>All scorecard entries (data)</li>
                        </ul>
                        <p className="mt-3 text-destructive font-semibold">
                          This action cannot be undone.
                        </p>
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel data-testid="button-cancel-erase">Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => eraseAllMutation.mutate()}
                        disabled={eraseAllMutation.isPending}
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        data-testid="button-confirm-erase"
                      >
                        {eraseAllMutation.isPending ? "Erasing..." : "Erase All Data"}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>
            </div>

            {/* Line Items List */}
            <div className="space-y-4">
              {isLoading ? (
                <div className="text-center py-12">
                  <Target className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4 animate-pulse" />
                  <p className="text-muted-foreground">Loading measurables...</p>
                </div>
              ) : filteredLineItems.length > 0 ? (
                filteredLineItems.map((item) => (
                  <Card 
                    key={item.id} 
                    ref={item.id === highlightedItemId ? highlightedRef : undefined}
                    className={cn(
                      "hover:shadow-md transition-all duration-300",
                      item.id === highlightedItemId && "ring-2 ring-primary ring-offset-2 bg-primary/5"
                    )}
                    data-testid={`card-line-item-${item.id}`}
                  >
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <div>
                        <CardTitle className="text-lg font-semibold">{item.title}</CardTitle>
                        {item.description && (
                          <p className="text-sm text-muted-foreground mt-1">{item.description}</p>
                        )}
                        <div className="flex items-center gap-2 mt-2">
                          <Badge className={getUnitTypeColor(item.unitType || 'number')} variant="secondary">
                            {item.unitType || 'number'}
                          </Badge>
                          <Badge variant="outline" className="text-xs">
                            Goal: {item.goalValue || '0'}
                          </Badge>
                          {item.orientationRule && (
                            <Badge variant="outline" className="text-xs">
                              {item.orientationRule.replace(/_/g, ' ')}
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center space-x-2">
                        <FollowButton
                          entityType="metric"
                          entityId={item.id}
                          entityTitle={item.title}
                          size="sm"
                          showText={false}
                          showFollowers={true}
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleEditItem(item)}
                          data-testid={`button-edit-line-item-${item.id}`}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => deleteLineItemMutation.mutate(item.id)}
                          disabled={deleteLineItemMutation.isPending}
                          data-testid={`button-delete-line-item-${item.id}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        {/* Team Section */}
                        <div className="flex items-center gap-3">
                          <Label className="text-sm font-medium text-muted-foreground min-w-[60px]">Team:</Label>
                          <Select
                            value={item.teamId || "none"}
                            onValueChange={(newTeamId) => updateTeamMutation.mutate({ id: item.id, teamId: newTeamId === "none" ? null : newTeamId })}
                            disabled={updateTeamMutation.isPending}
                          >
                            <SelectTrigger className="w-[250px]" data-testid={`select-team-${item.id}`}>
                              <SelectValue>
                                {item.teamId ? teams?.find(t => t.id === item.teamId)?.name || 'Unknown' : 'No team'}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">No team</SelectItem>
                              {teams?.map(team => (
                                <SelectItem key={team.id} value={team.id}>
                                  {team.name} {team.id === item.teamId && '(Current)'}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {/* Owner Section */}
                        <div className="flex items-center gap-3">
                          <Label className="text-sm font-medium text-muted-foreground min-w-[60px]">Owner:</Label>
                          <Select
                            value={item.ownerId}
                            onValueChange={(newOwnerId) => updateOwnerMutation.mutate({ id: item.id, ownerId: newOwnerId })}
                            disabled={updateOwnerMutation.isPending}
                          >
                            <SelectTrigger className="w-[250px]" data-testid={`select-owner-${item.id}`}>
                              <SelectValue>
                                {item.owner?.name || 'Unknown'}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              {companyUsers.map(user => (
                                <SelectItem key={user.id} value={user.id}>
                                  {user.name} {user.id === item.ownerId && '(Current)'}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {/* Goal Section */}
                        <div className="flex items-center gap-3">
                          <Label className="text-sm font-medium text-muted-foreground min-w-[60px]">Goal:</Label>
                          <Input
                            type="text"
                            value={editingGoals[item.id] ?? item.goalValue ?? ''}
                            onChange={(e) => {
                              setEditingGoals(prev => ({ ...prev, [item.id]: e.target.value }));
                            }}
                            onBlur={(e) => {
                              const newGoal = e.target.value;
                              if (newGoal !== item.goalValue) {
                                updateGoalMutation.mutate({ id: item.id, goalValue: newGoal });
                              }
                              setEditingGoals(prev => {
                                const updated = { ...prev };
                                delete updated[item.id];
                                return updated;
                              });
                            }}
                            disabled={updateGoalMutation.isPending}
                            placeholder="Enter goal value..."
                            className="w-[250px]"
                            data-testid={`input-goal-${item.id}`}
                          />
                        </div>

                        {/* Source and Calculation Methodology */}
                        {(item.source || item.calculationMethodology) && (
                          <div className="border-t pt-3 mt-3 space-y-2">
                            {item.source && (
                              <div className="flex items-start gap-3">
                                <Label className="text-sm font-medium text-muted-foreground min-w-[60px]">Source:</Label>
                                <span className="text-sm text-foreground">{item.source}</span>
                              </div>
                            )}
                            {item.calculationMethodology && (
                              <div className="flex items-start gap-3">
                                <Label className="text-sm font-medium text-muted-foreground min-w-[60px]">Method:</Label>
                                <span className="text-sm text-foreground whitespace-pre-wrap">{item.calculationMethodology}</span>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Column Toggles */}
                        <div className="flex items-center gap-4 text-sm text-muted-foreground">
                          <div className="flex items-center gap-1">
                            Show Total: <Switch checked={item.showTotal || false} disabled className="h-4 w-8" />
                          </div>
                          <div className="flex items-center gap-1">
                            Show Average: <Switch checked={item.showAverage || false} disabled className="h-4 w-8" />
                          </div>
                          <div className="flex items-center gap-1">
                            Show Goal: <Switch checked={item.showGoal || false} disabled className="h-4 w-8" />
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              ) : (
                <div className="text-center py-12">
                  <Target className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-muted-foreground">No line items yet</h3>
                  <p className="text-sm text-muted-foreground">
                    Create your first measurable to use in scorecards.
                  </p>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation, useParams } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ArrowLeft, Plus, Trash2, Target, TrendingUp, Calendar, Hash, Percent, DollarSign, Clock, CheckCircle, ListPlus, Library, Lock, Users, Pencil } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Scorecard, ScorecardLineItem, ScorecardLineItemAssignment, ScorecardEntry } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { useTeam } from "@/contexts/team-context";
import { format, subDays, startOfDay, endOfDay } from "date-fns";

export default function ScorecardEditPage() {
  const { id: scorecardId } = useParams();
  const [location, setLocation] = useLocation();
  const { user } = useAuth();
  const { teams, selectedTeamId, handleTeamChange } = useTeam();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [selectedLineItems, setSelectedLineItems] = useState<string[]>([]);
  const [showAddLineItems, setShowAddLineItems] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("existing");
  
  // Daily data state
  const [dailyData, setDailyData] = useState<{[key: string]: string}>({});
  
  // Edit metric dialog state
  const [editingMetric, setEditingMetric] = useState<ScorecardLineItem | null>(null);
  const [editFormData, setEditFormData] = useState({
    title: "",
    description: "",
    unitType: "number",
    goalValue: "",
    orientationRule: "greater_than_or_equal",
    privateToTeam: false,
  });
  
  // New line item form state
  const [newLineItem, setNewLineItem] = useState({
    name: "",
    description: "",
    unit: "Number",
    goal: "",
    orientation: "above",
    showInReports: true,
    isActive: true,
    privateToTeam: false,
  });
  
  // Helper to get UTC date key (yyyy-MM-dd) from a UTC Date
  const getUTCDateKey = (date: Date): string => {
    return date.toISOString().slice(0, 10);
  };
  
  // Helper to convert UTC date to a local-friendly date for display formatting
  const toLocalDisplayDate = (utcDate: Date): Date => {
    return new Date(utcDate.getTime() + utcDate.getTimezoneOffset() * 60000);
  };

  // Generate last 10 days using UTC for consistency with database
  const last10Days = Array.from({ length: 10 }, (_, i) => {
    const now = new Date();
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    const displayDate = toLocalDisplayDate(date);
    return {
      date,
      dateKey: getUTCDateKey(date),
      displayDate: format(displayDate, 'MMM d')
    };
  }).reverse();

  // Fetch scorecard details
  const { data: scorecard, isLoading: scorecardLoading } = useQuery<Scorecard>({
    queryKey: [`/api/scorecards/${scorecardId}`],
    enabled: !!scorecardId,
  });

  // Fetch all accessible line items from the company (respects privateToTeam flag)
  const { data: availableLineItems, isLoading: lineItemsLoading } = useQuery<(ScorecardLineItem & { teamName?: string })[]>({
    queryKey: ['/api/company/accessible-scorecard-line-items'],
    enabled: !!user?.id,
  });

  // Fetch current assignments
  const { data: assignments, isLoading: assignmentsLoading } = useQuery<(ScorecardLineItemAssignment & { lineItem: ScorecardLineItem })[]>({
    queryKey: [`/api/scorecards/${scorecardId}/assignments`],
    enabled: !!scorecardId,
  });
  
  // Fetch scorecard entries for the last 10 days
  const { data: entries = [] } = useQuery<ScorecardEntry[]>({
    queryKey: [`/api/scorecards/${scorecardId}/entries`, last10Days[0]?.dateKey, last10Days[last10Days.length - 1]?.dateKey],
    queryFn: () => {
      if (!scorecardId || !last10Days.length) return [];
      const startDate = last10Days[0].dateKey;
      const endDate = last10Days[last10Days.length - 1].dateKey;
      return fetch(`/api/scorecards/${scorecardId}/entries?startDate=${startDate}&endDate=${endDate}`)
        .then(res => res.json());
    },
    enabled: !!scorecardId && last10Days.length > 0,
  });

  // Create new line item and add to scorecard
  const createAndAddLineItemMutation = useMutation({
    mutationFn: async (lineItemData: typeof newLineItem) => {
      // First create the line item
      const lineItem = await apiRequest("POST", "/api/scorecard-line-items", lineItemData);
      // Then add it to the scorecard
      return apiRequest("POST", `/api/scorecards/${scorecardId}/assignments`, { 
        lineItemIds: [lineItem.id] 
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/company/accessible-scorecard-line-items'] });
      queryClient.invalidateQueries({ queryKey: [`/api/scorecards/${scorecardId}/assignments`] });
      setNewLineItem({
        name: "",
        description: "",
        unit: "Number",
        goal: "",
        orientation: "above",
        showInReports: true,
        isActive: true,
        privateToTeam: false,
      });
      setShowAddLineItems(false);
      toast({ title: "Measurable created and added successfully" });
    },
    onError: () => {
      toast({ title: "Failed to create measurable", variant: "destructive" });
    },
  });

  // Add existing line items to scorecard
  const addLineItemsMutation = useMutation({
    mutationFn: (lineItemIds: string[]) => 
      apiRequest("POST", `/api/scorecards/${scorecardId}/assignments`, { lineItemIds }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/scorecards/${scorecardId}/assignments`] });
      setSelectedLineItems([]);
      setShowAddLineItems(false);
      toast({ title: "Measurables added successfully" });
    },
    onError: () => {
      toast({ title: "Failed to add measurables", variant: "destructive" });
    },
  });

  // Remove line item from scorecard
  const removeLineItemMutation = useMutation({
    mutationFn: (assignmentId: string) => 
      apiRequest("DELETE", `/api/scorecard-assignments/${assignmentId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/scorecards/${scorecardId}/assignments`] });
      toast({ title: "Measurable removed" });
    },
    onError: () => {
      toast({ title: "Failed to remove measurable", variant: "destructive" });
    },
  });
  
  // Save daily entry mutation
  const saveEntryMutation = useMutation({
    mutationFn: (data: { lineItemId: string; dateKey: string; value: string }) => {
      // Find existing entry or create new one
      const existingEntry = entries.find(e => 
        e.lineItemId === data.lineItemId && 
        e.periodStart.slice(0, 10) === data.dateKey
      );
      
      const periodStart = startOfDay(new Date(data.dateKey));
      const periodEnd = endOfDay(new Date(data.dateKey));
      
      if (existingEntry) {
        return apiRequest("PATCH", `/api/scorecard-entries/${existingEntry.id}`, {
          value: data.value
        });
      } else {
        return apiRequest("POST", "/api/scorecard-entries", {
          scorecardId,
          lineItemId: data.lineItemId,
          periodStart,
          periodEnd,
          value: data.value
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/scorecards/${scorecardId}/entries`] });
    },
    onError: () => {
      toast({ title: "Failed to save entry", variant: "destructive" });
    },
  });
  
  // Update metric mutation
  const updateMetricMutation = useMutation({
    mutationFn: (data: { id: string; updates: Partial<ScorecardLineItem> }) => 
      apiRequest("PATCH", `/api/scorecard-line-items/${data.id}`, data.updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/scorecards/${scorecardId}/assignments`] });
      queryClient.invalidateQueries({ queryKey: ['/api/company/accessible-scorecard-line-items'] });
      setEditingMetric(null);
      toast({ title: "Metric updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update metric", variant: "destructive" });
    },
  });
  
  // Open edit dialog with metric data
  const handleEditMetric = (lineItem: ScorecardLineItem) => {
    setEditFormData({
      title: lineItem.title || "",
      description: lineItem.description || "",
      unitType: lineItem.unitType || "number",
      goalValue: lineItem.goalValue || "",
      orientationRule: lineItem.orientationRule || "greater_than_or_equal",
      privateToTeam: lineItem.privateToTeam || false,
    });
    setEditingMetric(lineItem);
  };
  
  // Save metric edits
  const handleSaveMetric = () => {
    if (!editingMetric) return;
    updateMetricMutation.mutate({
      id: editingMetric.id,
      updates: {
        title: editFormData.title,
        description: editFormData.description || null,
        unitType: editFormData.unitType as any,
        goalValue: editFormData.goalValue || null,
        orientationRule: editFormData.orientationRule as any,
        privateToTeam: editFormData.privateToTeam,
      }
    });
  };

  const getUnitIcon = (unit: string) => {
    const normalizedUnit = unit?.toLowerCase();
    switch (normalizedUnit) {
      case "number": return <Hash className="h-4 w-4" />;
      case "currency": return <DollarSign className="h-4 w-4" />;
      case "percentage": return <Percent className="h-4 w-4" />;
      case "time": return <Clock className="h-4 w-4" />;
      case "yes_no": 
      case "yes/no": return <CheckCircle className="h-4 w-4" />;
      case "total": return <TrendingUp className="h-4 w-4" />;
      default: return <Target className="h-4 w-4" />;
    }
  };
  
  const getUnitDisplayName = (unit: string) => {
    const normalizedUnit = unit?.toLowerCase();
    switch (normalizedUnit) {
      case "number": return "Number";
      case "currency": return "Currency";
      case "percentage": return "Percentage";
      case "time": return "Time";
      case "yes_no": 
      case "yes/no": return "Yes/No";
      case "total": return "Total";
      default: return unit;
    }
  };

  // Filter line items by: search query, not already assigned, and matching period
  const filteredLineItems = availableLineItems?.filter(item => {
    const titleMatch = !searchQuery || (item.title && item.title.toLowerCase().includes(searchQuery.toLowerCase()));
    const notAssigned = !assignments?.some(a => a.lineItemId === item.id);
    const periodMatch = item.periodInterval === scorecard?.period;
    return titleMatch && notAssigned && periodMatch;
  });
  
  // Group filtered line items by team for better organization
  const groupedLineItems = filteredLineItems?.reduce((groups, item) => {
    const teamName = (item as any).teamName || 'No Team';
    if (!groups[teamName]) {
      groups[teamName] = [];
    }
    groups[teamName].push(item);
    return groups;
  }, {} as Record<string, typeof filteredLineItems>);

  const toggleLineItemSelection = (itemId: string) => {
    setSelectedLineItems(prev => 
      prev.includes(itemId) 
        ? prev.filter(id => id !== itemId)
        : [...prev, itemId]
    );
  };

  const handleAddSelectedItems = () => {
    if (selectedLineItems.length > 0) {
      addLineItemsMutation.mutate(selectedLineItems);
    }
  };

  const handleCreateNewLineItem = () => {
    if (!newLineItem.name.trim()) {
      toast({ title: "Name is required", variant: "destructive" });
      return;
    }
    // Include the periodInterval from the scorecard and team info
    const lineItemData = {
      title: newLineItem.name,
      description: newLineItem.description,
      unitType: newLineItem.unit,
      goalValue: newLineItem.goal,
      orientationRule: newLineItem.orientation === "above" ? "greater_than_or_equal" : "less_than_or_equal",
      periodInterval: scorecard?.period, // Match the scorecard frequency
      teamId: scorecard?.teamId, // Associate with the scorecard's team
      privateToTeam: newLineItem.privateToTeam,
    };
    createAndAddLineItemMutation.mutate(lineItemData as any);
  };

  if (scorecardLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-muted-foreground">Loading scorecard...</div>
      </div>
    );
  }

  if (!scorecard) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold mb-2">Scorecard not found</h2>
          <Button onClick={() => setLocation("/scorecards")}>
            Back to Scorecards
          </Button>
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
        
        <main className="flex-1 overflow-y-auto">
          <div className="space-y-6 p-4 md:p-6 max-w-5xl mx-auto">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => setLocation("/scorecards")}
                >
                  <ArrowLeft className="h-4 w-4 mr-1" />
                  Back
                </Button>
                <div>
                  <h1 className="text-2xl font-bold">Edit Scorecard: {scorecard.name}</h1>
                  <p className="text-muted-foreground">Manage measurables for this scorecard</p>
                </div>
              </div>
              <Badge className="text-sm">
                {scorecard.period}
              </Badge>
            </div>

            {/* Current Line Items */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Current Measurables</CardTitle>
                <Button 
                  onClick={() => setShowAddLineItems(!showAddLineItems)}
                  data-testid="button-add-measurables"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add Measurables
                </Button>
              </CardHeader>
              <CardContent>
                {assignments && assignments.length > 0 ? (
                  <div className="space-y-2">
                    {assignments.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)).map((assignment, index) => (
                      <div 
                        key={assignment.id} 
                        className="flex items-center justify-between p-3 rounded-lg border bg-card hover:bg-muted/50 transition-colors"
                      >
                        <div className="flex items-center space-x-3">
                          <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/10 text-primary font-semibold text-sm">
                            {index + 1}
                          </div>
                          <div>
                            <div className="flex items-center space-x-2">
                              {getUnitIcon(assignment.lineItem.unitType || 'number')}
                              <span className="font-medium">{assignment.lineItem.title}</span>
                            </div>
                            {assignment.lineItem.description && (
                              <p className="text-sm text-muted-foreground mt-1">
                                {assignment.lineItem.description}
                              </p>
                            )}
                            <div className="flex items-center space-x-4 mt-2 text-sm">
                              <Badge variant="outline">
                                {getUnitDisplayName(assignment.lineItem.unitType || 'number')}
                              </Badge>
                              {assignment.lineItem.goalValue && (
                                <span className="text-muted-foreground">
                                  Goal: {assignment.lineItem.goalValue}
                                </span>
                              )}
                              <span className="text-muted-foreground">
                                {assignment.lineItem.orientationRule === "greater_than_or_equal" ? "↑ Higher is better" : "↓ Lower is better"}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEditMetric(assignment.lineItem)}
                            data-testid={`button-edit-metric-${assignment.lineItem.id}`}
                          >
                            <Pencil className="h-4 w-4 text-muted-foreground" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => removeLineItemMutation.mutate(assignment.id)}
                            disabled={removeLineItemMutation.isPending}
                            data-testid={`button-remove-metric-${assignment.lineItem.id}`}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <Target className="h-12 w-12 text-muted-foreground/50 mx-auto mb-3" />
                    <p className="text-muted-foreground">No measurables added yet</p>
                    <p className="text-sm text-muted-foreground">
                      Click "Add Measurables" to get started
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Daily Data Entry Grid */}
            {assignments && assignments.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Calendar className="h-5 w-5" />
                    Daily Data Entry (Last 10 Days)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left p-3 font-medium min-w-[200px]">
                            Measurable
                          </th>
                          {last10Days.map((day) => (
                            <th key={day.dateKey} className="text-center p-2 font-medium min-w-[80px]">
                              <div className="text-xs text-muted-foreground">
                                {day.displayDate}
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {assignments.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)).map((assignment) => (
                          <tr key={assignment.id} className="border-b hover:bg-muted/50">
                            <td className="p-3">
                              <div className="flex items-center gap-2">
                                {getUnitIcon(assignment.lineItem.unitType || 'number')}
                                <div>
                                  <div className="font-medium text-sm">
                                    {assignment.lineItem.title}
                                  </div>
                                  {assignment.lineItem.goalValue && (
                                    <div className="text-xs text-muted-foreground">
                                      Goal: {assignment.lineItem.goalValue}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                            {last10Days.map((day) => {
                              const entryKey = `${assignment.lineItem.id}-${day.dateKey}`;
                              const existingEntry = entries.find(e => 
                                e.lineItemId === assignment.lineItem.id && 
                                e.periodStart.slice(0, 10) === day.dateKey
                              );
                              const currentValue = entryKey in dailyData ? dailyData[entryKey] : (existingEntry?.value || '');
                              
                              return (
                                <td key={day.dateKey} className="p-1">
                                  <Input
                                    type="text"
                                    value={currentValue}
                                    onChange={(e) => {
                                      const newData = { ...dailyData };
                                      newData[entryKey] = e.target.value;
                                      setDailyData(newData);
                                    }}
                                    onBlur={() => {
                                      const value = dailyData[entryKey];
                                      if (value !== undefined && value !== (existingEntry?.value || '')) {
                                        saveEntryMutation.mutate({
                                          lineItemId: assignment.lineItem.id,
                                          dateKey: day.dateKey,
                                          value: value
                                        });
                                      }
                                    }}
                                    className="h-8 text-center text-sm border-0 bg-transparent hover:bg-muted focus:bg-background focus:border"
                                    placeholder="0"
                                  />
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-4 text-xs text-muted-foreground">
                    Enter daily values and they will save automatically when you move to the next field.
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Add Line Items Panel */}
            {showAddLineItems && (
              <Card>
                <CardHeader>
                  <CardTitle>Add Measurables to Scorecard</CardTitle>
                </CardHeader>
                <CardContent>
                  <Tabs value={activeTab} onValueChange={setActiveTab}>
                    <TabsList className="grid w-full grid-cols-2">
                      <TabsTrigger value="existing">
                        <Library className="h-4 w-4 mr-2" />
                        Select Existing
                      </TabsTrigger>
                      <TabsTrigger value="new">
                        <ListPlus className="h-4 w-4 mr-2" />
                        Create New
                      </TabsTrigger>
                    </TabsList>
                    
                    <TabsContent value="existing" className="space-y-4">
                      <div className="space-y-2">
                        <Input
                          placeholder="Search existing measurables..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                        />
                        <p className="text-xs text-muted-foreground">
                          Showing {scorecard.period} measurables from all accessible teams
                        </p>
                      </div>
                      
                      {groupedLineItems && Object.keys(groupedLineItems).length > 0 ? (
                        <div className="space-y-4 max-h-96 overflow-y-auto">
                          {Object.entries(groupedLineItems).map(([teamName, items]) => (
                            <div key={teamName} className="space-y-2">
                              <div className="flex items-center space-x-2 text-sm font-medium text-muted-foreground">
                                <Users className="h-4 w-4" />
                                <span>{teamName}</span>
                                <Badge variant="secondary" className="text-xs">
                                  {items?.length || 0}
                                </Badge>
                              </div>
                              {items?.map((item) => (
                                <div 
                                  key={item.id}
                                  className={`flex items-center space-x-3 p-3 rounded-lg border cursor-pointer transition-colors ml-4 ${
                                    selectedLineItems.includes(item.id) 
                                      ? "bg-primary/10 border-primary" 
                                      : "hover:bg-muted/50"
                                  }`}
                                  onClick={() => toggleLineItemSelection(item.id)}
                                >
                                  <Checkbox
                                    checked={selectedLineItems.includes(item.id)}
                                    onCheckedChange={() => toggleLineItemSelection(item.id)}
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                  <div className="flex-1">
                                    <div className="flex items-center space-x-2">
                                      {getUnitIcon(item.unitType || 'number')}
                                      <span className="font-medium">{item.title}</span>
                                      {item.privateToTeam && (
                                        <Lock className="h-3 w-3 text-muted-foreground" title="Private to team" />
                                      )}
                                    </div>
                                    {item.description && (
                                      <p className="text-sm text-muted-foreground mt-1">
                                        {item.description}
                                      </p>
                                    )}
                                    <div className="flex items-center space-x-3 mt-1">
                                      <Badge variant="outline" className="text-xs">
                                        {item.unitType}
                                      </Badge>
                                      {item.goalValue && (
                                        <span className="text-xs text-muted-foreground">
                                          Goal: {item.goalValue}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-6">
                          <p className="text-muted-foreground">
                            {searchQuery 
                              ? "No measurables found matching your search" 
                              : `No ${scorecard.period} measurables available. Try creating a new one.`}
                          </p>
                        </div>
                      )}
                      
                      {selectedLineItems.length > 0 && (
                        <div className="flex justify-between items-center pt-4 border-t">
                          <span className="text-sm text-muted-foreground">
                            {selectedLineItems.length} measurable{selectedLineItems.length !== 1 ? "s" : ""} selected
                          </span>
                          <div className="space-x-2">
                            <Button
                              variant="outline"
                              onClick={() => {
                                setSelectedLineItems([]);
                                setShowAddLineItems(false);
                              }}
                            >
                              Cancel
                            </Button>
                            <Button
                              onClick={handleAddSelectedItems}
                              disabled={selectedLineItems.length === 0 || addLineItemsMutation.isPending}
                            >
                              {addLineItemsMutation.isPending ? "Adding..." : "Add Selected"}
                            </Button>
                          </div>
                        </div>
                      )}
                    </TabsContent>
                    
                    <TabsContent value="new" className="space-y-4">
                      <div className="space-y-4">
                        <div>
                          <Label htmlFor="name">Name *</Label>
                          <Input
                            id="name"
                            placeholder="e.g., Customer Satisfaction Score"
                            value={newLineItem.name}
                            onChange={(e) => setNewLineItem({ ...newLineItem, name: e.target.value })}
                          />
                        </div>
                        
                        <div>
                          <Label htmlFor="description">Description</Label>
                          <Textarea
                            id="description"
                            placeholder="Brief description of what this measurable tracks..."
                            value={newLineItem.description}
                            onChange={(e) => setNewLineItem({ ...newLineItem, description: e.target.value })}
                            rows={3}
                          />
                        </div>
                        
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <Label htmlFor="unit">Unit Type</Label>
                            <Select
                              value={newLineItem.unit}
                              onValueChange={(value) => setNewLineItem({ ...newLineItem, unit: value })}
                            >
                              <SelectTrigger id="unit">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Number">Number</SelectItem>
                                <SelectItem value="Currency">Currency ($)</SelectItem>
                                <SelectItem value="Percentage">Percentage (%)</SelectItem>
                                <SelectItem value="Time">Time (hours)</SelectItem>
                                <SelectItem value="Yes/No">Yes/No</SelectItem>
                                <SelectItem value="Total">Total</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          
                          <div>
                            <Label htmlFor="goal">Goal</Label>
                            <Input
                              id="goal"
                              placeholder={newLineItem.unit === "Currency" ? "e.g., 10000" : newLineItem.unit === "Percentage" ? "e.g., 95" : "e.g., 100"}
                              value={newLineItem.goal}
                              onChange={(e) => setNewLineItem({ ...newLineItem, goal: e.target.value })}
                            />
                          </div>
                        </div>
                        
                        <div>
                          <Label htmlFor="orientation">Goal Orientation</Label>
                          <Select
                            value={newLineItem.orientation}
                            onValueChange={(value) => setNewLineItem({ ...newLineItem, orientation: value })}
                          >
                            <SelectTrigger id="orientation">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="above">↑ Higher is better</SelectItem>
                              <SelectItem value="below">↓ Lower is better</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        
                        <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/30">
                          <div className="space-y-0.5">
                            <div className="flex items-center space-x-2">
                              <Lock className="h-4 w-4 text-muted-foreground" />
                              <Label htmlFor="privateToTeam" className="font-medium">Private to Team</Label>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              When enabled, this metric can only be added to the team's scorecard
                            </p>
                          </div>
                          <Switch
                            id="privateToTeam"
                            checked={newLineItem.privateToTeam}
                            onCheckedChange={(checked) => setNewLineItem({ ...newLineItem, privateToTeam: checked })}
                          />
                        </div>
                        
                        <div className="flex justify-end space-x-2 pt-4 border-t">
                          <Button
                            variant="outline"
                            onClick={() => {
                              setNewLineItem({
                                name: "",
                                description: "",
                                unit: "Number",
                                goal: "",
                                orientation: "above",
                                showInReports: true,
                                isActive: true,
                                privateToTeam: false,
                              });
                              setShowAddLineItems(false);
                            }}
                          >
                            Cancel
                          </Button>
                          <Button
                            onClick={handleCreateNewLineItem}
                            disabled={!newLineItem.name.trim() || createAndAddLineItemMutation.isPending}
                          >
                            {createAndAddLineItemMutation.isPending ? "Creating..." : "Create & Add"}
                          </Button>
                        </div>
                      </div>
                    </TabsContent>
                  </Tabs>
                </CardContent>
              </Card>
            )}
          </div>
        </main>
      </div>
      
      {/* Edit Metric Dialog */}
      <Dialog open={!!editingMetric} onOpenChange={(open) => !open && setEditingMetric(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Metric</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label htmlFor="edit-title">Name *</Label>
              <Input
                id="edit-title"
                value={editFormData.title}
                onChange={(e) => setEditFormData({ ...editFormData, title: e.target.value })}
                data-testid="input-edit-metric-title"
              />
            </div>
            
            <div>
              <Label htmlFor="edit-description">Description</Label>
              <Textarea
                id="edit-description"
                value={editFormData.description}
                onChange={(e) => setEditFormData({ ...editFormData, description: e.target.value })}
                rows={3}
                data-testid="input-edit-metric-description"
              />
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="edit-unit">Unit Type</Label>
                <Select
                  value={editFormData.unitType}
                  onValueChange={(value) => setEditFormData({ ...editFormData, unitType: value })}
                >
                  <SelectTrigger id="edit-unit" data-testid="select-edit-metric-unit">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="number">Number</SelectItem>
                    <SelectItem value="currency">Currency ($)</SelectItem>
                    <SelectItem value="percentage">Percentage (%)</SelectItem>
                    <SelectItem value="time">Time (hours)</SelectItem>
                    <SelectItem value="yes_no">Yes/No</SelectItem>
                    <SelectItem value="total">Total</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div>
                <Label htmlFor="edit-goal">Goal</Label>
                <Input
                  id="edit-goal"
                  value={editFormData.goalValue}
                  onChange={(e) => setEditFormData({ ...editFormData, goalValue: e.target.value })}
                  data-testid="input-edit-metric-goal"
                />
              </div>
            </div>
            
            <div>
              <Label htmlFor="edit-orientation">Goal Orientation</Label>
              <Select
                value={editFormData.orientationRule}
                onValueChange={(value) => setEditFormData({ ...editFormData, orientationRule: value })}
              >
                <SelectTrigger id="edit-orientation" data-testid="select-edit-metric-orientation">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="greater_than_or_equal">↑ Higher is better</SelectItem>
                  <SelectItem value="less_than_or_equal">↓ Lower is better</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/30">
              <div className="space-y-0.5">
                <div className="flex items-center space-x-2">
                  <Lock className="h-4 w-4 text-muted-foreground" />
                  <Label htmlFor="edit-privateToTeam" className="font-medium">Private to Team</Label>
                </div>
                <p className="text-xs text-muted-foreground">
                  When enabled, this metric can only be seen by team members
                </p>
              </div>
              <Switch
                id="edit-privateToTeam"
                checked={editFormData.privateToTeam}
                onCheckedChange={(checked) => setEditFormData({ ...editFormData, privateToTeam: checked })}
                data-testid="switch-edit-metric-private"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingMetric(null)} data-testid="button-cancel-edit-metric">
              Cancel
            </Button>
            <Button 
              onClick={handleSaveMetric} 
              disabled={!editFormData.title.trim() || updateMetricMutation.isPending}
              data-testid="button-save-edit-metric"
            >
              {updateMetricMutation.isPending ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
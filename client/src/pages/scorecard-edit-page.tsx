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
import { ArrowLeft, Plus, Trash2, Target, TrendingUp, Calendar, Hash, Percent, DollarSign, Clock, CheckCircle, ListPlus, Library } from "lucide-react";
import { Scorecard, ScorecardLineItem, ScorecardLineItemAssignment } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { useTeam } from "@/contexts/team-context";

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
  
  // New line item form state
  const [newLineItem, setNewLineItem] = useState({
    name: "",
    description: "",
    unit: "Number",
    goal: "",
    orientation: "above",
    showInReports: true,
    isActive: true,
  });

  // Fetch scorecard details
  const { data: scorecard, isLoading: scorecardLoading } = useQuery<Scorecard>({
    queryKey: [`/api/scorecards/${scorecardId}`],
    enabled: !!scorecardId,
  });

  // Fetch user's line items
  const { data: availableLineItems, isLoading: lineItemsLoading } = useQuery<ScorecardLineItem[]>({
    queryKey: [`/api/users/${user?.id}/scorecard-line-items`],
    enabled: !!user?.id,
  });

  // Fetch current assignments
  const { data: assignments, isLoading: assignmentsLoading } = useQuery<(ScorecardLineItemAssignment & { lineItem: ScorecardLineItem })[]>({
    queryKey: [`/api/scorecards/${scorecardId}/assignments`],
    enabled: !!scorecardId,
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
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/scorecard-line-items`] });
      queryClient.invalidateQueries({ queryKey: [`/api/scorecards/${scorecardId}/assignments`] });
      setNewLineItem({
        name: "",
        description: "",
        unit: "Number",
        goal: "",
        orientation: "above",
        showInReports: true,
        isActive: true,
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

  const getUnitIcon = (unit: string) => {
    switch (unit) {
      case "Number": return <Hash className="h-4 w-4" />;
      case "Currency": return <DollarSign className="h-4 w-4" />;
      case "Percentage": return <Percent className="h-4 w-4" />;
      case "Time": return <Clock className="h-4 w-4" />;
      case "Yes/No": return <CheckCircle className="h-4 w-4" />;
      case "Total": return <TrendingUp className="h-4 w-4" />;
      default: return <Target className="h-4 w-4" />;
    }
  };

  const filteredLineItems = availableLineItems?.filter(item => 
    item.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
    !assignments?.some(a => a.lineItemId === item.id)
  );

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
    createAndAddLineItemMutation.mutate(newLineItem);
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
          onNewItem={() => console.log("New item clicked")} 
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
                    {assignments.sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0)).map((assignment, index) => (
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
                              {getUnitIcon(assignment.lineItem.unit)}
                              <span className="font-medium">{assignment.lineItem.name}</span>
                            </div>
                            {assignment.lineItem.description && (
                              <p className="text-sm text-muted-foreground mt-1">
                                {assignment.lineItem.description}
                              </p>
                            )}
                            <div className="flex items-center space-x-4 mt-2 text-sm">
                              <Badge variant="outline">
                                {assignment.lineItem.unit}
                              </Badge>
                              {assignment.lineItem.goal && (
                                <span className="text-muted-foreground">
                                  Goal: {assignment.lineItem.goal}
                                </span>
                              )}
                              <span className="text-muted-foreground">
                                {assignment.lineItem.orientation === "above" ? "↑ Higher is better" : "↓ Lower is better"}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => removeLineItemMutation.mutate(assignment.id)}
                            disabled={removeLineItemMutation.isPending}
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
                      <Input
                        placeholder="Search existing measurables..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                      />
                      
                      {filteredLineItems && filteredLineItems.length > 0 ? (
                        <div className="space-y-2 max-h-96 overflow-y-auto">
                          {filteredLineItems.map((item) => (
                            <div 
                              key={item.id}
                              className={`flex items-center space-x-3 p-3 rounded-lg border cursor-pointer transition-colors ${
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
                                  {getUnitIcon(item.unit)}
                                  <span className="font-medium">{item.name}</span>
                                </div>
                                {item.description && (
                                  <p className="text-sm text-muted-foreground mt-1">
                                    {item.description}
                                  </p>
                                )}
                                <div className="flex items-center space-x-3 mt-1">
                                  <Badge variant="outline" className="text-xs">
                                    {item.unit}
                                  </Badge>
                                  {item.goal && (
                                    <span className="text-xs text-muted-foreground">
                                      Goal: {item.goal}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-6">
                          <p className="text-muted-foreground">
                            {searchQuery 
                              ? "No measurables found matching your search" 
                              : "No existing measurables available. Try creating a new one."}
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
    </div>
  );
}
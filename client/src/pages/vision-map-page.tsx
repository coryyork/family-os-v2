import { useState, useEffect, useCallback, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { Plus, Target, Calendar, ChevronDown, ChevronUp, Check, Loader2, GripVertical, ExternalLink, FileText, X, Flag } from "lucide-react";
import { Link } from "wouter";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { InsertVisionMap, VisionMap, Goal } from "@shared/schema";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DndContext, DragOverlay, useDraggable, useDroppable, DragEndEvent, closestCenter } from "@dnd-kit/core";
import { endOfQuarter, setQuarter, setYear } from "date-fns";

type AnnualGoal = Goal & { childCount?: number };

type ThreeYearPlanData = {
  [period: string]: {
    mrr: string;
    strategies: [string, string, string];
  };
};

export default function VisionMapPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, handleTeamChange } = useTeam();
  const { toast } = useToast();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [newVisionMapName, setNewVisionMapName] = useState("");
  const [newVisionMapTeamId, setNewVisionMapTeamId] = useState<string | undefined>(undefined);
  
  const [isAddRockDialogOpen, setIsAddRockDialogOpen] = useState(false);
  const [addRockQuarter, setAddRockQuarter] = useState<string>("Q1");
  const [addRockYear, setAddRockYear] = useState<number>(new Date().getFullYear());
  const [addRockYearLabel, setAddRockYearLabel] = useState<string>("Y1");
  const [newRockTitle, setNewRockTitle] = useState("");
  const [newRockDescription, setNewRockDescription] = useState("");
  const [selectedParentAnnualGoalId, setSelectedParentAnnualGoalId] = useState<string | null>(null);
  
  const [visionStartYear, setVisionStartYear] = useState<number>(new Date().getFullYear());
  const startYearInitializedRef = useRef(false); // Track if we've loaded from DB
  
  // Annual goals state
  const [newAnnualGoalInputs, setNewAnnualGoalInputs] = useState<Record<string, string>>({
    Y1: "", Y2: "", Y3: ""
  });
  const [isAddingAnnualGoal, setIsAddingAnnualGoal] = useState<string | null>(null);

  // 3-Year Vision state management
  const [threeYearData, setThreeYearData] = useState<ThreeYearPlanData>({
    Today: { mrr: "", strategies: ["", "", ""] },
    Y1: { mrr: "", strategies: ["", "", ""] },
    Y2: { mrr: "", strategies: ["", "", ""] },
    Y3: { mrr: "", strategies: ["", "", ""] },
  });
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  // Use refs to avoid stale closures in the save mutation
  const visionMapDetailsRef = useRef<typeof visionMapDetails>(undefined);
  const activeVisionMapIdRef = useRef<string | undefined>(undefined);

  const { data: visionMaps = [], isLoading: isLoadingVisionMaps } = useQuery<VisionMap[]>({
    queryKey: ["/api/vision-maps"],
  });

  // Get first vision map with details (if any)
  const activeVisionMapId = visionMaps[0]?.id;
  const { data: visionMapDetails } = useQuery<{
    id: string;
    name: string;
    annuals: Array<{
      id: string;
      label: string;
      mrrTarget: number | null;
      notes: string | null;
      year: number | null;
    }>;
  }>({
    queryKey: ["/api/vision-maps", activeVisionMapId],
    enabled: !!activeVisionMapId,
  });

  // Keep refs updated to avoid stale closures
  useEffect(() => {
    visionMapDetailsRef.current = visionMapDetails;
    activeVisionMapIdRef.current = activeVisionMapId;
  }, [visionMapDetails, activeVisionMapId]);

  // Load initial data from vision map
  useEffect(() => {
    if (visionMapDetails?.annuals) {
      const newData: ThreeYearPlanData = {
        Today: { mrr: "", strategies: ["", "", ""] },
        Y1: { mrr: "", strategies: ["", "", ""] },
        Y2: { mrr: "", strategies: ["", "", ""] },
        Y3: { mrr: "", strategies: ["", "", ""] },
      };
      
      visionMapDetails.annuals.forEach((annual) => {
        const periodKey = annual.label === "today" ? "Today" : annual.label.toUpperCase();
        if (newData[periodKey]) {
          newData[periodKey].mrr = annual.mrrTarget ? String(annual.mrrTarget / 100) : "";
          // Parse notes as strategies (stored as JSON array)
          if (annual.notes) {
            try {
              const strategies = JSON.parse(annual.notes);
              if (Array.isArray(strategies) && strategies.length === 3) {
                newData[periodKey].strategies = strategies as [string, string, string];
              }
            } catch {
              // If not JSON, use as first strategy
              newData[periodKey].strategies[0] = annual.notes;
            }
          }
        }
        
        // Load saved start year from Y1 annual (only on first load)
        if (annual.label === "y1" && annual.year && !startYearInitializedRef.current) {
          setVisionStartYear(annual.year);
          startYearInitializedRef.current = true;
        }
      });
      
      setThreeYearData(newData);
    }
  }, [visionMapDetails]);

  // Save 3-year data mutation
  const save3YearMutation = useMutation({
    mutationFn: async (data: ThreeYearPlanData) => {
      // Use refs to get current values and avoid stale closures
      const currentVisionMapId = activeVisionMapIdRef.current;
      const currentVisionMapDetails = visionMapDetailsRef.current;
      
      if (!currentVisionMapId || !currentVisionMapDetails?.annuals) {
        throw new Error("No vision map available");
      }
      
      // Update each annual
      const updates = currentVisionMapDetails.annuals.map(async (annual) => {
        const periodKey = annual.label === "today" ? "Today" : annual.label.toUpperCase();
        const periodData = data[periodKey];
        if (!periodData) return;
        
        const mrrTarget = periodData.mrr ? Math.round(parseFloat(periodData.mrr) * 100) : null;
        const notes = JSON.stringify(periodData.strategies);
        
        return apiRequest("PATCH", `/api/vision-maps/annuals/${annual.id}`, {
          mrrTarget,
          notes,
        });
      });
      
      await Promise.all(updates);
    },
    onSuccess: () => {
      setLastSaved(new Date());
      queryClient.invalidateQueries({ queryKey: ["/api/vision-maps", activeVisionMapIdRef.current] });
    },
    onError: (error: any) => {
      toast({
        title: "Save failed",
        description: error?.message || "Failed to save changes",
        variant: "destructive",
      });
    },
    onSettled: () => {
      setIsSaving(false);
    },
  });

  // Debounced save
  const debouncedSave = useCallback((data: ThreeYearPlanData) => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }
    
    saveTimeoutRef.current = setTimeout(() => {
      // Use ref to check current value, not stale closure
      if (activeVisionMapIdRef.current) {
        setIsSaving(true);
        save3YearMutation.mutate(data);
      }
    }, 1500); // Save after 1.5 seconds of no typing
  }, [save3YearMutation]);

  // Save start year mutation - updates the year field on annuals
  const saveStartYearMutation = useMutation({
    mutationFn: async (startYear: number) => {
      // Use refs to get current values and avoid stale closures
      const currentVisionMapId = activeVisionMapIdRef.current;
      const currentVisionMapDetails = visionMapDetailsRef.current;
      
      if (!currentVisionMapId || !currentVisionMapDetails?.annuals) {
        throw new Error("No vision map available");
      }
      
      // Update each annual's year field based on the start year
      const updates = currentVisionMapDetails.annuals.map(async (annual, index) => {
        let year: number | null = null;
        if (annual.label === "y1") year = startYear;
        else if (annual.label === "y2") year = startYear + 1;
        else if (annual.label === "y3") year = startYear + 2;
        // 'today' stays null
        
        return apiRequest("PATCH", `/api/vision-maps/annuals/${annual.id}`, { year });
      });
      
      await Promise.all(updates);
    },
    onSuccess: () => {
      setLastSaved(new Date());
      queryClient.invalidateQueries({ queryKey: ["/api/vision-maps", activeVisionMapIdRef.current] });
      toast({
        title: "Saved",
        description: "Vision map start year updated successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Save failed",
        description: error?.message || "Failed to save start year",
        variant: "destructive",
      });
    },
  });

  // Map annual labels to their IDs
  const annualIdMap = visionMapDetails?.annuals?.reduce((acc, annual) => {
    const key = annual.label === "today" ? "Today" : annual.label.toUpperCase();
    acc[key] = annual.id;
    return acc;
  }, {} as Record<string, string>) || {};

  // Fetch annual goals for each year period (Y1, Y2, Y3)
  const { data: y1AnnualGoals = [], isLoading: isLoadingY1Goals, isError: isErrorY1 } = useQuery<AnnualGoal[]>({
    queryKey: [`/api/vision-maps/annuals/${annualIdMap.Y1}/goals`],
    enabled: !!annualIdMap.Y1,
  });

  const { data: y2AnnualGoals = [], isLoading: isLoadingY2Goals, isError: isErrorY2 } = useQuery<AnnualGoal[]>({
    queryKey: [`/api/vision-maps/annuals/${annualIdMap.Y2}/goals`],
    enabled: !!annualIdMap.Y2,
  });

  const { data: y3AnnualGoals = [], isLoading: isLoadingY3Goals, isError: isErrorY3 } = useQuery<AnnualGoal[]>({
    queryKey: [`/api/vision-maps/annuals/${annualIdMap.Y3}/goals`],
    enabled: !!annualIdMap.Y3,
  });

  const annualGoalsByPeriod: Record<string, { goals: AnnualGoal[]; isLoading: boolean; isError: boolean }> = {
    Y1: { goals: y1AnnualGoals, isLoading: isLoadingY1Goals, isError: isErrorY1 },
    Y2: { goals: y2AnnualGoals, isLoading: isLoadingY2Goals, isError: isErrorY2 },
    Y3: { goals: y3AnnualGoals, isLoading: isLoadingY3Goals, isError: isErrorY3 },
  };

  // Create annual goal mutation
  const createAnnualGoalMutation = useMutation({
    mutationFn: async ({ annualId, title }: { annualId: string; title: string; period: string }) => {
      return apiRequest("POST", `/api/vision-maps/annuals/${annualId}/goals`, { title });
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: [`/api/vision-maps/annuals/${variables.annualId}/goals`] });
      setNewAnnualGoalInputs(prev => ({ ...prev, [variables.period]: "" }));
      setIsAddingAnnualGoal(null);
      toast({ title: "Annual goal created" });
    },
    onError: (error: any) => {
      setIsAddingAnnualGoal(null);
      toast({
        title: "Failed to create annual goal",
        description: error?.message || "Please try again",
        variant: "destructive",
      });
    },
  });

  const handleCreateAnnualGoal = (period: string) => {
    const title = newAnnualGoalInputs[period]?.trim();
    const annualId = annualIdMap[period];
    if (!title || !annualId) return;
    
    setIsAddingAnnualGoal(period);
    createAnnualGoalMutation.mutate({ annualId, title, period });
  };

  // Combined save handler for the Save Changes button
  const handleSaveChanges = useCallback(() => {
    if (!activeVisionMapId) {
      toast({
        title: "No vision map",
        description: "Please create a vision map first",
        variant: "destructive",
      });
      return;
    }
    
    setIsSaving(true);
    
    // Save both the 3-year data and the start year
    Promise.all([
      save3YearMutation.mutateAsync(threeYearData),
      saveStartYearMutation.mutateAsync(visionStartYear),
    ]).then(() => {
      setLastSaved(new Date());
      toast({
        title: "Saved",
        description: "All changes saved successfully",
      });
    }).catch((error) => {
      toast({
        title: "Save failed",
        description: error?.message || "Failed to save changes",
        variant: "destructive",
      });
    }).finally(() => {
      setIsSaving(false);
    });
  }, [activeVisionMapId, threeYearData, visionStartYear, save3YearMutation, saveStartYearMutation, toast]);

  // Update field handler
  const updateThreeYearField = useCallback((
    period: string,
    field: "mrr" | "strategy",
    value: string,
    strategyIndex?: number
  ) => {
    setThreeYearData(prev => {
      const newData = { ...prev };
      if (field === "mrr") {
        newData[period] = { ...newData[period], mrr: value };
      } else if (field === "strategy" && strategyIndex !== undefined) {
        const strategies = [...newData[period].strategies] as [string, string, string];
        strategies[strategyIndex] = value;
        newData[period] = { ...newData[period], strategies };
      }
      
      // Trigger auto-save
      debouncedSave(newData);
      
      return newData;
    });
  }, [debouncedSave]);

  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 10 }, (_, i) => currentYear - 2 + i);
  
  type GoalData = { id: string; title: string; dueDate: string; status: string; description?: string | null };
  type QuarterlyGoalsData = {
    Q1: Array<GoalData>;
    Q2: Array<GoalData>;
    Q3: Array<GoalData>;
    Q4: Array<GoalData>;
  };
  
  const { data: quarterlyGoalsY1 = {} as QuarterlyGoalsData } = useQuery<QuarterlyGoalsData>({
    queryKey: ["/api/vision-maps/quarterly-goals", String(visionStartYear)],
  });
  
  const { data: quarterlyGoalsY2 = {} as QuarterlyGoalsData } = useQuery<QuarterlyGoalsData>({
    queryKey: ["/api/vision-maps/quarterly-goals", String(visionStartYear + 1)],
  });
  
  const { data: quarterlyGoalsY3 = {} as QuarterlyGoalsData } = useQuery<QuarterlyGoalsData>({
    queryKey: ["/api/vision-maps/quarterly-goals", String(visionStartYear + 2)],
  });
  
  const quarterlyGoalsByYear: Record<string, QuarterlyGoalsData> = {
    Y1: quarterlyGoalsY1,
    Y2: quarterlyGoalsY2,
    Y3: quarterlyGoalsY3,
  };

  // State for tracking the currently dragged goal
  const [activeGoal, setActiveGoal] = useState<GoalData | null>(null);
  
  // State for expanded goal details
  const [expandedGoalId, setExpandedGoalId] = useState<string | null>(null);

  // Helper function to get the last day of a quarter
  const getQuarterEndDate = (year: number, quarter: string): Date => {
    const quarterNum = parseInt(quarter.replace('Q', ''));
    // Set to first day of target quarter, then get end of quarter
    const date = setYear(setQuarter(new Date(), quarterNum), year);
    return endOfQuarter(date);
  };

  // Mutation to update goal due date
  const updateGoalDueDateMutation = useMutation({
    mutationFn: async ({ goalId, dueDate }: { goalId: string; dueDate: string }) => {
      const res = await apiRequest("PATCH", `/api/goals/${goalId}`, { dueDate });
      return res.json();
    },
    onSuccess: () => {
      // Invalidate all quarterly goals queries
      queryClient.invalidateQueries({ queryKey: ["/api/vision-maps/quarterly-goals"] });
      toast({
        title: "Goal moved",
        description: "Due date updated to end of quarter",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to move goal",
        variant: "destructive",
      });
    },
  });

  // Handle drag end - update goal due date to end of target quarter
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveGoal(null);

    if (!over) return;

    // Parse the droppable ID: format is "droppable-{yearLabel}-{quarter}"
    const droppableId = over.id as string;
    if (!droppableId.startsWith('droppable-')) return;

    const parts = droppableId.split('-');
    const targetYearLabel = parts[1]; // Y1, Y2, Y3
    const targetQuarter = parts[2]; // Q1, Q2, Q3, Q4

    // Get the year from the yearLabel
    const yearOffset = parseInt(targetYearLabel.replace('Y', '')) - 1;
    const targetYear = visionStartYear + yearOffset;

    // Calculate the end date of the target quarter
    const newDueDate = getQuarterEndDate(targetYear, targetQuarter);

    // Update the goal's due date
    const goalId = active.id as string;
    updateGoalDueDateMutation.mutate({
      goalId,
      dueDate: newDueDate.toISOString(),
    });
  };

  // Handle drag start - store the active goal for overlay
  const handleDragStart = (event: any) => {
    const goalId = event.active.id as string;
    // Find the goal across all quarters
    for (const yearLabel of ['Y1', 'Y2', 'Y3']) {
      const yearGoals = quarterlyGoalsByYear[yearLabel];
      for (const quarter of ['Q1', 'Q2', 'Q3', 'Q4']) {
        const goals = yearGoals?.[quarter as keyof QuarterlyGoalsData] || [];
        const goal = goals.find(g => g.id === goalId);
        if (goal) {
          setActiveGoal(goal);
          return;
        }
      }
    }
  };

  const createVisionMapMutation = useMutation({
    mutationFn: async (data: InsertVisionMap) => {
      console.log("Creating vision map with data:", data);
      try {
        const res = await apiRequest("POST", "/api/vision-maps", data);
        return res.json();
      } catch (error) {
        console.error("Vision map API error:", error);
        throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/vision-maps"] });
      setIsCreateDialogOpen(false);
      setNewVisionMapName("");
      setNewVisionMapTeamId(undefined);
      toast({
        title: "Success",
        description: "Vision map created successfully",
      });
    },
    onError: (error: any) => {
      console.error("Vision map creation error:", error);
      toast({
        title: "Error",
        description: error?.message || "Failed to create vision map",
        variant: "destructive",
      });
    },
  });

  const handleCreateVisionMap = () => {
    if (!newVisionMapName.trim()) {
      toast({
        title: "Error",
        description: "Please enter a name for the vision map",
        variant: "destructive",
      });
      return;
    }

    createVisionMapMutation.mutate({
      name: newVisionMapName.trim(),
      teamId: newVisionMapTeamId || null,
    });
  };

  const createRockMutation = useMutation({
    mutationFn: async (data: { title: string; description?: string; dueDate: string; teamIds: string[]; parentGoalId?: string }) => {
      const res = await apiRequest("POST", "/api/goals", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/vision-maps/quarterly-goals", String(addRockYear)] });
      setIsAddRockDialogOpen(false);
      setNewRockTitle("");
      setNewRockDescription("");
      toast({
        title: "Success",
        description: "Family priority added successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to add family priority",
        variant: "destructive",
      });
    },
  });

  const openAddRockDialog = (quarter: string, year: number, yearLabel: string) => {
    setAddRockQuarter(quarter);
    setAddRockYear(year);
    setAddRockYearLabel(yearLabel);
    setNewRockTitle("");
    setNewRockDescription("");
    setSelectedParentAnnualGoalId(null);
    setIsAddRockDialogOpen(true);
  };

  const handleAddRock = () => {
    if (!newRockTitle.trim()) {
      toast({
        title: "Error",
        description: "Please enter a title for the priority",
        variant: "destructive",
      });
      return;
    }

    if (!selectedTeamId && (!teams || teams.length === 0)) {
      toast({
        title: "Error",
        description: "No team available to assign the priority",
        variant: "destructive",
      });
      return;
    }

    const teamId = selectedTeamId || teams?.[0]?.id;
    if (!teamId) return;

    createRockMutation.mutate({
      title: newRockTitle.trim(),
      description: newRockDescription.trim() || undefined,
      dueDate: getQuarterEndDate(addRockYear, addRockQuarter).toISOString(),
      teamIds: [teamId],
      parentGoalId: selectedParentAnnualGoalId || undefined,
    });
  };

  const currentDate = new Date().toLocaleDateString();
  
  // Check if user is a company admin for drag and drop permissions
  const isCompanyAdmin = user?.role === "company_admin";

  const periods3Year = ["Today", "Y1", "Y2", "Y3"];
  const quarters = ["Q1", "Q2", "Q3", "Q4"];
  const yearlyPlans = [
    { label: "Y1", year: visionStartYear, title: "Year 1 Strategic Plan" },
    { label: "Y2", year: visionStartYear + 1, title: "Year 2 Strategic Plan" },
    { label: "Y3", year: visionStartYear + 2, title: "Year 3 Strategic Plan" },
  ];

  // Draggable goal component with expandable details
  const DraggableGoal = ({ goal, goalIndex }: { goal: GoalData; goalIndex: number }) => {
    const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
      id: goal.id,
      disabled: !isCompanyAdmin, // Only company admins can drag
    });
    
    const isExpanded = expandedGoalId === goal.id;

    const style = transform ? {
      transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
      opacity: isDragging ? 0.5 : 1,
    } : undefined;

    const toggleExpand = (e: React.MouseEvent) => {
      e.stopPropagation();
      setExpandedGoalId(isExpanded ? null : goal.id);
    };

    return (
      <div
        ref={setNodeRef}
        style={style}
        className={`p-3 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-700 rounded ${
          isCompanyAdmin ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
        data-testid={`draggable-goal-${goal.id}`}
      >
        <div className="flex items-start gap-2">
          {/* Only show drag handle for company admins */}
          {isCompanyAdmin && (
            <div
              {...attributes}
              {...listeners}
              className="mt-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 cursor-grab"
            >
              <GripVertical className="h-4 w-4" />
            </div>
          )}
          <div className="flex-1">
            <div className="flex items-start justify-between gap-2">
              <div 
                className="text-sm font-medium text-gray-800 dark:text-gray-100 mb-1 cursor-pointer hover:text-blue-600 dark:hover:text-blue-400"
                onClick={toggleExpand}
              >
                {goalIndex + 1}. {goal.title}
              </div>
              <button
                onClick={toggleExpand}
                className="flex-shrink-0 p-1 rounded hover:bg-blue-100 dark:hover:bg-blue-800 text-gray-500 dark:text-gray-400"
                title={isExpanded ? "Collapse" : "View details"}
              >
                {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </button>
            </div>
            <div className="text-xs text-gray-600 dark:text-gray-400">
              Due: {new Date(goal.dueDate).toLocaleDateString()}
            </div>
            <div className={`text-xs px-2 py-1 rounded mt-2 inline-block ${
              goal.status === 'completed' ? 'bg-green-100 dark:bg-green-900/50 text-green-700 dark:text-green-300' :
              goal.status === 'in_progress' ? 'bg-yellow-100 dark:bg-yellow-900/50 text-yellow-700 dark:text-yellow-300' :
              'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
            }`}>
              {goal.status.replace('_', ' ').toUpperCase()}
            </div>
            
            {/* Expanded details section */}
            {isExpanded && (
              <div className="mt-3 pt-3 border-t border-blue-200 dark:border-blue-700 space-y-2">
                {goal.description ? (
                  <div className="text-xs text-gray-700 dark:text-gray-300">
                    <div className="flex items-center gap-1 font-medium text-gray-600 dark:text-gray-400 mb-1">
                      <FileText className="h-3 w-3" />
                      Description:
                    </div>
                    <p className="whitespace-pre-wrap">{goal.description}</p>
                  </div>
                ) : (
                  <p className="text-xs text-gray-500 dark:text-gray-400 italic">No description available</p>
                )}
                <Link 
                  href={`/goals/${goal.id}`}
                  className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline mt-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <ExternalLink className="h-3 w-3" />
                  View full details & milestones
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Droppable quarter component
  const DroppableQuarter = ({ yearLabel, quarter, children }: { yearLabel: string; quarter: string; children: React.ReactNode }) => {
    const { isOver, setNodeRef } = useDroppable({
      id: `droppable-${yearLabel}-${quarter}`,
    });

    return (
      <div
        ref={setNodeRef}
        className={`space-y-4 min-h-[100px] p-2 -m-2 rounded-lg transition-colors ${
          isOver ? 'bg-blue-100/50 dark:bg-blue-800/30 ring-2 ring-blue-400 ring-dashed' : ''
        }`}
        data-testid={`droppable-quarter-${yearLabel}-${quarter}`}
      >
        {children}
      </div>
    );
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
        
        <main className="flex-1 overflow-y-auto bg-white dark:bg-gray-900">
          <div className="max-w-[1200px] mx-auto p-4 md:p-8 space-y-8 md:space-y-12">
            
            {/* 3 Year Vision Map Section */}
            <div className="border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-sm rounded-lg overflow-hidden">
              {/* Header */}
              <div className="border-b border-gray-300 dark:border-gray-700 p-4">
                <div className="flex flex-col md:flex-row md:justify-between md:items-start gap-4">
                  <div>
                    <h1 className="text-xl md:text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">3 Year Vision Map</h1>
                    <p className="text-sm text-gray-600 dark:text-gray-400 max-w-md">
                      Technology strategy, you need to be clear on where you want to be in 3 years and work backwards 
                      from that goal to identify the big priorities that will get you there each year.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-4">
                    <div className="flex items-center gap-2">
                      <label className="text-sm font-medium text-gray-700 dark:text-gray-300 whitespace-nowrap">Name:</label>
                      <input 
                        type="text" 
                        className="border-b border-gray-300 dark:border-gray-600 bg-transparent text-sm w-24 md:w-32 focus:outline-none focus:border-gray-500 dark:text-gray-100"
                        placeholder=""
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-sm font-medium text-gray-700 dark:text-gray-300 whitespace-nowrap">Date:</label>
                      <input 
                        type="text" 
                        className="border-b border-gray-300 dark:border-gray-600 bg-transparent text-sm w-24 focus:outline-none focus:border-gray-500 dark:text-gray-100"
                        defaultValue={currentDate}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-gray-500 dark:text-gray-400" />
                      <label className="text-sm font-medium text-gray-700 dark:text-gray-300 whitespace-nowrap">Start Year:</label>
                      <Popover>
                        <PopoverTrigger asChild>
                          <button 
                            className="flex items-center gap-1 px-2 py-1 border border-gray-300 dark:border-gray-600 rounded text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors dark:text-gray-100"
                            data-testid="button-select-start-year"
                          >
                            {visionStartYear}
                            <ChevronDown className="h-3 w-3" />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="w-40 p-2" align="end">
                          <div className="grid grid-cols-2 gap-1">
                            {yearOptions.map((year) => (
                              <button
                                key={year}
                                onClick={() => setVisionStartYear(year)}
                                className={`px-3 py-2 text-sm rounded transition-colors ${
                                  year === visionStartYear
                                    ? 'bg-blue-600 text-white'
                                    : 'hover:bg-gray-100 dark:hover:bg-gray-700 dark:text-gray-100'
                                }`}
                                data-testid={`button-year-option-${year}`}
                              >
                                {year}
                              </button>
                            ))}
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </div>
                </div>
              </div>

              {/* Content */}
              <div className="p-4">
                {/* Strategy Examples - Collapsible on mobile */}
                <details className="md:hidden mb-4">
                  <summary className="text-sm font-semibold text-gray-700 dark:text-gray-300 cursor-pointer">Example Strategies</summary>
                  <div className="text-sm text-gray-600 dark:text-gray-400 mt-2 pl-4 italic">
                    Product, Marketing, Sales, Partners, Retention, Key Hires, Etc...
                  </div>
                </details>

                <div className="flex">
                  {/* Left Strategy Examples - Desktop only */}
                  <div className="hidden md:block w-48 pr-4 flex-shrink-0">
                    <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2 italic">Ex. Strategies</h3>
                    <div className="text-sm text-gray-600 dark:text-gray-400 space-y-1 italic">
                      <div>Product</div>
                      <div>Marketing</div>
                      <div>Sales</div>
                      <div>Partners</div>
                      <div>Retention</div>
                      <div>Key Hires</div>
                      <div>Etc...</div>
                    </div>
                  </div>

                  {/* Main Grid - Desktop */}
                  <div className="hidden md:block flex-1">
                    <div className="grid grid-cols-4 gap-0 border border-gray-300 dark:border-gray-600">
                      {/* Column Headers */}
                      <div className="bg-gray-50 dark:bg-gray-700 p-3 border-r border-gray-300 dark:border-gray-600 text-center font-medium text-sm dark:text-gray-100">Today</div>
                      <div className="bg-gray-50 dark:bg-gray-700 p-3 border-r border-gray-300 dark:border-gray-600 text-center font-medium text-sm dark:text-gray-100">
                        <div>Y1</div>
                        <div className="text-xs text-gray-500 dark:text-gray-400">{visionStartYear}</div>
                      </div>
                      <div className="bg-gray-50 dark:bg-gray-700 p-3 border-r border-gray-300 dark:border-gray-600 text-center font-medium text-sm dark:text-gray-100">
                        <div>Y2</div>
                        <div className="text-xs text-gray-500 dark:text-gray-400">{visionStartYear + 1}</div>
                      </div>
                      <div className="bg-gray-50 dark:bg-gray-700 p-3 text-center font-medium text-sm dark:text-gray-100">
                        <div>Y3</div>
                        <div className="text-xs text-gray-500 dark:text-gray-400">{visionStartYear + 2}</div>
                      </div>

                      {/* Column Content */}
                      {periods3Year.map((period, index) => (
                        <div key={period} className={`p-4 min-h-[300px] ${index < 3 ? 'border-r border-gray-300 dark:border-gray-600' : ''}`}>
                          <div className="mb-6">
                            <label className="text-xs font-medium text-gray-600 dark:text-gray-400">MRR: $</label>
                            <input 
                              type="text" 
                              className="w-full border-b border-gray-300 dark:border-gray-600 bg-transparent text-sm mt-1 focus:outline-none focus:border-gray-500 dark:text-gray-100"
                              value={threeYearData[period]?.mrr || ""}
                              onChange={(e) => updateThreeYearField(period, "mrr", e.target.value)}
                              placeholder="0"
                              data-testid={`input-mrr-${period.toLowerCase()}`}
                            />
                          </div>
                          <div className="space-y-6">
                            {[0, 1, 2].map((slot) => (
                              <div key={slot}>
                                <div className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{slot + 1}.</div>
                                <textarea 
                                  className="w-full border border-gray-200 dark:border-gray-600 dark:bg-gray-700 rounded p-2 text-sm min-h-[80px] focus:outline-none focus:border-gray-400 resize-none dark:text-gray-100"
                                  placeholder="Enter strategy..."
                                  value={threeYearData[period]?.strategies[slot] || ""}
                                  onChange={(e) => updateThreeYearField(period, "strategy", e.target.value, slot)}
                                  data-testid={`textarea-strategy-${period.toLowerCase()}-${slot + 1}`}
                                />
                              </div>
                            ))}
                          </div>
                          
                          {/* Annual Goals Section - Only for Y1, Y2, Y3 */}
                          {period !== "Today" && (
                            <div className="mt-6 pt-4 border-t border-gray-200 dark:border-gray-600">
                              <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-2">
                                  <Flag className="h-4 w-4 text-blue-500" />
                                  <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">Annual Goals</span>
                                </div>
                              </div>
                              
                              {/* Loading state */}
                              {annualGoalsByPeriod[period]?.isLoading && (
                                <div className="flex items-center gap-2 text-sm text-gray-500 mb-3">
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                  <span>Loading goals...</span>
                                </div>
                              )}
                              
                              {/* Error state */}
                              {annualGoalsByPeriod[period]?.isError && (
                                <div className="text-sm text-red-500 mb-3">
                                  Failed to load goals
                                </div>
                              )}
                              
                              {/* Existing annual goals */}
                              {!annualGoalsByPeriod[period]?.isLoading && !annualGoalsByPeriod[period]?.isError && (
                                <div className="space-y-2 mb-3">
                                  {(annualGoalsByPeriod[period]?.goals || []).map((goal) => (
                                    <Link key={goal.id} href={`/goals/${goal.id}`}>
                                      <div className="p-2 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded text-sm hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors cursor-pointer">
                                        <div className="font-medium text-blue-700 dark:text-blue-300 truncate">{goal.title}</div>
                                        {goal.status && (
                                          <div className="text-xs text-blue-500 dark:text-blue-400 mt-1 capitalize">
                                            {goal.status.replace('_', ' ')}
                                          </div>
                                        )}
                                      </div>
                                    </Link>
                                  ))}
                                </div>
                              )}
                              
                              {/* Add new annual goal input */}
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  className="flex-1 border border-gray-200 dark:border-gray-600 dark:bg-gray-700 rounded px-2 py-1.5 text-sm focus:outline-none focus:border-blue-400 dark:text-gray-100"
                                  placeholder="Add annual goal..."
                                  value={newAnnualGoalInputs[period] || ""}
                                  onChange={(e) => setNewAnnualGoalInputs(prev => ({ ...prev, [period]: e.target.value }))}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && newAnnualGoalInputs[period]?.trim()) {
                                      handleCreateAnnualGoal(period);
                                    }
                                  }}
                                  data-testid={`input-annual-goal-${period.toLowerCase()}`}
                                />
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-8 w-8 p-0"
                                  onClick={() => handleCreateAnnualGoal(period)}
                                  disabled={!newAnnualGoalInputs[period]?.trim() || isAddingAnnualGoal === period}
                                  data-testid={`button-add-annual-goal-${period.toLowerCase()}`}
                                >
                                  {isAddingAnnualGoal === period ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <Plus className="h-4 w-4" />
                                  )}
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Mobile Tabs */}
                  <div className="md:hidden w-full">
                    <Tabs defaultValue="Today" className="w-full">
                      <TabsList className="grid w-full grid-cols-4">
                        {periods3Year.map((period) => {
                          const yearOffset = period === "Y1" ? 0 : period === "Y2" ? 1 : period === "Y3" ? 2 : null;
                          return (
                            <TabsTrigger key={period} value={period} className="text-xs flex flex-col items-center gap-0.5 py-1">
                              <span>{period}</span>
                              {yearOffset !== null && (
                                <span className="text-[10px] text-gray-500 dark:text-gray-400">{visionStartYear + yearOffset}</span>
                              )}
                            </TabsTrigger>
                          );
                        })}
                      </TabsList>
                      {periods3Year.map((period) => (
                        <TabsContent key={period} value={period} className="mt-4">
                          <div className="border border-gray-200 dark:border-gray-600 rounded-lg p-4">
                            <div className="mb-6">
                              <label className="text-xs font-medium text-gray-600 dark:text-gray-400">MRR: $</label>
                              <input 
                                type="text" 
                                className="w-full border-b border-gray-300 dark:border-gray-600 bg-transparent text-sm mt-1 focus:outline-none focus:border-gray-500 dark:text-gray-100"
                                value={threeYearData[period]?.mrr || ""}
                                onChange={(e) => updateThreeYearField(period, "mrr", e.target.value)}
                                placeholder="0"
                                data-testid={`input-mrr-mobile-${period.toLowerCase()}`}
                              />
                            </div>
                            <div className="space-y-4">
                              {[0, 1, 2].map((slot) => (
                                <div key={slot}>
                                  <div className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{slot + 1}.</div>
                                  <textarea 
                                    className="w-full border border-gray-200 dark:border-gray-600 dark:bg-gray-700 rounded p-2 text-sm min-h-[80px] focus:outline-none focus:border-gray-400 resize-none dark:text-gray-100"
                                    placeholder="Enter strategy..."
                                    value={threeYearData[period]?.strategies[slot] || ""}
                                    onChange={(e) => updateThreeYearField(period, "strategy", e.target.value, slot)}
                                    data-testid={`textarea-strategy-mobile-${period.toLowerCase()}-${slot + 1}`}
                                  />
                                </div>
                              ))}
                            </div>
                            
                            {/* Mobile Annual Goals Section - Only for Y1, Y2, Y3 */}
                            {period !== "Today" && (
                              <div className="mt-6 pt-4 border-t border-gray-200 dark:border-gray-600">
                                <div className="flex items-center gap-2 mb-3">
                                  <Flag className="h-4 w-4 text-blue-500" />
                                  <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">Annual Goals</span>
                                </div>
                                
                                {/* Loading state */}
                                {annualGoalsByPeriod[period]?.isLoading && (
                                  <div className="flex items-center gap-2 text-sm text-gray-500 mb-3">
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    <span>Loading goals...</span>
                                  </div>
                                )}
                                
                                {/* Error state */}
                                {annualGoalsByPeriod[period]?.isError && (
                                  <div className="text-sm text-red-500 mb-3">
                                    Failed to load goals
                                  </div>
                                )}
                                
                                {/* Existing annual goals */}
                                {!annualGoalsByPeriod[period]?.isLoading && !annualGoalsByPeriod[period]?.isError && (
                                  <div className="space-y-2 mb-3">
                                    {(annualGoalsByPeriod[period]?.goals || []).map((goal) => (
                                      <Link key={goal.id} href={`/goals/${goal.id}`}>
                                        <div className="p-2 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded text-sm">
                                          <div className="font-medium text-blue-700 dark:text-blue-300">{goal.title}</div>
                                          {goal.status && (
                                            <div className="text-xs text-blue-500 dark:text-blue-400 mt-1 capitalize">
                                              {goal.status.replace('_', ' ')}
                                            </div>
                                          )}
                                        </div>
                                      </Link>
                                    ))}
                                  </div>
                                )}
                                
                                {/* Add new annual goal input */}
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    className="flex-1 border border-gray-200 dark:border-gray-600 dark:bg-gray-700 rounded px-2 py-1.5 text-sm focus:outline-none focus:border-blue-400 dark:text-gray-100"
                                    placeholder="Add annual goal..."
                                    value={newAnnualGoalInputs[period] || ""}
                                    onChange={(e) => setNewAnnualGoalInputs(prev => ({ ...prev, [period]: e.target.value }))}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' && newAnnualGoalInputs[period]?.trim()) {
                                        handleCreateAnnualGoal(period);
                                      }
                                    }}
                                    data-testid={`input-annual-goal-mobile-${period.toLowerCase()}`}
                                  />
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-8 w-8 p-0"
                                    onClick={() => handleCreateAnnualGoal(period)}
                                    disabled={!newAnnualGoalInputs[period]?.trim() || isAddingAnnualGoal === period}
                                  >
                                    {isAddingAnnualGoal === period ? (
                                      <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                      <Plus className="h-4 w-4" />
                                    )}
                                  </Button>
                                </div>
                              </div>
                            )}
                          </div>
                        </TabsContent>
                      ))}
                    </Tabs>
                  </div>
                </div>

                {/* Footer with save status */}
                <div className="mt-6 flex justify-between items-center">
                  <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                    {isSaving && (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>Saving...</span>
                      </>
                    )}
                    {!isSaving && lastSaved && (
                      <>
                        <Check className="h-3 w-3 text-green-500" />
                        <span>Saved</span>
                      </>
                    )}
                    {!activeVisionMapId && (
                      <span className="text-amber-600 dark:text-amber-400">Create a Vision Map to save changes</span>
                    )}
                  </div>
                  <span className="text-sm text-gray-500 dark:text-gray-400">SaaS Academy</span>
                </div>
              </div>
            </div>

            {/* 1 Year Strategic Plan Sections - One for each year (Y1, Y2, Y3) */}
            <DndContext onDragStart={handleDragStart} onDragEnd={handleDragEnd} collisionDetection={closestCenter}>
            {yearlyPlans.map((yearPlan) => (
              <div key={yearPlan.label} className="border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-sm rounded-lg overflow-hidden">
                {/* Header */}
                <div className="border-b border-gray-300 dark:border-gray-700 p-4">
                  <div className="flex flex-col md:flex-row md:justify-between md:items-start gap-4">
                    <div>
                      <div className="flex items-center gap-3 mb-2">
                        <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 font-bold text-sm">
                          {yearPlan.label}
                        </span>
                        <h1 className="text-xl md:text-2xl font-bold text-gray-800 dark:text-gray-100">
                          {yearPlan.title} <span className="text-gray-500 dark:text-gray-400">({yearPlan.year})</span>
                        </h1>
                      </div>
                      <p className="text-sm text-gray-600 dark:text-gray-400 max-w-md">
                        Quarterly breakdown for {yearPlan.label}. Set annual MRR target, then fill in quarterly goals with strategies, hires, and budget required.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-4">
                      <div className="flex items-center gap-2">
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-300 whitespace-nowrap">Name:</label>
                        <input 
                          type="text" 
                          className="border-b border-gray-300 dark:border-gray-600 bg-transparent text-sm w-24 md:w-32 focus:outline-none focus:border-gray-500 dark:text-gray-100"
                          placeholder=""
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-300 whitespace-nowrap">Date:</label>
                        <input 
                          type="text" 
                          className="border-b border-gray-300 dark:border-gray-600 bg-transparent text-sm w-24 focus:outline-none focus:border-gray-500 dark:text-gray-100"
                          defaultValue={currentDate}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Content */}
                <div className="p-4">
                  {/* Strategy Examples - Collapsible on mobile */}
                  <details className="md:hidden mb-4">
                    <summary className="text-sm font-semibold text-gray-700 dark:text-gray-300 cursor-pointer">Example Strategies</summary>
                    <div className="text-sm text-gray-600 dark:text-gray-400 mt-2 pl-4 italic">
                      Product, Marketing, Sales, Partners, Retention, Etc...
                    </div>
                  </details>

                  <div className="flex">
                    {/* Left Strategy Examples - Desktop only */}
                    <div className="hidden md:block w-48 pr-4 flex-shrink-0">
                      <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2 italic">Ex. Strategies</h3>
                      <div className="text-sm text-gray-600 dark:text-gray-400 space-y-1 italic">
                        <div>Product</div>
                        <div>Marketing</div>
                        <div>Sales</div>
                        <div>Partners</div>
                        <div>Retention</div>
                        <div>Etc...</div>
                      </div>
                    </div>

                    {/* Main Grid - Desktop */}
                    <div className="hidden md:block flex-1">
                      <div className="grid grid-cols-4 gap-0 border border-gray-300 dark:border-gray-600">
                        {/* Column Headers */}
                        <div className="bg-gray-50 dark:bg-gray-700 p-3 border-r border-gray-300 dark:border-gray-600 text-center font-medium text-sm dark:text-gray-100">Q1</div>
                        <div className="bg-gray-50 dark:bg-gray-700 p-3 border-r border-gray-300 dark:border-gray-600 text-center font-medium text-sm dark:text-gray-100">Q2</div>
                        <div className="bg-gray-50 dark:bg-gray-700 p-3 border-r border-gray-300 dark:border-gray-600 text-center font-medium text-sm dark:text-gray-100">Q3</div>
                        <div className="bg-gray-50 dark:bg-gray-700 p-3 text-center font-medium text-sm dark:text-gray-100">Q4</div>

                        {/* Column Content */}
                        {quarters.map((quarter, index) => (
                          <div key={`${yearPlan.label}-${quarter}`} className={`p-4 min-h-[400px] ${index < 3 ? 'border-r border-gray-300 dark:border-gray-600' : ''}`}>
                            <div className="space-y-3 mb-6">
                              <div>
                                <label className="text-xs font-medium text-gray-600 dark:text-gray-400">MRR: $</label>
                                <input 
                                  type="text" 
                                  className="w-full border-b border-gray-300 dark:border-gray-600 bg-transparent text-sm mt-1 focus:outline-none focus:border-gray-500 dark:text-gray-100"
                                />
                              </div>
                              <div>
                                <label className="text-xs font-medium text-gray-600 dark:text-gray-400">Hires:</label>
                                <input 
                                  type="text" 
                                  className="w-full border-b border-gray-300 dark:border-gray-600 bg-transparent text-sm mt-1 focus:outline-none focus:border-gray-500 dark:text-gray-100"
                                />
                              </div>
                              <div>
                                <label className="text-xs font-medium text-gray-600 dark:text-gray-400">Budget:</label>
                                <input 
                                  type="text" 
                                  className="w-full border-b border-gray-300 dark:border-gray-600 bg-transparent text-sm mt-1 focus:outline-none focus:border-gray-500 dark:text-gray-100"
                                />
                              </div>
                            </div>
                            <div className="flex items-center justify-between mb-3">
                              <div className="text-sm font-semibold text-gray-700 dark:text-gray-300">Family Priorities:</div>
                              <button
                                onClick={() => openAddRockDialog(quarter, yearPlan.year, yearPlan.label)}
                                className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
                                title="Add priority"
                                data-testid={`button-add-rock-${yearPlan.label}-${quarter}`}
                              >
                                <Plus className="h-4 w-4" />
                              </button>
                            </div>
                            <DroppableQuarter yearLabel={yearPlan.label} quarter={quarter}>
                              {(quarterlyGoalsByYear[yearPlan.label]?.[quarter as keyof QuarterlyGoalsData] || []).map((goal, goalIndex) => (
                                <DraggableGoal key={goal.id} goal={goal} goalIndex={goalIndex} />
                              ))}
                              {(quarterlyGoalsByYear[yearPlan.label]?.[quarter as keyof QuarterlyGoalsData] || []).length === 0 && (
                                <div
                                  onClick={() => openAddRockDialog(quarter, yearPlan.year, yearPlan.label)}
                                  className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg cursor-pointer hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-900/20 transition-colors group"
                                  data-testid={`empty-rocks-${yearPlan.label}-${quarter}`}
                                >
                                  <Target className="h-8 w-8 text-gray-400 dark:text-gray-500 group-hover:text-blue-500 dark:group-hover:text-blue-400 mb-2" />
                                  <div className="text-sm text-gray-500 dark:text-gray-400 group-hover:text-blue-600 dark:group-hover:text-blue-300">Click to add a priority</div>
                                </div>
                              )}
                            </DroppableQuarter>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Mobile Tabs */}
                    <div className="md:hidden w-full">
                      <Tabs defaultValue="Q1" className="w-full">
                        <TabsList className="grid w-full grid-cols-4">
                          {quarters.map((quarter) => (
                            <TabsTrigger key={`${yearPlan.label}-tab-${quarter}`} value={quarter} className="text-xs">
                              {quarter}
                            </TabsTrigger>
                          ))}
                        </TabsList>
                        {quarters.map((quarter) => (
                          <TabsContent key={`${yearPlan.label}-content-${quarter}`} value={quarter} className="mt-4">
                            <div className="border border-gray-200 dark:border-gray-600 rounded-lg p-4">
                              <div className="space-y-3 mb-6">
                                <div>
                                  <label className="text-xs font-medium text-gray-600 dark:text-gray-400">MRR: $</label>
                                  <input 
                                    type="text" 
                                    className="w-full border-b border-gray-300 dark:border-gray-600 bg-transparent text-sm mt-1 focus:outline-none focus:border-gray-500 dark:text-gray-100"
                                  />
                                </div>
                                <div>
                                  <label className="text-xs font-medium text-gray-600 dark:text-gray-400">Hires:</label>
                                  <input 
                                    type="text" 
                                    className="w-full border-b border-gray-300 dark:border-gray-600 bg-transparent text-sm mt-1 focus:outline-none focus:border-gray-500 dark:text-gray-100"
                                  />
                                </div>
                                <div>
                                  <label className="text-xs font-medium text-gray-600 dark:text-gray-400">Budget:</label>
                                  <input 
                                    type="text" 
                                    className="w-full border-b border-gray-300 dark:border-gray-600 bg-transparent text-sm mt-1 focus:outline-none focus:border-gray-500 dark:text-gray-100"
                                  />
                                </div>
                              </div>
                              <div className="flex items-center justify-between mb-3">
                                <div className="text-sm font-semibold text-gray-700 dark:text-gray-300">Family Priorities:</div>
                                <button
                                  onClick={() => openAddRockDialog(quarter, yearPlan.year, yearPlan.label)}
                                  className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
                                  title="Add priority"
                                  data-testid={`button-add-rock-mobile-${yearPlan.label}-${quarter}`}
                                >
                                  <Plus className="h-4 w-4" />
                                </button>
                              </div>
                              <DroppableQuarter yearLabel={yearPlan.label} quarter={quarter}>
                                {(quarterlyGoalsByYear[yearPlan.label]?.[quarter as keyof QuarterlyGoalsData] || []).map((goal, goalIndex) => (
                                  <DraggableGoal key={goal.id} goal={goal} goalIndex={goalIndex} />
                                ))}
                                {(quarterlyGoalsByYear[yearPlan.label]?.[quarter as keyof QuarterlyGoalsData] || []).length === 0 && (
                                  <div
                                    onClick={() => openAddRockDialog(quarter, yearPlan.year, yearPlan.label)}
                                    className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg cursor-pointer hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-900/20 transition-colors group"
                                    data-testid={`empty-rocks-mobile-${yearPlan.label}-${quarter}`}
                                  >
                                    <Target className="h-8 w-8 text-gray-400 dark:text-gray-500 group-hover:text-blue-500 dark:group-hover:text-blue-400 mb-2" />
                                    <div className="text-sm text-gray-500 dark:text-gray-400 group-hover:text-blue-600 dark:group-hover:text-blue-300">Tap to add a priority</div>
                                  </div>
                                )}
                              </DroppableQuarter>
                            </div>
                          </TabsContent>
                        ))}
                      </Tabs>
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {/* Drag Overlay for visual feedback */}
            <DragOverlay>
              {activeGoal ? (
                <div className="p-3 bg-blue-100 dark:bg-blue-800 border-2 border-blue-400 dark:border-blue-500 rounded shadow-lg opacity-90">
                  <div className="text-sm font-medium text-gray-800 dark:text-gray-100">{activeGoal.title}</div>
                  <div className="text-xs text-gray-600 dark:text-gray-400">
                    Due: {new Date(activeGoal.dueDate).toLocaleDateString()}
                  </div>
                </div>
              ) : null}
            </DragOverlay>
            </DndContext>

            {/* Action Bar */}
            <div className="flex flex-col sm:flex-row justify-center gap-3 sm:gap-4 print:hidden">
              <Button 
                variant="outline"
                onClick={() => setIsCreateDialogOpen(true)}
                className="w-full sm:w-auto"
                data-testid="button-create-vision-map"
              >
                <Plus className="h-4 w-4 mr-2" />
                New Vision Map
              </Button>
              <Button 
                className="w-full sm:w-auto"
                onClick={handleSaveChanges}
                disabled={isSaving || !activeVisionMapId}
                data-testid="button-save-changes"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </Button>
              <Button variant="outline" className="w-full sm:w-auto">
                Print
              </Button>
            </div>
          </div>
        </main>
      </div>

      {/* Create Vision Map Dialog */}
      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Create New Vision Map</DialogTitle>
            <DialogDescription>
              Create a strategic vision map to plan and track your organization's goals over the next 3 years.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="vision-map-name">Name</Label>
              <Input
                id="vision-map-name"
                placeholder="e.g., Company 3-Year Vision, Team Growth Plan"
                value={newVisionMapName}
                onChange={(e) => setNewVisionMapName(e.target.value)}
                data-testid="input-vision-map-name"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="vision-map-team">Scope</Label>
              <Select
                value={newVisionMapTeamId || "company"}
                onValueChange={(value) => setNewVisionMapTeamId(value === "company" ? undefined : value)}
              >
                <SelectTrigger data-testid="select-vision-map-scope">
                  <SelectValue placeholder="Select scope" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="company">Company-wide</SelectItem>
                  {teams?.map((team) => (
                    <SelectItem key={team.id} value={team.id}>
                      {team.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsCreateDialogOpen(false)}
              data-testid="button-cancel-create"
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreateVisionMap}
              disabled={createVisionMapMutation.isPending}
              data-testid="button-confirm-create"
            >
              {createVisionMapMutation.isPending ? "Creating..." : "Create Vision Map"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Rock Dialog */}
      <Dialog open={isAddRockDialogOpen} onOpenChange={setIsAddRockDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Target className="h-5 w-5 text-blue-600" />
              Add Family Priority
            </DialogTitle>
            <DialogDescription>
              Add a new priority for {addRockQuarter} {addRockYear} ({addRockYearLabel}).
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="rock-title">Priority Title</Label>
              <Input
                id="rock-title"
                placeholder="e.g., Plan a summer trip, Establish weekly family dinners"
                value={newRockTitle}
                onChange={(e) => setNewRockTitle(e.target.value)}
                data-testid="input-rock-title"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="rock-description">Description (optional)</Label>
              <Textarea
                id="rock-description"
                placeholder="Describe the goal in more detail..."
                value={newRockDescription}
                onChange={(e) => setNewRockDescription(e.target.value)}
                rows={3}
                data-testid="input-rock-description"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="parent-annual-goal">Link to Annual Goal (optional)</Label>
              <Select
                value={selectedParentAnnualGoalId || "none"}
                onValueChange={(value) => setSelectedParentAnnualGoalId(value === "none" ? null : value)}
              >
                <SelectTrigger data-testid="select-parent-annual-goal">
                  <SelectValue placeholder="Select an annual goal..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No parent goal</SelectItem>
                  {(annualGoalsByPeriod[addRockYearLabel]?.goals || []).map((goal) => (
                    <SelectItem key={goal.id} value={goal.id}>
                      {goal.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Link this quarterly priority to an annual goal from {addRockYearLabel}
              </p>
            </div>
            <div className="text-sm text-gray-500 dark:text-gray-400">
              <span className="font-medium">Due Date:</span> End of {addRockQuarter} {addRockYear}
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsAddRockDialogOpen(false)}
              data-testid="button-cancel-add-rock"
            >
              Cancel
            </Button>
            <Button
              onClick={handleAddRock}
              disabled={createRockMutation.isPending}
              data-testid="button-confirm-add-rock"
            >
              {createRockMutation.isPending ? "Adding..." : "Add Priority"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Plus, Trash2, Settings, DollarSign, Hash, Percent, Clock, CheckCircle, Target, TrendingUp, X } from "lucide-react";
import { Scorecard, ScorecardLineItem, ScorecardEntry } from "@shared/schema";
import { format, subDays, subWeeks, subMonths, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfDay, endOfDay, startOfQuarter, endOfQuarter, startOfYear, endOfYear } from "date-fns";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { MeasurablePickerDialog } from "@/components/measurable-picker-dialog";

interface GoalScorecardSectionProps {
  goalId: string;
  teamId: string | null;
}

export default function GoalScorecardSection({ goalId, teamId }: GoalScorecardSectionProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [showCreateCard, setShowCreateCard] = useState(false);
  const [quickScorecardName, setQuickScorecardName] = useState("");
  const [quickScorecardPeriod, setQuickScorecardPeriod] = useState("weekly");
  const [selectedScorecard, setSelectedScorecard] = useState<Scorecard | null>(null);
  const [showMeasurableOptions, setShowMeasurableOptions] = useState(false);
  const [showCreateMeasurable, setShowCreateMeasurable] = useState(false);
  const [showAddExisting, setShowAddExisting] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLineItems, setSelectedLineItems] = useState<string[]>([]);
  const [dailyData, setDailyData] = useState<{[key: string]: string}>({});
  const [dirtyFields, setDirtyFields] = useState<Record<string, boolean>>({});
  const saveTimeoutsRef = useRef<Record<string, NodeJS.Timeout>>({});

  const [newMeasurable, setNewMeasurable] = useState({
    name: "",
    description: "",
    periodInterval: "weekly",
    owner: user?.id || "",
    showTotal: true,
    showAverage: false,
    showGoal: true,
    unit: "number",
    orientation: "greater_than_or_equal",
    goalValue: "0",
    isFormula: false,
    formula: [] as Array<{ type: 'measurable' | 'operator' | 'number' | 'parenthesis'; value: string; measurableId?: string; measurableTitle?: string }>,
  });
  
  const [showFormulaNumberInput, setShowFormulaNumberInput] = useState(false);
  const [showFormulaMeasurableSelector, setShowFormulaMeasurableSelector] = useState(false);
  const [formulaNumberValue, setFormulaNumberValue] = useState("");

  const periodOptions = [
    { value: "daily", label: "Daily" },
    { value: "weekly", label: "Weekly" },
    { value: "monthly", label: "Monthly" },
    { value: "quarterly", label: "Quarterly" },
    { value: "annual", label: "Annual" },
  ];

  const getPeriodColor = (period: string) => {
    const colors = {
      daily: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300",
      weekly: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300",
      monthly: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300",
      quarterly: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-300",
      annual: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300",
    };
    return colors[period as keyof typeof colors] || colors.weekly;
  };

  const getUnitIcon = (unit: string) => {
    switch (unit) {
      case 'percentage': return <Percent className="h-4 w-4" />;
      case 'currency': return <DollarSign className="h-4 w-4" />;
      case 'number': return <Hash className="h-4 w-4" />;
      case 'time': return <Clock className="h-4 w-4" />;
      case 'boolean': return <CheckCircle className="h-4 w-4" />;
      case 'ratio': return <TrendingUp className="h-4 w-4" />;
      default: return <Target className="h-4 w-4" />;
    }
  };

  const isOnGoal = (value: string | number, goalValue: string | null, orientationRule: string | null): boolean | null => {
    if (!goalValue || !orientationRule || value === '' || value === null || value === undefined) {
      return null;
    }
    const numValue = typeof value === 'string' ? parseFloat(value) : value;
    const numGoal = parseFloat(goalValue);
    if (isNaN(numValue) || isNaN(numGoal)) return null;
    
    switch (orientationRule) {
      case 'greater_than_or_equal':
        return numValue >= numGoal;
      case 'less_than_or_equal':
        return numValue <= numGoal;
      case 'equal_to':
        return numValue === numGoal;
      default:
        return null;
    }
  };

  const getInputClass = (value: string, goalValue: string | null, orientationRule: string | null): string => {
    const onGoal = isOnGoal(value, goalValue, orientationRule);
    if (onGoal === null) return "h-9 text-center text-sm";
    if (onGoal) {
      return "h-9 text-center text-sm bg-green-100 dark:bg-green-900/30 border-green-500 dark:border-green-600 text-green-900 dark:text-green-100 font-medium";
    } else {
      return "h-9 text-center text-sm bg-red-100 dark:bg-red-900/30 border-red-500 dark:border-red-600 text-red-900 dark:text-red-100 font-medium";
    }
  };

  // Helper to get UTC date key (yyyy-MM-dd) from a UTC Date
  const getUTCDateKey = (date: Date): string => {
    return date.toISOString().slice(0, 10);
  };
  
  // Helper to convert UTC date to a local-friendly date for display formatting
  // This ensures format() shows the same date as the UTC key, not shifted by timezone
  const toLocalDisplayDate = (utcDate: Date): Date => {
    return new Date(utcDate.getTime() + utcDate.getTimezoneOffset() * 60000);
  };

  const generateDatePeriods = (period: string, count: number = 10) => {
    // Use UTC to match database storage
    const now = new Date();
    const todayUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    
    switch (period) {
      case 'daily':
        return Array.from({ length: count }, (_, i) => {
          const date = new Date(Date.UTC(todayUTC.getUTCFullYear(), todayUTC.getUTCMonth(), todayUTC.getUTCDate() - i));
          const displayDate = toLocalDisplayDate(date);
          return {
            date,
            dateKey: getUTCDateKey(date),
            displayDate: format(displayDate, 'MMM d')
          };
        });
      case 'weekly':
        return Array.from({ length: count }, (_, i) => {
          const targetDate = new Date(Date.UTC(todayUTC.getUTCFullYear(), todayUTC.getUTCMonth(), todayUTC.getUTCDate() - (i * 7)));
          const displayTargetDate = toLocalDisplayDate(targetDate);
          const weekStart = startOfWeek(displayTargetDate, { weekStartsOn: 1 });
          const weekEnd = endOfWeek(displayTargetDate, { weekStartsOn: 1 });
          const weekStartUTC = new Date(Date.UTC(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate()));
          return {
            date: weekStartUTC,
            dateKey: getUTCDateKey(weekStartUTC),
            displayDate: format(weekStart, 'MMM d') + ' - ' + format(weekEnd, 'd')
          };
        });
      case 'monthly':
        return Array.from({ length: count }, (_, i) => {
          const targetDate = new Date(Date.UTC(todayUTC.getUTCFullYear(), todayUTC.getUTCMonth() - i, 1));
          const displayDate = toLocalDisplayDate(targetDate);
          return {
            date: targetDate,
            dateKey: getUTCDateKey(targetDate),
            displayDate: format(displayDate, 'MMM yyyy')
          };
        });
      case 'quarterly':
        return Array.from({ length: count }, (_, i) => {
          const targetMonth = todayUTC.getUTCMonth() - (i * 3);
          const targetYear = todayUTC.getUTCFullYear() + Math.floor(targetMonth / 12);
          const normalizedMonth = ((targetMonth % 12) + 12) % 12;
          const quarterStartMonth = Math.floor(normalizedMonth / 3) * 3;
          const quarterStart = new Date(Date.UTC(targetYear, quarterStartMonth, 1));
          return {
            date: quarterStart,
            dateKey: getUTCDateKey(quarterStart),
            displayDate: 'Q' + Math.ceil((quarterStart.getUTCMonth() + 1) / 3) + ' ' + quarterStart.getUTCFullYear()
          };
        });
      case 'annual':
        return Array.from({ length: count }, (_, i) => {
          const yearStart = new Date(Date.UTC(todayUTC.getUTCFullYear() - i, 0, 1));
          return {
            date: yearStart,
            dateKey: getUTCDateKey(yearStart),
            displayDate: yearStart.getUTCFullYear().toString()
          };
        });
      default:
        return [];
    }
  };

  const getPeriodBounds = (dateStr: string, period: string) => {
    const [year, month, day] = dateStr.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    
    let startDate: Date;
    let endDate: Date;
    
    switch (period) {
      case 'daily':
        startDate = startOfDay(date);
        endDate = endOfDay(date);
        break;
      case 'weekly':
        startDate = startOfWeek(date, { weekStartsOn: 1 });
        endDate = endOfWeek(date, { weekStartsOn: 1 });
        break;
      case 'monthly':
        startDate = startOfMonth(date);
        endDate = endOfMonth(date);
        break;
      case 'quarterly':
        startDate = startOfQuarter(date);
        endDate = endOfQuarter(date);
        break;
      case 'annual':
        startDate = startOfYear(date);
        endDate = endOfYear(date);
        break;
      default:
        startDate = startOfDay(date);
        endDate = endOfDay(date);
    }
    
    const formatLocalISO = (d: Date) => {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}T00:00:00.000Z`;
    };
    
    return {
      start: formatLocalISO(startDate),
      end: formatLocalISO(endDate)
    };
  };

  const { data: scorecards, isLoading } = useQuery<Scorecard[]>({
    queryKey: [`/api/goals/${goalId}/scorecards`],
    enabled: !!goalId,
  });

  const { data: assignments = {}, refetch: refetchAssignments } = useQuery<{ [scorecardId: string]: any[] }>({
    queryKey: [`/api/goal-scorecard-assignments`, goalId],
    queryFn: async () => {
      if (!scorecards?.length) return {};
      const assignmentPromises = scorecards.map(async (scorecard) => {
        const response = await fetch(`/api/scorecards/${scorecard.id}/assignments`);
        if (response.ok) {
          const data = await response.json();
          return { [scorecard.id]: data };
        }
        return { [scorecard.id]: [] };
      });
      const results = await Promise.all(assignmentPromises);
      return Object.assign({}, ...results);
    },
    enabled: !!scorecards && scorecards.length > 0,
  });

  const { data: entries = {} } = useQuery<{ [scorecardId: string]: ScorecardEntry[] }>({
    queryKey: ['/api/scorecards', 'entries', goalId],
    queryFn: async () => {
      if (!scorecards?.length) return {};
      const entryPromises = scorecards.map(async (scorecard) => {
        const response = await fetch(`/api/scorecards/${scorecard.id}/entries`);
        if (response.ok) {
          const data = await response.json();
          return { [scorecard.id]: data };
        }
        return { [scorecard.id]: [] };
      });
      const results = await Promise.all(entryPromises);
      return Object.assign({}, ...results);
    },
    enabled: !!scorecards && scorecards.length > 0,
  });

  const { data: userLineItems = [] } = useQuery<ScorecardLineItem[]>({
    queryKey: [`/api/users/${user?.id}/scorecard-line-items`],
    enabled: !!user?.id,
  });

  const createScorecardMutation = useMutation({
    mutationFn: async (data: any) => {
      return await apiRequest("POST", "/api/scorecards", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/scorecards`] });
      setShowCreateCard(false);
      setQuickScorecardName("");
      toast({
        title: "Success",
        description: "Scorecard created successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create scorecard",
        variant: "destructive",
      });
    },
  });

  const deleteScorecardMutation = useMutation({
    mutationFn: async (scorecardId: string) => {
      await apiRequest("DELETE", `/api/scorecards/${scorecardId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/scorecards`] });
      toast({
        title: "Success",
        description: "Scorecard deleted successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete scorecard",
        variant: "destructive",
      });
    },
  });

  const createLineItemMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await apiRequest("POST", "/api/scorecard-line-items", data);
      return await response.json();
    },
    onSuccess: async (newLineItem: any) => {
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/scorecard-line-items`] });
      
      if (selectedScorecard && newLineItem?.id) {
        try {
          await apiRequest("POST", `/api/scorecards/${selectedScorecard.id}/assignments`, { 
            lineItemIds: [newLineItem.id] 
          });
          queryClient.invalidateQueries({ queryKey: [`/api/goal-scorecard-assignments`, goalId] });
          await refetchAssignments();
          toast({
            title: "Success",
            description: "Measurable created and added to scorecard",
          });
        } catch (error) {
          toast({
            title: "Error",
            description: "Measurable created but failed to assign to scorecard",
            variant: "destructive",
          });
        }
      }
      
      setShowCreateMeasurable(false);
      setNewMeasurable({
        name: "",
        description: "",
        periodInterval: "weekly",
        owner: user?.id || "",
        showTotal: true,
        showAverage: false,
        showGoal: true,
        unit: "number",
        orientation: "greater_than_or_equal",
        goalValue: "0",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create measurable",
        variant: "destructive",
      });
    },
  });

  const addLineItemsToScorecardMutation = useMutation({
    mutationFn: async ({ scorecardId, lineItemIds }: { scorecardId: string; lineItemIds: string[] }) => {
      return await apiRequest("POST", `/api/scorecards/${scorecardId}/assignments`, { lineItemIds });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goal-scorecard-assignments`, goalId] });
      toast({
        title: "Success",
        description: "Measurables added to scorecard",
      });
      setShowAddExisting(false);
      setSelectedLineItems([]);
      setShowMeasurableOptions(false);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to add measurables to scorecard",
        variant: "destructive",
      });
    },
  });

  const saveEntryMutation = useMutation({
    mutationFn: async (entryData: any) => {
      return await apiRequest("POST", `/api/scorecard-entries`, entryData);
    },
    onSuccess: (response, variables) => {
      // Use ISO string slice to avoid timezone conversion issues
      const dateKey = typeof variables.periodStart === 'string'
        ? variables.periodStart.slice(0, 10)
        : new Date(variables.periodStart).toISOString().slice(0, 10);
      const entryKey = `${variables.lineItemId}-${dateKey}`;
      
      setDirtyFields(prev => {
        const newDirty = { ...prev };
        delete newDirty[entryKey];
        return newDirty;
      });
      
      // Clear the saved entry from dailyData so it comes from database
      setDailyData(prev => {
        const newData = { ...prev };
        delete newData[entryKey];
        return newData;
      });
      
      if (selectedScorecard) {
        queryClient.invalidateQueries({ queryKey: ['/api/scorecards', 'entries', goalId] });
      }
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to save entry",
        variant: "destructive",
      });
    },
  });

  const removeAssignmentMutation = useMutation({
    mutationFn: async (assignmentId: string) => {
      await apiRequest("DELETE", `/api/scorecard-assignments/${assignmentId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goal-scorecard-assignments`, goalId] });
      queryClient.invalidateQueries({ queryKey: ['/api/scorecards', 'entries', goalId] });
      toast({
        title: "Success",
        description: "Measurable removed from scorecard",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to remove measurable from scorecard",
        variant: "destructive",
      });
    },
  });

  const debouncedSaveEntry = (scorecardId: string, lineItemId: string, periodDateKey: string, value: string, period: string) => {
    const fieldKey = `${lineItemId}-${periodDateKey}`;
    if (saveTimeoutsRef.current[fieldKey]) {
      clearTimeout(saveTimeoutsRef.current[fieldKey]);
    }
    
    const timeout = setTimeout(() => {
      // Save the value (including empty strings when user clears a field)
      // Empty values represent intentional clearing by the user
      const bounds = getPeriodBounds(periodDateKey, period);
      const trimmedValue = value.trim();
      
      saveEntryMutation.mutate({
        scorecardId,
        lineItemId,
        periodStart: bounds.start,
        periodEnd: bounds.end,
        value: trimmedValue
      });
      
      delete saveTimeoutsRef.current[fieldKey];
    }, 1000);
    
    saveTimeoutsRef.current[fieldKey] = timeout;
  };

  const handleCreateScorecard = () => {
    if (!quickScorecardName.trim()) return;
    createScorecardMutation.mutate({
      name: quickScorecardName,
      period: quickScorecardPeriod,
      teamId,
      goalId,
      isActive: true,
    });
  };

  const handleEditClick = (scorecard: Scorecard) => {
    setSelectedScorecard(scorecard);
    setShowMeasurableOptions(true);
  };

  const handleCreateNewMeasurable = () => {
    setShowMeasurableOptions(false);
    setShowCreateMeasurable(true);
  };

  const handleAddExistingMeasurable = () => {
    setShowMeasurableOptions(false);
    setShowAddExisting(true);
  };

  const handleCreateMeasurable = () => {
    createLineItemMutation.mutate({
      title: newMeasurable.name,
      description: newMeasurable.description,
      periodInterval: newMeasurable.periodInterval,
      ownerId: newMeasurable.owner,
      showTotal: newMeasurable.showTotal,
      showAverage: newMeasurable.showAverage,
      showGoal: newMeasurable.showGoal,
      unitType: newMeasurable.unit,
      orientationRule: newMeasurable.orientation,
      goalValue: newMeasurable.goalValue,
      isActive: true,
      isFormula: newMeasurable.isFormula,
      formula: newMeasurable.isFormula ? newMeasurable.formula : null,
    });
  };
  
  const addFormulaToken = (token: { type: 'measurable' | 'operator' | 'number' | 'parenthesis'; value: string; measurableId?: string; measurableTitle?: string }) => {
    setNewMeasurable({ ...newMeasurable, formula: [...newMeasurable.formula, token] });
  };
  
  const removeLastToken = () => {
    setNewMeasurable({ ...newMeasurable, formula: newMeasurable.formula.slice(0, -1) });
  };
  
  const validateFormula = (formula: typeof newMeasurable.formula) => {
    if (formula.length === 0) return { isValid: false, message: "Formula is empty" };
    let openParens = 0;
    for (let i = 0; i < formula.length; i++) {
      const token = formula[i];
      if (token.type === 'parenthesis') {
        if (token.value === '(') openParens++;
        else openParens--;
        if (openParens < 0) return { isValid: false, message: "Unbalanced parentheses" };
      }
    }
    if (openParens !== 0) return { isValid: false, message: "Unbalanced parentheses" };
    const lastToken = formula[formula.length - 1];
    if (lastToken.type === 'operator') return { isValid: false, message: "Formula cannot end with an operator" };
    const firstToken = formula[0];
    if (firstToken.type === 'operator' && firstToken.value !== '-') return { isValid: false, message: "Formula cannot start with an operator" };
    return { isValid: true, message: "Valid formula" };
  };

  const filteredLineItems = userLineItems.filter((item) => {
    const matchesSearch = item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description?.toLowerCase().includes(searchQuery.toLowerCase());
    const alreadyAdded = selectedScorecard && assignments[selectedScorecard.id]?.some((a: any) => a.lineItem.id === item.id);
    return matchesSearch && !alreadyAdded;
  });

  const getEntryValue = (scorecardId: string, lineItemId: string, dateKey: string) => {
    const scorecardEntries = entries[scorecardId] || [];
    const entry = scorecardEntries.find((e: ScorecardEntry) => {
      // periodStart comes from DB as ISO string, extract date portion
      const entryDate = String(e.periodStart).slice(0, 10);
      return e.lineItemId === lineItemId && entryDate === dateKey;
    });
    const entryKey = `${lineItemId}-${dateKey}`;
    return dailyData[entryKey] !== undefined ? dailyData[entryKey] : (entry?.value || "");
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Scorecards</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Loading scorecards...</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Target className="h-5 w-5 text-blue-400" />
          Goal Scorecards
        </CardTitle>
      </CardHeader>
      <CardContent>
    <div className="space-y-4" data-testid="goal-scorecard-section">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold">Scorecards</h3>
        <Button
          onClick={() => setShowCreateCard(!showCreateCard)}
          size="sm"
          variant={showCreateCard ? "outline" : "default"}
          data-testid="button-toggle-create-scorecard"
        >
          <Plus className="h-4 w-4 mr-2" />
          {showCreateCard ? "Cancel" : "New Scorecard"}
        </Button>
      </div>

      {showCreateCard && (
        <Card className="border-dashed border-2 border-muted-foreground/20 bg-muted/10">
          <CardContent className="p-6">
            <div className="flex flex-col gap-4">
              <div className="flex items-center space-x-2 text-muted-foreground">
                <Plus className="h-4 w-4" />
                <span className="text-sm font-medium">Quick Scorecard</span>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <Input
                    placeholder="Scorecard name..."
                    value={quickScorecardName}
                    onChange={(e) => setQuickScorecardName(e.target.value)}
                    data-testid="input-quick-scorecard-name"
                    onKeyPress={(e) => {
                      if (e.key === 'Enter') {
                        handleCreateScorecard();
                      }
                    }}
                  />
                </div>
                
                <Select value={quickScorecardPeriod} onValueChange={setQuickScorecardPeriod}>
                  <SelectTrigger data-testid="select-quick-scorecard-period">
                    <SelectValue placeholder="Period" />
                  </SelectTrigger>
                  <SelectContent>
                    {periodOptions.map(option => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex justify-end">
                <Button 
                  onClick={handleCreateScorecard}
                  disabled={!quickScorecardName.trim() || !quickScorecardPeriod || createScorecardMutation.isPending}
                  data-testid="button-create-scorecard"
                  className="min-w-24"
                >
                  {createScorecardMutation.isPending ? "Creating..." : "Create Scorecard"}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {scorecards && scorecards.length > 0 ? (
        <div className="space-y-4">
          {scorecards.map((scorecard) => (
            <Card key={scorecard.id} className="hover:shadow-md transition-shadow">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="min-w-0 flex-1">
                    <CardTitle className="text-lg font-semibold truncate">{scorecard.name}</CardTitle>
                    <div className="flex items-center flex-wrap gap-2 mt-2">
                      <Badge className={getPeriodColor(scorecard.period)} variant="secondary">
                        {scorecard.period}
                      </Badge>
                      <Badge 
                        className={scorecard.isActive ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300" : "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-300"}
                        variant="secondary"
                      >
                        {scorecard.isActive ? "Active" : "Inactive"}
                      </Badge>
                      <span className="text-sm text-muted-foreground">
                        {assignments[scorecard.id]?.length || 0} measurable{(assignments[scorecard.id]?.length || 0) !== 1 ? 's' : ''}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 ml-4 flex-shrink-0">
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={() => handleEditClick(scorecard)}
                      data-testid={`button-edit-scorecard-${scorecard.id}`}
                    >
                      <Settings className="h-4 w-4 sm:mr-1" />
                      <span className="hidden sm:inline">Edit</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (confirm(`Delete "${scorecard.name}"?`)) {
                          deleteScorecardMutation.mutate(scorecard.id);
                        }
                      }}
                      data-testid={`button-delete-scorecard-${scorecard.id}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>

              {assignments[scorecard.id] && assignments[scorecard.id].length > 0 && (
                <CardContent className="p-4">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left p-2 font-medium min-w-[200px]">Measurable</th>
                          {generateDatePeriods(scorecard.period, 5).map((period) => (
                            <th key={period.dateKey} className="text-center p-2 font-medium min-w-[100px]">
                              {period.displayDate}
                            </th>
                          ))}
                          <th className="text-center p-2 font-medium min-w-[80px]">Goal</th>
                          <th className="w-10"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {assignments[scorecard.id].map((assignment: any) => (
                          <tr key={assignment.id} className="border-b hover:bg-muted/50">
                            <td className="p-2">
                              <div className="flex items-center gap-2">
                                {getUnitIcon(assignment.lineItem.unitType)}
                                <span className="font-medium">{assignment.lineItem.title}</span>
                              </div>
                            </td>
                            {generateDatePeriods(scorecard.period, 5).map((period) => {
                              const entryKey = `${assignment.lineItem.id}-${period.dateKey}`;
                              const value = getEntryValue(scorecard.id, assignment.lineItem.id, period.dateKey);
                              return (
                                <td key={period.dateKey} className="p-2">
                                  <Input
                                    type="text"
                                    value={value}
                                    onChange={(e) => {
                                      const newValue = e.target.value;
                                      setDailyData(prev => ({ ...prev, [entryKey]: newValue }));
                                      setDirtyFields(prev => ({ ...prev, [entryKey]: true }));
                                      debouncedSaveEntry(scorecard.id, assignment.lineItem.id, period.dateKey, newValue, scorecard.period);
                                    }}
                                    className={cn(
                                      getInputClass(value, assignment.lineItem.goalValue, assignment.lineItem.orientationRule),
                                      dirtyFields[entryKey] && "border-yellow-500"
                                    )}
                                    data-testid={`input-entry-${assignment.lineItem.id}-${period.dateKey}`}
                                  />
                                </td>
                              );
                            })}
                            <td className="p-2 text-center font-medium">
                              {assignment.lineItem.goalValue || "-"}
                            </td>
                            <td className="p-2">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  if (confirm(`Remove "${assignment.lineItem.title}"?`)) {
                                    removeAssignmentMutation.mutate(assignment.id);
                                  }
                                }}
                                data-testid={`button-remove-assignment-${assignment.id}`}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              )}
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <CardContent className="p-6 text-center text-muted-foreground">
            No scorecards yet. Create one to start tracking metrics for this goal.
          </CardContent>
        </Card>
      )}

      <Dialog open={showMeasurableOptions} onOpenChange={setShowMeasurableOptions}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New Measurable</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-4">
            <Button
              onClick={handleCreateNewMeasurable}
              variant="outline"
              className="w-full justify-start h-16 text-left"
              data-testid="button-create-new-measurable"
            >
              <Plus className="h-6 w-6 mr-3" />
              <span className="text-base">Create new Measurable</span>
            </Button>
            <Button
              onClick={handleAddExistingMeasurable}
              variant="outline"
              className="w-full justify-start h-16 text-left"
              data-testid="button-add-existing-measurable"
            >
              <Plus className="h-6 w-6 mr-3" />
              <span className="text-base">Add existing Measurable</span>
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Sheet open={showCreateMeasurable} onOpenChange={setShowCreateMeasurable}>
        <SheetContent side="right" className="w-full sm:w-[540px] sm:max-w-[90vw] overflow-y-auto p-4 sm:p-6">
          <SheetHeader>
            <SheetTitle>Create New Measurable</SheetTitle>
            <SheetDescription>
              Add a new measurable to {selectedScorecard?.name}
            </SheetDescription>
          </SheetHeader>
          
          <div className="space-y-4 py-6">
            <div>
              <Label htmlFor="measurable-name">Name</Label>
              <Input
                id="measurable-name"
                value={newMeasurable.name}
                onChange={(e) => setNewMeasurable({ ...newMeasurable, name: e.target.value })}
                placeholder="e.g., Monthly Revenue"
                data-testid="input-measurable-name"
              />
            </div>

            <div>
              <Label htmlFor="measurable-description">Description</Label>
              <Textarea
                id="measurable-description"
                value={newMeasurable.description}
                onChange={(e) => setNewMeasurable({ ...newMeasurable, description: e.target.value })}
                placeholder="Optional description"
                data-testid="textarea-measurable-description"
              />
            </div>

            <div>
              <Label htmlFor="measurable-period">Period</Label>
              <Select 
                value={newMeasurable.periodInterval} 
                onValueChange={(value) => setNewMeasurable({ ...newMeasurable, periodInterval: value })}
              >
                <SelectTrigger data-testid="select-measurable-period">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {periodOptions.map(option => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="measurable-unit">Unit Type</Label>
              <Select 
                value={newMeasurable.unit} 
                onValueChange={(value) => setNewMeasurable({ ...newMeasurable, unit: value })}
              >
                <SelectTrigger data-testid="select-measurable-unit">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="number">Number</SelectItem>
                  <SelectItem value="currency">Currency</SelectItem>
                  <SelectItem value="percentage">Percentage</SelectItem>
                  <SelectItem value="time">Time</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="measurable-goal">Goal Value</Label>
              <Input
                id="measurable-goal"
                type="number"
                value={newMeasurable.goalValue}
                onChange={(e) => setNewMeasurable({ ...newMeasurable, goalValue: e.target.value })}
                placeholder="e.g., 100"
                data-testid="input-measurable-goal"
              />
            </div>

            <div>
              <Label htmlFor="measurable-orientation">Orientation Rule</Label>
              <Select 
                value={newMeasurable.orientation} 
                onValueChange={(value) => setNewMeasurable({ ...newMeasurable, orientation: value })}
              >
                <SelectTrigger data-testid="select-measurable-orientation">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="greater_than_or_equal">Greater than or equal to goal</SelectItem>
                  <SelectItem value="less_than_or_equal">Less than or equal to goal</SelectItem>
                  <SelectItem value="equal_to">Equal to goal</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Formula Builder Section */}
            <div className="space-y-4 border-t border-orange-500 pt-6 mt-6 bg-orange-100 dark:bg-orange-900 p-4 rounded-lg">
              <h3 className="text-lg font-semibold text-orange-700 dark:text-orange-300">Formula Builder</h3>
              <div className="flex items-center justify-between bg-white dark:bg-slate-800 p-4 rounded-lg border border-orange-300">
                <div className="flex items-center gap-3">
                  <button 
                    type="button"
                    className={cn(
                      "relative w-12 h-6 rounded-full cursor-pointer transition-colors",
                      newMeasurable.isFormula ? "bg-orange-500" : "bg-gray-300 dark:bg-gray-600"
                    )}
                    onClick={() => {
                      const newIsFormula = !newMeasurable.isFormula;
                      setNewMeasurable({ 
                        ...newMeasurable, 
                        isFormula: newIsFormula,
                        formula: newIsFormula ? newMeasurable.formula : []
                      });
                      if (!newIsFormula) {
                        setShowFormulaNumberInput(false);
                        setShowFormulaMeasurableSelector(false);
                      }
                    }}
                  >
                    <div 
                      className={cn(
                        "absolute top-1 w-4 h-4 bg-white rounded-full transition-all shadow",
                        newMeasurable.isFormula ? "left-7" : "left-1"
                      )}
                    />
                  </button>
                  <div>
                    <p className="font-medium">Enable Formula Builder</p>
                    <p className="text-sm text-muted-foreground">Build a custom formula with other Measurables</p>
                  </div>
                </div>
              </div>
              
              {newMeasurable.isFormula && (
                <div className="space-y-4 bg-orange-50 dark:bg-orange-950/20 rounded-lg p-4">
                  {/* Formula Buttons */}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="border-orange-200 hover:bg-orange-100 dark:border-orange-800"
                      onClick={() => setShowFormulaMeasurableSelector(true)}
                    >
                      Measurable
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="border-orange-200 hover:bg-orange-100 dark:border-orange-800"
                      onClick={() => setShowFormulaNumberInput(true)}
                    >
                      Number
                    </Button>
                    <div className="w-px h-6 bg-border self-center" />
                    <Button type="button" variant="outline" size="sm" className="w-9 border-orange-200 hover:bg-orange-100 dark:border-orange-800" onClick={() => addFormulaToken({ type: 'operator', value: '+' })}>+</Button>
                    <Button type="button" variant="outline" size="sm" className="w-9 border-orange-200 hover:bg-orange-100 dark:border-orange-800" onClick={() => addFormulaToken({ type: 'operator', value: '-' })}>-</Button>
                    <Button type="button" variant="outline" size="sm" className="w-9 border-orange-200 hover:bg-orange-100 dark:border-orange-800" onClick={() => addFormulaToken({ type: 'operator', value: '*' })}>×</Button>
                    <Button type="button" variant="outline" size="sm" className="w-9 border-orange-200 hover:bg-orange-100 dark:border-orange-800" onClick={() => addFormulaToken({ type: 'operator', value: '/' })}>÷</Button>
                    <div className="w-px h-6 bg-border self-center" />
                    <Button type="button" variant="outline" size="sm" className="w-9 border-orange-200 hover:bg-orange-100 dark:border-orange-800" onClick={() => addFormulaToken({ type: 'parenthesis', value: '(' })}>(</Button>
                    <Button type="button" variant="outline" size="sm" className="w-9 border-orange-200 hover:bg-orange-100 dark:border-orange-800" onClick={() => addFormulaToken({ type: 'parenthesis', value: ')' })}>)</Button>
                    <div className="w-px h-6 bg-border self-center" />
                    <Button type="button" variant="outline" size="sm" className="border-orange-200 hover:bg-orange-100 dark:border-orange-800" onClick={removeLastToken} disabled={newMeasurable.formula.length === 0}>
                      <X className="h-4 w-4 mr-1" /> Undo
                    </Button>
                  </div>
                  
                  {/* Number Input Popover */}
                  {showFormulaNumberInput && (
                    <div className="flex items-center gap-2 p-3 bg-white dark:bg-slate-800 rounded-lg border border-orange-300">
                      <Input
                        type="number"
                        placeholder="Enter number..."
                        value={formulaNumberValue}
                        onChange={(e) => setFormulaNumberValue(e.target.value)}
                        className="w-32"
                        autoFocus
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          if (formulaNumberValue.trim()) {
                            addFormulaToken({ type: 'number', value: formulaNumberValue.trim() });
                            setFormulaNumberValue("");
                            setShowFormulaNumberInput(false);
                          }
                        }}
                      >
                        Add
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => { setShowFormulaNumberInput(false); setFormulaNumberValue(""); }}>
                        Cancel
                      </Button>
                    </div>
                  )}
                  
                  {/* Formula Display */}
                  <div className="min-h-[60px] p-4 bg-white dark:bg-slate-800 rounded-lg border-2 border-dashed border-orange-300 flex flex-wrap items-center gap-2">
                    {newMeasurable.formula.length > 0 ? (
                      newMeasurable.formula.map((token, index) => {
                        if (token.type === 'measurable') {
                          return (
                            <Badge key={index} variant="secondary" className="bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300 px-3 py-1">
                              {token.measurableTitle || token.value}
                            </Badge>
                          );
                        } else if (token.type === 'number') {
                          return (
                            <Badge key={index} variant="secondary" className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300 px-3 py-1">
                              {token.value}
                            </Badge>
                          );
                        } else if (token.type === 'parenthesis') {
                          return (
                            <span key={index} className="text-xl font-bold text-orange-600">
                              {token.value}
                            </span>
                          );
                        } else {
                          return (
                            <span key={index} className="text-lg font-medium">
                              {token.value}
                            </span>
                          );
                        }
                      })
                    ) : (
                      <p className="text-muted-foreground text-sm">Click buttons above to build your formula</p>
                    )}
                  </div>
                  
                  {/* Validation Status */}
                  {newMeasurable.formula.length > 0 && (
                    <div className="flex items-center gap-2">
                      {(() => {
                        const validation = validateFormula(newMeasurable.formula);
                        return validation.isValid ? (
                          <>
                            <CheckCircle className="h-4 w-4 text-green-600" />
                            <span className="text-sm text-green-600">{validation.message}</span>
                          </>
                        ) : (
                          <>
                            <X className="h-4 w-4 text-destructive" />
                            <span className="text-sm text-destructive">{validation.message}</span>
                          </>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button
                variant="outline"
                onClick={() => setShowCreateMeasurable(false)}
                data-testid="button-cancel-measurable"
              >
                Cancel
              </Button>
              <Button
                onClick={handleCreateMeasurable}
                disabled={!newMeasurable.name.trim() || createLineItemMutation.isPending}
                data-testid="button-save-measurable"
              >
                {createLineItemMutation.isPending ? "Creating..." : "Create Measurable"}
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
      
      {/* Measurable Picker Dialog for Formula Builder */}
      <MeasurablePickerDialog
        open={showFormulaMeasurableSelector}
        onOpenChange={setShowFormulaMeasurableSelector}
        onSelect={(item) => {
          addFormulaToken({
            type: 'measurable',
            value: item.id,
            measurableId: item.id,
            measurableTitle: item.title,
          });
        }}
        selectedIds={newMeasurable.formula.filter(t => t.type === 'measurable').map(t => t.measurableId || '')}
      />

      <Sheet open={showAddExisting} onOpenChange={setShowAddExisting}>
        <SheetContent side="right" className="w-full sm:w-[540px] sm:max-w-[90vw] overflow-y-auto p-4 sm:p-6">
          <SheetHeader>
            <SheetTitle>Select Existing Measurables</SheetTitle>
            <SheetDescription>
              Choose measurables to add to {selectedScorecard?.name}
            </SheetDescription>
          </SheetHeader>
          
          <div className="space-y-4 py-6">
            <Input
              placeholder="Search measurables..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              data-testid="input-search-measurables"
            />
            
            <ScrollArea className="h-[400px] border rounded-lg p-4">
              <div className="space-y-2">
                {filteredLineItems.length > 0 ? (
                  filteredLineItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start space-x-3 p-3 rounded-lg hover:bg-muted cursor-pointer"
                      onClick={() => {
                        if (selectedLineItems.includes(item.id)) {
                          setSelectedLineItems(selectedLineItems.filter(id => id !== item.id));
                        } else {
                          setSelectedLineItems([...selectedLineItems, item.id]);
                        }
                      }}
                      data-testid={`measurable-item-${item.id}`}
                    >
                      <Checkbox
                        checked={selectedLineItems.includes(item.id)}
                        onCheckedChange={() => {}}
                      />
                      <div className="flex-1">
                        <p className="font-medium">{item.title}</p>
                        {item.description && (
                          <p className="text-sm text-muted-foreground">{item.description}</p>
                        )}
                        <div className="flex gap-2 mt-1">
                          <Badge variant="secondary" className="text-xs">
                            {item.unitType}
                          </Badge>
                          <Badge variant="secondary" className="text-xs">
                            Goal: {item.goalValue}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-center text-muted-foreground py-8">
                    {userLineItems.length === 0 
                      ? "No measurables found. Create one first."
                      : "No matching measurables found."}
                  </p>
                )}
              </div>
            </ScrollArea>

            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setShowAddExisting(false)}
                data-testid="button-cancel-add-existing"
              >
                Cancel
              </Button>
              <Button
                onClick={() => {
                  if (selectedScorecard) {
                    addLineItemsToScorecardMutation.mutate({
                      scorecardId: selectedScorecard.id,
                      lineItemIds: selectedLineItems
                    });
                  }
                }}
                disabled={selectedLineItems.length === 0 || addLineItemsToScorecardMutation.isPending}
                data-testid="button-add-selected-measurables"
              >
                {addLineItemsToScorecardMutation.isPending ? "Adding..." : `Add ${selectedLineItems.length} Measurable${selectedLineItems.length !== 1 ? 's' : ''}`}
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
      </CardContent>
    </Card>
  );
}

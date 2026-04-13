import { useState, useEffect, useRef, useMemo, useCallback, memo, type ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation, Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { ClipboardList, Plus, Eye, Trash2, Settings, BarChart3, X, Target, TrendingUp, DollarSign, Hash, Percent, Clock, CheckCircle, MoreHorizontal, User, GripVertical, ArrowDownAZ, ArrowUpAZ, Copy, Sparkles, RefreshCw, ChevronDown, ChevronUp, Pencil } from "lucide-react";
import { Scorecard, ScorecardLineItem, ScorecardEntry } from "@shared/schema";
import { format, subDays, subWeeks, subMonths, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfDay, endOfDay, startOfQuarter, endOfQuarter, startOfYear, endOfYear } from "date-fns";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { useTeam } from "@/contexts/team-context";
import { cn } from "@/lib/utils";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { AllMeasurablesModal } from "@/components/all-measurables-modal";
import { MeasurablePickerDialog } from "@/components/measurable-picker-dialog";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

// Sortable wrapper component for individual scorecard
function SortableScorecardWrapper({ 
  scorecard, 
  children 
}: { 
  scorecard: Scorecard; 
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: scorecard.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="flex gap-2 items-start">
      <button
        {...attributes}
        {...listeners}
        className="cursor-grab active:cursor-grabbing p-2 hover:bg-muted rounded touch-none mt-4 flex-shrink-0"
        data-testid={`drag-handle-${scorecard.id}`}
      >
        <GripVertical className="h-5 w-5 text-muted-foreground" />
      </button>
      <div className="flex-1 min-w-0">
        {children}
      </div>
    </div>
  );
}

// Sortable wrapper component for individual line item (measurable) in a table row
function SortableLineItemRow({ 
  assignment, 
  children 
}: { 
  assignment: any; 
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: assignment.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <tr ref={setNodeRef} style={style} className="border-b hover:bg-muted/50 group">
      <td className="p-3 text-center sticky left-0 z-30 bg-card group-hover:bg-muted/50">
        <button
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing p-1 hover:bg-muted rounded touch-none"
          data-testid={`drag-handle-line-item-${assignment.id}`}
        >
          <GripVertical className="h-4 w-4 text-muted-foreground" />
        </button>
      </td>
      {children}
    </tr>
  );
}

// Sortable wrapper component for mobile card view
function SortableMobileCard({ 
  assignment, 
  children 
}: { 
  assignment: any; 
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: assignment.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="border rounded-lg p-4 space-y-3 bg-card">
      <div className="flex items-start gap-2">
        <button
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing p-1 hover:bg-muted rounded touch-none flex-shrink-0"
          data-testid={`drag-handle-mobile-${assignment.id}`}
        >
          <GripVertical className="h-5 w-5 text-muted-foreground" />
        </button>
        <div className="flex-1 min-w-0 space-y-3">
          {children}
        </div>
      </div>
    </div>
  );
}

const formatMetricValue = (value: number | string, unitType: string | null): string => {
  const numValue = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(numValue)) return '—';
  
  switch (unitType) {
    case 'currency':
      return new Intl.NumberFormat('en-US', { 
        style: 'currency', 
        currency: 'USD',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
      }).format(numValue);
    case 'percentage':
      return `${numValue.toFixed(1).replace(/\.0$/, '')}%`;
    default:
      return new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
      }).format(numValue);
  }
};

const formatCellDisplayValue = (value: string | number, unitType: string | null): string => {
  if (value === '' || value === null || value === undefined) return '';
  const numValue = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(numValue)) return String(value);
  return formatMetricValue(numValue, unitType);
};

const isOnGoal = (value: string | number, goalValue: string | null, orientationRule: string | null): boolean | null => {
  if (!goalValue || !orientationRule || value === '' || value === null || value === undefined) {
    return null;
  }
  
  const numValue = typeof value === 'string' ? parseFloat(value) : value;
  const numGoal = parseFloat(goalValue);
  
  if (isNaN(numValue) || isNaN(numGoal)) {
    return null;
  }
  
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
  
  if (onGoal === null) {
    return "h-9 text-center text-sm";
  }
  
  if (onGoal) {
    return "h-9 text-center text-sm bg-green-100 dark:bg-green-900/30 border-green-500 dark:border-green-600 text-green-900 dark:text-green-100 font-medium";
  } else {
    return "h-9 text-center text-sm bg-red-100 dark:bg-red-900/30 border-red-500 dark:border-red-600 text-red-900 dark:text-red-100 font-medium";
  }
};

const MemoizedScorecardCell = memo(function MemoizedScorecardCell({
  lineItemId, dateKey, value, unitType, goalValue, orientationRule,
  isCalculated, isFormulaMetric, scorecardId, period,
  onValueChange, isEditable, testIdPrefix, className: extraClassName
}: {
  lineItemId: string; dateKey: string; value: string;
  unitType: string | null; goalValue: string | null; orientationRule: string | null;
  isCalculated: boolean; isFormulaMetric: boolean;
  scorecardId: string; period: string;
  onValueChange: (lineItemId: string, dateKey: string, value: string, scorecardId: string, period: string) => void;
  isEditable: boolean; testIdPrefix: string;
  className?: string;
}) {
  const [localValue, setLocalValue] = useState(value);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setLocalValue(value);
    }
  }, [value, isFocused]);

  const displayValue = isFocused || !localValue ? localValue : formatCellDisplayValue(localValue, unitType);

  if (isCalculated) {
    return (
      <div 
        className={cn(
          "text-center text-sm min-h-[2rem] flex items-center justify-center rounded-md px-2",
          getInputClass(value, goalValue, orientationRule).replace('h-9', ''),
          "bg-muted/50",
          extraClassName
        )}
        title={isFormulaMetric ? "Calculated from formula" : "Calculated from daily entries"}
      >
        {value ? formatCellDisplayValue(value, unitType) : '—'}
      </div>
    );
  }

  const baseClass = getInputClass(localValue, goalValue, orientationRule);
  const inputClass = extraClassName ? baseClass.replace('h-9', '') : baseClass;

  return (
    <Input
      type="text"
      value={displayValue}
      onChange={(e) => {
        const rawValue = e.target.value;
        const sanitized = rawValue.replace(/[^0-9.\-]/g, '');
        setLocalValue(sanitized);
        onValueChange(lineItemId, dateKey, sanitized, scorecardId, period);
      }}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
      className={cn(inputClass, extraClassName)}
      placeholder="0"
      disabled={!isEditable}
      readOnly={!isEditable}
      data-testid={`${testIdPrefix}-${lineItemId}-${dateKey}`}
    />
  );
});

export default function ScorecardsPage({ embedded = false, teamId: propTeamId }: { embedded?: boolean; teamId?: string } = {}) {
  const [location, setLocation] = useLocation();
  const { user } = useAuth();
  const { selectedTeamId: ctxTeamId, teams, handleTeamChange } = useTeam();
  const selectedTeamId = propTeamId || ctxTeamId;
  const [showCreateCard, setShowCreateCard] = useState(false);
  const [quickScorecardName, setQuickScorecardName] = useState("");
  const [quickScorecardPeriod, setQuickScorecardPeriod] = useState("weekly");
  const [periodFilter, setPeriodFilter] = useState<string>("all");
  const [periodCount, setPeriodCount] = useState<number>(10);
  
  // Modal and form states
  const [selectedScorecard, setSelectedScorecard] = useState<Scorecard | null>(null);
  const [showMeasurableOptions, setShowMeasurableOptions] = useState(false);
  const [showCreateMeasurable, setShowCreateMeasurable] = useState(false);
  const [showAddExisting, setShowAddExisting] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLineItems, setSelectedLineItems] = useState<string[]>([]);
  const [selectedAssignments, setSelectedAssignments] = useState<string[]>([]);
  const [selectAllMode, setSelectAllMode] = useState(false);
  
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  // Helper to get UTC date key (yyyy-MM-dd) from a UTC Date
  const getUTCDateKey = (date: Date): string => {
    return date.toISOString().slice(0, 10);
  };
  
  // Helper to convert UTC date to a local-friendly date for display formatting
  // This ensures format() shows the same date as the UTC key, not shifted by timezone
  const toLocalDisplayDate = (utcDate: Date): Date => {
    return new Date(utcDate.getTime() + utcDate.getTimezoneOffset() * 60000);
  };

  // Generate date periods based on scorecard type - using UTC for consistency with database
  const generateDatePeriods = (period: string, count: number = 10) => {
    // Get today's date in UTC to match database storage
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
          // Calculate week boundaries based on UTC today
          const targetDate = new Date(Date.UTC(todayUTC.getUTCFullYear(), todayUTC.getUTCMonth(), todayUTC.getUTCDate() - (i * 7)));
          const displayTargetDate = toLocalDisplayDate(targetDate);
          const weekStart = startOfWeek(displayTargetDate, { weekStartsOn: 1 });
          const weekEnd = endOfWeek(displayTargetDate, { weekStartsOn: 1 });
          // Convert back to UTC for key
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
        // Default to daily
        return Array.from({ length: count }, (_, i) => {
          const date = new Date(Date.UTC(todayUTC.getUTCFullYear(), todayUTC.getUTCMonth(), todayUTC.getUTCDate() - i));
          const displayDate = toLocalDisplayDate(date);
          return {
            date,
            dateKey: getUTCDateKey(date),
            displayDate: format(displayDate, 'MMM d')
          };
        });
    }
  };

  // Daily data state for each scorecard
  const [dailyData, setDailyData] = useState<{[key: string]: string}>({});
  
  // Debounced save for scorecard entries - use ref to store multiple timeouts per field
  const saveTimeoutsRef = useRef<Record<string, NodeJS.Timeout>>({});
  
  // State for dropdown menus
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  
  // Change owner state
  const [showChangeOwner, setShowChangeOwner] = useState(false);
  const [selectedAssignmentForOwnerChange, setSelectedAssignmentForOwnerChange] = useState<any>(null);
  
  // Copy metric state
  const [showCopyMetric, setShowCopyMetric] = useState(false);
  const [lineItemToCopy, setLineItemToCopy] = useState<any>(null);
  const [copyTargetScorecards, setCopyTargetScorecards] = useState<string[]>([]);
  const [copyPeriodOverride, setCopyPeriodOverride] = useState<string>("");
  
  // Delete confirmation state
  const [scorecardToDelete, setScorecardToDelete] = useState<Scorecard | null>(null);
  
  // AI Summary state
  const [aiSummary, setAiSummary] = useState<string>("");
  const [showAiSummary, setShowAiSummary] = useState(true);
  
  // Metric definition view state
  const [selectedMetricForDefinition, setSelectedMetricForDefinition] = useState<any>(null);
  
  // Formula token type for formula builder
  type FormulaToken = 
    | { type: 'measurable'; id: string; title: string }
    | { type: 'number'; value: string }
    | { type: 'operator'; value: '+' | '-' | '*' | '/' }
    | { type: 'parenthesis'; value: '(' | ')' };

  // Edit measurable state
  const [showEditMeasurable, setShowEditMeasurable] = useState(false);
  const [editingLineItem, setEditingLineItem] = useState<any>(null);
  const [editFormData, setEditFormData] = useState({
    title: "",
    description: "",
    ownerId: "",
    unitType: "number",
    periodInterval: "weekly",
    orientationRule: "greater_than_or_equal",
    goalValue: "",
    showTotal: true,
    showAverage: false,
    showGoal: true,
    isFormula: false,
    formula: [] as FormulaToken[],
    allowManualOverride: false,
  });
  
  // Drag and drop sensors for line items
  const lineItemSensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );
  
  const saveEntryMutation = useMutation({
    mutationFn: async (entryData: any) => {
      // Use upsert endpoint - backend will handle update vs create
      return await apiRequest("POST", `/api/scorecard-entries`, entryData);
    },
    onSuccess: (response, variables) => {
      const dateKey = variables.periodStart.slice(0, 10);
      const entryKey = `${variables.lineItemId}-${dateKey}`;
      
      setDailyData(prev => {
        const newData = { ...prev };
        delete newData[entryKey];
        return newData;
      });
      
      queryClient.invalidateQueries({ queryKey: ['/api/scorecards', 'entries'] });
    },
    onError: (error) => {
      console.error("Failed to save entry:", error);
      toast({
        title: "Error",
        description: "Failed to save entry",
        variant: "destructive",
      });
    },
  });
  
  const getPeriodBounds = (dateStr: string, period: string) => {
    // Parse date string as local time and return ISO strings that preserve the local date
    // dateStr format is 'yyyy-MM-dd' (e.g., '2024-10-22')
    const [year, month, day] = dateStr.split('-').map(Number);
    const date = new Date(year, month - 1, day); // month is 0-indexed
    
    let startDate: Date;
    let endDate: Date;
    
    switch (period) {
      case 'daily':
        startDate = startOfDay(date);
        endDate = endOfDay(date);
        break;
      case 'weekly':
        startDate = startOfWeek(date, { weekStartsOn: 1 }); // Monday start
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
    
    // Format as ISO string using UTC methods to match the 'Z' suffix
    // This ensures the date stored matches what we expect when retrieved
    const formatLocalISO = (d: Date) => {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      // Use UTC midnight for consistency (00:00:00)
      return `${year}-${month}-${day}T00:00:00.000Z`;
    };
    
    return {
      start: formatLocalISO(startDate),
      end: formatLocalISO(endDate)
    };
  };
  
  const debouncedSaveEntry = (scorecardId: string, lineItemId: string, periodDateKey: string, value: string, period: string) => {
    // Create unique key for this specific field to avoid race conditions
    const fieldKey = `${lineItemId}-${periodDateKey}`;
    
    // Clear any existing timeout for this specific field
    if (saveTimeoutsRef.current[fieldKey]) {
      clearTimeout(saveTimeoutsRef.current[fieldKey]);
    }
    
    // Set new timeout for this specific field
    const timeout = setTimeout(() => {
      // Save the value (including empty strings when user clears a field)
      // Empty values represent intentional clearing by the user
      const bounds = getPeriodBounds(periodDateKey, period);
      const trimmedValue = value.trim();
      
      console.log(`Saving entry for period ${periodDateKey}, lineItem ${lineItemId}:`, {
        periodStart: bounds.start,
        periodEnd: bounds.end,
        value: trimmedValue
      });
      
      saveEntryMutation.mutate({
        scorecardId,
        lineItemId, 
        periodStart: bounds.start,
        periodEnd: bounds.end,
        value: trimmedValue
      });
      
      // Clean up this timeout reference after execution
      delete saveTimeoutsRef.current[fieldKey];
    }, 1000); // Save after 1 second of no typing
    
    // Store timeout for this specific field
    saveTimeoutsRef.current[fieldKey] = timeout;
  };
  
  const handleCellValueChange = useCallback((lineItemId: string, dateKey: string, value: string, scorecardId: string, period: string) => {
    const fieldKey = `${lineItemId}-${dateKey}`;
    setDailyData(prev => ({
      ...prev,
      [fieldKey]: value
    }));
    debouncedSaveEntry(scorecardId, lineItemId, dateKey, value, period);
  }, []);

  // Remove assignment mutation
  const removeAssignmentMutation = useMutation({
    mutationFn: async (assignmentId: string) => {
      await apiRequest("DELETE", `/api/scorecard-assignments/${assignmentId}`);
    },
    onSuccess: () => {
      // Invalidate queries to refresh the data
      if (selectedScorecard) {
        queryClient.invalidateQueries({ queryKey: [`/api/scorecards/${selectedScorecard.id}/assignments`] });
        queryClient.invalidateQueries({ queryKey: [`/api/scorecards/${selectedScorecard.id}/entries`] });
      }
      toast({
        title: "Success",
        description: "Measurable removed from scorecard",
      });
    },
    onError: (error) => {
      console.error("Failed to remove assignment:", error);
      toast({
        title: "Error",
        description: "Failed to remove measurable from scorecard",
        variant: "destructive",
      });
    },
  });
  
  const handleRemoveAssignment = (assignmentId: string, measurableName: string) => {
    if (confirm(`Are you sure you want to remove "${measurableName}" from this scorecard? This will not delete the measurable from your database.`)) {
      removeAssignmentMutation.mutate(assignmentId);
      setOpenDropdown(null);
    }
  };

  const handleSelectAllAssignments = (scorecardId: string, checked: boolean) => {
    if (checked) {
      const scorecardAssignments = assignments[scorecardId] || [];
      setSelectedAssignments(scorecardAssignments.map((assignment: any) => assignment.id));
    } else {
      setSelectedAssignments([]);
    }
    setSelectAllMode(checked);
  };

  const handleSelectAssignment = (assignmentId: string, checked: boolean) => {
    if (checked) {
      setSelectedAssignments(prev => [...prev, assignmentId]);
    } else {
      setSelectedAssignments(prev => prev.filter(id => id !== assignmentId));
      setSelectAllMode(false);
    }
  };

  const handleBulkRemoveAssignments = () => {
    if (selectedAssignments.length === 0) return;
    
    const count = selectedAssignments.length;
    if (confirm(`Are you sure you want to remove ${count} measurable${count > 1 ? 's' : ''} from this scorecard?`)) {
      bulkDeleteAssignmentsMutation.mutate(selectedAssignments);
    }
  };

  // Bulk remove assignments mutation
  const bulkDeleteAssignmentsMutation = useMutation({
    mutationFn: async (assignmentIds: string[]) => {
      await Promise.all(
        assignmentIds.map(id => apiRequest("DELETE", `/api/scorecard-assignments/${id}`))
      );
    },
    onSuccess: () => {
      // Clear selections and refresh data
      setSelectedAssignments([]);
      setSelectAllMode(false);
      
      if (selectedScorecard) {
        queryClient.invalidateQueries({ queryKey: [`/api/scorecards/${selectedScorecard.id}/assignments`] });
        queryClient.invalidateQueries({ queryKey: [`/api/scorecards/${selectedScorecard.id}/entries`] });
      }
      toast({
        title: "Success",
        description: "Measurables removed from scorecard",
      });
    },
    onError: (error) => {
      console.error("Error removing assignments:", error);
      toast({
        title: "Error",
        description: "Failed to remove measurables from scorecard",
        variant: "destructive",
      });
    },
  });
  
  // Mutation to update line item owner
  const updateLineItemOwnerMutation = useMutation({
    mutationFn: async ({ lineItemId, ownerId }: { lineItemId: string, ownerId: string }) => {
      return await apiRequest("PATCH", `/api/scorecard-line-items/${lineItemId}`, { ownerId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/scorecard-line-items`] });
      queryClient.invalidateQueries({ queryKey: [`/api/scorecards`] });
      setShowChangeOwner(false);
      setSelectedAssignmentForOwnerChange(null);
      toast({
        title: "Success",
        description: "Measurable owner updated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update measurable owner",
        variant: "destructive",
      });
    },
  });

  // Mutation to update line item (full edit)
  const updateLineItemMutation = useMutation({
    mutationFn: async ({ lineItemId, data }: { lineItemId: string; data: any }) => {
      return await apiRequest("PATCH", `/api/scorecard-line-items/${lineItemId}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/scorecard-line-items`] });
      queryClient.invalidateQueries({ queryKey: [`/api/scorecards`] });
      queryClient.invalidateQueries({ queryKey: ['/api/company/all-scorecard-line-items'] });
      queryClient.invalidateQueries({ queryKey: ['/api/company/accessible-scorecard-line-items'] });
      scorecards.forEach(sc => {
        queryClient.invalidateQueries({ queryKey: [`/api/scorecards/${sc.id}/assignments`] });
      });
      setShowEditMeasurable(false);
      setEditingLineItem(null);
      toast({
        title: "Success",
        description: "Measurable updated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update measurable",
        variant: "destructive",
      });
    },
  });

  const handleOpenEditMeasurable = (lineItem: any) => {
    setEditingLineItem(lineItem);
    setEditFormData({
      title: lineItem.title || "",
      description: lineItem.description || "",
      ownerId: lineItem.ownerId || "",
      unitType: lineItem.unitType || "number",
      periodInterval: lineItem.periodInterval || "weekly",
      orientationRule: lineItem.orientationRule || "greater_than_or_equal",
      goalValue: lineItem.goalValue || "",
      showTotal: lineItem.showTotal !== false,
      showAverage: lineItem.showAverage === true,
      showGoal: lineItem.showGoal !== false,
      isFormula: lineItem.isFormula || false,
      formula: lineItem.formula || [],
      allowManualOverride: lineItem.allowManualOverride || false,
    });
    setShowEditFormulaNumberInput(false);
    setShowEditFormulaMeasurableSelector(false);
    setEditFormulaNumberInput("");
    setShowEditMeasurable(true);
  };

  const handleSaveEditMeasurable = () => {
    if (!editingLineItem) return;
    if (!editFormData.title.trim()) {
      toast({
        title: "Error",
        description: "Please enter a title",
        variant: "destructive",
      });
      return;
    }
    if (editFormData.isFormula) {
      const validation = validateFormula(editFormData.formula);
      if (!validation.isValid) {
        toast({
          title: "Invalid Formula",
          description: validation.message,
          variant: "destructive",
        });
        return;
      }
    }
    updateLineItemMutation.mutate({
      lineItemId: editingLineItem.id,
      data: {
        title: editFormData.title,
        description: editFormData.description || null,
        ownerId: editFormData.ownerId,
        unitType: editFormData.unitType,
        periodInterval: editFormData.periodInterval,
        orientationRule: editFormData.orientationRule,
        goalValue: editFormData.goalValue || null,
        showTotal: editFormData.showTotal,
        showAverage: editFormData.showAverage,
        showGoal: editFormData.showGoal,
        isFormula: editFormData.isFormula,
        formula: editFormData.isFormula ? editFormData.formula : null,
        allowManualOverride: editFormData.allowManualOverride,
      },
    });
  };

  // Mutation to update line item sort order
  const updateLineItemSortOrderMutation = useMutation({
    mutationFn: async ({ scorecardId, assignmentIds }: { scorecardId: string; assignmentIds: string[] }) => {
      return await apiRequest("PATCH", `/api/scorecards/${scorecardId}/assignments/reorder`, { assignmentIds });
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: [`/api/scorecards/${variables.scorecardId}/assignments`] });
      queryClient.invalidateQueries({ queryKey: [`/api/scorecard-assignments`] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update line item order",
        variant: "destructive",
      });
    },
  });

  // Unit icon helper function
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

  const getUserInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const getOwnerInfo = (ownerId: string) => {
    // Look up owner from all company users (any user in org can own a metric)
    // API returns { id, name, email }
    const owner = companyUsers.find(u => u.id === ownerId);
    if (owner) {
      return {
        id: owner.id,
        name: owner.name || owner.email || 'Unknown',
        email: owner.email,
      };
    }
    // Fallback to team members if not found in company users yet
    // teamMembers has userId field and nested user object
    const teamMember = teamMembers.find((member: any) => member.userId === ownerId);
    if (teamMember) {
      return {
        id: teamMember.userId,
        name: teamMember.user?.name || teamMember.name || 'Unknown',
        email: teamMember.user?.email || teamMember.email,
      };
    }
    return null;
  };
  
  // New measurable form state
  const [newMeasurable, setNewMeasurable] = useState({
    name: "",
    description: "",
    periodInterval: "weekly",
    owner: user?.id || "",
    showTotal: true,
    showAverage: false,
    showGoal: true,
    unit: "number",
    orientation: "Greater than or equal to goal",
    goalValue: "0",
    calculation: "Total (default)",
    isFormula: false,
    formula: [] as FormulaToken[],
  });

  // State for formula builder number input mode
  const [formulaNumberInput, setFormulaNumberInput] = useState("");
  const [showFormulaNumberInput, setShowFormulaNumberInput] = useState(false);
  const [showFormulaMeasurableSelector, setShowFormulaMeasurableSelector] = useState(false);

  const [showEditFormulaNumberInput, setShowEditFormulaNumberInput] = useState(false);
  const [showEditFormulaMeasurableSelector, setShowEditFormulaMeasurableSelector] = useState(false);
  const [editFormulaNumberInput, setEditFormulaNumberInput] = useState("");

  // Validate formula - checks for balanced parentheses and valid structure
  const validateFormula = (tokens: FormulaToken[]): { isValid: boolean; message: string } => {
    if (tokens.length === 0) {
      return { isValid: false, message: "Formula is empty" };
    }

    let parenCount = 0;
    let lastTokenType: string | null = null;

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];

      if (token.type === 'parenthesis') {
        if (token.value === '(') {
          parenCount++;
          if (lastTokenType === 'number' || lastTokenType === 'measurable' || lastTokenType === ')') {
            return { isValid: false, message: "Invalid formula: missing operator before (" };
          }
        } else {
          parenCount--;
          if (parenCount < 0) {
            return { isValid: false, message: "Invalid formula: unbalanced parentheses" };
          }
          if (lastTokenType === 'operator' || lastTokenType === '(') {
            return { isValid: false, message: "Invalid formula: empty parentheses or missing operand" };
          }
        }
        lastTokenType = token.value;
      } else if (token.type === 'operator') {
        if (lastTokenType === null || lastTokenType === 'operator' || lastTokenType === '(') {
          return { isValid: false, message: "Invalid formula: operator needs a value before it" };
        }
        lastTokenType = 'operator';
      } else {
        if (lastTokenType === 'number' || lastTokenType === 'measurable' || lastTokenType === ')') {
          return { isValid: false, message: "Invalid formula: missing operator between values" };
        }
        lastTokenType = token.type;
      }
    }

    if (parenCount !== 0) {
      return { isValid: false, message: "Invalid formula: unbalanced parentheses" };
    }

    if (lastTokenType === 'operator' || lastTokenType === '(') {
      return { isValid: false, message: "Invalid formula: incomplete expression" };
    }

    return { isValid: true, message: "Formula validated successfully." };
  };

  const addFormulaToken = (token: FormulaToken) => {
    setNewMeasurable(prev => ({
      ...prev,
      formula: [...prev.formula, token],
    }));
  };

  const removeLastFormulaToken = () => {
    setNewMeasurable(prev => ({
      ...prev,
      formula: prev.formula.slice(0, -1),
    }));
  };

  const clearFormula = () => {
    setNewMeasurable(prev => ({
      ...prev,
      formula: [],
    }));
  };

  const handleAddFormulaNumber = () => {
    if (formulaNumberInput.trim() && !isNaN(parseFloat(formulaNumberInput))) {
      addFormulaToken({ type: 'number', value: formulaNumberInput.trim() });
      setFormulaNumberInput("");
      setShowFormulaNumberInput(false);
    }
  };

  const handleAddFormulaMeasurable = (item: ScorecardLineItem) => {
    addFormulaToken({ type: 'measurable', id: item.id, title: item.title });
    setShowFormulaMeasurableSelector(false);
  };

  const addEditFormulaToken = (token: FormulaToken) => {
    setEditFormData(prev => ({
      ...prev,
      formula: [...prev.formula, token],
    }));
  };

  const removeLastEditFormulaToken = () => {
    setEditFormData(prev => ({
      ...prev,
      formula: prev.formula.slice(0, -1),
    }));
  };

  const clearEditFormula = () => {
    setEditFormData(prev => ({
      ...prev,
      formula: [],
    }));
  };

  const handleAddEditFormulaNumber = () => {
    if (editFormulaNumberInput.trim() && !isNaN(parseFloat(editFormulaNumberInput))) {
      addEditFormulaToken({ type: 'number', value: editFormulaNumberInput.trim() });
      setEditFormulaNumberInput("");
      setShowEditFormulaNumberInput(false);
    }
  };

  const handleAddEditFormulaMeasurable = (item: any) => {
    addEditFormulaToken({ type: 'measurable', id: item.id, title: item.title });
    setShowEditFormulaMeasurableSelector(false);
  };

  const periodOptions = [
    { value: "daily", label: "Daily" },
    { value: "weekly", label: "Weekly" },
    { value: "monthly", label: "Monthly" },
    { value: "quarterly", label: "Quarterly" },
    { value: "annual", label: "Annual" },
  ];
  
  const unitOptions = [
    { value: "number", label: "Number" },
    { value: "currency", label: "Currency" },
    { value: "percentage", label: "Percentage" },
    { value: "yes_no", label: "Yes/No" },
    { value: "time", label: "Time" },
    { value: "number", label: "Total (default)" },
  ];
  
  const orientationOptions = [
    { value: "Greater than or equal to goal", label: "Greater than or equal to goal" },
    { value: "Less than or equal to goal", label: "Less than or equal to goal" },
    { value: "Equal to goal", label: "Equal to goal" },
    { value: "Between range", label: "Between range" },
  ];
  
  const calculationOptions = [
    { value: "Total (default)", label: "Total (default)" },
    { value: "Average", label: "Average" },
    { value: "Trailing 4 week", label: "Trailing 4 week" },
    { value: "Trailing 13 week", label: "Trailing 13 week" },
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

  // Fetch dashboard preferences for scorecard order
  const { data: preferences } = useQuery<{ scorecardOrder?: string[] }>({
    queryKey: ['/api/dashboard/preferences'],
    enabled: !!user,
  });

  // State for scorecard order (stores scorecard IDs for precise ordering)
  const [scorecardOrder, setScorecardOrder] = useState<string[]>([]);

  // Update scorecard order when preferences load
  useEffect(() => {
    if (preferences?.scorecardOrder && preferences.scorecardOrder.length > 0) {
      setScorecardOrder(preferences.scorecardOrder);
    }
  }, [preferences]);

  const { data: scorecards, isLoading } = useQuery<Scorecard[]>({
    queryKey: [`/api/teams/${selectedTeamId}/scorecards`],
    enabled: !!selectedTeamId,
  });

  // Sort and filter scorecards based on user's preferred order and period filter
  const sortedScorecard = scorecards
    ?.slice()
    .filter(scorecard => periodFilter === "all" || scorecard.period === periodFilter)
    .sort((a, b) => {
      // Sort by ID position in scorecardOrder, falling back to period-based default order
      const aIndex = scorecardOrder.indexOf(a.id);
      const bIndex = scorecardOrder.indexOf(b.id);
      
      // If both IDs are in the order, sort by their positions
      if (aIndex !== -1 && bIndex !== -1) {
        return aIndex - bIndex;
      }
      
      // If only one ID is in the order, prioritize it
      if (aIndex !== -1) return -1;
      if (bIndex !== -1) return 1;
      
      // If neither ID is in the order, fall back to default period order
      const periodOrder = ['daily', 'weekly', 'monthly', 'quarterly', 'annual'];
      const aPeriodIndex = periodOrder.indexOf(a.period);
      const bPeriodIndex = periodOrder.indexOf(b.period);
      return aPeriodIndex - bPeriodIndex;
    });
  
  // Get assignments for all scorecards
  const { data: assignments = {}, refetch: refetchAssignments } = useQuery<{ [scorecardId: string]: any[] }>({
    queryKey: [`/api/scorecard-assignments`, scorecards?.map(s => s.id)],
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
    enabled: !!scorecards?.length,
    staleTime: 30000, // Cache for 30 seconds to reduce API calls
  });

  // Get entries for all scorecards
  const { data: entries = [] } = useQuery<ScorecardEntry[]>({
    queryKey: ['/api/scorecards', 'entries', scorecards?.map(s => s.id)],
    queryFn: async () => {
      if (!scorecards?.length) return [];
      
      const entryPromises = scorecards.map(async (scorecard) => {
        const response = await fetch(`/api/scorecards/${scorecard.id}/entries`);
        if (response.ok) {
          return await response.json();
        }
        return [];
      });
      
      const results = await Promise.all(entryPromises);
      return results.flat();
    },
    enabled: !!scorecards?.length,
    staleTime: 30000, // Cache for 30 seconds to reduce API calls
  });
  
  const entriesLookup = useMemo(() => {
    const map = new Map<string, string>();
    if (entries && entries.length > 0) {
      entries.forEach((entry: any) => {
        const dateKey = entry.periodStart.split('T')[0];
        const key = `${entry.lineItemId}-${dateKey}`;
        map.set(key, entry.value || '');
      });
    }
    return map;
  }, [entries]);

  const periodsCache = useMemo(() => {
    const cache: Record<string, ReturnType<typeof generateDatePeriods>> = {};
    if (scorecards) {
      scorecards.forEach(sc => {
        cache[sc.id] = generateDatePeriods(sc.period, periodCount);
      });
    }
    return cache;
  }, [scorecards, periodCount]);

  const getEntryValue = useCallback((lineItemId: string, dateKey: string): string => {
    const key = `${lineItemId}-${dateKey}`;
    if (key in dailyData) return dailyData[key];
    return entriesLookup.get(key) || '';
  }, [dailyData, entriesLookup]);

  const getEntryNumericValue = useCallback((lineItemId: string, dateKey: string): number => {
    return parseFloat(getEntryValue(lineItemId, dateKey) || '0') || 0;
  }, [getEntryValue]);

  useEffect(() => {
    if (!entries || entries.length === 0) return;
    
    setDailyData(prev => {
      const newDailyData: {[key: string]: string} = {};
      
      // First, populate with fetched data
      entries.forEach((entry: any) => {
        // Extract date directly from ISO string to avoid timezone conversion
        const dateKey = entry.periodStart.split('T')[0]; // Gets 'yyyy-MM-dd' from ISO string
        const entryKey = `${entry.lineItemId}-${dateKey}`;
        newDailyData[entryKey] = entry.value || '';
      });
      
      // Then, ONLY preserve fields that have active pending saves (in saveTimeoutsRef)
      // This prevents stale dirty flags from keeping old values
      // Use saveTimeoutsRef.current directly instead of dirtyFields state
      Object.keys(saveTimeoutsRef.current).forEach(fieldKey => {
        if (saveTimeoutsRef.current[fieldKey] && prev[fieldKey] !== undefined) {
          newDailyData[fieldKey] = prev[fieldKey];
        }
      });
      
      return newDailyData;
    });
  }, [entries]); // Removed dirtyFields - use saveTimeoutsRef.current instead to prevent freeze

  // Clean up all timeouts when component unmounts
  useEffect(() => {
    return () => {
      // Clear all pending save timeouts
      Object.values(saveTimeoutsRef.current).forEach(timeout => {
        clearTimeout(timeout);
      });
    };
  }, []);
  
  const { data: userLineItems = [] } = useQuery<ScorecardLineItem[]>({
    queryKey: [`/api/users/${user?.id}/scorecard-line-items`],
    enabled: !!user?.id,
  });
  
  // Get team members for owner selection
  const { data: teamMembers = [] } = useQuery<any[]>({
    queryKey: [`/api/teams/${selectedTeamId}/members`],
    enabled: !!selectedTeamId,
  });
  
  // Get all company users for owner display (any user in org can own a metric)
  // API returns { id, name, email }
  const { data: companyUsers = [] } = useQuery<{ id: string; name: string | null; email: string | null }[]>({
    queryKey: ["/api/companies/users"],
    enabled: !!user,
  });

  const createScorecardMutation = useMutation({
    mutationFn: (scorecardData: any) => apiRequest("POST", "/api/scorecards", scorecardData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/teams/${selectedTeamId}/scorecards`] });
      setQuickScorecardName("");
      setQuickScorecardPeriod("weekly");
      setShowCreateCard(false);
    },
  });

  const deleteScorecardMutation = useMutation({
    mutationFn: (scorecardId: string) => apiRequest("DELETE", `/api/scorecards/${scorecardId}`),
    onSuccess: () => {
      // Invalidate multiple related queries for immediate UI update
      queryClient.invalidateQueries({ queryKey: [`/api/teams/${selectedTeamId}/scorecards`] });
      queryClient.invalidateQueries({ queryKey: ['/api/scorecards'] });
      queryClient.invalidateQueries({ queryKey: ['/api/scorecard-assignments'] });
      
      toast({
        title: "Success",
        description: "Scorecard deleted successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error", 
        description: "Failed to delete scorecard",
        variant: "destructive",
      });
    },
  });

  // Mutation to save scorecard order preference
  const updateScorecardOrderMutation = useMutation({
    mutationFn: (newOrder: string[]) => 
      apiRequest("PUT", "/api/dashboard/preferences", { scorecardOrder: newOrder }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/dashboard/preferences'] });
    },
  });

  // Drag and drop sensors
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Handle drag end
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id && sortedScorecard && scorecards) {
      // Find indices in the FILTERED sortedScorecard (what user sees)
      const oldIndex = sortedScorecard.findIndex((s) => s.id === active.id);
      const newIndex = sortedScorecard.findIndex((s) => s.id === over.id);

      // Reorder the filtered list
      const reorderedFiltered = arrayMove(sortedScorecard, oldIndex, newIndex);
      
      // Build the new full order by preserving positions of non-filtered scorecards
      // Start with the existing full order (or create one if empty)
      let currentFullOrder = scorecardOrder.length > 0 
        ? scorecardOrder 
        : scorecards.map(s => s.id);
      
      // Ensure currentFullOrder includes ALL current scorecards (merge with new ones)
      const allScorecardIds = scorecards.map(s => s.id);
      const currentIds = new Set(currentFullOrder);
      const newIds = allScorecardIds.filter(id => !currentIds.has(id));
      
      // Merge: keep existing order, append new scorecards at the end
      if (newIds.length > 0) {
        currentFullOrder = [...currentFullOrder, ...newIds];
      }
      
      // Get IDs of filtered scorecards (in their new reordered sequence)
      const filteredIds = reorderedFiltered.map(s => s.id);
      const filteredIdSet = new Set(filteredIds);
      
      // Map through current order, replacing filtered IDs with reordered ones in sequence
      let filteredIndex = 0;
      const fullOrder = currentFullOrder.map(id => {
        if (filteredIdSet.has(id)) {
          // Replace this filtered ID with the next one from the reordered list
          return filteredIds[filteredIndex++];
        }
        return id; // Keep non-filtered IDs unchanged
      });
      
      setScorecardOrder(fullOrder);
      updateScorecardOrderMutation.mutate(fullOrder);
    }
  };

  // Sort handlers for quick sorting
  const handleSortDailyToAnnual = () => {
    if (!scorecards) return;
    
    // Sort scorecards by period (daily → annual) and extract IDs
    const periodOrder = ['daily', 'weekly', 'monthly', 'quarterly', 'annual'];
    const newOrder = scorecards
      .slice()
      .sort((a, b) => {
        const aIndex = periodOrder.indexOf(a.period);
        const bIndex = periodOrder.indexOf(b.period);
        return aIndex - bIndex;
      })
      .map(s => s.id);
    
    setScorecardOrder(newOrder);
    updateScorecardOrderMutation.mutate(newOrder);
  };

  const handleSortAnnualToDaily = () => {
    if (!scorecards) return;
    
    // Sort scorecards by period (annual → daily) and extract IDs
    const periodOrder = ['annual', 'quarterly', 'monthly', 'weekly', 'daily'];
    const newOrder = scorecards
      .slice()
      .sort((a, b) => {
        const aIndex = periodOrder.indexOf(a.period);
        const bIndex = periodOrder.indexOf(b.period);
        return aIndex - bIndex;
      })
      .map(s => s.id);
    
    setScorecardOrder(newOrder);
    updateScorecardOrderMutation.mutate(newOrder);
  };
  
  // Drag end handler for line items
  const handleLineItemDragEnd = (event: DragEndEvent, scorecardId: string) => {
    const { active, over } = event;
    
    if (!over || active.id === over.id) {
      return;
    }
    
    const scorecardAssignments = assignments[scorecardId] || [];
    const sortedAssignments = [...scorecardAssignments].sort((a: any, b: any) => (a.sortOrder || 0) - (b.sortOrder || 0));
    
    const oldIndex = sortedAssignments.findIndex((a: any) => a.id === active.id);
    const newIndex = sortedAssignments.findIndex((a: any) => a.id === over.id);
    
    if (oldIndex === -1 || newIndex === -1) {
      return;
    }
    
    // Optimistically update the order in the UI
    const reorderedAssignments = arrayMove(sortedAssignments, oldIndex, newIndex);
    const assignmentIds = reorderedAssignments.map((a: any) => a.id);
    
    // Update the backend
    updateLineItemSortOrderMutation.mutate({ scorecardId, assignmentIds });
  };
  
  const createLineItemMutation = useMutation({
    mutationFn: async (data: any) => {
      console.log("Creating measurable with data:", data);
      const response = await apiRequest("POST", "/api/scorecard-line-items", data);
      return await response.json();
    },
    onSuccess: async (newLineItem: any) => {
      console.log("Measurable created:", newLineItem);
      console.log("Selected scorecard:", selectedScorecard);
      
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/scorecard-line-items`] });
      
      // If we have a selected scorecard, add the new line item to it
      if (selectedScorecard && newLineItem?.id) {
        console.log("Attempting to assign measurable to scorecard:", selectedScorecard.id);
        try {
          const result = await apiRequest("POST", `/api/scorecards/${selectedScorecard.id}/assignments`, { 
            lineItemIds: [newLineItem.id] 
          });
          console.log("Assignment result:", result);
          
          // Invalidate queries to refresh the UI
          queryClient.invalidateQueries({ queryKey: [`/api/scorecards/${selectedScorecard.id}/assignments`] });
          queryClient.invalidateQueries({ queryKey: [`/api/scorecard-assignments`] });
          await refetchAssignments();
          
          toast({
            title: "Success",
            description: "Measurable created and added to scorecard",
          });
        } catch (error) {
          console.error("Failed to assign measurable to scorecard:", error);
          toast({
            title: "Error",
            description: "Measurable created but failed to assign to scorecard",
            variant: "destructive",
          });
        }
      } else {
        console.log("No scorecard selected or no line item ID");
        toast({
          title: "Success",
          description: "Measurable created successfully",
        });
      }
      
      // Reset form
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
        orientation: "Greater than or equal to goal",
        goalValue: "0",
        calculation: "Total (default)",
      });
    },
    onError: (error) => {
      console.error("Failed to create measurable:", error);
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
    onSuccess: (_, variables) => {
      // Invalidate all assignment queries for this specific scorecard
      queryClient.invalidateQueries({ queryKey: [`/api/scorecards/${variables.scorecardId}/assignments`] });
      // Also invalidate the general assignments query
      queryClient.invalidateQueries({ queryKey: [`/api/scorecard-assignments`] });
      // Invalidate team scorecards to refresh counts
      queryClient.invalidateQueries({ queryKey: [`/api/teams/${selectedTeamId}/scorecards`] });
      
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
        description: "Failed to add measurable to scorecard",
        variant: "destructive",
      });
    },
  });

  // Copy metric mutation
  const copyMetricMutation = useMutation({
    mutationFn: async ({ lineItemId, targetScorecardIds, periodOverride }: { lineItemId: string; targetScorecardIds: string[]; periodOverride?: string }) => {
      return await apiRequest("POST", `/api/scorecard-line-items/${lineItemId}/copy`, { 
        targetScorecardIds,
        periodOverride 
      });
    },
    onSuccess: (_, variables) => {
      // Invalidate queries to refresh the data
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/scorecard-line-items`] });
      queryClient.invalidateQueries({ queryKey: [`/api/scorecard-assignments`] });
      // Invalidate each target scorecard's assignments
      variables.targetScorecardIds.forEach(scId => {
        queryClient.invalidateQueries({ queryKey: [`/api/scorecards/${scId}/assignments`] });
      });
      // Invalidate team scorecards
      queryClient.invalidateQueries({ queryKey: [`/api/teams/${selectedTeamId}/scorecards`] });
      
      toast({
        title: "Success",
        description: `Metric copied to ${variables.targetScorecardIds.length} scorecard${variables.targetScorecardIds.length !== 1 ? 's' : ''}`,
      });
      setShowCopyMetric(false);
      setLineItemToCopy(null);
      setCopyTargetScorecards([]);
      setCopyPeriodOverride("");
    },
    onError: (error) => {
      console.error("Failed to copy metric:", error);
      toast({
        title: "Error",
        description: "Failed to copy metric",
        variant: "destructive",
      });
    },
  });

  // AI Summary mutation
  const aiSummaryMutation = useMutation({
    mutationFn: async (metrics: any[]) => {
      const res = await apiRequest("POST", `/api/scorecards/ai-summary`, { metrics });
      return await res.json();
    },
    onSuccess: (data: any) => {
      setAiSummary(data.summary);
    },
    onError: (error) => {
      console.error("Failed to generate AI summary:", error);
      setAiSummary(""); // Clear stale summary on error
      toast({
        title: "Error",
        description: "Failed to generate AI summary. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Generate AI summary from current metrics
  const generateAiSummary = () => {
    // Guard: ensure data is loaded before generating
    if (!sortedScorecard || sortedScorecard.length === 0) {
      toast({
        title: "No data",
        description: "No scorecards available to summarize.",
        variant: "destructive",
      });
      return;
    }
    
    // Check if assignments are loaded
    const hasAssignments = sortedScorecard.some(sc => assignments[sc.id]?.length > 0);
    if (!hasAssignments) {
      toast({
        title: "No metrics",
        description: "No metrics found to summarize. Add some measurables first.",
        variant: "destructive",
      });
      return;
    }
    
    const allMetrics: any[] = [];
    let metricsWithValues = 0;
    
    sortedScorecard.forEach((scorecard) => {
      const scorecardAssignments = assignments[scorecard.id] || [];
      
      scorecardAssignments.forEach((assignment: any) => {
        const lineItem = assignment.lineItem;
        if (!lineItem) return;
        
        const periods = periodsCache[scorecard.id] || generateDatePeriods(scorecard.period, periodCount);
        
        // Calculate current value (most recent period with data)
        let currentValue: number | null = null;
        let previousValue: number | null = null;
        
        // Look through more periods to find actual data (not just the first 2)
        for (let i = 0; i < Math.min(periodCount, periods.length); i++) {
          const period = periods[i];
          const rawValue = getEntryValue(lineItem.id, period.dateKey);
          const value = parseFloat(rawValue || '');
          
          if (!isNaN(value)) {
            if (currentValue === null) {
              currentValue = value;
            } else if (previousValue === null) {
              previousValue = value;
              break; // We have both values, stop looking
            }
          }
        }
        
        // Track if this metric has actual data
        if (currentValue !== null) {
          metricsWithValues++;
        }
        
        // Calculate trend
        let trend: number | null = null;
        if (currentValue !== null && previousValue !== null && previousValue !== 0) {
          trend = Math.round(((currentValue - previousValue) / previousValue) * 100);
        }
        
        allMetrics.push({
          title: lineItem.title,
          currentValue,
          goal: lineItem.goalValue ? parseFloat(lineItem.goalValue) : null,
          trend,
          period: scorecard.period,
        });
      });
    });
    
    if (allMetrics.length > 0) {
      // If no metrics have actual values, show a more helpful message
      if (metricsWithValues === 0) {
        toast({
          title: "No values entered",
          description: `Found ${allMetrics.length} metric(s), but none have values entered yet. Add some data to your metrics first.`,
          variant: "destructive",
        });
        return;
      }
      aiSummaryMutation.mutate(allMetrics);
    } else {
      toast({
        title: "No data",
        description: "No metric data found to analyze.",
        variant: "destructive",
      });
    }
  };

  const handleCopyMetric = () => {
    if (!lineItemToCopy || copyTargetScorecards.length === 0) return;
    
    copyMetricMutation.mutate({
      lineItemId: lineItemToCopy.id,
      targetScorecardIds: copyTargetScorecards,
      periodOverride: copyPeriodOverride || undefined,
    });
  };

  const handleCreateScorecard = () => {
    if (!quickScorecardName.trim() || !quickScorecardPeriod || !selectedTeamId) return;

    createScorecardMutation.mutate({
      name: quickScorecardName,
      period: quickScorecardPeriod,
      teamId: selectedTeamId,
      ownerId: user?.id,
    });
  };
  
  const handleEditClick = (scorecard: Scorecard) => {
    setSelectedScorecard(scorecard);
    setShowMeasurableOptions(true);
  };
  
  const handleCreateNewMeasurable = () => {
    setShowMeasurableOptions(false);
    // Reset form completely with fresh values to avoid state issues
    setNewMeasurable({
      name: "",
      description: "",
      periodInterval: selectedScorecard?.period || "weekly",
      owner: user?.id || "",
      showTotal: true,
      showAverage: false,
      showGoal: true,
      unit: "number",
      orientation: "Greater than or equal to goal",
      goalValue: "0",
      calculation: "Total (default)",
      isFormula: false,
      formula: [],
    });
    setFormulaNumberInput("");
    setShowFormulaNumberInput(false);
    setShowFormulaMeasurableSelector(false);
    setShowCreateMeasurable(true);
  };
  
  const handleAddExistingMeasurable = () => {
    setShowMeasurableOptions(false);
    setShowAddExisting(true);
  };
  
  const handleCreateMeasurable = () => {
    if (!newMeasurable.name.trim()) {
      toast({
        title: "Error",
        description: "Please enter a measurable name",
        variant: "destructive",
      });
      return;
    }
    
    if (newMeasurable.isFormula) {
      const validation = validateFormula(newMeasurable.formula);
      if (!validation.isValid) {
        toast({
          title: "Invalid Formula",
          description: validation.message,
          variant: "destructive",
        });
        return;
      }
    }
    
    const orientationMap: { [key: string]: string } = {
      "Greater than or equal to goal": "greater_than_or_equal",
      "Less than or equal to goal": "less_than_or_equal",
      "Equal to goal": "equal_to",
      "Between range": "between",
    };
    
    createLineItemMutation.mutate({
      title: newMeasurable.name,
      description: newMeasurable.description,
      periodInterval: newMeasurable.periodInterval,
      ownerId: newMeasurable.owner || user?.id,
      unitType: newMeasurable.unit.toLowerCase() === "total" ? "number" : newMeasurable.unit.toLowerCase().replace(/ /g, "_"),
      goalValue: newMeasurable.goalValue,
      orientationRule: orientationMap[newMeasurable.orientation] || "greater_than_or_equal",
      showTotal: newMeasurable.showTotal,
      showAverage: newMeasurable.showAverage,
      showGoal: newMeasurable.showGoal,
      isFormula: newMeasurable.isFormula,
      formula: newMeasurable.isFormula ? newMeasurable.formula : null,
    });
  };
  
  const handleAddExistingMeasurables = () => {
    if (selectedLineItems.length === 0) {
      toast({
        title: "Error",
        description: "Please select at least one measurable",
        variant: "destructive",
      });
      return;
    }
    
    if (selectedScorecard) {
      addLineItemsToScorecardMutation.mutate({
        scorecardId: selectedScorecard.id,
        lineItemIds: selectedLineItems,
      });
    }
  };
  
  const filteredLineItems = userLineItems.filter(item => {
    // First filter by search query
    const matchesSearch = item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description?.toLowerCase().includes(searchQuery.toLowerCase());
    
    // Then filter by period compatibility with selected scorecard
    const matchesPeriod = selectedScorecard ? item.periodInterval === selectedScorecard.period : true;
    
    return matchesSearch && matchesPeriod;
  });

  return (
    <div className={embedded ? "h-full" : "flex h-screen overflow-hidden bg-background"}>
      {!embedded && (
        <Sidebar 
          user={user} 
          teams={teams || []} 
          selectedTeamId={selectedTeamId} 
          onTeamChange={handleTeamChange}
        />
      )}
      
      <div className={embedded ? "h-full flex flex-col" : "flex-1 flex flex-col overflow-hidden"}>
        {!embedded && (
          <Header 
            teams={teams || []}
            selectedTeamId={selectedTeamId}
            onTeamChange={handleTeamChange}
            user={user || undefined}
          />
        )}
        
        <main className="flex-1 flex flex-col overflow-hidden"
              style={{ WebkitOverflowScrolling: 'touch' }}>
          {!selectedTeamId ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <ClipboardList className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
                <h2 className="text-xl font-semibold text-card-foreground mb-2">Select a Team</h2>
                <p className="text-muted-foreground">Choose a team from the sidebar to manage scorecards</p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col h-full">
              {/* Sticky Header Section */}
              <div className="sticky top-0 z-20 bg-background border-b px-4 md:px-6 py-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <ClipboardList className="h-8 w-8 text-primary" />
                    <div>
                      <h1 className="text-3xl font-bold tracking-tight">Scorecards</h1>
                      <p className="text-muted-foreground">Track metrics and performance over time</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      onClick={() => setLocation("/scorecards/line-items")}
                      variant="outline"
                      data-testid="button-manage-line-items"
                    >
                      <Settings className="h-4 w-4 mr-2" />
                      Manage Line Items
                    </Button>
                    <Button
                      onClick={() => setShowCreateCard(!showCreateCard)}
                      data-testid="button-toggle-create-scorecard"
                    >
                      <Plus className="h-4 w-4 mr-2" />
                      {showCreateCard ? "Cancel" : "New Scorecard"}
                    </Button>
                  </div>
                </div>
              </div>

              {/* Sticky Filter Bar */}
              {scorecards && scorecards.length > 0 && (
                <div className="sticky top-0 z-10 bg-background border-b px-4 md:px-6 py-3">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 flex-wrap">
                      {/* Period Filter */}
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-muted-foreground">Filter:</span>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant={periodFilter === "all" ? "default" : "outline"}
                            size="sm"
                            onClick={() => setPeriodFilter("all")}
                            data-testid="button-filter-all"
                          >
                            All
                          </Button>
                          <Button
                            variant={periodFilter === "daily" ? "default" : "outline"}
                            size="sm"
                            onClick={() => setPeriodFilter("daily")}
                            data-testid="button-filter-daily"
                          >
                            Daily
                          </Button>
                          <Button
                            variant={periodFilter === "weekly" ? "default" : "outline"}
                            size="sm"
                            onClick={() => setPeriodFilter("weekly")}
                            data-testid="button-filter-weekly"
                          >
                            Weekly
                          </Button>
                          <Button
                            variant={periodFilter === "monthly" ? "default" : "outline"}
                            size="sm"
                            onClick={() => setPeriodFilter("monthly")}
                            data-testid="button-filter-monthly"
                          >
                            Monthly
                          </Button>
                          <Button
                            variant={periodFilter === "quarterly" ? "default" : "outline"}
                            size="sm"
                            onClick={() => setPeriodFilter("quarterly")}
                            data-testid="button-filter-quarterly"
                          >
                            Quarterly
                          </Button>
                          <Button
                            variant={periodFilter === "annual" ? "default" : "outline"}
                            size="sm"
                            onClick={() => setPeriodFilter("annual")}
                            data-testid="button-filter-annual"
                          >
                            Annual
                          </Button>
                        </div>
                      </div>

                      {/* Period Count Selector */}
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-muted-foreground">Show:</span>
                        <Select value={periodCount.toString()} onValueChange={(value) => setPeriodCount(parseInt(value))}>
                          <SelectTrigger className="w-[140px] h-9" data-testid="select-period-count">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="10">10 periods</SelectItem>
                            <SelectItem value="20">20 periods</SelectItem>
                            <SelectItem value="30">30 periods</SelectItem>
                            <SelectItem value="52">52 periods</SelectItem>
                            <SelectItem value="90">90 periods</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Sort Buttons */}
                    {scorecards.length > 1 && (
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-muted-foreground">Sort:</span>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleSortDailyToAnnual}
                          data-testid="button-sort-daily-annual"
                        >
                          <ArrowDownAZ className="h-4 w-4 mr-1" />
                          Daily → Annual
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleSortAnnualToDaily}
                          data-testid="button-sort-annual-daily"
                        >
                          <ArrowUpAZ className="h-4 w-4 mr-1" />
                          Annual → Daily
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* AI Summary Panel */}
              {scorecards && scorecards.length > 0 && (
                <div className="border-b px-4 md:px-6 py-3 bg-gradient-to-r from-purple-50/50 to-blue-50/50 dark:from-purple-950/20 dark:to-blue-950/20">
                  <div className="flex items-center justify-between">
                    <button
                      onClick={() => setShowAiSummary(!showAiSummary)}
                      className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
                      data-testid="button-toggle-ai-summary"
                    >
                      <Sparkles className="h-4 w-4 text-purple-500" />
                      <span>AI Summary</span>
                      {showAiSummary ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={generateAiSummary}
                      disabled={aiSummaryMutation.isPending}
                      className="gap-2"
                      data-testid="button-generate-ai-summary"
                    >
                      {aiSummaryMutation.isPending ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin" />
                          <span className="hidden sm:inline">Analyzing...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4" />
                          <span className="hidden sm:inline">Generate Summary</span>
                        </>
                      )}
                    </Button>
                  </div>
                  
                  {showAiSummary && (
                    <div className="mt-3">
                      {aiSummary ? (
                        <div className="bg-white/80 dark:bg-gray-900/80 rounded-lg p-4 border border-purple-200/50 dark:border-purple-800/50">
                          <p className="text-sm text-foreground leading-relaxed" data-testid="text-ai-summary">
                            {aiSummary}
                          </p>
                        </div>
                      ) : (
                        <div className="text-center py-4 text-sm text-muted-foreground">
                          <p>Click "Generate Summary" to get AI-powered insights about your metrics.</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Scrollable Content Area */}
              <div className="flex-1 overflow-y-auto overscroll-behavior-y-auto p-4 md:p-6 space-y-6">
                {/* Quick Create Scorecard */}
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

                {/* Scorecards List */}
                <div className="space-y-4">
                {isLoading ? (
                  <div className="text-center py-12">
                    <BarChart3 className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4 animate-pulse" />
                    <p className="text-muted-foreground">Loading scorecards...</p>
                  </div>
                ) : sortedScorecard && sortedScorecard.length > 0 ? (
                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleDragEnd}
                  >
                    <SortableContext
                      items={sortedScorecard.map((s) => s.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      {sortedScorecard.map((scorecard) => (
                        <SortableScorecardWrapper key={scorecard.id} scorecard={scorecard}>
                          <Card className="hover:shadow-md transition-shadow">
                            <CardHeader className="pb-2">
                              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-2 sm:space-y-0">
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
                                <div className="flex items-center gap-2 sm:ml-4 flex-shrink-0">
                                  <Button 
                                    variant="outline" 
                                    size="sm" 
                                    onClick={() => handleEditClick(scorecard)}
                                    data-testid={`button-edit-scorecard-${scorecard.id}`}
                                    className="flex-1 sm:flex-none"
                                  >
                                    <Settings className="h-4 w-4 sm:mr-1" />
                                    <span className="hidden sm:inline">Edit</span>
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setScorecardToDelete(scorecard)}
                                    disabled={deleteScorecardMutation.isPending}
                                    data-testid={`button-delete-scorecard-${scorecard.id}`}
                                    className="flex-1 sm:flex-none"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              </div>
                            </CardHeader>
                      <CardContent>
                        {scorecard.description && (
                          <p className="text-sm text-muted-foreground mb-3">{scorecard.description}</p>
                        )}
                        
                        {/* Bulk Actions Bar */}
                        {selectedAssignments.length > 0 && (
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between bg-muted/50 rounded-lg p-3 mb-4 gap-2 sm:gap-0">
                            <span className="text-sm font-medium text-center sm:text-left">
                              {selectedAssignments.length} measurable{selectedAssignments.length !== 1 ? 's' : ''} selected
                            </span>
                            <div className="flex gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setSelectedAssignments([]);
                                  setSelectAllMode(false);
                                }}
                                data-testid="button-clear-selection"
                                className="flex-1 sm:flex-none"
                              >
                                Clear
                              </Button>
                              <Button
                                variant="destructive"
                                size="sm"
                                onClick={handleBulkRemoveAssignments}
                                disabled={bulkDeleteAssignmentsMutation.isPending}
                                data-testid="button-bulk-remove"
                                className="flex-1 sm:flex-none"
                              >
                                <Trash2 className="h-4 w-4 sm:mr-1" />
                                <span className="hidden sm:inline">
                                  {bulkDeleteAssignmentsMutation.isPending ? 'Removing...' : 'Remove Selected'}
                                </span>
                                <span className="sm:hidden">
                                  {bulkDeleteAssignmentsMutation.isPending ? 'Removing...' : 'Remove'}
                                </span>
                              </Button>
                            </div>
                          </div>
                        )}
                        
                        {/* Full Scorecard Table */}
                        {(() => {
                          const scorecardAssignments = assignments[scorecard.id] || [];
                          const sortedAssignments = [...scorecardAssignments].sort((a: any, b: any) => (a.sortOrder || 0) - (b.sortOrder || 0));
                          return scorecardAssignments.length > 0 ? (
                          <>
                            {/* Mobile view - visible only on small screens */}
                            <div className="md:hidden space-y-4">
                              <DndContext
                                sensors={lineItemSensors}
                                collisionDetection={closestCenter}
                                onDragEnd={(event) => handleLineItemDragEnd(event, scorecard.id)}
                              >
                                <SortableContext
                                  items={sortedAssignments.map((a: any) => a.id)}
                                  strategy={verticalListSortingStrategy}
                                >
                                  {sortedAssignments.map((assignment: any) => (
                                    <SortableMobileCard key={assignment.id} assignment={assignment}>
                                      {/* Header with checkbox and title */}
                                      <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3 flex-1 min-w-0">
                                      <Checkbox
                                        checked={selectedAssignments.includes(assignment.id)}
                                        onCheckedChange={(checked) => handleSelectAssignment(assignment.id, checked as boolean)}
                                        data-testid={`checkbox-assignment-mobile-${assignment.id}`}
                                      />
                                      <div className="flex items-center gap-2 flex-1 min-w-0">
                                        {getUnitIcon(assignment.lineItem.unitType || 'number')}
                                        <div className="flex-1 min-w-0">
                                          <button
                                            onClick={() => setSelectedMetricForDefinition(assignment.lineItem)}
                                            className="font-medium text-sm truncate text-left hover:text-primary hover:underline underline-offset-2 transition-colors cursor-pointer block w-full"
                                            title="Click to view metric definition"
                                            data-testid={`metric-title-mobile-${assignment.lineItem.id}`}
                                          >
                                            {assignment.lineItem.title}
                                          </button>
                                          {/* Owner Badge */}
                                          {(() => {
                                            const ownerInfo = getOwnerInfo(assignment.lineItem.ownerId);
                                            const displayName = ownerInfo?.name || 'Unknown';
                                            return (
                                              <div className="flex items-center gap-1 mt-1">
                                                <Avatar className="h-5 w-5 flex-shrink-0">
                                                  {ownerInfo?.id && (
                                                    <AvatarImage src={`/api/avatar/${ownerInfo.id}`} alt={displayName} />
                                                  )}
                                                  <AvatarFallback className="text-[10px] font-medium text-primary-foreground bg-primary">
                                                    {getUserInitials(displayName)}
                                                  </AvatarFallback>
                                                </Avatar>
                                                <span className="text-xs text-muted-foreground truncate">{displayName}</span>
                                              </div>
                                            );
                                          })()}
                                        </div>
                                      </div>
                                    </div>
                                    <DropdownMenu 
                                      open={openDropdown === assignment.id} 
                                      onOpenChange={(open) => setOpenDropdown(open ? assignment.id : null)}
                                    >
                                      <DropdownMenuTrigger asChild>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="h-8 w-8 p-0"
                                          data-testid={`button-measurable-options-mobile-${assignment.id}`}
                                        >
                                          <MoreHorizontal className="h-4 w-4" />
                                        </Button>
                                      </DropdownMenuTrigger>
                                      <DropdownMenuContent align="end">
                                        <DropdownMenuItem
                                          onClick={() => {
                                            handleOpenEditMeasurable(assignment.lineItem);
                                            setOpenDropdown(null);
                                          }}
                                          data-testid={`menu-edit-measurable-mobile-${assignment.id}`}
                                        >
                                          <Pencil className="h-4 w-4 mr-2" />
                                          Edit Measurable
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                          onClick={() => {
                                            setSelectedAssignmentForOwnerChange(assignment);
                                            setShowChangeOwner(true);
                                            setOpenDropdown(null);
                                          }}
                                          data-testid={`menu-change-owner-mobile-${assignment.id}`}
                                        >
                                          <User className="h-4 w-4 mr-2" />
                                          Change Owner
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                          onClick={() => handleRemoveAssignment(assignment.id, assignment.lineItem.title)}
                                          className="text-red-600 hover:text-red-700 focus:text-red-700"
                                          data-testid={`menu-remove-assignment-mobile-${assignment.id}`}
                                        >
                                          <Trash2 className="h-4 w-4 mr-2" />
                                          Remove from scorecard
                                        </DropdownMenuItem>
                                      </DropdownMenuContent>
                                    </DropdownMenu>
                                  </div>

                                  {/* Summary stats row */}
                                  <div className="flex items-center gap-4 text-sm">
                                    {assignment.lineItem.showGoal && assignment.lineItem.goalValue && (
                                      <div className="flex items-center gap-1">
                                        <span className="text-muted-foreground">Goal:</span>
                                        <span className="font-medium">{formatMetricValue(assignment.lineItem.goalValue, assignment.lineItem.unitType)}</span>
                                      </div>
                                    )}
                                    {assignment.lineItem.showTotal && (
                                      <div className="flex items-center gap-1">
                                        <span className="text-muted-foreground">Total:</span>
                                        <span className="font-medium text-blue-600 dark:text-blue-400">
                                          {(() => {
                                            const periods = periodsCache[scorecard.id] || generateDatePeriods(scorecard.period, periodCount);
                                            const total = periods.reduce((sum, period) => {
                                              const value = getEntryNumericValue(assignment.lineItem.id, period.dateKey);
                                              return sum + value;
                                            }, 0);
                                            return formatMetricValue(total, assignment.lineItem.unitType);
                                          })()}
                                        </span>
                                      </div>
                                    )}
                                  </div>

                                  {/* Data input grid - latest 6 periods first */}
                                  <div className="grid grid-cols-2 gap-2">
                                    {(periodsCache[scorecard.id] || generateDatePeriods(scorecard.period, periodCount)).slice(0, Math.min(6, periodCount)).map((period, periodIndex) => {
                                      const currentValue = getEntryValue(assignment.lineItem.id, period.dateKey);
                                      const isFormulaMetric = assignment.lineItem.isFormula && !assignment.lineItem.allowManualOverride;
                                      const isCalculated = isFormulaMetric || (assignment.lineItem.isPulse && assignment.lineItem.periodInterval !== 'daily');
                                      
                                      return (
                                        <div key={`${assignment.lineItem.id}-${period.dateKey}-mobile`} className="space-y-1 relative">
                                          <label className="text-xs text-muted-foreground">
                                            {period.displayDate}
                                          </label>
                                          <MemoizedScorecardCell
                                            lineItemId={assignment.lineItem.id}
                                            dateKey={period.dateKey}
                                            value={currentValue}
                                            unitType={assignment.lineItem.unitType}
                                            goalValue={assignment.lineItem.goalValue}
                                            orientationRule={assignment.lineItem.orientationRule}
                                            isCalculated={isCalculated}
                                            isFormulaMetric={isFormulaMetric}
                                            scorecardId={scorecard.id}
                                            period={scorecard.period}
                                            onValueChange={handleCellValueChange}
                                            isEditable={assignment.lineItem.isEditable !== false}
                                            testIdPrefix="input-mobile"
                                          />
                                          {isCalculated && currentValue && (
                                            <div className="absolute top-6 right-1 w-2 h-2 bg-blue-500 rounded-full" 
                                                 title={isFormulaMetric ? "Calculated from formula" : "Auto-calculated from daily entries"} />
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                    </SortableMobileCard>
                                  ))}
                                </SortableContext>
                              </DndContext>
                            </div>

                            {/* Desktop table view - hidden on mobile */}
                            <div className="hidden md:block overflow-auto max-h-[70vh]">
                              <table className="w-full border-collapse table-fixed" style={{ minWidth: '800px' }}>
                              <thead className="sticky top-0 z-50 bg-card">
                                <tr className="border-b">
                                  <th className="text-center p-3 font-medium sticky left-0 z-40 bg-card" style={{ width: '40px' }}>
                                    <GripVertical className="h-4 w-4 text-muted-foreground mx-auto" />
                                  </th>
                                  <th className="text-center p-3 font-medium sticky left-[40px] z-30 bg-card" style={{ width: '50px' }}>
                                    <Checkbox
                                      checked={selectAllMode && assignments[scorecard.id]?.length > 0}
                                      onCheckedChange={(checked) => handleSelectAllAssignments(scorecard.id, checked as boolean)}
                                      data-testid={`checkbox-select-all-${scorecard.id}`}
                                    />
                                  </th>
                                  <th className="text-left p-3 font-medium sticky left-[90px] z-20 bg-card" style={{ width: '250px' }}>
                                    Measurable
                                  </th>
                                  {/* Add Total column if any measurable has showTotal enabled */}
                                  {assignments[scorecard.id]?.some((a: any) => a.lineItem.showTotal) && (
                                    <th className="text-center p-3 font-medium bg-blue-50 dark:bg-blue-900/20 sticky z-20" style={{ width: '100px', left: '340px' }}>
                                      <div className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                                        Total
                                      </div>
                                    </th>
                                  )}
                                  {/* Add Average column if any measurable has showAverage enabled */}
                                  {assignments[scorecard.id]?.some((a: any) => a.lineItem.showAverage) && (
                                    <th className="text-center p-3 font-medium bg-green-50 dark:bg-green-900/20 sticky z-20" style={{ width: '100px', left: `${340 + (assignments[scorecard.id]?.some((a: any) => a.lineItem.showTotal) ? 100 : 0)}px` }}>
                                      <div className="text-xs font-semibold text-green-700 dark:text-green-300">
                                        Average
                                      </div>
                                    </th>
                                  )}
                                  {/* Add Goal column if any measurable has showGoal enabled */}
                                  {assignments[scorecard.id]?.some((a: any) => a.lineItem.showGoal) && (
                                    <th className="text-center p-3 font-medium bg-yellow-50 dark:bg-yellow-900/20 sticky z-20 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]" style={{ width: '100px', left: `${340 + (assignments[scorecard.id]?.some((a: any) => a.lineItem.showTotal) ? 100 : 0) + (assignments[scorecard.id]?.some((a: any) => a.lineItem.showAverage) ? 100 : 0)}px` }}>
                                      <div className="text-xs font-semibold text-yellow-700 dark:text-yellow-300">
                                        Goal
                                      </div>
                                    </th>
                                  )}
                                  {(periodsCache[scorecard.id] || generateDatePeriods(scorecard.period, periodCount)).map((period) => (
                                    <th key={period.dateKey} className="text-center p-3 font-medium" style={{ width: '140px' }}>
                                      <div className="text-xs text-muted-foreground">
                                        {period.displayDate}
                                      </div>
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <DndContext
                                sensors={lineItemSensors}
                                collisionDetection={closestCenter}
                                onDragEnd={(event) => handleLineItemDragEnd(event, scorecard.id)}
                              >
                                <SortableContext
                                  items={sortedAssignments.map((a: any) => a.id)}
                                  strategy={verticalListSortingStrategy}
                                >
                                  <tbody>
                                    {sortedAssignments.map((assignment: any) => (
                                      <SortableLineItemRow key={assignment.id} assignment={assignment}>
                                        <td className="p-3 text-center sticky left-[40px] z-20 bg-card group-hover:bg-muted/50">
                                          <Checkbox
                                            checked={selectedAssignments.includes(assignment.id)}
                                            onCheckedChange={(checked) => handleSelectAssignment(assignment.id, checked as boolean)}
                                            data-testid={`checkbox-assignment-${assignment.id}`}
                                          />
                                        </td>
                                    <td className="p-3 sticky left-[90px] z-10 bg-card group-hover:bg-muted/50">
                                      <div className="flex items-center gap-3">
                                        {getUnitIcon(assignment.lineItem.unitType || 'number')}
                                        {(() => {
                                          const ownerInfo = getOwnerInfo(assignment.lineItem.ownerId);
                                          
                                          if (ownerInfo) {
                                            const displayName = ownerInfo.name || 'Unknown';
                                            
                                            return (
                                              <div className="flex items-center">
                                                <Avatar className="h-8 w-8 flex-shrink-0 ring-2 ring-background shadow-sm">
                                                  <AvatarImage src={`/api/avatar/${ownerInfo.id}`} alt={displayName} />
                                                  <AvatarFallback className="text-xs font-semibold text-primary-foreground bg-primary">
                                                    {getUserInitials(displayName)}
                                                  </AvatarFallback>
                                                </Avatar>
                                              </div>
                                            );
                                          } else {
                                            return (
                                              <div className="flex items-center">
                                                <Avatar className="h-8 w-8 flex-shrink-0 ring-2 ring-background shadow-sm">
                                                  <AvatarFallback className="text-xs font-semibold text-muted-foreground bg-muted">
                                                    ?
                                                  </AvatarFallback>
                                                </Avatar>
                                              </div>
                                            );
                                          }
                                        })()}
                                        <div className="flex-1 min-w-0">
                                          <button
                                            onClick={() => setSelectedMetricForDefinition(assignment.lineItem)}
                                            className="font-medium text-sm leading-snug text-left hover:text-primary hover:underline underline-offset-2 transition-colors cursor-pointer"
                                            title="Click to view metric definition"
                                            data-testid={`metric-title-${assignment.lineItem.id}`}
                                          >
                                            {assignment.lineItem.title}
                                          </button>
                                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                            {/* Owner name badge */}
                                            {(() => {
                                              const ownerInfo = getOwnerInfo(assignment.lineItem.ownerId);
                                              const displayName = ownerInfo?.name || 'Unknown';
                                              return (
                                                <span className="text-xs text-muted-foreground" data-testid={`owner-name-${assignment.id}`}>
                                                  {displayName}
                                                </span>
                                              );
                                            })()}
                                            {assignment.lineItem.goalValue && (
                                              <>
                                                <span className="text-xs text-muted-foreground">•</span>
                                                <span className="text-xs text-muted-foreground">
                                                  Goal: {assignment.lineItem.goalValue}
                                                </span>
                                              </>
                                            )}
                                          </div>
                                        </div>
                                        {/* Progress Circle */}
                                        {assignment.lineItem.goalValue && parseFloat(assignment.lineItem.goalValue) > 0 && (
                                          <div className="flex items-center">
                                            {(() => {
                                              // Calculate current progress from total of all entries
                                              const progressPeriods = periodsCache[scorecard.id] || generateDatePeriods(scorecard.period, periodCount);
                                              const currentTotal = progressPeriods.reduce((sum, period) => {
                                                const value = getEntryNumericValue(assignment.lineItem.id, period.dateKey);
                                                return sum + value;
                                              }, 0);
                                              
                                              const goalValue = parseFloat(assignment.lineItem.goalValue) || 0;
                                              const progress = goalValue > 0 ? Math.min((currentTotal / goalValue) * 100, 100) : 0;
                                              const circumference = 2 * Math.PI * 14; // radius of 14
                                              const strokeDasharray = circumference;
                                              const strokeDashoffset = circumference - (progress / 100) * circumference;
                                              
                                              // Color based on progress
                                              const getProgressColor = (prog: number) => {
                                                if (prog >= 100) return "#22c55e"; // green
                                                if (prog >= 75) return "#84cc16"; // lime  
                                                if (prog >= 50) return "#eab308"; // yellow
                                                if (prog >= 25) return "#f97316"; // orange
                                                return "#ef4444"; // red
                                              };
                                              
                                              return (
                                                <div className="relative w-8 h-8 flex items-center justify-center">
                                                  <svg className="w-8 h-8 -rotate-90" viewBox="0 0 32 32">
                                                    {/* Background circle */}
                                                    <circle
                                                      cx="16"
                                                      cy="16"
                                                      r="14"
                                                      stroke="currentColor"
                                                      strokeWidth="2"
                                                      fill="none"
                                                      className="text-muted-foreground/20"
                                                    />
                                                    {/* Progress circle */}
                                                    <circle
                                                      cx="16"
                                                      cy="16"
                                                      r="14"
                                                      stroke={getProgressColor(progress)}
                                                      strokeWidth="2"
                                                      fill="none"
                                                      strokeDasharray={strokeDasharray}
                                                      strokeDashoffset={strokeDashoffset}
                                                      strokeLinecap="round"
                                                      className="transition-all duration-300 ease-in-out"
                                                    />
                                                  </svg>
                                                  <div className="absolute inset-0 flex items-center justify-center">
                                                    <span className="text-[10px] font-medium" style={{ color: getProgressColor(progress) }}>
                                                      {Math.round(progress)}%
                                                    </span>
                                                  </div>
                                                </div>
                                              );
                                            })()}
                                          </div>
                                        )}
                                        <DropdownMenu 
                                          open={openDropdown === assignment.id} 
                                          onOpenChange={(open) => setOpenDropdown(open ? assignment.id : null)}
                                        >
                                          <DropdownMenuTrigger asChild>
                                            <Button
                                              variant="ghost"
                                              size="sm"
                                              className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100 hover:opacity-100"
                                              data-testid={`button-measurable-options-${assignment.id}`}
                                            >
                                              <MoreHorizontal className="h-4 w-4" />
                                            </Button>
                                          </DropdownMenuTrigger>
                                          <DropdownMenuContent align="end">
                                            <DropdownMenuItem
                                              onClick={() => {
                                                handleOpenEditMeasurable(assignment.lineItem);
                                                setOpenDropdown(null);
                                              }}
                                              data-testid={`menu-edit-measurable-${assignment.id}`}
                                            >
                                              <Pencil className="h-4 w-4 mr-2" />
                                              Edit Measurable
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                              onClick={() => {
                                                setSelectedAssignmentForOwnerChange(assignment);
                                                setShowChangeOwner(true);
                                                setOpenDropdown(null);
                                              }}
                                              data-testid={`menu-change-owner-${assignment.id}`}
                                            >
                                              <User className="h-4 w-4 mr-2" />
                                              Change Owner
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                              onClick={() => {
                                                setLineItemToCopy(assignment.lineItem);
                                                setCopyTargetScorecards([]);
                                                setCopyPeriodOverride("");
                                                setShowCopyMetric(true);
                                                setOpenDropdown(null);
                                              }}
                                              data-testid={`menu-copy-metric-${assignment.id}`}
                                            >
                                              <Copy className="h-4 w-4 mr-2" />
                                              Copy Metric
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                              onClick={() => handleRemoveAssignment(assignment.id, assignment.lineItem.title)}
                                              className="text-red-600 hover:text-red-700 focus:text-red-700"
                                              data-testid={`menu-remove-assignment-${assignment.id}`}
                                            >
                                              <Trash2 className="h-4 w-4 mr-2" />
                                              Remove from scorecard
                                            </DropdownMenuItem>
                                          </DropdownMenuContent>
                                        </DropdownMenu>
                                      </div>
                                    </td>
                                    
                                    {/* Total Column - render if ANY row in this scorecard has showTotal enabled */}
                                    {assignments[scorecard.id]?.some((a: any) => a.lineItem.showTotal) && (
                                      <td className="p-2 bg-blue-50 dark:bg-blue-900/20 sticky z-10" style={{ left: '340px' }}>
                                        {assignment.lineItem.showTotal ? (
                                          <div className="text-center text-sm font-semibold text-blue-700 dark:text-blue-300 min-h-[2rem] flex items-center justify-center">
                                            {(() => {
                                              const totalPeriods = periodsCache[scorecard.id] || generateDatePeriods(scorecard.period, periodCount);
                                              const total = totalPeriods.reduce((sum, period) => {
                                                const value = getEntryNumericValue(assignment.lineItem.id, period.dateKey);
                                                return sum + value;
                                              }, 0);
                                              return formatMetricValue(total, assignment.lineItem.unitType);
                                            })()}
                                          </div>
                                        ) : (
                                          <div className="min-h-[2rem]" />
                                        )}
                                      </td>
                                    )}
                                    
                                    {/* Average Column - render if ANY row in this scorecard has showAverage enabled */}
                                    {assignments[scorecard.id]?.some((a: any) => a.lineItem.showAverage) && (
                                      <td className="p-2 bg-green-50 dark:bg-green-900/20 sticky z-10" style={{ left: `${340 + (assignments[scorecard.id]?.some((a: any) => a.lineItem.showTotal) ? 100 : 0)}px` }}>
                                        {assignment.lineItem.showAverage ? (
                                          <div className="text-center text-sm font-semibold text-green-700 dark:text-green-300 min-h-[2rem] flex items-center justify-center">
                                            {(() => {
                                              const avgPeriods = periodsCache[scorecard.id] || generateDatePeriods(scorecard.period, periodCount);
                                              const values = avgPeriods.map(period => getEntryNumericValue(assignment.lineItem.id, period.dateKey)).filter(val => val > 0);
                                              
                                              if (values.length === 0) return '—';
                                              const average = values.reduce((sum, val) => sum + val, 0) / values.length;
                                              return formatMetricValue(average, assignment.lineItem.unitType);
                                            })()}
                                          </div>
                                        ) : (
                                          <div className="min-h-[2rem]" />
                                        )}
                                      </td>
                                    )}
                                    
                                    {/* Goal Column - render if ANY row in this scorecard has showGoal enabled */}
                                    {assignments[scorecard.id]?.some((a: any) => a.lineItem.showGoal) && (
                                      <td className="p-2 bg-yellow-50 dark:bg-yellow-900/20 sticky z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]" style={{ left: `${340 + (assignments[scorecard.id]?.some((a: any) => a.lineItem.showTotal) ? 100 : 0) + (assignments[scorecard.id]?.some((a: any) => a.lineItem.showAverage) ? 100 : 0)}px` }}>
                                        {assignment.lineItem.showGoal ? (
                                          <div className="text-center text-sm font-semibold text-yellow-700 dark:text-yellow-300 min-h-[2rem] flex items-center justify-center">
                                            {formatMetricValue(assignment.lineItem.goalValue || 0, assignment.lineItem.unitType)}
                                          </div>
                                        ) : (
                                          <div className="min-h-[2rem]" />
                                        )}
                                      </td>
                                    )}
                                    
                                    {(periodsCache[scorecard.id] || generateDatePeriods(scorecard.period, periodCount)).map((period, periodIndex) => {
                                      const currentValue = getEntryValue(assignment.lineItem.id, period.dateKey);
                                      const isFormulaMetric = assignment.lineItem.isFormula && !assignment.lineItem.allowManualOverride;
                                      const isCalculated = isFormulaMetric || (assignment.lineItem.isPulse && assignment.lineItem.periodInterval !== 'daily');
                                      
                                      return (
                                        <td key={`${assignment.lineItem.id}-${period.dateKey}`} className="p-2 relative">
                                          <MemoizedScorecardCell
                                            lineItemId={assignment.lineItem.id}
                                            dateKey={period.dateKey}
                                            value={currentValue}
                                            unitType={assignment.lineItem.unitType}
                                            goalValue={assignment.lineItem.goalValue}
                                            orientationRule={assignment.lineItem.orientationRule}
                                            isCalculated={isCalculated}
                                            isFormulaMetric={isFormulaMetric}
                                            scorecardId={scorecard.id}
                                            period={scorecard.period}
                                            onValueChange={handleCellValueChange}
                                            isEditable={assignment.lineItem.isEditable !== false}
                                            testIdPrefix="input"
                                            className="w-full min-h-[2rem]"
                                          />
                                          {isCalculated && currentValue && (
                                            <div className="absolute -top-1 -right-1 w-2 h-2 bg-blue-500 rounded-full" 
                                                 title={isFormulaMetric ? "Calculated from formula" : "Auto-calculated from daily entries"} />
                                          )}
                                        </td>
                                      );
                                    })}
                                  </SortableLineItemRow>
                                ))}
                              </tbody>
                                </SortableContext>
                              </DndContext>
                            </table>
                            </div>
                          </>
                        ) : (
                          <div className="text-center py-8">
                            <Target className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
                            <h3 className="text-lg font-medium text-muted-foreground">No measurables assigned</h3>
                            <p className="text-sm text-muted-foreground">
                              Add measurables to start tracking data for this scorecard.
                            </p>
                          </div>
                        );
                        })()}
                      </CardContent>
                          </Card>
                        </SortableScorecardWrapper>
                      ))}
                    </SortableContext>
                  </DndContext>
                ) : scorecards && scorecards.length > 0 ? (
                  <div className="text-center py-12">
                    <BarChart3 className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-muted-foreground">No scorecards match the filter</h3>
                    <p className="text-sm text-muted-foreground">
                      Try selecting a different period filter or create a new scorecard.
                    </p>
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <BarChart3 className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-muted-foreground">No scorecards yet</h3>
                    <p className="text-sm text-muted-foreground">
                      Create your first scorecard to start tracking team metrics.
                    </p>
                  </div>
                )}
              </div>
              {/* End of Scorecards List */}
              </div>
              {/* End of Scrollable Content Area */}
            </div>
          )}
        </main>
      </div>
      
      {/* Measurable Options Dialog */}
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
      
      {/* Create Measurable Sheet */}
      <Sheet open={showCreateMeasurable} onOpenChange={setShowCreateMeasurable}>
        <SheetContent side="right" className="w-full sm:w-[540px] sm:max-w-[90vw] p-0 flex flex-col h-[100dvh]">
          <div className="p-4 sm:p-6 border-b shrink-0">
            <SheetHeader>
              <SheetTitle>Create Measurable</SheetTitle>
            </SheetHeader>
          </div>
          
          <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6">
            <div className="space-y-6 py-6">
            
            {/* Title */}
            <div>
              <Label htmlFor="measurable-title">Title</Label>
              <Input
                id="measurable-title"
                value={newMeasurable.name}
                onChange={(e) => setNewMeasurable({ ...newMeasurable, name: e.target.value })}
                placeholder="Enter measurable title"
                className="mt-2"
              />
            </div>
            
            {/* Description */}
            <div>
              <Label htmlFor="measurable-description">Description (Optional)</Label>
              <Textarea
                id="measurable-description"
                value={newMeasurable.description}
                onChange={(e) => setNewMeasurable({ ...newMeasurable, description: e.target.value })}
                placeholder="Add a description"
                className="mt-2 min-h-[100px]"
              />
            </div>
            
            {/* Period Interval */}
            <div>
              <Label htmlFor="period-interval">Period Interval</Label>
              <Select 
                value={newMeasurable.periodInterval} 
                onValueChange={(value) => setNewMeasurable({ ...newMeasurable, periodInterval: value })}
                disabled={true}
              >
                <SelectTrigger className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {/* Only show the scorecard's period as an option */}
                  {selectedScorecard && periodOptions
                    .filter(option => option.value === selectedScorecard.period)
                    .map(option => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))
                  }
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground mt-1">
                Period must match the scorecard ({selectedScorecard?.period})
              </p>
            </div>
            
            {/* Owner */}
            <div>
              <Label htmlFor="owner">Owner</Label>
              <Select 
                value={newMeasurable.owner} 
                onValueChange={(value) => setNewMeasurable({ ...newMeasurable, owner: value })}
              >
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder="Select owner" />
                </SelectTrigger>
                <SelectContent>
                  {teamMembers.map((member) => (
                    <SelectItem key={member.id} value={member.id}>
                      {member.user?.name || member.name || 'Unknown User'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            {/* Columns */}
            <div className="space-y-4">
              <Label>Columns</Label>
              
              <div className="space-y-3">
                <div className="flex items-start space-x-3">
                  <Checkbox
                    id="show-total"
                    checked={newMeasurable.showTotal}
                    onCheckedChange={(checked) => 
                      setNewMeasurable({ ...newMeasurable, showTotal: checked as boolean })
                    }
                    className="mt-1"
                  />
                  <div className="space-y-1">
                    <Label htmlFor="show-total" className="font-normal cursor-pointer">
                      Show Total
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      This column shows the sum total of all the data points in this row.
                    </p>
                  </div>
                </div>
                
                <div className="flex items-start space-x-3">
                  <Checkbox
                    id="show-average"
                    checked={newMeasurable.showAverage}
                    onCheckedChange={(checked) => 
                      setNewMeasurable({ ...newMeasurable, showAverage: checked as boolean })
                    }
                    className="mt-1"
                  />
                  <div className="space-y-1">
                    <Label htmlFor="show-average" className="font-normal cursor-pointer">
                      Show Average
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      This column shows the average of all the data points in this row.
                    </p>
                  </div>
                </div>
                
                <div className="flex items-start space-x-3">
                  <Checkbox
                    id="show-goal"
                    checked={newMeasurable.showGoal}
                    onCheckedChange={(checked) => 
                      setNewMeasurable({ ...newMeasurable, showGoal: checked as boolean })
                    }
                    className="mt-1"
                  />
                  <div className="space-y-1">
                    <Label htmlFor="show-goal" className="font-normal cursor-pointer">
                      Show Goal
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      This column shows the intended goal of this measurable. You can choose to hide it for measurables you wish to just monitor.
                    </p>
                  </div>
                </div>
              </div>
            </div>
            
            {/* Goal Section */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Goal</h3>
              
              {/* Unit */}
              <div>
                <Label htmlFor="unit">Unit</Label>
                <Select 
                  value={newMeasurable.unit} 
                  onValueChange={(value) => setNewMeasurable({ ...newMeasurable, unit: value })}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {unitOptions.map(option => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              {/* Orientation Rule */}
              <div>
                <Label htmlFor="orientation">Orientation rule</Label>
                <Select 
                  value={newMeasurable.orientation} 
                  onValueChange={(value) => setNewMeasurable({ ...newMeasurable, orientation: value })}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {orientationOptions.map(option => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              {/* Value */}
              <div>
                <Label htmlFor="goal-value">Value</Label>
                <Input
                  id="goal-value"
                  type="number"
                  value={newMeasurable.goalValue}
                  onChange={(e) => setNewMeasurable({ ...newMeasurable, goalValue: e.target.value })}
                  className="mt-2"
                />
              </div>
              
              {/* Trailing Calculation */}
              <div>
                <Label htmlFor="calculation">Trailing 4 & 13 week calculation</Label>
                <Select 
                  value={newMeasurable.calculation} 
                  onValueChange={(value) => setNewMeasurable({ ...newMeasurable, calculation: value })}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {calculationOptions.map(option => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              {/* Enable Formula - Unified Component */}
              <div data-testid="enable-formula-section" className="pt-5 mt-5 border-t-2 border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 rounded-lg p-4 -mx-2">
                <div className="flex items-center justify-between gap-4 mb-2">
                  <div className="flex-1">
                    <Label className="text-base font-semibold text-amber-900 dark:text-amber-100">Enable Formula</Label>
                    <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">Calculate this measurable from other metrics</p>
                  </div>
                  <button 
                    type="button"
                    data-testid="formula-toggle-btn"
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
                    className={cn(
                      "relative inline-flex h-7 w-14 items-center rounded-full transition-colors shadow-sm",
                      newMeasurable.isFormula ? "bg-amber-600" : "bg-gray-300 dark:bg-gray-600"
                    )}
                  >
                    <span 
                      className={cn(
                        "inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform",
                        newMeasurable.isFormula ? "translate-x-8" : "translate-x-1"
                      )}
                    />
                  </button>
                </div>
                
                {/* Formula Builder - shows when enabled */}
                {newMeasurable.isFormula && (
                  <div className="mt-4 space-y-4">
                    <h4 className="text-lg font-semibold text-amber-800 dark:text-amber-200">Formula Builder</h4>
                    
                    <div className="space-y-4 p-4 bg-amber-100/50 dark:bg-amber-900/20 rounded-lg">
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800"
                          onClick={() => setShowFormulaMeasurableSelector(true)}
                        >
                          + Measurable
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800"
                          onClick={() => setShowFormulaNumberInput(true)}
                        >
                          + Number
                        </Button>
                        <div className="w-px h-6 bg-amber-300 self-center mx-1" />
                        <Button type="button" variant="outline" size="sm" className="w-10 border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800" onClick={() => addFormulaToken({ type: 'operator', value: '+' })}>+</Button>
                        <Button type="button" variant="outline" size="sm" className="w-10 border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800" onClick={() => addFormulaToken({ type: 'operator', value: '-' })}>−</Button>
                        <Button type="button" variant="outline" size="sm" className="w-10 border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800" onClick={() => addFormulaToken({ type: 'operator', value: '*' })}>×</Button>
                        <Button type="button" variant="outline" size="sm" className="w-10 border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800" onClick={() => addFormulaToken({ type: 'operator', value: '/' })}>÷</Button>
                        <div className="w-px h-6 bg-amber-300 self-center mx-1" />
                        <Button type="button" variant="outline" size="sm" className="w-10 border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800" onClick={() => addFormulaToken({ type: 'parenthesis', value: '(' })}>(</Button>
                        <Button type="button" variant="outline" size="sm" className="w-10 border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800" onClick={() => addFormulaToken({ type: 'parenthesis', value: ')' })}>)</Button>
                        <div className="w-px h-6 bg-amber-300 self-center mx-1" />
                        <Button type="button" variant="outline" size="sm" className="w-10 border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800" onClick={removeLastFormulaToken} disabled={newMeasurable.formula.length === 0}>⌫</Button>
                        <Button type="button" variant="outline" size="sm" className="border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800" onClick={clearFormula} disabled={newMeasurable.formula.length === 0}>Clear</Button>
                      </div>
                      
                      {showFormulaNumberInput && (
                        <div className="flex gap-2 items-center p-3 bg-white dark:bg-background rounded border border-amber-300">
                          <Input
                            type="number"
                            placeholder="Enter number"
                            value={formulaNumberInput}
                            onChange={(e) => setFormulaNumberInput(e.target.value)}
                            className="w-32"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleAddFormulaNumber();
                              if (e.key === 'Escape') setShowFormulaNumberInput(false);
                            }}
                          />
                          <Button size="sm" onClick={handleAddFormulaNumber}>Add</Button>
                          <Button size="sm" variant="ghost" onClick={() => setShowFormulaNumberInput(false)}>Cancel</Button>
                        </div>
                      )}
                      
                      <MeasurablePickerDialog
                        open={showFormulaMeasurableSelector}
                        onOpenChange={setShowFormulaMeasurableSelector}
                        onSelect={(item) => handleAddFormulaMeasurable(item)}
                        selectedIds={newMeasurable.formula
                          .filter((t): t is FormulaToken & { type: 'measurable' } => t.type === 'measurable')
                          .map(t => t.id)}
                        title="All Measurables"
                      />
                      
                      <div className="min-h-[60px] bg-white dark:bg-background rounded-lg border-2 border-amber-300 p-4">
                        {newMeasurable.formula.length > 0 ? (
                          <div className="flex flex-wrap gap-2 items-center">
                            {newMeasurable.formula.map((token, index) => {
                              if (token.type === 'measurable') {
                                return (
                                  <Badge key={index} className="bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 text-sm">
                                    {token.title}
                                  </Badge>
                                );
                              } else if (token.type === 'number') {
                                return (
                                  <Badge key={index} variant="secondary" className="px-3 py-1.5 text-sm">
                                    {token.value}
                                  </Badge>
                                );
                              } else if (token.type === 'operator') {
                                const displayOp = token.value === '*' ? '×' : token.value === '/' ? '÷' : token.value;
                                return <span key={index} className="text-xl font-bold px-2">{displayOp}</span>;
                              } else {
                                return <span key={index} className="text-xl font-bold">{token.value}</span>;
                              }
                            })}
                            <Input
                              type="text"
                              placeholder="+ - × ÷ ( ) or number..."
                              className="flex-1 min-w-[150px] border border-dashed border-amber-400 shadow-none focus-visible:ring-1 focus-visible:ring-amber-500 bg-amber-50/50 dark:bg-amber-900/20 text-base rounded px-2"
                              autoFocus
                              onKeyDown={(e) => {
                                if (e.key === 'Backspace' && e.currentTarget.value === '' && newMeasurable.formula.length > 0) {
                                  removeLastFormulaToken();
                                } else if (e.key === '+' || e.key === '-') {
                                  e.preventDefault();
                                  addFormulaToken({ type: 'operator', value: e.key });
                                } else if (e.key === '*') {
                                  e.preventDefault();
                                  addFormulaToken({ type: 'operator', value: '*' });
                                } else if (e.key === '/') {
                                  e.preventDefault();
                                  addFormulaToken({ type: 'operator', value: '/' });
                                } else if (e.key === '(' || e.key === ')') {
                                  e.preventDefault();
                                  addFormulaToken({ type: 'parenthesis', value: e.key });
                                } else if (e.key === 'Enter' && e.currentTarget.value.trim()) {
                                  e.preventDefault();
                                  const val = e.currentTarget.value.trim();
                                  const num = parseFloat(val);
                                  if (!isNaN(num)) {
                                    addFormulaToken({ type: 'number', value: num.toString() });
                                    e.currentTarget.value = '';
                                  }
                                }
                              }}
                            />
                          </div>
                        ) : (
                          <Input
                            type="text"
                            placeholder="Click here to type formula (+ - × ÷ numbers) or use buttons above..."
                            className="border border-dashed border-amber-400 shadow-none focus-visible:ring-1 focus-visible:ring-amber-500 bg-amber-50/50 dark:bg-amber-900/20 text-base text-center rounded"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === '+' || e.key === '-') {
                                e.preventDefault();
                                addFormulaToken({ type: 'operator', value: e.key });
                              } else if (e.key === '*') {
                                e.preventDefault();
                                addFormulaToken({ type: 'operator', value: '*' });
                              } else if (e.key === '/') {
                                e.preventDefault();
                                addFormulaToken({ type: 'operator', value: '/' });
                              } else if (e.key === '(' || e.key === ')') {
                                e.preventDefault();
                                addFormulaToken({ type: 'parenthesis', value: e.key });
                              } else if (e.key === 'Enter' && e.currentTarget.value.trim()) {
                                e.preventDefault();
                                const val = e.currentTarget.value.trim();
                                const num = parseFloat(val);
                                if (!isNaN(num)) {
                                  addFormulaToken({ type: 'number', value: num.toString() });
                                  e.currentTarget.value = '';
                                }
                              }
                            }}
                          />
                        )}
                      </div>
                      
                      {newMeasurable.formula.length > 0 && (
                        <div className="flex items-center gap-2 p-2 rounded bg-white dark:bg-background">
                          {(() => {
                            const validation = validateFormula(newMeasurable.formula);
                            return validation.isValid ? (
                              <>
                                <CheckCircle className="h-5 w-5 text-green-600" />
                                <span className="text-sm font-medium text-green-600">{validation.message}</span>
                              </>
                            ) : (
                              <>
                                <X className="h-5 w-5 text-red-600" />
                                <span className="text-sm font-medium text-red-600">{validation.message}</span>
                              </>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
            </div>
          </div>
          
          {/* Fixed Footer with Action Buttons */}
          <div className="border-t p-4 sm:p-6 shrink-0 bg-background">
            <div className="flex justify-end gap-3">
              <Button
                variant="outline"
                onClick={() => setShowCreateMeasurable(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={handleCreateMeasurable}
                disabled={createLineItemMutation.isPending}
              >
                {createLineItemMutation.isPending ? "Creating..." : "Create Measurable"}
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
      
      {/* Add Existing Measurables Dialog */}
      <AllMeasurablesModal
        open={showAddExisting}
        onOpenChange={setShowAddExisting}
        onAdd={(lineItemIds) => {
          if (selectedScorecard && lineItemIds.length > 0) {
            addLineItemsToScorecardMutation.mutate({
              scorecardId: selectedScorecard.id,
              lineItemIds: lineItemIds,
            });
          }
        }}
        isAdding={addLineItemsToScorecardMutation.isPending}
        periodFilter={selectedScorecard?.period}
      />
      
      {/* Change Owner Dialog */}
      <Dialog open={showChangeOwner} onOpenChange={setShowChangeOwner}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Change Owner</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
              {selectedAssignmentForOwnerChange && (
                <>
                  {getUnitIcon(selectedAssignmentForOwnerChange.lineItem.unitType || 'number')}
                  <div>
                    <p className="font-medium">{selectedAssignmentForOwnerChange.lineItem.title}</p>
                    <p className="text-sm text-muted-foreground">
                      Current owner: {(() => {
                        const owner = getOwnerInfo(selectedAssignmentForOwnerChange.lineItem.ownerId);
                        return owner?.name || 'Unknown';
                      })()}
                    </p>
                  </div>
                </>
              )}
            </div>
            
            <div>
              <Label htmlFor="new-owner">Select New Owner</Label>
              <Select 
                onValueChange={(ownerId) => {
                  if (selectedAssignmentForOwnerChange) {
                    updateLineItemOwnerMutation.mutate({
                      lineItemId: selectedAssignmentForOwnerChange.lineItem.id,
                      ownerId
                    });
                  }
                }}
              >
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder="Choose new owner..." />
                </SelectTrigger>
                <SelectContent>
                  {companyUsers.map((member: any) => (
                    <SelectItem key={member.id} value={member.id}>
                      <div className="flex items-center gap-2">
                        <Avatar className="h-5 w-5">
                          <AvatarImage src={`/api/avatar/${member.id}`} alt={member.name} />
                          <AvatarFallback className="text-xs">
                            {getUserInitials(member.name || 'Unknown')}
                          </AvatarFallback>
                        </Avatar>
                        {member.name || 'Unknown User'}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div className="flex justify-end gap-3">
              <Button
                variant="outline"
                onClick={() => setShowChangeOwner(false)}
              >
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Scorecard Confirmation Dialog */}
      <AlertDialog open={!!scorecardToDelete} onOpenChange={(open) => !open && setScorecardToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Scorecard</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{scorecardToDelete?.name}"? This will remove the scorecard and all its data. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setScorecardToDelete(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (scorecardToDelete) {
                  deleteScorecardMutation.mutate(scorecardToDelete.id);
                  setScorecardToDelete(null);
                }
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-delete-scorecard"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Copy Metric Dialog */}
      <Dialog open={showCopyMetric} onOpenChange={setShowCopyMetric}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Copy Metric</DialogTitle>
            <DialogDescription>
              Copy this metric to other scorecards. The new metric will be independent with no historical data.
            </DialogDescription>
          </DialogHeader>
          
          {lineItemToCopy && (
            <div className="space-y-4">
              {/* Source metric info */}
              <div className="bg-muted p-4 rounded-lg space-y-2">
                <div>
                  <Label className="text-xs text-muted-foreground">Title</Label>
                  <p className="font-medium">{lineItemToCopy.title}</p>
                </div>
                {lineItemToCopy.description && (
                  <div>
                    <Label className="text-xs text-muted-foreground">Description</Label>
                    <p className="text-sm">{lineItemToCopy.description}</p>
                  </div>
                )}
                <div className="flex gap-4">
                  <div>
                    <Label className="text-xs text-muted-foreground">Period</Label>
                    <p className="text-sm capitalize">{lineItemToCopy.periodInterval}</p>
                  </div>
                  {lineItemToCopy.goalValue && (
                    <div>
                      <Label className="text-xs text-muted-foreground">Goal</Label>
                      <p className="text-sm">{lineItemToCopy.goalValue}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Period Override */}
              <div>
                <Label htmlFor="copy-period">New Period (optional)</Label>
                <p className="text-xs text-muted-foreground mb-2">
                  Leave empty to match destination scorecard's period, or select a specific period.
                </p>
                <Select value={copyPeriodOverride} onValueChange={setCopyPeriodOverride}>
                  <SelectTrigger>
                    <SelectValue placeholder="Match scorecard period" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="quarterly">Quarterly</SelectItem>
                    <SelectItem value="annual">Annual</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Target Scorecards */}
              <div>
                <Label>Select Destination Scorecards</Label>
                <p className="text-xs text-muted-foreground mb-2">
                  Choose one or more scorecards to copy this metric to.
                </p>
                <div className="border rounded-lg max-h-[200px] overflow-y-auto">
                  {scorecards.map((sc) => (
                    <div 
                      key={sc.id}
                      className="flex items-center gap-3 p-3 hover:bg-muted/50 border-b last:border-b-0"
                    >
                      <Checkbox
                        checked={copyTargetScorecards.includes(sc.id)}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setCopyTargetScorecards([...copyTargetScorecards, sc.id]);
                          } else {
                            setCopyTargetScorecards(copyTargetScorecards.filter(id => id !== sc.id));
                          }
                        }}
                        data-testid={`checkbox-copy-target-${sc.id}`}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">{sc.name}</p>
                        <p className="text-xs text-muted-foreground capitalize">{sc.period}</p>
                      </div>
                      <Badge variant="secondary" className={getPeriodColor(sc.period)}>
                        {sc.period}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <Button variant="outline" onClick={() => setShowCopyMetric(false)}>
                  Cancel
                </Button>
                <Button 
                  onClick={handleCopyMetric}
                  disabled={copyTargetScorecards.length === 0 || copyMetricMutation.isPending}
                  data-testid="button-copy-metric-confirm"
                >
                  {copyMetricMutation.isPending ? "Copying..." : `Copy to ${copyTargetScorecards.length} Scorecard${copyTargetScorecards.length !== 1 ? 's' : ''}`}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Measurable Dialog */}
      <Dialog open={showEditMeasurable} onOpenChange={setShowEditMeasurable}>
        <DialogContent className="sm:max-w-[480px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Measurable</DialogTitle>
          </DialogHeader>
          <div className="space-y-5 py-2">
            <div>
              <Label htmlFor="edit-title">Title</Label>
              <Input
                id="edit-title"
                placeholder="Enter measurable title"
                value={editFormData.title}
                onChange={(e) => setEditFormData({ ...editFormData, title: e.target.value })}
                className="mt-1.5"
              />
            </div>

            <div>
              <Label htmlFor="edit-description">Description (Optional)</Label>
              <Textarea
                id="edit-description"
                placeholder="Add a description"
                value={editFormData.description}
                onChange={(e) => setEditFormData({ ...editFormData, description: e.target.value })}
                className="mt-1.5"
                rows={3}
              />
            </div>

            <div>
              <Label htmlFor="edit-period">Period Interval</Label>
              <Select
                value={editFormData.periodInterval}
                onValueChange={(value) => setEditFormData({ ...editFormData, periodInterval: value })}
              >
                <SelectTrigger className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="quarterly">Quarterly</SelectItem>
                  <SelectItem value="annual">Annual</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="edit-owner">Owner</Label>
              <Select
                value={editFormData.ownerId}
                onValueChange={(value) => setEditFormData({ ...editFormData, ownerId: value })}
              >
                <SelectTrigger className="mt-1.5">
                  <SelectValue placeholder="Select owner" />
                </SelectTrigger>
                <SelectContent>
                  {companyUsers.map((member: any) => (
                    <SelectItem key={member.id} value={member.id}>
                      <div className="flex items-center gap-2">
                        <Avatar className="h-5 w-5">
                          <AvatarImage src={`/api/avatar/${member.id}`} alt={member.name} />
                          <AvatarFallback className="text-xs">
                            {getUserInitials(member.name || 'Unknown')}
                          </AvatarFallback>
                        </Avatar>
                        {member.name || 'Unknown User'}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-base font-semibold">Columns</Label>
              <div className="space-y-3 mt-2">
                <div className="flex items-start gap-3">
                  <Checkbox
                    id="edit-show-total"
                    checked={editFormData.showTotal}
                    onCheckedChange={(checked) => setEditFormData({ ...editFormData, showTotal: !!checked })}
                  />
                  <div>
                    <Label htmlFor="edit-show-total" className="font-medium cursor-pointer">Show Total</Label>
                    <p className="text-xs text-muted-foreground">This column shows the sum total of all the data points in this row.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Checkbox
                    id="edit-show-average"
                    checked={editFormData.showAverage}
                    onCheckedChange={(checked) => setEditFormData({ ...editFormData, showAverage: !!checked })}
                  />
                  <div>
                    <Label htmlFor="edit-show-average" className="font-medium cursor-pointer">Show Average</Label>
                    <p className="text-xs text-muted-foreground">This column shows the average of all the data points in this row.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Checkbox
                    id="edit-show-goal"
                    checked={editFormData.showGoal}
                    onCheckedChange={(checked) => setEditFormData({ ...editFormData, showGoal: !!checked })}
                  />
                  <div>
                    <Label htmlFor="edit-show-goal" className="font-medium cursor-pointer">Show Goal</Label>
                    <p className="text-xs text-muted-foreground">This column shows the intended goal of this measurable. You can choose to hide it for measurables you wish to just monitor.</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t pt-4">
              <Label className="text-base font-semibold">Goal</Label>
              <div className="space-y-3 mt-3">
                <div>
                  <Label htmlFor="edit-unit">Unit</Label>
                  <Select
                    value={editFormData.unitType}
                    onValueChange={(value) => setEditFormData({ ...editFormData, unitType: value })}
                  >
                    <SelectTrigger className="mt-1.5">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="number">Number</SelectItem>
                      <SelectItem value="currency">Currency</SelectItem>
                      <SelectItem value="percentage">Percentage</SelectItem>
                      <SelectItem value="yes_no">Yes/No</SelectItem>
                      <SelectItem value="time">Time</SelectItem>
                      <SelectItem value="total">Total (default)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="edit-orientation">Orientation rule</Label>
                  <Select
                    value={editFormData.orientationRule}
                    onValueChange={(value) => setEditFormData({ ...editFormData, orientationRule: value })}
                  >
                    <SelectTrigger className="mt-1.5">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="greater_than_or_equal">Greater than or equal to goal</SelectItem>
                      <SelectItem value="less_than_or_equal">Less than or equal to goal</SelectItem>
                      <SelectItem value="equal_to">Equal to goal</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="edit-goal-value">Value</Label>
                  <Input
                    id="edit-goal-value"
                    placeholder="Enter goal value"
                    value={editFormData.goalValue}
                    onChange={(e) => setEditFormData({ ...editFormData, goalValue: e.target.value })}
                    className="mt-1.5"
                  />
                </div>
              </div>
            </div>

            <div data-testid="edit-enable-formula-section" className="pt-5 mt-5 border-t-2 border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 rounded-lg p-4 -mx-2">
                <div className="flex items-center justify-between gap-4 mb-2">
                  <div className="flex-1">
                    <Label className="text-base font-semibold text-amber-900 dark:text-amber-100">Enable Formula</Label>
                    <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">Calculate this measurable from other metrics</p>
                  </div>
                  <button 
                    type="button"
                    data-testid="edit-formula-toggle-btn"
                    onClick={() => {
                      const newIsFormula = !editFormData.isFormula;
                      setEditFormData({ 
                        ...editFormData, 
                        isFormula: newIsFormula,
                        formula: newIsFormula ? editFormData.formula : []
                      });
                      if (!newIsFormula) {
                        setShowEditFormulaNumberInput(false);
                        setShowEditFormulaMeasurableSelector(false);
                      }
                    }}
                    className={cn(
                      "relative inline-flex h-7 w-14 items-center rounded-full transition-colors shadow-sm",
                      editFormData.isFormula ? "bg-amber-600" : "bg-gray-300 dark:bg-gray-600"
                    )}
                  >
                    <span 
                      className={cn(
                        "inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform",
                        editFormData.isFormula ? "translate-x-8" : "translate-x-1"
                      )}
                    />
                  </button>
                </div>
                
                {editFormData.isFormula && (
                  <div className="mt-4 space-y-4">
                    <h4 className="text-lg font-semibold text-amber-800 dark:text-amber-200">Formula Builder</h4>
                    
                    <div className="space-y-4 p-4 bg-amber-100/50 dark:bg-amber-900/20 rounded-lg">
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800"
                          onClick={() => setShowEditFormulaMeasurableSelector(true)}
                        >
                          + Measurable
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800"
                          onClick={() => setShowEditFormulaNumberInput(true)}
                        >
                          + Number
                        </Button>
                        <div className="w-px h-6 bg-amber-300 self-center mx-1" />
                        <Button type="button" variant="outline" size="sm" className="w-10 border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800" onClick={() => addEditFormulaToken({ type: 'operator', value: '+' })}>+</Button>
                        <Button type="button" variant="outline" size="sm" className="w-10 border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800" onClick={() => addEditFormulaToken({ type: 'operator', value: '-' })}>−</Button>
                        <Button type="button" variant="outline" size="sm" className="w-10 border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800" onClick={() => addEditFormulaToken({ type: 'operator', value: '*' })}>×</Button>
                        <Button type="button" variant="outline" size="sm" className="w-10 border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800" onClick={() => addEditFormulaToken({ type: 'operator', value: '/' })}>÷</Button>
                        <div className="w-px h-6 bg-amber-300 self-center mx-1" />
                        <Button type="button" variant="outline" size="sm" className="w-10 border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800" onClick={() => addEditFormulaToken({ type: 'parenthesis', value: '(' })}>(</Button>
                        <Button type="button" variant="outline" size="sm" className="w-10 border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800" onClick={() => addEditFormulaToken({ type: 'parenthesis', value: ')' })}>)</Button>
                        <div className="w-px h-6 bg-amber-300 self-center mx-1" />
                        <Button type="button" variant="outline" size="sm" className="w-10 border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800" onClick={removeLastEditFormulaToken} disabled={editFormData.formula.length === 0}>⌫</Button>
                        <Button type="button" variant="outline" size="sm" className="border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800" onClick={clearEditFormula} disabled={editFormData.formula.length === 0}>Clear</Button>
                      </div>
                      
                      {showEditFormulaNumberInput && (
                        <div className="flex gap-2 items-center p-3 bg-white dark:bg-background rounded border border-amber-300">
                          <Input
                            type="number"
                            placeholder="Enter number"
                            value={editFormulaNumberInput}
                            onChange={(e) => setEditFormulaNumberInput(e.target.value)}
                            className="w-32"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleAddEditFormulaNumber();
                              if (e.key === 'Escape') setShowEditFormulaNumberInput(false);
                            }}
                          />
                          <Button size="sm" onClick={handleAddEditFormulaNumber}>Add</Button>
                          <Button size="sm" variant="ghost" onClick={() => setShowEditFormulaNumberInput(false)}>Cancel</Button>
                        </div>
                      )}
                      
                      <MeasurablePickerDialog
                        open={showEditFormulaMeasurableSelector}
                        onOpenChange={setShowEditFormulaMeasurableSelector}
                        onSelect={(item) => handleAddEditFormulaMeasurable(item)}
                        selectedIds={editFormData.formula
                          .filter((t): t is FormulaToken & { type: 'measurable' } => t.type === 'measurable')
                          .map(t => t.id)}
                        title="All Measurables"
                      />
                      
                      <div className="min-h-[60px] bg-white dark:bg-background rounded-lg border-2 border-amber-300 p-4">
                        {editFormData.formula.length > 0 ? (
                          <div className="flex flex-wrap gap-2 items-center">
                            {editFormData.formula.map((token, index) => {
                              if (token.type === 'measurable') {
                                return (
                                  <Badge key={index} className="bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 text-sm">
                                    {token.title}
                                  </Badge>
                                );
                              } else if (token.type === 'number') {
                                return (
                                  <Badge key={index} variant="secondary" className="px-3 py-1.5 text-sm">
                                    {token.value}
                                  </Badge>
                                );
                              } else if (token.type === 'operator') {
                                const displayOp = token.value === '*' ? '×' : token.value === '/' ? '÷' : token.value;
                                return <span key={index} className="text-xl font-bold px-2">{displayOp}</span>;
                              } else {
                                return <span key={index} className="text-xl font-bold">{token.value}</span>;
                              }
                            })}
                            <Input
                              type="text"
                              placeholder="+ - × ÷ ( ) or number..."
                              className="flex-1 min-w-[150px] border border-dashed border-amber-400 shadow-none focus-visible:ring-1 focus-visible:ring-amber-500 bg-amber-50/50 dark:bg-amber-900/20 text-base rounded px-2"
                              onKeyDown={(e) => {
                                if (e.key === 'Backspace' && e.currentTarget.value === '' && editFormData.formula.length > 0) {
                                  removeLastEditFormulaToken();
                                } else if (e.key === '+' || e.key === '-') {
                                  e.preventDefault();
                                  addEditFormulaToken({ type: 'operator', value: e.key });
                                } else if (e.key === '*') {
                                  e.preventDefault();
                                  addEditFormulaToken({ type: 'operator', value: '*' });
                                } else if (e.key === '/') {
                                  e.preventDefault();
                                  addEditFormulaToken({ type: 'operator', value: '/' });
                                } else if (e.key === '(' || e.key === ')') {
                                  e.preventDefault();
                                  addEditFormulaToken({ type: 'parenthesis', value: e.key });
                                } else if (e.key === 'Enter' && e.currentTarget.value.trim()) {
                                  e.preventDefault();
                                  const val = e.currentTarget.value.trim();
                                  const num = parseFloat(val);
                                  if (!isNaN(num)) {
                                    addEditFormulaToken({ type: 'number', value: num.toString() });
                                    e.currentTarget.value = '';
                                  }
                                }
                              }}
                            />
                          </div>
                        ) : (
                          <Input
                            type="text"
                            placeholder="Click here to type formula (+ - × ÷ numbers) or use buttons above..."
                            className="border border-dashed border-amber-400 shadow-none focus-visible:ring-1 focus-visible:ring-amber-500 bg-amber-50/50 dark:bg-amber-900/20 text-base text-center rounded"
                            onKeyDown={(e) => {
                              if (e.key === '+' || e.key === '-') {
                                e.preventDefault();
                                addEditFormulaToken({ type: 'operator', value: e.key });
                              } else if (e.key === '*') {
                                e.preventDefault();
                                addEditFormulaToken({ type: 'operator', value: '*' });
                              } else if (e.key === '/') {
                                e.preventDefault();
                                addEditFormulaToken({ type: 'operator', value: '/' });
                              } else if (e.key === '(' || e.key === ')') {
                                e.preventDefault();
                                addEditFormulaToken({ type: 'parenthesis', value: e.key });
                              } else if (e.key === 'Enter' && e.currentTarget.value.trim()) {
                                e.preventDefault();
                                const val = e.currentTarget.value.trim();
                                const num = parseFloat(val);
                                if (!isNaN(num)) {
                                  addEditFormulaToken({ type: 'number', value: num.toString() });
                                  e.currentTarget.value = '';
                                }
                              }
                            }}
                          />
                        )}
                      </div>
                      
                      {editFormData.formula.length > 0 && (
                        <div className="flex items-center gap-2 p-2 rounded bg-white dark:bg-background">
                          {(() => {
                            const validation = validateFormula(editFormData.formula);
                            return validation.isValid ? (
                              <>
                                <CheckCircle className="h-5 w-5 text-green-600" />
                                <span className="text-sm font-medium text-green-600">{validation.message}</span>
                              </>
                            ) : (
                              <>
                                <X className="h-5 w-5 text-red-600" />
                                <span className="text-sm font-medium text-red-600">{validation.message}</span>
                              </>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={() => setShowEditMeasurable(false)}>
                Cancel
              </Button>
              <Button
                onClick={handleSaveEditMeasurable}
                disabled={updateLineItemMutation.isPending}
              >
                {updateLineItemMutation.isPending ? "Updating..." : "Update Measurable"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Metric Definition Dialog */}
      <Dialog open={!!selectedMetricForDefinition} onOpenChange={(open) => !open && setSelectedMetricForDefinition(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {selectedMetricForDefinition && getUnitIcon(selectedMetricForDefinition.unitType || 'number')}
              {selectedMetricForDefinition?.title}
            </DialogTitle>
            <DialogDescription>
              Metric definition and details
            </DialogDescription>
          </DialogHeader>
          {selectedMetricForDefinition && (
            <div className="space-y-4 pt-2">
              {/* Description */}
              <div>
                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Description</Label>
                <p className="mt-1 text-sm">
                  {selectedMetricForDefinition.description || <span className="text-muted-foreground italic">No description provided</span>}
                </p>
              </div>

              {/* Goal Value */}
              {selectedMetricForDefinition.goalValue && (
                <div>
                  <Label className="text-xs text-muted-foreground uppercase tracking-wide">Goal / Target</Label>
                  <p className="mt-1 text-sm font-medium">
                    {selectedMetricForDefinition.goalValue}
                  </p>
                </div>
              )}

              {/* Source */}
              <div>
                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Data Source</Label>
                <p className="mt-1 text-sm">
                  {selectedMetricForDefinition.source || <span className="text-muted-foreground italic">No source specified</span>}
                </p>
              </div>

              {/* Calculation Methodology */}
              <div>
                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Calculation Methodology</Label>
                <p className="mt-1 text-sm whitespace-pre-wrap">
                  {selectedMetricForDefinition.calculationMethodology || <span className="text-muted-foreground italic">No methodology specified</span>}
                </p>
              </div>

              {/* Period & Unit Type */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs text-muted-foreground uppercase tracking-wide">Period</Label>
                  <Badge variant="secondary" className="mt-1 capitalize">
                    {selectedMetricForDefinition.periodInterval}
                  </Badge>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground uppercase tracking-wide">Unit Type</Label>
                  <Badge variant="outline" className="mt-1 capitalize">
                    {selectedMetricForDefinition.unitType || 'number'}
                  </Badge>
                </div>
              </div>

              {/* Orientation Rule */}
              <div>
                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Success Criteria</Label>
                <p className="mt-1 text-sm">
                  {selectedMetricForDefinition.orientationRule === 'greater_than_or_equal' && 'Higher values are better (≥ goal)'}
                  {selectedMetricForDefinition.orientationRule === 'less_than_or_equal' && 'Lower values are better (≤ goal)'}
                  {selectedMetricForDefinition.orientationRule === 'equal_to' && 'Value should equal the goal (= goal)'}
                  {!selectedMetricForDefinition.orientationRule && 'Higher values are better (≥ goal)'}
                </p>
              </div>

              {/* Owner */}
              {selectedMetricForDefinition.ownerId && (
                <div>
                  <Label className="text-xs text-muted-foreground uppercase tracking-wide">Owner</Label>
                  <div className="mt-1 flex items-center gap-2">
                    <Avatar className="h-6 w-6">
                      <AvatarImage src={`/api/avatar/${selectedMetricForDefinition.ownerId}`} />
                      <AvatarFallback className="text-xs">
                        {(() => {
                          const owner = getOwnerInfo(selectedMetricForDefinition.ownerId);
                          return getUserInitials(owner?.name || 'Unknown');
                        })()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-sm">
                      {(() => {
                        const owner = getOwnerInfo(selectedMetricForDefinition.ownerId);
                        return owner?.name || 'Unknown';
                      })()}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
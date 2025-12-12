import { useState, useEffect, useMemo, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { BarChart3, Target, TrendingUp, DollarSign, Hash, Percent, Clock, CheckCircle, ChevronLeft, ChevronRight, RotateCcw, GripVertical, User, Edit, ExternalLink, ChevronDown, ChevronUp, Bell, BellOff } from "lucide-react";
import { FollowButton } from "@/components/follow-button";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import { Link } from "wouter";
import type { ScorecardLineItem, ScorecardEntry } from "@shared/schema";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

interface ExtendedScorecardLineItem extends ScorecardLineItem {
  latestEntry?: ScorecardEntry & {
    value: string;
    periodStart: Date;
    periodEnd: Date;
  };
  scorecardIds?: string[];
  owner?: {
    id: string;
    name: string;
    email: string;
  };
}

interface CompanyUser {
  id: string;
  name: string;
  email: string;
}

// Sortable wrapper component for desktop table row
function SortableMetricRow({ 
  metric, 
  children 
}: { 
  metric: ExtendedScorecardLineItem; 
  children: React.ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: metric.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <tr ref={setNodeRef} style={style} className="group hover:bg-muted/50">
      <td className="p-2 border-b text-center">
        <button
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing p-1 hover:bg-muted rounded touch-none"
          data-testid={`drag-handle-metric-${metric.id}`}
        >
          <GripVertical className="h-4 w-4 text-muted-foreground" />
        </button>
      </td>
      {children}
    </tr>
  );
}

// Sortable wrapper component for mobile card
function SortableMetricCard({ 
  metric, 
  children 
}: { 
  metric: ExtendedScorecardLineItem; 
  children: React.ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: metric.id });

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
          data-testid={`drag-handle-metric-mobile-${metric.id}`}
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

export default function ScorecardMetricsDashboard() {
  const { user } = useAuth();
  const { toast } = useToast();
  
  const [isExpanded, setIsExpanded] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('scorecardMetrics_expanded');
      return saved !== null ? saved === 'true' : true;
    }
    return true;
  });

  useEffect(() => {
    localStorage.setItem('scorecardMetrics_expanded', String(isExpanded));
  }, [isExpanded]);
  
  // Daily data state for entries
  const [dailyData, setDailyData] = useState<{[key: string]: string}>({});
  
  // Track which fields are being edited (dirty) - using object for immutable updates
  const [dirtyFields, setDirtyFields] = useState<Record<string, boolean>>({});
  
  // Debounced save timeouts - using ref to track multiple timeouts per field
  const saveTimeoutsRef = useRef<{[key: string]: NodeJS.Timeout}>({});

  // Owner popover open state
  const [openOwnerPopover, setOpenOwnerPopover] = useState<string | null>(null);

  // Period count for historical data
  const [periodCount, setPeriodCount] = useState<number>(10);

  // State for date navigation offset per period type
  const [dateOffsets, setDateOffsets] = useState<Record<string, number>>({
    daily: 0,
    weekly: 0,
    monthly: 0,
    quarterly: 0,
    annual: 0
  });

  // Drag and drop sensors
  const metricSensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Fetch user's scorecard line items
  const { data: metrics = [], isLoading: metricsLoading } = useQuery<ExtendedScorecardLineItem[]>({
    queryKey: [`/api/users/${user?.id}/scorecard-line-items`],
    enabled: !!user?.id,
  });

  // Memoize metric IDs to prevent unnecessary re-renders
  const metricIds = useMemo(() => metrics.map(m => m.id), [metrics]);

  // Fetch all entries for all metrics
  const { data: allEntries, isLoading: entriesLoading } = useQuery<Record<string, ScorecardEntry[]>>({
    queryKey: ['/api/scorecard-entries', metricIds],
    queryFn: async () => {
      if (metricIds.length === 0) return {};
      
      const entriesByMetric: Record<string, ScorecardEntry[]> = {};
      
      // Fetch entries for each metric in parallel
      await Promise.all(
        metricIds.map(async (metricId) => {
          try {
            const response = await apiRequest(
              "GET",
              `/api/scorecard-line-items/${metricId}/entries`
            );
            const entries = await response.json() as ScorecardEntry[];
            entriesByMetric[metricId] = entries;
          } catch (error) {
            console.error(`Failed to load entries for metric ${metricId}:`, error);
            entriesByMetric[metricId] = [];
          }
        })
      );
      
      return entriesByMetric;
    },
    enabled: metricIds.length > 0,
    refetchOnMount: true,
    staleTime: 30000, // Cache for 30 seconds to reduce API calls
  });

  // Fetch company users for owner dropdown
  const { data: companyUsers = [] } = useQuery<CompanyUser[]>({
    queryKey: ["/api/companies/users"],
    enabled: !!user,
  });

  // Update dailyData when entries are loaded, preserving fields with pending saves
  // Note: We use saveTimeoutsRef.current as the source of truth for pending saves
  // to avoid re-running this effect on every keystroke (which caused page freezing)
  useEffect(() => {
    if (!allEntries) return;
    
    setDailyData(prev => {
      const newDailyData: {[key: string]: string} = {};
      
      // First, populate with fetched data
      Object.entries(allEntries).forEach(([metricId, entries]) => {
        entries.forEach(entry => {
          // Parse the date and format consistently as YYYY-MM-DD in UTC
          // This handles both Date objects and various string formats
          let dateKey: string;
          try {
            const date = entry.periodStart instanceof Date 
              ? entry.periodStart 
              : new Date(entry.periodStart);
            // Use UTC methods to avoid timezone conversion issues
            const year = date.getUTCFullYear();
            const month = String(date.getUTCMonth() + 1).padStart(2, '0');
            const day = String(date.getUTCDate()).padStart(2, '0');
            dateKey = `${year}-${month}-${day}`;
          } catch {
            // Fallback: try splitting by T or space
            const str = String(entry.periodStart);
            dateKey = str.split('T')[0].split(' ')[0];
          }
          const entryKey = `${metricId}-${dateKey}`;
          newDailyData[entryKey] = entry.value || '';
        });
      });
      
      // Then, preserve fields with active pending saves (in saveTimeoutsRef)
      // Use saveTimeoutsRef.current directly instead of dirtyFields state
      Object.keys(saveTimeoutsRef.current).forEach(fieldKey => {
        if (saveTimeoutsRef.current[fieldKey] && prev[fieldKey] !== undefined) {
          newDailyData[fieldKey] = prev[fieldKey];
        }
      });
      
      return newDailyData;
    });
  }, [allEntries]); // Removed dirtyFields - use saveTimeoutsRef.current instead to prevent freeze

  // Clean up all timeouts when component unmounts
  useEffect(() => {
    return () => {
      // Clear all pending save timeouts
      Object.values(saveTimeoutsRef.current).forEach(timeout => {
        clearTimeout(timeout);
      });
    };
  }, []);

  const isLoading = metricsLoading || entriesLoading;

  // Helper function to format date as YYYY-MM-DD using UTC
  const formatDateKeyUTC = (date: Date): string => {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // Generate date periods based on line item type using UTC calculations
  const generateDatePeriods = (period: string, count: number = 10, offset: number = 0) => {
    // Use UTC-based date for consistent timezone handling with server
    const now = new Date();
    const todayUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    
    // Helper to get Monday of a week containing a UTC date
    const getUTCMonday = (date: Date): Date => {
      const dayOfWeek = date.getUTCDay();
      const daysToSubtract = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      return new Date(date.getTime() - daysToSubtract * 24 * 60 * 60 * 1000);
    };
    
    // Helper to get Sunday of a week (6 days after Monday)
    const getUTCSunday = (monday: Date): Date => {
      return new Date(monday.getTime() + 6 * 24 * 60 * 60 * 1000);
    };
    
    switch (period) {
      case 'daily':
        return Array.from({ length: count }, (_, i) => {
          const daysBack = i + offset;
          const date = new Date(todayUTC.getTime() - daysBack * 24 * 60 * 60 * 1000);
          return {
            date,
            dateKey: formatDateKeyUTC(date),
            displayDate: format(date, 'MMM d')
          };
        });
      
      case 'weekly': {
        // Find Monday of current week in UTC
        const currentMonday = getUTCMonday(todayUTC);
        return Array.from({ length: count }, (_, i) => {
          const weeksBack = i + offset;
          const weekStart = new Date(currentMonday.getTime() - weeksBack * 7 * 24 * 60 * 60 * 1000);
          const weekEnd = getUTCSunday(weekStart);
          return {
            date: weekStart,
            dateKey: formatDateKeyUTC(weekStart),
            displayDate: `${format(weekStart, 'MMM d')} - ${format(weekEnd, 'd')}`
          };
        });
      }
      
      case 'monthly':
        return Array.from({ length: count }, (_, i) => {
          const monthsBack = i + offset;
          let targetMonth = todayUTC.getUTCMonth() - monthsBack;
          let targetYear = todayUTC.getUTCFullYear();
          while (targetMonth < 0) {
            targetMonth += 12;
            targetYear -= 1;
          }
          while (targetMonth >= 12) {
            targetMonth -= 12;
            targetYear += 1;
          }
          const monthStart = new Date(Date.UTC(targetYear, targetMonth, 1));
          return {
            date: monthStart,
            dateKey: formatDateKeyUTC(monthStart),
            displayDate: format(monthStart, 'MMM yyyy')
          };
        });
      
      case 'quarterly':
        return Array.from({ length: count }, (_, i) => {
          const quartersBack = i + offset;
          const currentQuarter = Math.floor(todayUTC.getUTCMonth() / 3);
          let targetQuarter = currentQuarter - quartersBack;
          let targetYear = todayUTC.getUTCFullYear();
          while (targetQuarter < 0) {
            targetQuarter += 4;
            targetYear -= 1;
          }
          while (targetQuarter >= 4) {
            targetQuarter -= 4;
            targetYear += 1;
          }
          const quarterStartMonth = targetQuarter * 3;
          const quarterStart = new Date(Date.UTC(targetYear, quarterStartMonth, 1));
          return {
            date: quarterStart,
            dateKey: formatDateKeyUTC(quarterStart),
            displayDate: `Q${targetQuarter + 1} ${targetYear}`
          };
        });
      
      case 'annual':
        return Array.from({ length: count }, (_, i) => {
          const yearsBack = i + offset;
          const targetYear = todayUTC.getUTCFullYear() - yearsBack;
          const yearStart = new Date(Date.UTC(targetYear, 0, 1));
          return {
            date: yearStart,
            dateKey: formatDateKeyUTC(yearStart),
            displayDate: String(targetYear)
          };
        });
      
      default:
        return Array.from({ length: count }, (_, i) => {
          const daysBack = i + offset;
          const date = new Date(todayUTC.getTime() - daysBack * 24 * 60 * 60 * 1000);
          return {
            date,
            dateKey: formatDateKeyUTC(date),
            displayDate: format(date, 'MMM d')
          };
        });
    }
  };

  // Navigation handlers
  const goBack = (periodType: string, count: number) => {
    setDateOffsets(prev => ({
      ...prev,
      [periodType]: prev[periodType] + count
    }));
  };

  const goForward = (periodType: string, count: number) => {
    setDateOffsets(prev => ({
      ...prev,
      [periodType]: Math.max(0, prev[periodType] - count)
    }));
  };

  const goToToday = (periodType: string) => {
    setDateOffsets(prev => ({
      ...prev,
      [periodType]: 0
    }));
  };

  const getPeriodBounds = (dateStr: string, period: string) => {
    // Parse date string and create UTC dates to match server-side date handling
    // dateStr format is 'yyyy-MM-dd' (e.g., '2024-10-13')
    // This ensures consistency with daily-pulse which saves using UTC boundaries
    const [year, month, day] = dateStr.split('-').map(Number);
    const monthIndex = month - 1; // Convert to 0-indexed
    
    // Create base date in UTC
    const dateUTC = new Date(Date.UTC(year, monthIndex, day));
    
    let startDate: Date;
    let endDate: Date;
    
    switch (period) {
      case 'daily':
        // Start: midnight UTC of the given day
        // End: midnight UTC of the next day (exclusive)
        startDate = new Date(Date.UTC(year, monthIndex, day, 0, 0, 0, 0));
        endDate = new Date(Date.UTC(year, monthIndex, day + 1, 0, 0, 0, 0));
        break;
      case 'weekly': {
        // Get the Monday of the week containing this date (UTC)
        // First, find how many days back we need to go to reach Monday
        const dayOfWeek = dateUTC.getUTCDay(); // 0 = Sunday, 1 = Monday, etc.
        const daysToSubtract = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
        
        // Calculate Monday by subtracting milliseconds (safest across month/year boundaries)
        const mondayTimestamp = dateUTC.getTime() - (daysToSubtract * 24 * 60 * 60 * 1000);
        const mondayDate = new Date(mondayTimestamp);
        
        // Create start/end dates using the calculated Monday's UTC components
        startDate = new Date(Date.UTC(
          mondayDate.getUTCFullYear(),
          mondayDate.getUTCMonth(),
          mondayDate.getUTCDate(),
          0, 0, 0, 0
        ));
        // End is 7 days after Monday
        endDate = new Date(startDate.getTime() + (7 * 24 * 60 * 60 * 1000));
        break;
      }
      case 'monthly':
        startDate = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0, 0));
        endDate = new Date(Date.UTC(year, monthIndex + 1, 1, 0, 0, 0, 0)); // First day of next month
        break;
      case 'quarterly': {
        // monthIndex is already 0-indexed (0=Jan, 1=Feb, etc.)
        // Q1: Jan-Mar (0,1,2), Q2: Apr-Jun (3,4,5), Q3: Jul-Sep (6,7,8), Q4: Oct-Dec (9,10,11)
        const quarterStartMonth = Math.floor(monthIndex / 3) * 3;
        startDate = new Date(Date.UTC(year, quarterStartMonth, 1, 0, 0, 0, 0));
        endDate = new Date(Date.UTC(year, quarterStartMonth + 3, 1, 0, 0, 0, 0));
        break;
      }
      case 'annual':
        startDate = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
        endDate = new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0, 0));
        break;
      default:
        startDate = new Date(Date.UTC(year, monthIndex, day, 0, 0, 0, 0));
        endDate = new Date(Date.UTC(year, monthIndex, day + 1, 0, 0, 0, 0));
    }
    
    return {
      start: startDate.toISOString(),
      end: endDate.toISOString()
    };
  };

  const saveEntryMutation = useMutation({
    mutationFn: async (entryData: any) => {
      return await apiRequest("POST", `/api/scorecard-entries`, entryData);
    },
    onSuccess: (response, variables) => {
      // Clear dirty state for the saved field
      // Extract date directly from ISO string to avoid timezone conversion
      const dateKey = variables.periodStart.split('T')[0];
      const entryKey = `${variables.lineItemId}-${dateKey}`;
      
      setDirtyFields(prev => {
        const newDirty = { ...prev };
        delete newDirty[entryKey];
        return newDirty;
      });
      
      // Find the line item that was just saved
      const savedLineItem = metrics.find(m => m.id === variables.lineItemId);
      
      // If it's a Pulse metric, invalidate the entire entries query to refresh all rollup values
      // This ensures weekly/monthly/quarterly/annual values update immediately
      if (savedLineItem?.isPulse && savedLineItem?.pulseGroupId) {
        queryClient.invalidateQueries({ queryKey: ['/api/scorecard-entries'] });
      } else {
        // For non-Pulse metrics, just invalidate the specific entries query
        if (metricIds.length > 0) {
          queryClient.invalidateQueries({ queryKey: ['/api/scorecard-entries', metricIds] });
        }
      }
      
      // Also invalidate Scorecards page queries so changes appear there immediately
      queryClient.invalidateQueries({ queryKey: ['/api/scorecards', 'entries'] });
      if (variables.scorecardId) {
        queryClient.invalidateQueries({ queryKey: [`/api/scorecards/${variables.scorecardId}/entries`] });
      }
      
      if (user?.id) {
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user.id}/scorecard-line-items`] });
      }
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

  // Mutation to update line item owner
  const updateOwnerMutation = useMutation({
    mutationFn: async ({ id, ownerId }: { id: string; ownerId: string }) => {
      return await apiRequest("PATCH", `/api/scorecard-line-items/${id}`, { ownerId });
    },
    onSuccess: () => {
      if (user?.id) {
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user.id}/scorecard-line-items`] });
      }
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

  // Mutation to update line item sort order
  const updateLineItemSortOrderMutation = useMutation({
    mutationFn: async ({ lineItemIds }: { lineItemIds: string[] }) => {
      return await apiRequest("POST", `/api/scorecard-line-items/reorder`, { lineItemIds });
    },
    onSuccess: () => {
      if (user?.id) {
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user.id}/scorecard-line-items`] });
      }
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update measurable order",
        variant: "destructive",
      });
    },
  });

  // Drag end handler for line items
  const handleLineItemDragEnd = (event: DragEndEvent, periodType: string) => {
    const { active, over } = event;
    
    if (!over || active.id === over.id) {
      return;
    }
    
    // Filter metrics for the current period type
    const filteredMetrics = metrics.filter(m => m.periodInterval === periodType);
    const sortedMetrics = [...filteredMetrics].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    
    const oldIndex = sortedMetrics.findIndex(m => m.id === active.id);
    const newIndex = sortedMetrics.findIndex(m => m.id === over.id);
    
    if (oldIndex === -1 || newIndex === -1) {
      return;
    }
    
    // Reorder the metrics
    const reorderedMetrics = arrayMove(sortedMetrics, oldIndex, newIndex);
    const lineItemIds = reorderedMetrics.map(m => m.id);
    
    // Update the backend
    updateLineItemSortOrderMutation.mutate({ lineItemIds });
  };

  const debouncedSaveEntry = (lineItemId: string, periodDateKey: string, value: string, period: string) => {
    // Create unique key for this field to track its timeout independently
    const fieldKey = `${lineItemId}-${periodDateKey}`;
    
    // Clear existing timeout for this specific field if it exists
    if (saveTimeoutsRef.current[fieldKey]) {
      clearTimeout(saveTimeoutsRef.current[fieldKey]);
    }
    
    // Set new timeout for this specific field
    const timeout = setTimeout(() => {
      if (value.trim()) {
        const bounds = getPeriodBounds(periodDateKey, period);
        
        // Find the line item to get its scorecardId
        const lineItem = metrics.find(m => m.id === lineItemId);
        const scorecardId = lineItem?.scorecardIds?.[0]; // Use first scorecard if multiple assignments
        
        saveEntryMutation.mutate({
          lineItemId, 
          scorecardId, // Include scorecardId so entries can be found by scorecard
          periodStart: bounds.start,
          periodEnd: bounds.end,
          value: value.trim()
        });
      }
      
      // Clean up the timeout from the ref after execution
      delete saveTimeoutsRef.current[fieldKey];
    }, 1000);
    
    // Store the timeout in the ref for this field
    saveTimeoutsRef.current[fieldKey] = timeout;
  };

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

  // Goal comparison helper - checks if value meets goal based on orientation rule
  const isOnGoal = (value: string | number, goalValue: string | null, orientationRule: string | null): boolean | null => {
    if (!goalValue || !orientationRule || value === '' || value === null || value === undefined) {
      return null; // No goal set or no value, so no color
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

  // Get input class based on goal achievement
  const getInputClass = (value: string, goalValue: string | null, orientationRule: string | null): string => {
    const onGoal = isOnGoal(value, goalValue, orientationRule);
    
    if (onGoal === null) {
      return "w-full h-8 text-center text-sm";
    }
    
    if (onGoal) {
      return "w-full h-8 text-center text-sm bg-green-100 dark:bg-green-900/30 border-green-500 dark:border-green-600 text-green-900 dark:text-green-100 font-medium";
    } else {
      return "w-full h-8 text-center text-sm bg-red-100 dark:bg-red-900/30 border-red-500 dark:border-red-600 text-red-900 dark:text-red-100 font-medium";
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            My Scorecard Metrics
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-muted-foreground">
            Loading metrics...
          </div>
        </CardContent>
      </Card>
    );
  }

  if (metrics.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            My Scorecard Metrics
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-muted-foreground">
            <TrendingUp className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>No scorecard metrics found</p>
            <p className="text-sm">Create scorecard line items to track your metrics</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Group metrics by period interval
  const metricsByPeriod = metrics.reduce((acc, metric) => {
    const period = metric.periodInterval;
    if (!acc[period]) acc[period] = [];
    acc[period].push(metric);
    return acc;
  }, {} as Record<string, ExtendedScorecardLineItem[]>);

  // Define period order for consistent display
  const periodOrder = ['daily', 'weekly', 'monthly', 'quarterly', 'annual'];
  const sortedPeriods = periodOrder.filter(period => metricsByPeriod[period]?.length > 0);

  const getPeriodDisplayName = (period: string) => {
    switch (period) {
      case 'daily': return 'Daily Metrics';
      case 'weekly': return 'Weekly Metrics';
      case 'monthly': return 'Monthly Metrics';
      case 'quarterly': return 'Quarterly Metrics';
      case 'annual': return 'Annual Metrics';
      default: return `${period.charAt(0).toUpperCase() + period.slice(1)} Metrics`;
    }
  };

  const renderMetricTable = (periodType: string, periodMetrics: ExtendedScorecardLineItem[]) => {
    const currentOffset = dateOffsets[periodType] || 0;
    const periods = generateDatePeriods(periodType, periodCount, currentOffset);
    
    return (
      <div key={periodType} className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-foreground">
            {getPeriodDisplayName(periodType)}
          </h3>
          
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => goForward(periodType, periodCount)}
              disabled={currentOffset === 0}
              className="h-8 px-2 touch-manipulation"
              data-testid={`button-nav-forward-${periodType}`}
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="sr-only">Next</span>
            </Button>
            
            <Button
              variant="outline"
              size="sm"
              onClick={() => goBack(periodType, periodCount)}
              className="h-8 px-2 touch-manipulation"
              data-testid={`button-nav-back-${periodType}`}
            >
              <ChevronRight className="h-4 w-4" />
              <span className="sr-only">Previous</span>
            </Button>
            
            <Button
              variant="ghost"
              size="sm"
              onClick={() => goToToday(periodType)}
              disabled={currentOffset === 0}
              className="h-8 px-2 text-xs touch-manipulation"
              data-testid={`button-nav-today-${periodType}`}
            >
              <RotateCcw className="h-4 w-4 mr-1" />
              Today
            </Button>
          </div>
        </div>
        
        {/* Desktop Table View */}
        <div className="hidden md:block">
          <DndContext
            sensors={metricSensors}
            collisionDetection={closestCenter}
            onDragEnd={(event) => handleLineItemDragEnd(event, periodType)}
          >
            <SortableContext
              items={periodMetrics.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)).map(m => m.id)}
              strategy={verticalListSortingStrategy}
            >
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <th className="text-center p-2 border-b font-medium" style={{ width: '40px' }}>
                      <GripVertical className="h-4 w-4 text-muted-foreground mx-auto" />
                    </th>
                    <th className="text-left p-2 border-b font-medium">Measurable</th>
                    <th className="text-center p-2 border-b font-medium min-w-[120px]">
                      <div className="flex items-center justify-center gap-1">
                        <User className="h-3 w-3" />
                        Owner
                      </div>
                    </th>
                    <th className="text-center p-2 border-b font-medium bg-blue-50 dark:bg-blue-900/20">
                      <div>Total</div>
                      <div className="text-[10px] font-normal text-muted-foreground">Sum</div>
                    </th>
                    <th className="text-center p-2 border-b font-medium bg-yellow-50 dark:bg-yellow-900/20">Goal</th>
                    {periods.map((period) => (
                      <th key={period.dateKey} className="text-center p-2 border-b font-medium min-w-[140px]">
                        {period.displayDate}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {periodMetrics.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)).map((metric) => (
                    <SortableMetricRow key={metric.id} metric={metric}>
                      <td className="p-2 border-b min-w-[180px]">
                    <div className="flex items-center gap-2">
                      {getUnitIcon(metric.unitType || 'number')}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1 flex-wrap">
                          <Link 
                            href={`/scorecards/line-items?highlight=${metric.id}`}
                            className="font-medium text-sm hover:text-primary hover:underline cursor-pointer"
                            title={`${metric.title} - Click to edit details`}
                            data-testid={`link-metric-${metric.id}`}
                          >
                            {metric.title}
                          </Link>
                          {metric.isPulse && metric.periodInterval !== 'daily' && (
                            <span className="text-[10px] px-1.5 py-0.5 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded whitespace-nowrap">
                              CALC
                            </span>
                          )}
                          <Link 
                            href={`/scorecards/line-items?highlight=${metric.id}`}
                            className="opacity-0 group-hover:opacity-100 transition-opacity"
                            data-testid={`button-edit-metric-${metric.id}`}
                          >
                            <Edit className="h-3.5 w-3.5 text-muted-foreground hover:text-primary" />
                          </Link>
                          <FollowButton
                            entityType="metric"
                            entityId={metric.id}
                            entityTitle={metric.title}
                            size="icon"
                            variant="ghost"
                            showText={false}
                            className="opacity-0 group-hover:opacity-100 transition-opacity h-6 w-6 p-0"
                          />
                        </div>
                        {metric.description && (
                          <div className="text-xs text-muted-foreground line-clamp-2">
                            {metric.description}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  
                  {/* Owner Column */}
                  <td className="p-1 border-b">
                    <Popover open={openOwnerPopover === metric.id} onOpenChange={(open) => setOpenOwnerPopover(open ? metric.id : null)}>
                      <PopoverTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="w-full h-8 justify-start text-xs font-normal"
                          data-testid={`button-owner-${metric.id}`}
                        >
                          <User className="h-3 w-3 mr-1 flex-shrink-0" />
                          <span className="truncate">
                            {metric.owner?.name || companyUsers.find(u => u.id === metric.ownerId)?.name || 'Unknown'}
                          </span>
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-48 p-2" align="start">
                        <div className="space-y-1">
                          <p className="text-xs font-medium text-muted-foreground mb-2">Change Owner</p>
                          {companyUsers.map((companyUser) => (
                            <Button
                              key={companyUser.id}
                              variant={companyUser.id === metric.ownerId ? "secondary" : "ghost"}
                              size="sm"
                              className="w-full justify-start text-xs"
                              onClick={() => {
                                if (companyUser.id !== metric.ownerId) {
                                  updateOwnerMutation.mutate({ id: metric.id, ownerId: companyUser.id });
                                }
                                setOpenOwnerPopover(null);
                              }}
                              disabled={updateOwnerMutation.isPending}
                              data-testid={`button-select-owner-${metric.id}-${companyUser.id}`}
                            >
                              {companyUser.name}
                            </Button>
                          ))}
                        </div>
                      </PopoverContent>
                    </Popover>
                  </td>
                  
                  {/* Total Column */}
                  <td className="p-2 border-b bg-blue-50 dark:bg-blue-900/20">
                    <div className="text-center">
                      <div className="text-sm font-semibold text-blue-700 dark:text-blue-300">
                        {(() => {
                          const total = periods.reduce((sum, period) => {
                            const entryKey = `${metric.id}-${period.dateKey}`;
                            const value = parseFloat(dailyData[entryKey] || '0') || 0;
                            return sum + value;
                          }, 0);
                          return total > 0 ? total.toFixed(1).replace(/\.0$/, '') : '—';
                        })()}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {(() => {
                          const nonZeroCount = periods.filter(period => {
                            const entryKey = `${metric.id}-${period.dateKey}`;
                            const value = parseFloat(dailyData[entryKey] || '0') || 0;
                            return value > 0;
                          }).length;
                          return nonZeroCount > 0 ? `(${nonZeroCount} of ${periods.length})` : '';
                        })()}
                      </div>
                    </div>
                  </td>
                  
                  {/* Goal Column - Read Only (edit from Metrics Settings) */}
                  <td className="p-2 border-b bg-yellow-50 dark:bg-yellow-900/20">
                    <div className="text-center text-sm font-semibold text-yellow-700 dark:text-yellow-300" data-testid={`text-goal-${metric.id}`}>
                      {metric.goalValue || '—'}
                    </div>
                  </td>
                  
                  {periods.map((period) => {
                    const entryKey = `${metric.id}-${period.dateKey}`;
                    const currentValue = dailyData[entryKey] || '';
                    const isCalculated = metric.isPulse && metric.periodInterval !== 'daily';
                    
                    // Create a handler function with captured values to avoid closure issues
                    const handleChange = (metricId: string, dateKey: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
                      const value = e.target.value;
                      const fieldKey = `${metricId}-${dateKey}`;
                      
                      // Mark field as dirty
                      setDirtyFields(prev => ({ ...prev, [fieldKey]: true }));
                      
                      // Update local state with explicit key
                      setDailyData(prev => ({
                        ...prev,
                        [fieldKey]: value
                      }));
                      
                      // Auto-save after typing stops
                      debouncedSaveEntry(
                        metricId,
                        dateKey,
                        value,
                        periodType
                      );
                    };
                    
                    return (
                      <td key={period.dateKey} className="p-1 border-b relative">
                        <Input
                          type="text"
                          value={currentValue}
                          onChange={handleChange(metric.id, period.dateKey)}
                          className={cn(
                            getInputClass(currentValue, metric.goalValue, metric.orientationRule),
                            isCalculated && "bg-muted/50 cursor-not-allowed"
                          )}
                          placeholder={isCalculated ? "Auto" : "0"}
                          data-testid={`input-${metric.id}-${period.dateKey}`}
                          disabled={(metric.isEditable === false || isCalculated) ? true : undefined}
                          readOnly={(metric.isEditable === false || isCalculated) ? true : undefined}
                          title={isCalculated ? "Calculated from daily entries" : undefined}
                        />
                        {isCalculated && currentValue && (
                          <div className="absolute -top-1 -right-1 w-2 h-2 bg-blue-500 rounded-full" 
                               title="Auto-calculated from daily entries" />
                        )}
                      </td>
                    );
                  })}
                    </SortableMetricRow>
                  ))}
                </tbody>
              </table>
            </SortableContext>
          </DndContext>
        </div>

        {/* Mobile View */}
        <div className="md:hidden space-y-4">
          <DndContext
            sensors={metricSensors}
            collisionDetection={closestCenter}
            onDragEnd={(event) => handleLineItemDragEnd(event, periodType)}
          >
            <SortableContext
              items={periodMetrics.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)).map(m => m.id)}
              strategy={verticalListSortingStrategy}
            >
              {periodMetrics.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)).map((metric) => {
                const mobilePeriods = generateDatePeriods(periodType, Math.min(4, periodCount));
                
                return (
                  <SortableMetricCard key={metric.id} metric={metric}>
                    {/* Header */}
                    <div className="flex items-center gap-2">
                  {getUnitIcon(metric.unitType || 'number')}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1 flex-wrap">
                      <Link 
                        href={`/scorecards/line-items?highlight=${metric.id}`}
                        className="font-medium text-sm hover:text-primary hover:underline"
                        data-testid={`link-metric-mobile-${metric.id}`}
                      >
                        {metric.title}
                      </Link>
                      {metric.isPulse && metric.periodInterval !== 'daily' && (
                        <span className="text-[10px] px-1.5 py-0.5 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded whitespace-nowrap">
                          CALC
                        </span>
                      )}
                      <Link 
                        href={`/scorecards/line-items?highlight=${metric.id}`}
                        data-testid={`button-edit-metric-mobile-${metric.id}`}
                      >
                        <Edit className="h-3.5 w-3.5 text-muted-foreground hover:text-primary" />
                      </Link>
                      <FollowButton
                        entityType="metric"
                        entityId={metric.id}
                        entityTitle={metric.title}
                        size="icon"
                        variant="ghost"
                        showText={false}
                        className="h-7 w-7 p-0"
                      />
                    </div>
                    {metric.description && (
                      <div className="text-xs text-muted-foreground line-clamp-2">
                        {metric.description}
                      </div>
                    )}
                  </div>
                </div>

                {/* Owner row */}
                <div className="flex items-center gap-2">
                  <Popover open={openOwnerPopover === `mobile-${metric.id}`} onOpenChange={(open) => setOpenOwnerPopover(open ? `mobile-${metric.id}` : null)}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs"
                        data-testid={`button-owner-mobile-${metric.id}`}
                      >
                        <User className="h-3 w-3 mr-1" />
                        {metric.owner?.name || companyUsers.find(u => u.id === metric.ownerId)?.name || 'Unknown'}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-48 p-2" align="start">
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-muted-foreground mb-2">Change Owner</p>
                        {companyUsers.map((companyUser) => (
                          <Button
                            key={companyUser.id}
                            variant={companyUser.id === metric.ownerId ? "secondary" : "ghost"}
                            size="sm"
                            className="w-full justify-start text-xs"
                            onClick={() => {
                              if (companyUser.id !== metric.ownerId) {
                                updateOwnerMutation.mutate({ id: metric.id, ownerId: companyUser.id });
                              }
                              setOpenOwnerPopover(null);
                            }}
                            disabled={updateOwnerMutation.isPending}
                            data-testid={`button-select-owner-mobile-${metric.id}-${companyUser.id}`}
                          >
                            {companyUser.name}
                          </Button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>

                {/* Summary stats row */}
                <div className="flex items-center gap-4 text-sm">
                  {metric.goalValue && (
                    <div className="flex items-center gap-1">
                      <span className="text-muted-foreground">Goal:</span>
                      <span className="font-medium">{metric.goalValue}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-1">
                    <span className="text-muted-foreground">Total:</span>
                    <div className="flex items-center gap-1">
                      <span className="font-medium text-blue-600 dark:text-blue-400">
                        {(() => {
                          const total = mobilePeriods.reduce((sum, period) => {
                            const entryKey = `${metric.id}-${period.dateKey}`;
                            const value = parseFloat(dailyData[entryKey] || '0') || 0;
                            return sum + value;
                          }, 0);
                          return total > 0 ? total.toFixed(1).replace(/\.0$/, '') : '—';
                        })()}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {(() => {
                          const nonZeroCount = mobilePeriods.filter(period => {
                            const entryKey = `${metric.id}-${period.dateKey}`;
                            const value = parseFloat(dailyData[entryKey] || '0') || 0;
                            return value > 0;
                          }).length;
                          return nonZeroCount > 0 ? `(${nonZeroCount}/${mobilePeriods.length})` : '';
                        })()}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Data input grid */}
                <div className="grid grid-cols-2 gap-2">
                  {mobilePeriods.map((period) => {
                    const entryKey = `${metric.id}-${period.dateKey}`;
                    const currentValue = dailyData[entryKey] || '';
                    const isCalculated = metric.isPulse && metric.periodInterval !== 'daily';
                    
                    // Create a handler function with captured values to avoid closure issues
                    const handleChange = (metricId: string, dateKey: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
                      const value = e.target.value;
                      const fieldKey = `${metricId}-${dateKey}`;
                      
                      // Mark field as dirty
                      setDirtyFields(prev => ({ ...prev, [fieldKey]: true }));
                      
                      // Update local state with explicit key
                      setDailyData(prev => ({
                        ...prev,
                        [fieldKey]: value
                      }));
                      
                      debouncedSaveEntry(
                        metricId,
                        dateKey,
                        value,
                        periodType
                      );
                    };
                    
                    return (
                      <div key={period.dateKey} className="space-y-1 relative">
                        <label className="text-xs text-muted-foreground">
                          {period.displayDate}
                        </label>
                        <Input
                          type="text"
                          value={currentValue}
                          onChange={handleChange(metric.id, period.dateKey)}
                          className={cn(
                            getInputClass(currentValue, metric.goalValue, metric.orientationRule),
                            isCalculated && "bg-muted/50 cursor-not-allowed"
                          )}
                          placeholder={isCalculated ? "Auto" : "0"}
                          data-testid={`input-mobile-${metric.id}-${period.dateKey}`}
                          disabled={(metric.isEditable === false || isCalculated) ? true : undefined}
                          readOnly={(metric.isEditable === false || isCalculated) ? true : undefined}
                          title={isCalculated ? "Calculated from daily entries" : undefined}
                        />
                        {isCalculated && currentValue && (
                          <div className="absolute top-6 right-1 w-2 h-2 bg-blue-500 rounded-full" 
                               title="Auto-calculated from daily entries" />
                        )}
                      </div>
                    );
                  })}
                </div>
                  </SortableMetricCard>
                );
              })}
            </SortableContext>
          </DndContext>
        </div>
      </div>
    );
  };

  return (
    <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
      <Card className={isExpanded ? "" : "h-fit"}>
        <CardHeader className="py-3 sm:py-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <CollapsibleTrigger asChild>
              <button 
                className="flex items-center justify-between gap-2 hover:bg-accent/50 active:bg-accent/70 transition-colors cursor-pointer w-full sm:w-auto min-h-[44px] -mx-2 px-2 rounded-md"
                data-testid="toggle-scorecard-metrics"
              >
                <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                  <BarChart3 className="h-5 w-5" />
                  <span className="hidden sm:inline">My Scorecard Metrics</span>
                  <span className="sm:hidden">Scorecard</span>
                </CardTitle>
                <div className="flex items-center justify-center h-8 w-8 rounded-full bg-muted/50">
                  {isExpanded ? (
                    <ChevronUp className="h-5 w-5 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-muted-foreground" />
                  )}
                </div>
              </button>
            </CollapsibleTrigger>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-sm text-muted-foreground hidden sm:inline">Show:</span>
              <Select value={periodCount.toString()} onValueChange={(value) => setPeriodCount(parseInt(value))}>
                <SelectTrigger className="w-full sm:w-[140px] h-10 sm:h-9" data-testid="select-period-count-dashboard">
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
        </CardHeader>
        <CollapsibleContent>
          <CardContent className="overflow-x-auto">
            {sortedPeriods.length > 0 ? (
              sortedPeriods.map(period => renderMetricTable(period, metricsByPeriod[period]))
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <TrendingUp className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No scorecard metrics found</p>
                <p className="text-sm">Create scorecard line items to track your metrics</p>
              </div>
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}
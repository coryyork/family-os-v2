import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useToast } from "@/hooks/use-toast";
import { X, ChevronDown, ChevronRight, BarChart3, CheckCircle2, Loader2 } from "lucide-react";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { formatDistanceToNow, format } from "date-fns";
import { Clock, Target, AlertCircle, Users } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import type { ScorecardLineItem, ScorecardEntry } from "@shared/schema";

// Types for Daily Pulse context
interface TimeSummary {
  totalSeconds: number;
  goalBreakdown: Array<{
    goalId: string | null;
    goalTitle: string | null;
    seconds: number;
    todos: Array<{
      todoId: string;
      todoTitle: string;
      seconds: number;
    }>;
  }>;
}

interface PendingMetric {
  lineItem: ScorecardLineItem;
  lastEntry: ScorecardEntry | null;
  todayEntry: ScorecardEntry | null;
  needsUpdate: boolean;
}

interface CompletedTodo {
  id: string;
  title: string;
  goalId: string | null;
  goalTitle: string | null;
  completedAt: string;
}

interface DailyPulseContext {
  yesterdayDate: string;
  todayStart: string;
  todayEnd: string;
  timeSummary: TimeSummary;
  pendingMetrics: PendingMetric[];
  completedTodos: CompletedTodo[];
}

// Helper to format seconds as "Xh Ym"
function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours === 0) {
    return `${minutes}m`;
  }
  if (minutes === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${minutes}m`;
}

// Activity ring progress color helpers
function getProgressColor(value: number, max: number): string {
  const percentage = (value / max) * 100;
  if (percentage >= 100) return '#FF6B35'; // Orange - exceeded
  if (percentage >= 87.5) return '#7ED321'; // Green - close to goal
  if (percentage >= 50) return '#FFD23F'; // Yellow - halfway
  return '#D0021B'; // Red - far from goal
}

function getTodoProgressColor(completed: number, total: number): string {
  if (total === 0) return '#7ED321'; // Green - no todos = all done
  const percentage = (completed / total) * 100;
  if (percentage >= 100) return '#7ED321'; // Green - all complete
  if (percentage >= 75) return '#34D399'; // Light green - mostly done
  if (percentage >= 50) return '#FFD23F'; // Yellow - halfway
  return '#D0021B'; // Red - far from goal
}

// Compact activity rings for team member reports
interface MiniActivityRingsProps {
  totalSeconds: number;
  companyGoalSeconds: number;
  totalGoalSeconds?: number;
  companyGoalMax?: number;
  todosCompleted?: number;
  todosDueToday?: number;
  size?: number;
}

function MiniActivityRings({ 
  totalSeconds, 
  companyGoalSeconds, 
  totalGoalSeconds = 8 * 3600, // 8 hours default
  companyGoalMax = 4 * 3600, // 4 hours default
  todosCompleted = 0,
  todosDueToday = 0,
  size = 80 
}: MiniActivityRingsProps) {
  const centerX = size / 2;
  const centerY = size / 2;
  
  // Outer ring (Total Time) - Orange/Amber
  const outerStrokeWidth = 6;
  const outerRadius = (size / 2) - (outerStrokeWidth / 2) - 4;
  const outerCircumference = 2 * Math.PI * outerRadius;
  const outerPercentage = Math.min((totalSeconds / totalGoalSeconds) * 100, 100);
  const outerOffset = outerCircumference - (outerPercentage / 100) * outerCircumference;
  
  // Middle ring (Company Goals) - Red/Pink
  const middleStrokeWidth = 6;
  const middleRadius = outerRadius - outerStrokeWidth - 3;
  const middleCircumference = 2 * Math.PI * middleRadius;
  const middlePercentage = Math.min((companyGoalSeconds / companyGoalMax) * 100, 100);
  const middleOffset = middleCircumference - (middlePercentage / 100) * middleCircumference;
  
  // Inner ring (Todos) - Green
  const innerStrokeWidth = 6;
  const innerRadius = middleRadius - middleStrokeWidth - 3;
  const innerCircumference = 2 * Math.PI * innerRadius;
  const rawPercentage = todosDueToday === 0 ? 100 : (todosCompleted / todosDueToday) * 100;
  const innerPercentage = rawPercentage >= 100 ? 100 : Math.floor(rawPercentage / 25) * 25;
  const innerOffset = innerCircumference - (innerPercentage / 100) * innerCircumference;
  
  const outerColor = getProgressColor(totalSeconds, totalGoalSeconds);
  const middleColor = getProgressColor(companyGoalSeconds, companyGoalMax);
  const innerColor = todosDueToday === 0 ? '#7ED321' : getTodoProgressColor(todosCompleted, todosDueToday);

  return (
    <svg width={size} height={size} className="transform -rotate-90">
      {/* Outer ring background */}
      <circle
        cx={centerX}
        cy={centerY}
        r={outerRadius}
        fill="none"
        stroke="currentColor"
        strokeWidth={outerStrokeWidth}
        className="text-muted opacity-20"
      />
      {/* Outer ring progress */}
      <circle
        cx={centerX}
        cy={centerY}
        r={outerRadius}
        fill="none"
        stroke={outerColor}
        strokeWidth={outerStrokeWidth}
        strokeDasharray={outerCircumference}
        strokeDashoffset={outerOffset}
        strokeLinecap="round"
        className="transition-all duration-500"
      />
      
      {/* Middle ring background */}
      <circle
        cx={centerX}
        cy={centerY}
        r={middleRadius}
        fill="none"
        stroke="currentColor"
        strokeWidth={middleStrokeWidth}
        className="text-muted opacity-20"
      />
      {/* Middle ring progress */}
      <circle
        cx={centerX}
        cy={centerY}
        r={middleRadius}
        fill="none"
        stroke={middleColor}
        strokeWidth={middleStrokeWidth}
        strokeDasharray={middleCircumference}
        strokeDashoffset={middleOffset}
        strokeLinecap="round"
        className="transition-all duration-500"
      />
      
      {/* Inner ring background */}
      <circle
        cx={centerX}
        cy={centerY}
        r={innerRadius}
        fill="none"
        stroke="currentColor"
        strokeWidth={innerStrokeWidth}
        className="text-muted opacity-20"
      />
      {/* Inner ring progress */}
      <circle
        cx={centerX}
        cy={centerY}
        r={innerRadius}
        fill="none"
        stroke={innerColor}
        strokeWidth={innerStrokeWidth}
        strokeDasharray={innerCircumference}
        strokeDashoffset={innerOffset}
        strokeLinecap="round"
        className="transition-all duration-500"
      />
    </svg>
  );
}

// Time breakdown data interface
interface TimeBoxingData {
  totalSeconds: number;
  companyGoalSeconds: number;
  goalBreakdown: Array<{
    goalId: string;
    goalTitle: string;
    priority: 'company' | 'team' | 'personal';
    seconds: number;
  }>;
}

// Component to fetch and display time breakdown for a team member
function TeamMemberTimeBreakdown({ userId, reportDate }: { userId: string; reportDate: string }) {
  const timezoneOffset = new Date().getTimezoneOffset();
  
  // Build query URL with parameters - full URL in queryKey for default fetcher
  const queryParams = new URLSearchParams({
    startDate: reportDate,
    endDate: reportDate,
    userId: userId,
    timezoneOffset: String(timezoneOffset),
  });
  
  // Use the default fetcher by putting full URL in queryKey
  const { data: timeData, isLoading } = useQuery<TimeBoxingData>({
    queryKey: [`/api/time-boxing?${queryParams}`],
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
  });
  
  if (isLoading) {
    return (
      <div className="border-t pt-4 mt-4">
        <div className="flex items-center justify-center py-4">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }
  
  // Show empty state message instead of hiding completely
  if (!timeData || timeData.totalSeconds === 0) {
    return (
      <div className="border-t pt-4 mt-4">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Clock className="h-4 w-4" />
          <span>No time tracked for this day</span>
        </div>
      </div>
    );
  }
  
  const goalBreakdown = timeData.goalBreakdown || [];
  const hasGoalBreakdown = goalBreakdown.length > 0;
  
  return (
    <div className="border-t pt-4 mt-4">
      <div className="flex items-start gap-4">
        {/* Activity Rings */}
        <div className="flex-shrink-0">
          <MiniActivityRings
            totalSeconds={timeData.totalSeconds}
            companyGoalSeconds={timeData.companyGoalSeconds}
            size={80}
          />
        </div>
        
        {/* Time Summary and Breakdown */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2">
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
            <p className="font-medium text-sm">Time Tracked</p>
          </div>
          
          {/* Summary stats */}
          <div className="flex gap-4 text-xs mb-2">
            <div className="flex items-center gap-1">
              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: getProgressColor(timeData.totalSeconds, 8 * 3600) }} />
              <span className="text-muted-foreground">Total:</span>
              <span className="font-medium">{formatDuration(timeData.totalSeconds)}</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: getProgressColor(timeData.companyGoalSeconds, 4 * 3600) }} />
              <span className="text-muted-foreground">Company:</span>
              <span className="font-medium">{formatDuration(timeData.companyGoalSeconds)}</span>
            </div>
          </div>
          
          {/* Goal breakdown */}
          {hasGoalBreakdown && (
            <div className="space-y-1">
              {goalBreakdown.slice(0, 3).map((item) => (
                <div key={item.goalId} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1 min-w-0 flex-1">
                    <Badge 
                      variant="outline" 
                      className={`text-[10px] px-1 py-0 ${
                        item.priority === 'company' ? 'border-orange-500 text-orange-600' :
                        item.priority === 'team' ? 'border-blue-500 text-blue-600' :
                        'border-gray-500 text-gray-600'
                      }`}
                    >
                      {item.priority === 'company' ? 'Co' : item.priority === 'team' ? 'Tm' : 'P'}
                    </Badge>
                    <span className="truncate text-muted-foreground">{item.goalTitle}</span>
                  </div>
                  <span className="font-medium ml-2 flex-shrink-0">{formatDuration(item.seconds)}</span>
                </div>
              ))}
              {goalBreakdown.length > 3 && (
                <p className="text-[10px] text-muted-foreground">
                  +{goalBreakdown.length - 3} more goals
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const dailyPulseSchema = z.object({
  accomplishmentsYesterday: z.string().min(1, "Please describe what you accomplished yesterday"),
  accomplishmentGoalIds: z.array(z.string()).default([]),
  completedTodoIds: z.array(z.string()).default([]),
  goalsToday: z.string().min(1, "Please describe your goals for today"),
  goalsTodayGoalIds: z.array(z.string()).default([]),
  isBlocked: z.boolean(),
  blockingDescription: z.string().optional(),
  blockingIssueId: z.string().optional(),
});

type DailyPulseForm = z.infer<typeof dailyPulseSchema>;

export default function DailyPulsePage() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("submit");
  const { user, isLoading: authLoading } = useAuth();
  const { selectedTeamId, teams, handleTeamChange, teamsLoading } = useTeam();

  // Fetch user's goals
  const { data: goals = [] } = useQuery({
    queryKey: ["/api/goals"],
    enabled: !!user,
  });

  // Fetch user's issues
  const { data: issues = [] } = useQuery({
    queryKey: ["/api/issues"],
    enabled: !!user,
  });

  // Fetch yesterday's logged hours
  const { data: yesterdayData } = useQuery({
    queryKey: ["/api/daily-pulse/yesterday-hours"],
    enabled: !!user,
  });

  // Fetch Daily Pulse context (yesterday's work breakdown + pending metrics)
  const { data: pulseContext, isLoading: contextLoading } = useQuery<DailyPulseContext>({
    queryKey: ["/api/daily-pulse/context"],
    enabled: !!user,
  });

  // State for metric input values
  const [metricValues, setMetricValues] = useState<Record<string, string>>({});
  const [savingMetrics, setSavingMetrics] = useState<Record<string, boolean>>({});
  const [expandedGoals, setExpandedGoals] = useState<Record<string, boolean>>({});

  // Mutation to save a metric entry - uses server-provided date boundaries for consistency
  const saveMetricMutation = useMutation({
    mutationFn: async ({ lineItemId, value, periodStart, periodEnd }: { 
      lineItemId: string; 
      value: string; 
      periodStart: string;
      periodEnd: string;
    }) => {
      return apiRequest("POST", `/api/scorecard-entries`, {
        lineItemId,
        periodStart,
        periodEnd,
        value,
      });
    },
    onSuccess: (_, variables) => {
      toast({
        title: "Metric saved",
        description: "Your metric has been updated successfully.",
      });
      // Clear the input value and saving state
      setMetricValues(prev => ({ ...prev, [variables.lineItemId]: '' }));
      setSavingMetrics(prev => ({ ...prev, [variables.lineItemId]: false }));
      // Refresh context to update pending metrics
      queryClient.invalidateQueries({ queryKey: ["/api/daily-pulse/context"] });
      queryClient.invalidateQueries({ queryKey: ["/api/scorecard-line-items"] });
    },
    onError: (_, variables) => {
      setSavingMetrics(prev => ({ ...prev, [variables.lineItemId]: false }));
      toast({
        title: "Error",
        description: "Failed to save metric. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleSaveMetric = (lineItemId: string) => {
    const value = metricValues[lineItemId];
    if (!value || value.trim() === '') {
      toast({
        title: "Enter a value",
        description: "Please enter a value for this metric.",
        variant: "destructive",
      });
      return;
    }
    if (!pulseContext?.todayStart || !pulseContext?.todayEnd) {
      toast({
        title: "Error",
        description: "Unable to save metric. Please refresh the page.",
        variant: "destructive",
      });
      return;
    }
    setSavingMetrics(prev => ({ ...prev, [lineItemId]: true }));
    saveMetricMutation.mutate({ 
      lineItemId, 
      value: value.trim(),
      periodStart: pulseContext.todayStart,
      periodEnd: pulseContext.todayEnd
    });
  };

  // Fetch user's reports
  const { data: userReports = [] } = useQuery({
    queryKey: ["/api/daily-pulse"],
    enabled: !!user,
  });

  // Fetch team reports
  const { data: teamReports = [] } = useQuery({
    queryKey: ["/api/daily-pulse/team"],
    enabled: !!user,
  });

  const form = useForm<DailyPulseForm>({
    resolver: zodResolver(dailyPulseSchema),
    defaultValues: {
      accomplishmentsYesterday: "",
      accomplishmentGoalIds: [],
      completedTodoIds: [],
      goalsToday: "",
      goalsTodayGoalIds: [],
      isBlocked: false,
      blockingDescription: "",
      blockingIssueId: undefined,
    },
  });

  // Track pre-fill state with the date it was applied for
  const [preFilledForDate, setPreFilledForDate] = useState<string | null>(null);

  // Generate accomplishments summary from yesterday's activity data
  const generateAccomplishmentsSummary = (context: DailyPulseContext): string => {
    const lines: string[] = [];
    const { timeSummary, completedTodos } = context;
    
    // Activity ring summary - total time logged
    if (timeSummary.totalSeconds > 0) {
      const goalSeconds = timeSummary.goalBreakdown
        .filter(g => g.goalTitle)
        .reduce((sum, g) => sum + g.seconds, 0);
      
      lines.push(`Logged ${formatDuration(timeSummary.totalSeconds)} of focused work (${formatDuration(goalSeconds)} on goals)`);
    }
    
    // Goals worked on with time breakdown
    const goalsWorkedOn = timeSummary.goalBreakdown
      .filter(g => g.goalTitle && g.seconds > 0)
      .sort((a, b) => b.seconds - a.seconds);
    
    if (goalsWorkedOn.length > 0) {
      lines.push('');
      lines.push('Goals worked on:');
      goalsWorkedOn.forEach(goal => {
        lines.push(`• ${goal.goalTitle} - ${formatDuration(goal.seconds)}`);
      });
    }
    
    // Completed todos with count
    if (completedTodos.length > 0) {
      lines.push('');
      lines.push(`Tasks completed (${completedTodos.length}):`);
      completedTodos.forEach(todo => {
        const goalSuffix = todo.goalTitle ? ` → ${todo.goalTitle}` : '';
        lines.push(`• ${todo.title}${goalSuffix}`);
      });
    }
    
    // Unassigned work
    const unassignedWork = timeSummary.goalBreakdown.find(g => !g.goalTitle && g.seconds > 0);
    if (unassignedWork && unassignedWork.todos.length > 0) {
      lines.push('');
      lines.push('Other work:');
      unassignedWork.todos.forEach(todo => {
        lines.push(`• ${todo.todoTitle} - ${formatDuration(todo.seconds)}`);
      });
    }
    
    return lines.join('\n').trim();
  };

  // Generate goals for today summary based on pending metrics and context
  const generateGoalsTodaySummary = (context: DailyPulseContext): string => {
    const lines: string[] = [];
    const { timeSummary, pendingMetrics, completedTodos } = context;
    
    // Pending metrics that need attention
    const metricsNeedingUpdate = pendingMetrics.filter(m => m.needsUpdate);
    if (metricsNeedingUpdate.length > 0) {
      lines.push('Update daily metrics:');
      metricsNeedingUpdate.forEach(metric => {
        lines.push(`• ${metric.lineItem.fullName || metric.lineItem.name}`);
      });
    }
    
    // Focus areas based on yesterday's activity
    const goalsWorkedOn = timeSummary.goalBreakdown
      .filter(g => g.goalTitle && g.seconds > 0)
      .sort((a, b) => b.seconds - a.seconds);
    
    if (goalsWorkedOn.length > 0) {
      if (lines.length > 0) lines.push('');
      lines.push('Continue focus on:');
      goalsWorkedOn.forEach(goal => {
        lines.push(`• ${goal.goalTitle}`);
      });
    }
    
    // Add note about task momentum
    if (completedTodos.length > 0) {
      if (lines.length > 0) lines.push('');
      lines.push(`Build on yesterday's momentum (${completedTodos.length} tasks completed)`);
    }
    
    return lines.join('\n').trim();
  };

  // Pre-fill form when context data loads (runs once per unique date)
  useEffect(() => {
    if (!pulseContext || contextLoading) return;
    
    // Only pre-fill if this is a new date we haven't pre-filled for
    const currentDate = pulseContext.yesterdayDate;
    if (preFilledForDate === currentDate) return;
    
    // Check if user has already started editing - don't overwrite their work
    const currentAccomplishments = form.getValues('accomplishmentsYesterday');
    const currentGoals = form.getValues('goalsToday');
    const currentTodoIds = form.getValues('completedTodoIds');
    
    // Only pre-fill text fields if they're empty
    if (!currentAccomplishments) {
      const accomplishmentsSummary = generateAccomplishmentsSummary(pulseContext);
      if (accomplishmentsSummary) {
        form.setValue('accomplishmentsYesterday', accomplishmentsSummary, { shouldDirty: false });
      }
    }
    
    if (!currentGoals) {
      const goalsSummary = generateGoalsTodaySummary(pulseContext);
      if (goalsSummary) {
        form.setValue('goalsToday', goalsSummary, { shouldDirty: false });
      }
    }
    
    // Only auto-select goals and todos if none are currently selected
    const uniqueGoalIds = [...new Set(
      pulseContext.timeSummary.goalBreakdown
        .filter(g => g.goalId && g.seconds > 0)
        .map(g => g.goalId as string)
    )];
    
    const currentAccomplishmentGoalIds = form.getValues('accomplishmentGoalIds');
    const currentGoalsTodayGoalIds = form.getValues('goalsTodayGoalIds');
    
    if ((!currentAccomplishmentGoalIds || currentAccomplishmentGoalIds.length === 0) && uniqueGoalIds.length > 0) {
      form.setValue('accomplishmentGoalIds', uniqueGoalIds, { shouldDirty: false });
    }
    
    if ((!currentGoalsTodayGoalIds || currentGoalsTodayGoalIds.length === 0) && uniqueGoalIds.length > 0) {
      form.setValue('goalsTodayGoalIds', uniqueGoalIds, { shouldDirty: false });
    }
    
    // Only auto-select completed todos if none selected
    if ((!currentTodoIds || currentTodoIds.length === 0) && pulseContext.completedTodos.length > 0) {
      form.setValue('completedTodoIds', pulseContext.completedTodos.map(t => t.id), { shouldDirty: false });
    }
    
    setPreFilledForDate(currentDate);
  }, [pulseContext, contextLoading, preFilledForDate]);

  const createReportMutation = useMutation({
    mutationFn: async (data: DailyPulseForm) => {
      const payload = {
        ...data,
        blockingIssueId: data.blockingIssueId || undefined,
        reportDate: new Date().toISOString(),
      };
      return apiRequest("POST", "/api/daily-pulse", payload);
    },
    onSuccess: () => {
      toast({
        title: "Daily Pulse submitted",
        description: "Your report has been saved successfully.",
      });
      form.reset();
      queryClient.invalidateQueries({ queryKey: ["/api/daily-pulse"] });
      queryClient.invalidateQueries({ queryKey: ["/api/daily-pulse/team"] });
      setActiveTab("my-reports");
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to submit Daily Pulse report.",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: DailyPulseForm) => {
    createReportMutation.mutate(data);
  };

  const isBlocked = form.watch("isBlocked");

  // Show loading state while auth is loading or user not available
  if (authLoading || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-border" />
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar 
        user={user} 
        teams={teams} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={handleTeamChange}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
          user={user || undefined}
        />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="container mx-auto max-w-6xl">
            <div className="mb-6">
              <h1 className="text-3xl font-bold" data-testid="title-daily-pulse">Daily Pulse</h1>
              <p className="text-muted-foreground">Track your daily progress and share with your team</p>
            </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="submit" data-testid="tab-submit">Submit Report</TabsTrigger>
          <TabsTrigger value="my-reports" data-testid="tab-my-reports">My Reports</TabsTrigger>
          <TabsTrigger value="team-reports" data-testid="tab-team-reports">Team Reports</TabsTrigger>
        </TabsList>

        <TabsContent value="submit">
          {/* Loading State for Context */}
          {contextLoading && (
            <Card className="mb-4">
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                  <span className="text-muted-foreground">Loading your context...</span>
                </div>
              </CardHeader>
            </Card>
          )}

          {/* Yesterday's Work Summary Section */}
          {!contextLoading && pulseContext && pulseContext.timeSummary.totalSeconds > 0 && (
            <Card className="mb-4">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock className="h-5 w-5 text-amber-500" />
                    <CardTitle className="text-lg" data-testid="title-yesterday-summary">Yesterday's Work Summary</CardTitle>
                  </div>
                  <Badge variant="secondary" className="text-base font-semibold" data-testid="badge-total-time">
                    {formatDuration(pulseContext.timeSummary.totalSeconds)}
                  </Badge>
                </div>
                <CardDescription>
                  {format(new Date(pulseContext.yesterdayDate), "EEEE, MMMM d")} - Here's what you worked on
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="space-y-2">
                  {pulseContext.timeSummary.goalBreakdown.map((goal, idx) => (
                    <Collapsible 
                      key={goal.goalId || `no-goal-${idx}`}
                      open={expandedGoals[goal.goalId || `no-goal-${idx}`]}
                      onOpenChange={(open) => setExpandedGoals(prev => ({
                        ...prev,
                        [goal.goalId || `no-goal-${idx}`]: open
                      }))}
                    >
                      <CollapsibleTrigger asChild>
                        <div 
                          className="flex items-center justify-between p-3 rounded-lg bg-muted/50 hover:bg-muted cursor-pointer transition-colors"
                          data-testid={`goal-row-${goal.goalId || 'unassigned'}`}
                        >
                          <div className="flex items-center gap-2">
                            {expandedGoals[goal.goalId || `no-goal-${idx}`] ? (
                              <ChevronDown className="h-4 w-4 text-muted-foreground" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-muted-foreground" />
                            )}
                            <Target className="h-4 w-4 text-orange-500" />
                            <span className="font-medium">
                              {goal.goalTitle || 'Tasks without a goal'}
                            </span>
                          </div>
                          <Badge variant="outline" className="font-mono">
                            {formatDuration(goal.seconds)}
                          </Badge>
                        </div>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <div className="ml-10 mt-1 space-y-1">
                          {goal.todos.map((todo) => (
                            <div 
                              key={todo.todoId}
                              className="flex items-center justify-between py-2 px-3 text-sm border-l-2 border-muted-foreground/20"
                              data-testid={`todo-row-${todo.todoId}`}
                            >
                              <span className="text-muted-foreground">{todo.todoTitle}</span>
                              <span className="font-mono text-xs text-muted-foreground">
                                {formatDuration(todo.seconds)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </CollapsibleContent>
                    </Collapsible>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Daily Metrics Section */}
          {!contextLoading && pulseContext && pulseContext.pendingMetrics.length > 0 && (
            <Card className="mb-4">
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-blue-500" />
                  <CardTitle className="text-lg" data-testid="title-pending-metrics">Your Daily Metrics</CardTitle>
                </div>
                <CardDescription>
                  {(() => {
                    const needsUpdate = pulseContext.pendingMetrics.filter(m => m.needsUpdate).length;
                    const alreadyUpdated = pulseContext.pendingMetrics.length - needsUpdate;
                    if (needsUpdate > 0 && alreadyUpdated > 0) {
                      return `${needsUpdate} metric${needsUpdate !== 1 ? 's' : ''} need${needsUpdate === 1 ? 's' : ''} updating, ${alreadyUpdated} already updated today`;
                    } else if (needsUpdate > 0) {
                      return `${needsUpdate} metric${needsUpdate !== 1 ? 's' : ''} need${needsUpdate === 1 ? 's' : ''} updating today`;
                    } else {
                      return `All ${alreadyUpdated} metric${alreadyUpdated !== 1 ? 's' : ''} updated today`;
                    }
                  })()}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="space-y-3">
                  {pulseContext.pendingMetrics.map((metric) => (
                    <div 
                      key={metric.lineItem.id}
                      className={`flex items-center gap-3 p-3 rounded-lg border ${
                        metric.todayEntry 
                          ? 'bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800' 
                          : 'bg-card'
                      }`}
                      data-testid={`metric-row-${metric.lineItem.id}`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium truncate">{metric.lineItem.title}</span>
                          {metric.todayEntry && (
                            <Badge variant="secondary" className="text-xs bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300">
                              Today: {metric.todayEntry.value}
                            </Badge>
                          )}
                        </div>
                        {metric.lineItem.description && (
                          <div className="text-sm text-muted-foreground truncate">{metric.lineItem.description}</div>
                        )}
                        {!metric.todayEntry && metric.lastEntry && (
                          <div className="text-xs text-muted-foreground mt-1">
                            Last: {metric.lastEntry.value} on {format(new Date(metric.lastEntry.periodStart), "MMM d")}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          type="text"
                          placeholder={metric.todayEntry ? metric.todayEntry.value : (metric.lineItem.goalValue || "Value")}
                          className="w-24 text-center"
                          value={metricValues[metric.lineItem.id] || ''}
                          onChange={(e) => setMetricValues(prev => ({
                            ...prev,
                            [metric.lineItem.id]: e.target.value
                          }))}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveMetric(metric.lineItem.id);
                            }
                          }}
                          data-testid={`input-metric-${metric.lineItem.id}`}
                        />
                        <Button
                          size="sm"
                          onClick={() => handleSaveMetric(metric.lineItem.id)}
                          disabled={savingMetrics[metric.lineItem.id]}
                          data-testid={`button-save-metric-${metric.lineItem.id}`}
                        >
                          {savingMetrics[metric.lineItem.id] ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Completed Todos Section */}
          {!contextLoading && pulseContext && pulseContext.completedTodos && pulseContext.completedTodos.length > 0 && (
            <Card className="mb-4">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                    <CardTitle className="text-lg" data-testid="title-completed-todos">Completed Yesterday</CardTitle>
                  </div>
                  <Badge variant="secondary" className="text-base font-semibold" data-testid="badge-completed-count">
                    {pulseContext.completedTodos.length} task{pulseContext.completedTodos.length !== 1 ? 's' : ''}
                  </Badge>
                </div>
                <CardDescription>
                  {format(new Date(pulseContext.yesterdayDate), "EEEE, MMMM d")} - Select tasks to include in your report
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="space-y-2">
                  {pulseContext.completedTodos.map((todo) => {
                    const isSelected = form.watch("completedTodoIds")?.includes(todo.id);
                    return (
                      <div 
                        key={todo.id}
                        className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                          isSelected ? 'bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800' : 'bg-card hover:bg-muted/50'
                        }`}
                        onClick={() => {
                          const currentValue = form.getValues("completedTodoIds") || [];
                          const newValue = currentValue.includes(todo.id)
                            ? currentValue.filter((id: string) => id !== todo.id)
                            : [...currentValue, todo.id];
                          form.setValue("completedTodoIds", newValue);
                        }}
                        data-testid={`completed-todo-row-${todo.id}`}
                      >
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => {}}
                          className="pointer-events-none"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="font-medium truncate flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-green-500 flex-shrink-0" />
                            {todo.title}
                          </div>
                          {todo.goalTitle && (
                            <div className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                              <Target className="h-3 w-3" />
                              {todo.goalTitle}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex gap-2 mt-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      form.setValue("completedTodoIds", pulseContext.completedTodos.map(t => t.id));
                    }}
                    data-testid="button-select-all-todos"
                  >
                    Select All
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      form.setValue("completedTodoIds", []);
                    }}
                    data-testid="button-deselect-all-todos"
                  >
                    Clear Selection
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle data-testid="title-submit-report">Submit Daily Pulse Report</CardTitle>
              <CardDescription>Answer these 3 questions to stay accountable</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                  {yesterdayData && (
                    <div className="flex items-center gap-2 p-3 bg-muted rounded-md" data-testid="display-yesterday-hours">
                      <Clock className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm">
                        Yesterday you logged <strong>{yesterdayData.hours} hours</strong>
                      </span>
                    </div>
                  )}

                  <div className="space-y-4">
                    <div className="flex items-start gap-2">
                      <div className="bg-primary text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0 mt-1">
                        1
                      </div>
                      <div className="flex-1 space-y-2">
                        <FormField
                          control={form.control}
                          name="accomplishmentsYesterday"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>What did you accomplish yesterday?</FormLabel>
                              <FormControl>
                                <Textarea
                                  placeholder="Describe your accomplishments from yesterday..."
                                  className="min-h-[100px]"
                                  data-testid="input-accomplishments"
                                  {...field}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="accomplishmentGoalIds"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-sm text-muted-foreground">Link to Goals (optional)</FormLabel>
                              <Popover>
                                <PopoverTrigger asChild>
                                  <FormControl>
                                    <Button
                                      variant="outline"
                                      role="combobox"
                                      className="w-full justify-start text-left font-normal"
                                      data-testid="select-accomplishment-goals"
                                    >
                                      {field.value?.length > 0 ? (
                                        <div className="flex gap-1 flex-wrap">
                                          {field.value.map((goalId: string) => {
                                            const goal = goals.find((g: any) => g.id === goalId);
                                            return goal ? (
                                              <Badge key={goalId} variant="secondary" className="mr-1">
                                                {goal.title}
                                                <button
                                                  type="button"
                                                  className="ml-1 hover:text-destructive"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    field.onChange(field.value.filter((id: string) => id !== goalId));
                                                  }}
                                                >
                                                  <X className="h-3 w-3" />
                                                </button>
                                              </Badge>
                                            ) : null;
                                          })}
                                        </div>
                                      ) : (
                                        <span className="text-muted-foreground">Select related goals</span>
                                      )}
                                    </Button>
                                  </FormControl>
                                </PopoverTrigger>
                                <PopoverContent className="w-[400px] p-0" align="start">
                                  <div className="max-h-64 overflow-auto p-2">
                                    {goals.length === 0 ? (
                                      <p className="text-sm text-muted-foreground p-2">No goals available</p>
                                    ) : (
                                      goals.map((goal: any) => (
                                        <div
                                          key={goal.id}
                                          className="flex items-center space-x-2 p-2 hover:bg-accent rounded-sm cursor-pointer"
                                          onClick={() => {
                                            const currentValue = field.value || [];
                                            const newValue = currentValue.includes(goal.id)
                                              ? currentValue.filter((id: string) => id !== goal.id)
                                              : [...currentValue, goal.id];
                                            field.onChange(newValue);
                                          }}
                                          data-testid={`option-accomplishment-goal-${goal.id}`}
                                        >
                                          <Checkbox
                                            checked={field.value?.includes(goal.id)}
                                            onCheckedChange={() => {}}
                                          />
                                          <span className="text-sm flex-1">{goal.title}</span>
                                        </div>
                                      ))
                                    )}
                                  </div>
                                </PopoverContent>
                              </Popover>
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <div className="bg-primary text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0 mt-1">
                        2
                      </div>
                      <div className="flex-1 space-y-2">
                        <FormField
                          control={form.control}
                          name="goalsToday"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>What are your goals for today?</FormLabel>
                              <FormControl>
                                <Textarea
                                  placeholder="Describe what you plan to accomplish today..."
                                  className="min-h-[100px]"
                                  data-testid="input-goals-today"
                                  {...field}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="goalsTodayGoalIds"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-sm text-muted-foreground">Link to Goals (optional)</FormLabel>
                              <Popover>
                                <PopoverTrigger asChild>
                                  <FormControl>
                                    <Button
                                      variant="outline"
                                      role="combobox"
                                      className="w-full justify-start text-left font-normal"
                                      data-testid="select-goals-today-goals"
                                    >
                                      {field.value?.length > 0 ? (
                                        <div className="flex gap-1 flex-wrap">
                                          {field.value.map((goalId: string) => {
                                            const goal = goals.find((g: any) => g.id === goalId);
                                            return goal ? (
                                              <Badge key={goalId} variant="secondary" className="mr-1">
                                                {goal.title}
                                                <button
                                                  type="button"
                                                  className="ml-1 hover:text-destructive"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    field.onChange(field.value.filter((id: string) => id !== goalId));
                                                  }}
                                                >
                                                  <X className="h-3 w-3" />
                                                </button>
                                              </Badge>
                                            ) : null;
                                          })}
                                        </div>
                                      ) : (
                                        <span className="text-muted-foreground">Select related goals</span>
                                      )}
                                    </Button>
                                  </FormControl>
                                </PopoverTrigger>
                                <PopoverContent className="w-[400px] p-0" align="start">
                                  <div className="max-h-64 overflow-auto p-2">
                                    {goals.length === 0 ? (
                                      <p className="text-sm text-muted-foreground p-2">No goals available</p>
                                    ) : (
                                      goals.map((goal: any) => (
                                        <div
                                          key={goal.id}
                                          className="flex items-center space-x-2 p-2 hover:bg-accent rounded-sm cursor-pointer"
                                          onClick={() => {
                                            const currentValue = field.value || [];
                                            const newValue = currentValue.includes(goal.id)
                                              ? currentValue.filter((id: string) => id !== goal.id)
                                              : [...currentValue, goal.id];
                                            field.onChange(newValue);
                                          }}
                                          data-testid={`option-goals-today-goal-${goal.id}`}
                                        >
                                          <Checkbox
                                            checked={field.value?.includes(goal.id)}
                                            onCheckedChange={() => {}}
                                          />
                                          <span className="text-sm flex-1">{goal.title}</span>
                                        </div>
                                      ))
                                    )}
                                  </div>
                                </PopoverContent>
                              </Popover>
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <div className="bg-primary text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0 mt-1">
                        3
                      </div>
                      <div className="flex-1 space-y-2">
                        <FormField
                          control={form.control}
                          name="isBlocked"
                          render={({ field }) => (
                            <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                              <FormControl>
                                <Checkbox
                                  checked={field.value}
                                  onCheckedChange={field.onChange}
                                  data-testid="checkbox-blocked"
                                />
                              </FormControl>
                              <div className="space-y-1 leading-none">
                                <FormLabel>Are you blocked on anything?</FormLabel>
                              </div>
                            </FormItem>
                          )}
                        />
                        {isBlocked && (
                          <>
                            <FormField
                              control={form.control}
                              name="blockingDescription"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>What's blocking you?</FormLabel>
                                  <FormControl>
                                    <Textarea
                                      placeholder="Describe what's blocking you..."
                                      className="min-h-[80px]"
                                      data-testid="input-blocking-description"
                                      {...field}
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                            <FormField
                              control={form.control}
                              name="blockingIssueId"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel className="text-sm text-muted-foreground">Link to Blocking Issue (optional)</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-blocking-issue">
                                        <SelectValue placeholder="Select a blocking issue" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      {issues.length === 0 ? (
                                        <div className="p-2 text-sm text-muted-foreground">No issues available</div>
                                      ) : (
                                        issues.map((issue: any) => (
                                          <SelectItem key={issue.id} value={issue.id} data-testid={`option-blocking-issue-${issue.id}`}>
                                            {issue.title}
                                          </SelectItem>
                                        ))
                                      )}
                                    </SelectContent>
                                  </Select>
                                </FormItem>
                              )}
                            />
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={createReportMutation.isPending}
                    data-testid="button-submit-report"
                  >
                    {createReportMutation.isPending ? "Submitting..." : "Submit Daily Pulse"}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="my-reports">
          <Card>
            <CardHeader>
              <CardTitle data-testid="title-my-reports">My Reports</CardTitle>
              <CardDescription>Your Daily Pulse history</CardDescription>
            </CardHeader>
            <CardContent>
              {userReports.length === 0 ? (
                <p className="text-muted-foreground text-center py-8" data-testid="text-no-reports">
                  No reports submitted yet. Submit your first Daily Pulse!
                </p>
              ) : (
                <div className="space-y-4">
                  {userReports.map((report: any) => (
                    <Card key={report.id} data-testid={`card-report-${report.id}`}>
                      <CardHeader>
                        <div className="flex justify-between items-start">
                          <div>
                            <CardTitle className="text-lg" data-testid={`text-report-date-${report.id}`}>
                              {new Date(report.reportDate).toLocaleDateString()}
                            </CardTitle>
                            <CardDescription data-testid={`text-report-team-${report.id}`}>
                              {report.team?.name}
                            </CardDescription>
                          </div>
                          <span className="text-sm text-muted-foreground" data-testid={`text-report-time-${report.id}`}>
                            {formatDistanceToNow(new Date(report.createdAt), { addSuffix: true })}
                          </span>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <Clock className="h-4 w-4 text-muted-foreground" />
                            <p className="font-medium">Yesterday's Accomplishments</p>
                          </div>
                          <p className="text-sm" data-testid={`text-accomplishments-${report.id}`}>
                            {report.accomplishmentsYesterday}
                          </p>
                          {report.accomplishmentGoals && report.accomplishmentGoals.length > 0 && (
                            <div className="mt-2 flex items-start gap-2 text-sm text-muted-foreground">
                              <Target className="h-3 w-3 mt-0.5 flex-shrink-0" />
                              <div className="flex flex-wrap gap-1">
                                <span>Linked to:</span>
                                {report.accomplishmentGoals.map((goal: any, index: number) => (
                                  <Badge key={goal.id} variant="outline" className="text-xs" data-testid={`badge-accomplishment-goal-${report.id}-${index}`}>
                                    {goal.title}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          )}
                          {report.completedTodos && report.completedTodos.length > 0 && (
                            <div className="mt-3 p-3 bg-green-50 dark:bg-green-950/20 rounded-lg">
                              <div className="flex items-center gap-2 mb-2">
                                <CheckCircle2 className="h-4 w-4 text-green-500" />
                                <p className="font-medium text-sm text-green-700 dark:text-green-400">
                                  Completed Tasks ({report.completedTodos.length})
                                </p>
                              </div>
                              <div className="space-y-1">
                                {report.completedTodos.map((todo: any, index: number) => (
                                  <div key={todo.id} className="flex items-center gap-2 text-sm" data-testid={`completed-todo-${report.id}-${index}`}>
                                    <CheckCircle2 className="h-3 w-3 text-green-500 flex-shrink-0" />
                                    <span className="flex-1 truncate">{todo.title}</span>
                                    {todo.goalTitle && (
                                      <Badge variant="outline" className="text-[10px] px-1">
                                        {todo.goalTitle}
                                      </Badge>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          {report.timeLoggedYesterday > 0 && (
                            <p className="text-sm text-muted-foreground mt-1" data-testid={`text-time-logged-${report.id}`}>
                              Time logged: {(report.timeLoggedYesterday / 3600).toFixed(2)} hours
                            </p>
                          )}
                        </div>

                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <Target className="h-4 w-4 text-muted-foreground" />
                            <p className="font-medium">Today's Goals</p>
                          </div>
                          <p className="text-sm" data-testid={`text-goals-today-${report.id}`}>
                            {report.goalsToday}
                          </p>
                          {report.goalsTodayGoals && report.goalsTodayGoals.length > 0 && (
                            <div className="mt-2 flex items-start gap-2 text-sm text-muted-foreground">
                              <Target className="h-3 w-3 mt-0.5 flex-shrink-0" />
                              <div className="flex flex-wrap gap-1">
                                <span>Linked to:</span>
                                {report.goalsTodayGoals.map((goal: any, index: number) => (
                                  <Badge key={goal.id} variant="outline" className="text-xs" data-testid={`badge-goals-today-goal-${report.id}-${index}`}>
                                    {goal.title}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {report.isBlocked && (
                          <div className="bg-destructive/10 p-3 rounded-md">
                            <div className="flex items-center gap-2 mb-2">
                              <AlertCircle className="h-4 w-4 text-destructive" />
                              <p className="font-medium text-destructive">Blocked</p>
                            </div>
                            {report.blockingDescription && (
                              <p className="text-sm mb-2" data-testid={`text-blocking-description-${report.id}`}>
                                {report.blockingDescription}
                              </p>
                            )}
                            {report.blockingIssue && (
                              <p className="text-sm text-muted-foreground" data-testid={`text-blocking-issue-${report.id}`}>
                                Related Issue: {report.blockingIssue.title}
                              </p>
                            )}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="team-reports">
          <Card>
            <CardHeader>
              <CardTitle data-testid="title-team-reports">Team Reports</CardTitle>
              <CardDescription>Daily Pulse from all colleagues who share a team with you</CardDescription>
            </CardHeader>
            <CardContent>
              {teamReports.length === 0 ? (
                <p className="text-muted-foreground text-center py-8" data-testid="text-no-team-reports">
                  No team reports available yet.
                </p>
              ) : (
                <div className="space-y-4">
                  {teamReports.map((report: any) => (
                    <Card key={report.id} data-testid={`card-team-report-${report.id}`}>
                      <CardHeader>
                        <div className="flex justify-between items-start">
                          <div>
                            <div className="flex items-center gap-2">
                              <Users className="h-4 w-4 text-muted-foreground" />
                              <CardTitle className="text-lg" data-testid={`text-team-report-user-${report.id}`}>
                                {report.user?.name}
                              </CardTitle>
                            </div>
                            <CardDescription data-testid={`text-team-report-date-${report.id}`}>
                              {new Date(report.reportDate).toLocaleDateString()} • {report.team?.name}
                            </CardDescription>
                          </div>
                          <span className="text-sm text-muted-foreground" data-testid={`text-team-report-time-${report.id}`}>
                            {formatDistanceToNow(new Date(report.createdAt), { addSuffix: true })}
                          </span>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <Clock className="h-4 w-4 text-muted-foreground" />
                            <p className="font-medium">Yesterday's Accomplishments</p>
                          </div>
                          <p className="text-sm" data-testid={`text-team-accomplishments-${report.id}`}>
                            {report.accomplishmentsYesterday}
                          </p>
                          {report.accomplishmentGoals && report.accomplishmentGoals.length > 0 && (
                            <div className="mt-2 flex items-start gap-2 text-sm text-muted-foreground">
                              <Target className="h-3 w-3 mt-0.5 flex-shrink-0" />
                              <div className="flex flex-wrap gap-1">
                                <span>Linked to:</span>
                                {report.accomplishmentGoals.map((goal: any, index: number) => (
                                  <Badge key={goal.id} variant="outline" className="text-xs" data-testid={`badge-team-accomplishment-goal-${report.id}-${index}`}>
                                    {goal.title}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          )}
                          {report.completedTodos && report.completedTodos.length > 0 && (
                            <div className="mt-3 p-3 bg-green-50 dark:bg-green-950/20 rounded-lg">
                              <div className="flex items-center gap-2 mb-2">
                                <CheckCircle2 className="h-4 w-4 text-green-500" />
                                <p className="font-medium text-sm text-green-700 dark:text-green-400">
                                  Completed Tasks ({report.completedTodos.length})
                                </p>
                              </div>
                              <div className="space-y-1">
                                {report.completedTodos.map((todo: any, index: number) => (
                                  <div key={todo.id} className="flex items-center gap-2 text-sm" data-testid={`team-completed-todo-${report.id}-${index}`}>
                                    <CheckCircle2 className="h-3 w-3 text-green-500 flex-shrink-0" />
                                    <span className="flex-1 truncate">{todo.title}</span>
                                    {todo.goalTitle && (
                                      <Badge variant="outline" className="text-[10px] px-1">
                                        {todo.goalTitle}
                                      </Badge>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          {report.timeLoggedYesterday > 0 && (
                            <p className="text-sm text-muted-foreground mt-1" data-testid={`text-team-time-logged-${report.id}`}>
                              Time logged: {(report.timeLoggedYesterday / 3600).toFixed(2)} hours
                            </p>
                          )}
                        </div>

                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <Target className="h-4 w-4 text-muted-foreground" />
                            <p className="font-medium">Today's Goals</p>
                          </div>
                          <p className="text-sm" data-testid={`text-team-goals-today-${report.id}`}>
                            {report.goalsToday}
                          </p>
                          {report.goalsTodayGoals && report.goalsTodayGoals.length > 0 && (
                            <div className="mt-2 flex items-start gap-2 text-sm text-muted-foreground">
                              <Target className="h-3 w-3 mt-0.5 flex-shrink-0" />
                              <div className="flex flex-wrap gap-1">
                                <span>Linked to:</span>
                                {report.goalsTodayGoals.map((goal: any, index: number) => (
                                  <Badge key={goal.id} variant="outline" className="text-xs" data-testid={`badge-team-goals-today-goal-${report.id}-${index}`}>
                                    {goal.title}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {report.isBlocked && (
                          <div className="bg-destructive/10 p-3 rounded-md">
                            <div className="flex items-center gap-2 mb-2">
                              <AlertCircle className="h-4 w-4 text-destructive" />
                              <p className="font-medium text-destructive">Blocked</p>
                            </div>
                            {report.blockingDescription && (
                              <p className="text-sm mb-2" data-testid={`text-team-blocking-description-${report.id}`}>
                                {report.blockingDescription}
                              </p>
                            )}
                            {report.blockingIssue && (
                              <p className="text-sm text-muted-foreground" data-testid={`text-team-blocking-issue-${report.id}`}>
                                Related Issue: {report.blockingIssue.title}
                              </p>
                            )}
                          </div>
                        )}
                        
                        {/* Time breakdown with Activity Rings */}
                        <TeamMemberTimeBreakdown 
                          userId={report.user?.id} 
                          reportDate={format(new Date(report.reportDate), 'yyyy-MM-dd')}
                        />
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
          </div>
        </main>
      </div>
    </div>
  );
}

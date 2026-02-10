import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import type { DateRange } from "react-day-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { 
  Clock, 
  Calendar as CalendarIcon, 
  Filter, 
  Download, 
  Timer, 
  TrendingUp,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Target,
  AlertCircle,
  CheckSquare,
  Pencil,
  Building2,
  Users,
  User as UserIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format, parseISO, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfYear, endOfYear, subWeeks, subMonths } from "date-fns";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";

interface TimeEntry {
  id: string;
  todoId: string;
  userId: string;
  startTime: string;
  endTime?: string;
  duration?: number;
  description?: string;
  isRunning: boolean;
  user?: {
    name: string;
  };
  todo?: {
    title: string;
    goalId?: string | null;
    issueId?: string | null;
  };
  goal?: {
    id: string;
    title: string;
    priority?: string | null;
  } | null;
  issue?: {
    id: string;
    title: string;
  } | null;
}

interface TimesheetAnalytics {
  totalEntries: number;
  totalDuration: number;
  averageDuration: number;
  activeTimers: number;
  topUsers: Array<{ name: string; duration: number; entryCount: number; }>;
  dailyBreakdown: Array<{ date: string; duration: number; entryCount: number; }>;
}

type TimePeriod = 'today' | 'this_week' | 'last_week' | 'this_month' | 'last_month' | 'this_year' | 'custom';

const periodLabels: Record<TimePeriod, string> = {
  today: 'Today',
  this_week: 'This Week',
  last_week: 'Last Week',
  this_month: 'This Month',
  last_month: 'Last Month',
  this_year: 'This Year',
  custom: 'Custom',
};

function getDateRangeForPeriod(period: TimePeriod): { start: string; end: string } {
  const now = new Date();
  switch (period) {
    case 'today':
      return { start: format(startOfDay(now), 'yyyy-MM-dd'), end: format(endOfDay(now), 'yyyy-MM-dd') };
    case 'this_week':
      return { start: format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd'), end: format(endOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd') };
    case 'last_week': {
      const lastWeek = subWeeks(now, 1);
      return { start: format(startOfWeek(lastWeek, { weekStartsOn: 1 }), 'yyyy-MM-dd'), end: format(endOfWeek(lastWeek, { weekStartsOn: 1 }), 'yyyy-MM-dd') };
    }
    case 'this_month':
      return { start: format(startOfMonth(now), 'yyyy-MM-dd'), end: format(endOfMonth(now), 'yyyy-MM-dd') };
    case 'last_month': {
      const lastMonth = subMonths(now, 1);
      return { start: format(startOfMonth(lastMonth), 'yyyy-MM-dd'), end: format(endOfMonth(lastMonth), 'yyyy-MM-dd') };
    }
    case 'this_year':
      return { start: format(startOfYear(now), 'yyyy-MM-dd'), end: format(endOfYear(now), 'yyyy-MM-dd') };
    default:
      return { start: '', end: '' };
  }
}

export default function TimesheetsPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();

  const [timePeriod, setTimePeriod] = useState<TimePeriod>('this_month');
  const defaultRange = getDateRangeForPeriod('this_month');
  const [filters, setFilters] = useState({
    startDate: defaultRange.start,
    endDate: defaultRange.end,
  });
  
  const [sorting, setSorting] = useState({
    sortBy: 'startTime',
    sortOrder: 'desc' as 'asc' | 'desc',
  });
  
  const [showFilters, setShowFilters] = useState(false);
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [expandedCategory, setExpandedCategory] = useState<'goals' | 'issues' | 'tasks' | null>(null);
  const [editingEntry, setEditingEntry] = useState<TimeEntry | null>(null);
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');
  const [editHours, setEditHours] = useState('');
  const [editMinutes, setEditMinutes] = useState('');
  const { toast } = useToast();

  const openEditDialog = (entry: TimeEntry) => {
    setEditingEntry(entry);
    const start = parseISO(entry.startTime);
    setEditStartTime(format(start, "yyyy-MM-dd'T'HH:mm"));
    if (entry.endTime) {
      const end = parseISO(entry.endTime);
      setEditEndTime(format(end, "yyyy-MM-dd'T'HH:mm"));
    } else if (entry.isRunning) {
      const now = new Date();
      setEditEndTime(format(now, "yyyy-MM-dd'T'HH:mm"));
      const diffMs = now.getTime() - start.getTime();
      if (diffMs > 0) {
        const totalSec = Math.floor(diffMs / 1000);
        setEditHours(String(Math.floor(totalSec / 3600)));
        setEditMinutes(String(Math.floor((totalSec % 3600) / 60)));
        return;
      }
    } else {
      setEditEndTime('');
    }
    const dur = entry.duration || 0;
    setEditHours(String(Math.floor(dur / 3600)));
    setEditMinutes(String(Math.floor((dur % 3600) / 60)));
  };

  const handleEndTimeChange = (val: string) => {
    setEditEndTime(val);
    if (val && editStartTime) {
      const diffMs = new Date(val).getTime() - new Date(editStartTime).getTime();
      if (diffMs > 0) {
        const totalSec = Math.floor(diffMs / 1000);
        setEditHours(String(Math.floor(totalSec / 3600)));
        setEditMinutes(String(Math.floor((totalSec % 3600) / 60)));
      }
    }
  };

  const handleDurationChange = (h: string, m: string) => {
    setEditHours(h);
    setEditMinutes(m);
    const hours = parseInt(h) || 0;
    const minutes = parseInt(m) || 0;
    if (editStartTime && (hours > 0 || minutes > 0)) {
      const start = new Date(editStartTime);
      const end = new Date(start.getTime() + (hours * 3600 + minutes * 60) * 1000);
      setEditEndTime(format(end, "yyyy-MM-dd'T'HH:mm"));
    }
  };

  const updateEntryMutation = useMutation({
    mutationFn: async (data: { id: string; startTime: string; endTime: string; duration: number }) => {
      const res = await apiRequest('PATCH', `/api/time-entries/${data.id}`, {
        startTime: data.startTime,
        endTime: data.endTime,
        duration: data.duration,
        isRunning: false,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/timesheets'] });
      queryClient.invalidateQueries({ queryKey: ['/api/timesheets/analytics'] });
      setEditingEntry(null);
      toast({ title: 'Time entry updated' });
    },
    onError: () => {
      toast({ title: 'Failed to update time entry', variant: 'destructive' });
    },
  });

  const handleSaveEdit = () => {
    if (!editingEntry || !editStartTime) return;
    const hours = parseInt(editHours) || 0;
    const minutes = parseInt(editMinutes) || 0;
    const totalSeconds = hours * 3600 + minutes * 60;
    if (totalSeconds <= 0) {
      toast({ title: 'Duration must be greater than zero', variant: 'destructive' });
      return;
    }
    const start = new Date(editStartTime);
    const end = editEndTime ? new Date(editEndTime) : new Date(start.getTime() + totalSeconds * 1000);
    if (end.getTime() <= start.getTime()) {
      toast({ title: 'End time must be after start time', variant: 'destructive' });
      return;
    }

    updateEntryMutation.mutate({
      id: editingEntry.id,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      duration: totalSeconds,
    });
  };

  const handlePeriodChange = (period: TimePeriod) => {
    setTimePeriod(period);
    if (period !== 'custom') {
      const range = getDateRangeForPeriod(period);
      setFilters({ startDate: range.start, endDate: range.end });
      setDateRange(undefined);
    }
  };

  const queryParams = new URLSearchParams();
  if (user?.id) queryParams.set('userId', user.id);
  if (filters.startDate) queryParams.set('startDate', filters.startDate);
  if (filters.endDate) queryParams.set('endDate', filters.endDate);
  queryParams.set('sortBy', sorting.sortBy);
  queryParams.set('sortOrder', sorting.sortOrder);
  
  const timesheetsUrl = `/api/timesheets?${queryParams.toString()}`;

  const { data: timeEntries = [], isLoading } = useQuery<TimeEntry[]>({
    queryKey: ['/api/timesheets', user?.id, filters.startDate, filters.endDate, sorting.sortBy, sorting.sortOrder],
    queryFn: () => fetch(timesheetsUrl, { credentials: 'include' }).then(r => r.json()),
    enabled: !!user?.id,
    refetchInterval: 30000,
  });

  const analyticsParams = new URLSearchParams();
  if (user?.id) analyticsParams.set('userId', user.id);
  if (filters.startDate) analyticsParams.set('startDate', filters.startDate);
  if (filters.endDate) analyticsParams.set('endDate', filters.endDate);
  
  const analyticsUrl = `/api/timesheets/analytics?${analyticsParams.toString()}`;

  const { data: analytics } = useQuery<TimesheetAnalytics>({
    queryKey: ['/api/timesheets/analytics', user?.id, filters.startDate, filters.endDate],
    queryFn: () => fetch(analyticsUrl, { credentials: 'include' }).then(r => r.json()),
    enabled: !!user?.id,
    refetchInterval: 60000,
  });

  const formatTime = (seconds: number | undefined) => {
    if (!seconds) return '0m';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  };

  const handleSortChange = (newSortBy: string) => {
    setSorting(prev => ({
      sortBy: newSortBy,
      sortOrder: prev.sortBy === newSortBy && prev.sortOrder === 'asc' ? 'desc' : 'asc',
    }));
  };

  const handleDateRangeChange = (range: DateRange | undefined) => {
    setDateRange(range);
    if (range?.from && range?.to) {
      setTimePeriod('custom');
      setFilters({
        startDate: format(range.from, 'yyyy-MM-dd'),
        endDate: format(range.to, 'yyyy-MM-dd'),
      });
    }
  };

  const clearFilters = () => {
    handlePeriodChange('this_month');
  };

  const getSortIcon = (columnKey: string) => {
    if (sorting.sortBy !== columnKey) return <ArrowUpDown className="h-4 w-4" />;
    return sorting.sortOrder === 'asc' ? <ArrowUpDown className="h-4 w-4" /> : <ArrowUpDown className="h-4 w-4 rotate-180" />;
  };

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar 
        user={user} 
        teams={teams || []} 
        selectedTeamId={selectedTeamId || ''} 
        onTeamChange={handleTeamChange}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          teams={teams || []}
          selectedTeamId={selectedTeamId || ''}
          onTeamChange={handleTeamChange}
        />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold">Timesheets</h1>
              <p className="text-muted-foreground">
                {timePeriod === 'custom' && filters.startDate && filters.endDate
                  ? `${format(parseISO(filters.startDate), 'MMM d, yyyy')} – ${format(parseISO(filters.endDate), 'MMM d, yyyy')}`
                  : periodLabels[timePeriod]
                }
              </p>
            </div>
            
            <div className="flex items-center gap-2">
              <Button 
                variant="outline" 
                size="sm"
                onClick={() => setShowFilters(!showFilters)}
                className="gap-2"
                data-testid="button-toggle-filters"
              >
                <Filter className="h-4 w-4" />
                Filters
                <ChevronDown className={cn("h-4 w-4 transition-transform", showFilters && "rotate-180")} />
              </Button>
              
              <Button variant="outline" size="sm" className="gap-2" data-testid="button-export">
                <Download className="h-4 w-4" />
                Export
              </Button>
            </div>
          </div>

          {/* Analytics Cards */}
          {analytics && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Total Entries</CardTitle>
                  <Clock className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{analytics.totalEntries.toLocaleString()}</div>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Total Duration</CardTitle>
                  <Timer className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{formatTime(analytics.totalDuration)}</div>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Average Entry</CardTitle>
                  <TrendingUp className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{formatTime(analytics.averageDuration)}</div>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Active Timers</CardTitle>
                  <Clock className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-green-600">{analytics.activeTimers}</div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Time by Category Breakdown */}
          {timeEntries.length > 0 && (() => {
            const goalEntries = timeEntries.filter(e => e.goal);
            const issueEntries = timeEntries.filter(e => e.issue);
            const standaloneEntries = timeEntries.filter(e => !e.goal && !e.issue);
            const goalTime = goalEntries.reduce((sum, e) => sum + (e.duration || 0), 0);
            const issueTime = issueEntries.reduce((sum, e) => sum + (e.duration || 0), 0);
            const standaloneTime = standaloneEntries.reduce((sum, e) => sum + (e.duration || 0), 0);
            const totalTime = goalTime + issueTime + standaloneTime;
            const goalPct = totalTime > 0 ? Math.round((goalTime / totalTime) * 100) : 0;
            const issuePct = totalTime > 0 ? Math.round((issueTime / totalTime) * 100) : 0;
            const standalonePct = totalTime > 0 ? 100 - goalPct - issuePct : 0;

            type TodoDetail = { id: string; title: string; duration: number; entries: number };
            type GoalGroup = { id: string; title: string; priority: string; duration: number; entries: number; todos: Record<string, TodoDetail> };
            type IssueGroup = { id: string; title: string; duration: number; entries: number; todos: Record<string, TodoDetail> };

            const goalBreakdown = Object.values(
              goalEntries.reduce((acc, e) => {
                const gId = e.goal!.id;
                if (!acc[gId]) {
                  acc[gId] = { id: gId, title: e.goal!.title, priority: e.goal!.priority || 'personal', duration: 0, entries: 0, todos: {} };
                }
                acc[gId].duration += e.duration || 0;
                acc[gId].entries += 1;
                const tId = e.todoId;
                if (!acc[gId].todos[tId]) {
                  acc[gId].todos[tId] = { id: tId, title: e.todo?.title || e.description || 'Untitled Task', duration: 0, entries: 0 };
                }
                acc[gId].todos[tId].duration += e.duration || 0;
                acc[gId].todos[tId].entries += 1;
                return acc;
              }, {} as Record<string, GoalGroup>)
            ).sort((a, b) => {
              const order: Record<string, number> = { company: 0, team: 1, personal: 2 };
              const levelDiff = (order[a.priority] ?? 2) - (order[b.priority] ?? 2);
              return levelDiff !== 0 ? levelDiff : b.duration - a.duration;
            });

            const issueBreakdown = Object.values(
              issueEntries.reduce((acc, e) => {
                const iId = e.issue!.id;
                if (!acc[iId]) {
                  acc[iId] = { id: iId, title: e.issue!.title, duration: 0, entries: 0, todos: {} };
                }
                acc[iId].duration += e.duration || 0;
                acc[iId].entries += 1;
                const tId = e.todoId;
                if (!acc[iId].todos[tId]) {
                  acc[iId].todos[tId] = { id: tId, title: e.todo?.title || e.description || 'Untitled Task', duration: 0, entries: 0 };
                }
                acc[iId].todos[tId].duration += e.duration || 0;
                acc[iId].todos[tId].entries += 1;
                return acc;
              }, {} as Record<string, IssueGroup>)
            ).sort((a, b) => b.duration - a.duration);

            const taskBreakdown = Object.values(
              standaloneEntries.reduce((acc, e) => {
                const tId = e.todoId;
                if (!acc[tId]) {
                  acc[tId] = { id: tId, title: e.todo?.title || e.description || 'Untitled Task', duration: 0, entries: 0 };
                }
                acc[tId].duration += e.duration || 0;
                acc[tId].entries += 1;
                return acc;
              }, {} as Record<string, TodoDetail>)
            ).sort((a, b) => b.duration - a.duration);

            const goalLevelBadge = (priority: string) => {
              switch (priority) {
                case 'company':
                  return (
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 bg-purple-50 dark:bg-purple-900/20 border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300">
                      <Building2 className="h-2.5 w-2.5 mr-0.5" />
                      Company
                    </Badge>
                  );
                case 'team':
                  return (
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 bg-blue-50 dark:bg-blue-900/20 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300">
                      <Users className="h-2.5 w-2.5 mr-0.5" />
                      Team
                    </Badge>
                  );
                default:
                  return (
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 bg-gray-50 dark:bg-gray-900/20 border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300">
                      <UserIcon className="h-2.5 w-2.5 mr-0.5" />
                      Personal
                    </Badge>
                  );
              }
            };

            const toggleCategory = (cat: 'goals' | 'issues' | 'tasks') => {
              setExpandedCategory(prev => prev === cat ? null : cat);
            };

            return (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Where Your Time Goes</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {totalTime > 0 && (
                      <div className="flex h-3 rounded-full overflow-hidden bg-muted">
                        {goalPct > 0 && (
                          <div className="bg-emerald-500 transition-all" style={{ width: `${goalPct}%` }} />
                        )}
                        {issuePct > 0 && (
                          <div className="bg-amber-500 transition-all" style={{ width: `${issuePct}%` }} />
                        )}
                        {standalonePct > 0 && (
                          <div className="bg-blue-500 transition-all" style={{ width: `${standalonePct}%` }} />
                        )}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <button
                        className={cn(
                          "flex items-center gap-3 p-3 rounded-lg border text-left transition-all cursor-pointer",
                          expandedCategory === 'goals'
                            ? "bg-emerald-100 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-600 ring-1 ring-emerald-400 dark:ring-emerald-600"
                            : "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 hover:border-emerald-400 dark:hover:border-emerald-600"
                        )}
                        onClick={() => toggleCategory('goals')}
                      >
                        <Target className="h-5 w-5 text-emerald-600 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                            Goal Work
                            {expandedCategory === 'goals' ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                          </div>
                          <div className="text-lg font-bold">{formatTime(goalTime)}</div>
                          <div className="text-xs text-muted-foreground">{goalPct}% of total &middot; {goalEntries.length} entries</div>
                        </div>
                      </button>
                      <button
                        className={cn(
                          "flex items-center gap-3 p-3 rounded-lg border text-left transition-all cursor-pointer",
                          expandedCategory === 'issues'
                            ? "bg-amber-100 dark:bg-amber-950/50 border-amber-400 dark:border-amber-600 ring-1 ring-amber-400 dark:ring-amber-600"
                            : "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 hover:border-amber-400 dark:hover:border-amber-600"
                        )}
                        onClick={() => toggleCategory('issues')}
                      >
                        <AlertCircle className="h-5 w-5 text-amber-600 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1">
                            Issue Work
                            {expandedCategory === 'issues' ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                          </div>
                          <div className="text-lg font-bold">{formatTime(issueTime)}</div>
                          <div className="text-xs text-muted-foreground">{issuePct}% of total &middot; {issueEntries.length} entries</div>
                        </div>
                      </button>
                      <button
                        className={cn(
                          "flex items-center gap-3 p-3 rounded-lg border text-left transition-all cursor-pointer",
                          expandedCategory === 'tasks'
                            ? "bg-blue-100 dark:bg-blue-950/50 border-blue-400 dark:border-blue-600 ring-1 ring-blue-400 dark:ring-blue-600"
                            : "bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800 hover:border-blue-400 dark:hover:border-blue-600"
                        )}
                        onClick={() => toggleCategory('tasks')}
                      >
                        <CheckSquare className="h-5 w-5 text-blue-600 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-blue-700 dark:text-blue-400 flex items-center gap-1">
                            Standalone Tasks
                            {expandedCategory === 'tasks' ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                          </div>
                          <div className="text-lg font-bold">{formatTime(standaloneTime)}</div>
                          <div className="text-xs text-muted-foreground">{standalonePct}% of total &middot; {standaloneEntries.length} entries</div>
                        </div>
                      </button>
                    </div>

                    {expandedCategory === 'goals' && goalBreakdown.length > 0 && (
                      <div className="border border-emerald-200 dark:border-emerald-800 rounded-lg overflow-hidden">
                        <div className="bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2 border-b border-emerald-200 dark:border-emerald-800">
                          <span className="text-sm font-medium text-emerald-700 dark:text-emerald-400">Goal Breakdown</span>
                        </div>
                        <div className="divide-y divide-emerald-100 dark:divide-emerald-900/50">
                          {goalBreakdown.map((g) => {
                            const pct = goalTime > 0 ? Math.round((g.duration / goalTime) * 100) : 0;
                            const todoList = Object.values(g.todos).sort((a, b) => b.duration - a.duration);
                            return (
                              <div key={g.id}>
                                <div className="px-4 py-3 flex items-center gap-3">
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <Target className="h-4 w-4 text-emerald-600 shrink-0" />
                                      <span className="text-sm font-medium truncate">{g.title}</span>
                                      {goalLevelBadge(g.priority)}
                                    </div>
                                    <div className="text-xs text-muted-foreground mt-0.5">{g.entries} {g.entries === 1 ? 'entry' : 'entries'}</div>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <div className="text-sm font-semibold">{formatTime(g.duration)}</div>
                                    <div className="text-xs text-muted-foreground">{pct}%</div>
                                  </div>
                                  <div className="w-16 h-2 rounded-full bg-muted overflow-hidden shrink-0 hidden sm:block">
                                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
                                  </div>
                                </div>
                                {todoList.length > 0 && (
                                  <div className="px-4 pb-3 pt-0">
                                    <div className="ml-6 border-l-2 border-emerald-200 dark:border-emerald-800 pl-3 space-y-1.5">
                                      {todoList.map((todo) => (
                                        <div key={todo.id} className="flex items-center gap-2 text-xs">
                                          <CheckSquare className="h-3 w-3 text-muted-foreground shrink-0" />
                                          <span className="flex-1 truncate text-muted-foreground">{todo.title}</span>
                                          <span className="font-medium shrink-0">{formatTime(todo.duration)}</span>
                                          <span className="text-muted-foreground shrink-0">({todo.entries})</span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {expandedCategory === 'issues' && issueBreakdown.length > 0 && (
                      <div className="border border-amber-200 dark:border-amber-800 rounded-lg overflow-hidden">
                        <div className="bg-amber-50 dark:bg-amber-950/30 px-4 py-2 border-b border-amber-200 dark:border-amber-800">
                          <span className="text-sm font-medium text-amber-700 dark:text-amber-400">Issue Breakdown</span>
                        </div>
                        <div className="divide-y divide-amber-100 dark:divide-amber-900/50">
                          {issueBreakdown.map((i) => {
                            const pct = issueTime > 0 ? Math.round((i.duration / issueTime) * 100) : 0;
                            const todoList = Object.values(i.todos).sort((a, b) => b.duration - a.duration);
                            return (
                              <div key={i.id}>
                                <div className="px-4 py-3 flex items-center gap-3">
                                  <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
                                  <div className="flex-1 min-w-0">
                                    <span className="text-sm font-medium truncate block">{i.title}</span>
                                    <div className="text-xs text-muted-foreground mt-0.5">{i.entries} {i.entries === 1 ? 'entry' : 'entries'}</div>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <div className="text-sm font-semibold">{formatTime(i.duration)}</div>
                                    <div className="text-xs text-muted-foreground">{pct}%</div>
                                  </div>
                                  <div className="w-16 h-2 rounded-full bg-muted overflow-hidden shrink-0 hidden sm:block">
                                    <div className="h-full bg-amber-500 rounded-full" style={{ width: `${pct}%` }} />
                                  </div>
                                </div>
                                {todoList.length > 0 && (
                                  <div className="px-4 pb-3 pt-0">
                                    <div className="ml-6 border-l-2 border-amber-200 dark:border-amber-800 pl-3 space-y-1.5">
                                      {todoList.map((todo) => (
                                        <div key={todo.id} className="flex items-center gap-2 text-xs">
                                          <CheckSquare className="h-3 w-3 text-muted-foreground shrink-0" />
                                          <span className="flex-1 truncate text-muted-foreground">{todo.title}</span>
                                          <span className="font-medium shrink-0">{formatTime(todo.duration)}</span>
                                          <span className="text-muted-foreground shrink-0">({todo.entries})</span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {expandedCategory === 'tasks' && taskBreakdown.length > 0 && (
                      <div className="border border-blue-200 dark:border-blue-800 rounded-lg overflow-hidden">
                        <div className="bg-blue-50 dark:bg-blue-950/30 px-4 py-2 border-b border-blue-200 dark:border-blue-800">
                          <span className="text-sm font-medium text-blue-700 dark:text-blue-400">Task Breakdown</span>
                        </div>
                        <div className="divide-y divide-blue-100 dark:divide-blue-900/50">
                          {taskBreakdown.map((t) => {
                            const pct = standaloneTime > 0 ? Math.round((t.duration / standaloneTime) * 100) : 0;
                            return (
                              <div key={t.id} className="px-4 py-3 flex items-center gap-3">
                                <div className="flex-1 min-w-0">
                                  <span className="text-sm font-medium truncate block">{t.title}</span>
                                  <div className="text-xs text-muted-foreground mt-0.5">{t.entries} {t.entries === 1 ? 'entry' : 'entries'}</div>
                                </div>
                                <div className="text-right shrink-0">
                                  <div className="text-sm font-semibold">{formatTime(t.duration)}</div>
                                  <div className="text-xs text-muted-foreground">{pct}%</div>
                                </div>
                                <div className="w-16 h-2 rounded-full bg-muted overflow-hidden shrink-0 hidden sm:block">
                                  <div className="h-full bg-blue-500 rounded-full" style={{ width: `${pct}%` }} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {expandedCategory && (
                      (expandedCategory === 'goals' && goalBreakdown.length === 0) ||
                      (expandedCategory === 'issues' && issueBreakdown.length === 0) ||
                      (expandedCategory === 'tasks' && taskBreakdown.length === 0)
                    ) && (
                      <div className="text-center py-4 text-sm text-muted-foreground">
                        No entries in this category for the selected period.
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })()}

          {/* Filters */}
          {showFilters && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Filters</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Time Period</label>
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(periodLabels) as TimePeriod[]).filter(p => p !== 'custom').map((period) => (
                      <Button
                        key={period}
                        variant={timePeriod === period ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => handlePeriodChange(period)}
                      >
                        {periodLabels[period]}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-end gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Custom Date Range</label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant={timePeriod === 'custom' ? 'default' : 'outline'}
                          className={cn(
                            "w-full sm:w-auto justify-start text-left font-normal",
                            timePeriod !== 'custom' && !dateRange?.from && "text-muted-foreground"
                          )}
                          data-testid="button-date-range"
                        >
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {timePeriod === 'custom' && filters.startDate && filters.endDate ? (
                            <>
                              {format(parseISO(filters.startDate), "LLL dd, y")} -{" "}
                              {format(parseISO(filters.endDate), "LLL dd, y")}
                            </>
                          ) : (
                            <span>Pick custom dates</span>
                          )}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-3" align="start">
                        <Calendar
                          initialFocus
                          mode="range"
                          defaultMonth={dateRange?.from}
                          selected={dateRange}
                          onSelect={handleDateRangeChange}
                          numberOfMonths={2}
                          className="w-[280px] sm:w-auto"
                        />
                      </PopoverContent>
                    </Popover>
                  </div>

                  <Button 
                    variant="ghost" 
                    size="sm"
                    onClick={clearFilters}
                    data-testid="button-clear-filters"
                  >
                    Reset to This Month
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Timesheets Table */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5" />
                Time Entries
                {timeEntries.length > 0 && (
                  <Badge variant="secondary" className="ml-auto">
                    {timeEntries.length} entries
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                </div>
              ) : timeEntries.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="border-b">
                      <tr>
                        <th className="px-4 py-3 text-left">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => handleSortChange('startTime')}
                            className="h-auto p-0 font-medium"
                            data-testid="sort-start-time"
                          >
                            Start Time {getSortIcon('startTime')}
                          </Button>
                        </th>
                        <th className="px-4 py-3 text-left">Task Details</th>
                        <th className="px-4 py-3 text-left">Linked To</th>
                        <th className="px-4 py-3 text-left">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => handleSortChange('duration')}
                            className="h-auto p-0 font-medium"
                            data-testid="sort-duration"
                          >
                            Duration {getSortIcon('duration')}
                          </Button>
                        </th>
                        <th className="px-4 py-3 text-left">Status</th>
                        <th className="px-4 py-3 text-right"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {timeEntries.map((entry) => (
                        <tr key={entry.id} className="hover:bg-muted/25">
                          <td className="px-4 py-3">
                            <div className="text-sm">
                              <div>{format(parseISO(entry.startTime), 'MMM dd, yyyy')}</div>
                              <div className="text-muted-foreground">
                                {format(parseISO(entry.startTime), 'h:mm a')}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="space-y-1">
                              <div className="font-medium text-sm">
                                {entry.todo?.title || 'Unknown Todo'}
                              </div>
                              {entry.description && (
                                <div className="text-xs text-muted-foreground max-w-xs truncate">
                                  {entry.description}
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              {entry.goal && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 max-w-[200px]">
                                  <Target className="h-3 w-3 shrink-0" />
                                  <span className="truncate">{entry.goal.title}</span>
                                </span>
                              )}
                              {entry.issue && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400 border border-amber-200 dark:border-amber-800 max-w-[200px]">
                                  <AlertCircle className="h-3 w-3 shrink-0" />
                                  <span className="truncate">{entry.issue.title}</span>
                                </span>
                              )}
                              {!entry.goal && !entry.issue && (
                                <span className="text-xs text-muted-foreground">Standalone task</span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-mono text-sm font-medium">
                              {formatTime(entry.duration)}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={entry.isRunning ? 'default' : 'secondary'}>
                              {entry.isRunning ? 'Running' : 'Completed'}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditDialog(entry)}
                              className="h-8 w-8 p-0"
                              title="Edit time entry"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-12">
                  <Clock className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">No time entries found</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Try adjusting your filters or date range
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Daily Breakdown */}
          {analytics && analytics.dailyBreakdown.length > 0 && (
            <div className="grid grid-cols-1 gap-6">
              <Card>
                  <CardHeader>
                    <CardTitle>Recent Activity</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      {analytics.dailyBreakdown.slice(-7).map((day) => (
                        <div key={day.date} className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium">
                              {format(parseISO(day.date), 'MMM dd')}
                            </span>
                          </div>
                          <div className="text-right">
                            <div className="text-sm font-medium">{formatTime(day.duration)}</div>
                            <div className="text-xs text-muted-foreground">
                              {day.entryCount} entries
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
            </div>
          )}
        </main>

        <Dialog open={!!editingEntry} onOpenChange={(open) => !open && setEditingEntry(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Edit Time Entry</DialogTitle>
            </DialogHeader>
            {editingEntry && (
              <div className="space-y-4 py-2">
                <div className="rounded-lg bg-muted/50 p-3">
                  <p className="text-sm font-medium">{editingEntry.todo?.title || 'Unknown Todo'}</p>
                  {editingEntry.goal && (
                    <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
                      <Target className="h-3 w-3" />
                      {editingEntry.goal.title}
                    </span>
                  )}
                  {editingEntry.issue && (
                    <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400">
                      <AlertCircle className="h-3 w-3" />
                      {editingEntry.issue.title}
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="edit-start">Start Time</Label>
                  <Input
                    id="edit-start"
                    type="datetime-local"
                    value={editStartTime}
                    onChange={(e) => {
                      setEditStartTime(e.target.value);
                      if (editEndTime && e.target.value) {
                        const diffMs = new Date(editEndTime).getTime() - new Date(e.target.value).getTime();
                        if (diffMs > 0) {
                          const totalSec = Math.floor(diffMs / 1000);
                          setEditHours(String(Math.floor(totalSec / 3600)));
                          setEditMinutes(String(Math.floor((totalSec % 3600) / 60)));
                        }
                      } else if (!editEndTime && e.target.value) {
                        const h = parseInt(editHours) || 0;
                        const m = parseInt(editMinutes) || 0;
                        if (h > 0 || m > 0) {
                          const s = new Date(e.target.value);
                          const end = new Date(s.getTime() + (h * 3600 + m * 60) * 1000);
                          setEditEndTime(format(end, "yyyy-MM-dd'T'HH:mm"));
                        }
                      }
                    }}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="edit-end">End Time</Label>
                  <Input
                    id="edit-end"
                    type="datetime-local"
                    value={editEndTime}
                    onChange={(e) => handleEndTimeChange(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Duration</Label>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="number"
                        min="0"
                        max="999"
                        value={editHours}
                        onChange={(e) => handleDurationChange(e.target.value, editMinutes)}
                        className="w-20 text-center"
                      />
                      <span className="text-sm text-muted-foreground">hrs</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="number"
                        min="0"
                        max="59"
                        value={editMinutes}
                        onChange={(e) => handleDurationChange(editHours, e.target.value)}
                        className="w-20 text-center"
                      />
                      <span className="text-sm text-muted-foreground">min</span>
                    </div>
                  </div>
                </div>

                {editingEntry.isRunning && (
                  <p className="text-xs text-amber-600 dark:text-amber-400">
                    This timer is currently running. Saving will stop it and set the final duration.
                  </p>
                )}
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditingEntry(null)}>Cancel</Button>
              <Button onClick={handleSaveEdit} disabled={updateEntryMutation.isPending}>
                {updateEntryMutation.isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
import { useState, useEffect, useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Calendar } from "@/components/ui/calendar";
import type { DateRange } from "react-day-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Clock,
  Target,
  AlertCircle,
  CheckSquare,
  Building2,
  Users,
  User as UserIcon,
  ChevronDown,
  ChevronRight,
  Calendar as CalendarIcon,
  Filter,
  Timer,
  PlayCircle,
  Pause,
  ArrowUpDown,
  ChevronUp,
  Download,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format, parseISO, startOfWeek, endOfWeek, startOfMonth, endOfMonth, subWeeks, subMonths, subDays, startOfDay, endOfDay, formatDistanceToNow } from "date-fns";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Link } from "wouter";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

interface ActiveTimer {
  id: string;
  todoId: string;
  todoTitle: string;
  startTime: string;
  description?: string;
  isRunning: boolean;
  isPaused?: boolean;
  pausedAt?: string;
  pausedDuration?: number;
  userId: string;
  userName: string;
  userAvatar?: string;
}

interface TimeEntry {
  id: string;
  todoId: string;
  userId: string;
  startTime: string;
  endTime?: string;
  duration?: number;
  description?: string;
  isRunning: boolean;
  isPaused?: boolean;
  pausedAt?: string;
  pausedDuration?: number;
  user?: {
    id: string;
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

interface CompanyUser {
  id: string;
  name: string;
  email?: string;
  avatar?: string;
}

type DatePreset = 'all' | 'today' | 'yesterday' | 'this_week' | 'last_week' | 'this_month' | 'last_month' | 'custom';

const presetLabels: Record<DatePreset, string> = {
  all: 'All Time',
  today: 'Today',
  yesterday: 'Yesterday',
  this_week: 'This Week',
  last_week: 'Last Week',
  this_month: 'This Month',
  last_month: 'Last Month',
  custom: 'Custom',
};

function getDateRangeForPreset(preset: DatePreset): { start: string; end: string } {
  const now = new Date();
  switch (preset) {
    case 'today':
      return { start: format(startOfDay(now), 'yyyy-MM-dd'), end: format(endOfDay(now), 'yyyy-MM-dd') };
    case 'yesterday': {
      const yd = subDays(now, 1);
      return { start: format(startOfDay(yd), 'yyyy-MM-dd'), end: format(endOfDay(yd), 'yyyy-MM-dd') };
    }
    case 'this_week':
      return { start: format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd'), end: format(endOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd') };
    case 'last_week': {
      const lw = subWeeks(now, 1);
      return { start: format(startOfWeek(lw, { weekStartsOn: 1 }), 'yyyy-MM-dd'), end: format(endOfWeek(lw, { weekStartsOn: 1 }), 'yyyy-MM-dd') };
    }
    case 'this_month':
      return { start: format(startOfMonth(now), 'yyyy-MM-dd'), end: format(endOfMonth(now), 'yyyy-MM-dd') };
    case 'last_month': {
      const lm = subMonths(now, 1);
      return { start: format(startOfMonth(lm), 'yyyy-MM-dd'), end: format(endOfMonth(lm), 'yyyy-MM-dd') };
    }
    default:
      return { start: '', end: '' };
  }
}

function formatDurationHMM(seconds: number | undefined): string {
  const total = seconds || 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return `${hours}:${minutes.toString().padStart(2, '0')}`;
}

function csvEscape(value: string | number | undefined | null): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function entryStatus(entry: TimeEntry): string {
  if (entry.isRunning) return entry.isPaused ? 'Paused' : 'Running';
  return 'Completed';
}

function formatLiveDuration(timer: ActiveTimer | TimeEntry, now: Date): string {
  const start = new Date(timer.startTime);
  let diff = Math.floor((now.getTime() - start.getTime()) / 1000);

  if ('pausedDuration' in timer && timer.pausedDuration) {
    diff -= timer.pausedDuration;
  }

  if ('isPaused' in timer && timer.isPaused && 'pausedAt' in timer && timer.pausedAt) {
    const pausedTime = Math.floor((now.getTime() - new Date(timer.pausedAt).getTime()) / 1000);
    diff -= pausedTime;
  }

  const hours = Math.floor(diff / 3600);
  const minutes = Math.floor((diff % 3600) / 60);
  const seconds = diff % 60;

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function LiveDuration({ timer, className }: { timer: ActiveTimer | TimeEntry; className?: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);
  return (
    <span className={className ?? "text-lg font-mono font-semibold text-green-700 dark:text-green-300 tabular-nums"}>
      {formatLiveDuration(timer, now)}
    </span>
  );
}

function ActiveTimerCard({ timer }: { timer: ActiveTimer }) {
  return (
    <Link
      href={`/todos/${timer.todoId}`}
      className="block"
    >
      <div
        className={cn(
          "p-4 rounded-lg border transition-all cursor-pointer hover:shadow-md",
          timer.isPaused
            ? "bg-yellow-50/80 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800"
            : "bg-gradient-to-r from-green-50/80 to-blue-50/80 dark:from-green-900/20 dark:to-blue-900/20 border-green-200/50 dark:border-green-800/30"
        )}
        data-testid={`active-timer-card-${timer.id}`}
      >
        <div className="flex items-center gap-3 mb-3">
          <Avatar className="h-10 w-10">
            <AvatarImage src={`/api/avatar/${timer.userId}`} alt={timer.userName} />
            <AvatarFallback className="bg-primary/10 text-primary font-medium">
              {timer.userName?.charAt(0).toUpperCase() || '?'}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <p className="font-medium text-sm truncate">{timer.userName}</p>
            <div className="flex items-center gap-1">
              <div className={cn(
                "w-2 h-2 rounded-full",
                timer.isPaused ? "bg-yellow-500" : "bg-green-500 animate-pulse"
              )} />
              <span className="text-xs text-muted-foreground">
                {timer.isPaused ? 'Paused' : 'Running'}
              </span>
            </div>
          </div>
          {timer.isPaused ? (
            <Pause className="h-5 w-5 text-yellow-600" />
          ) : (
            <PlayCircle className="h-5 w-5 text-green-600" />
          )}
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium line-clamp-2">{timer.todoTitle}</p>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1 text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              <span className="text-xs">
                Started {formatDistanceToNow(new Date(timer.startTime), { addSuffix: true })}
              </span>
            </div>
            <LiveDuration timer={timer} />
          </div>
        </div>
      </div>
    </Link>
  );
}

interface VirtualizedTimeEntriesProps {
  entries: TimeEntry[];
  formatTime: (seconds: number | undefined) => string;
  handleSortChange: (key: string) => void;
  getSortIcon: (key: string) => JSX.Element;
}

function VirtualizedTimeEntries({ entries, formatTime, handleSortChange, getSortIcon }: VirtualizedTimeEntriesProps) {
  const parentRef = useRef<HTMLDivElement>(null);
  const rowVirtualizer = useVirtualizer({
    count: entries.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 65,
    overscan: 10,
  });

  const virtualItems = rowVirtualizer.getVirtualItems();
  const totalSize = rowVirtualizer.getTotalSize();
  const gridCols = "grid grid-cols-[1.5fr_1.2fr_2fr_2fr_1fr_1fr] md:grid-cols-[1.5fr_1.2fr_2fr_2fr_1fr_1fr] lg:grid-cols-[1.5fr_1.2fr_2fr_2fr_1fr_1fr] gap-3 items-center";

  return (
    <div
      ref={parentRef}
      className="overflow-auto"
      style={{ maxHeight: "70vh", minHeight: "320px" }}
      data-testid="virtualized-time-entries"
    >
      <div className="min-w-[720px]">
        <div className={cn(gridCols, "sticky top-0 z-10 bg-background border-b px-4 py-3")}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleSortChange('userName')}
            className="h-auto p-0 font-medium justify-start"
            data-testid="sort-user"
          >
            User {getSortIcon('userName')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleSortChange('startTime')}
            className="h-auto p-0 font-medium justify-start"
            data-testid="sort-start-time"
          >
            Start Time {getSortIcon('startTime')}
          </Button>
          <div className="text-sm font-medium hidden md:block">Todo</div>
          <div className="text-sm font-medium hidden lg:block">Description</div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleSortChange('duration')}
            className="h-auto p-0 font-medium justify-start"
            data-testid="sort-duration"
          >
            Duration {getSortIcon('duration')}
          </Button>
          <div className="text-sm font-medium">Status</div>
        </div>
        <div style={{ height: totalSize, position: "relative" }}>
          {virtualItems.map((vi) => {
            const entry = entries[vi.index];
            return (
              <div
                key={entry.id}
                ref={rowVirtualizer.measureElement}
                data-index={vi.index}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  transform: `translateY(${vi.start}px)`,
                }}
                className={cn(gridCols, "border-b px-4 py-3 hover:bg-muted/25")}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Avatar className="h-8 w-8 shrink-0">
                    <AvatarImage src={`/api/avatar/${entry.userId}`} alt={entry.user?.name} />
                    <AvatarFallback className="bg-primary/10 text-primary text-xs">
                      {entry.user?.name?.charAt(0).toUpperCase() || '?'}
                    </AvatarFallback>
                  </Avatar>
                  <span className="font-medium truncate">{entry.user?.name || 'Unknown'}</span>
                </div>
                <div className="text-sm min-w-0">
                  <div>{format(parseISO(entry.startTime), 'MMM dd, yyyy')}</div>
                  <div className="text-muted-foreground">
                    {format(parseISO(entry.startTime), 'h:mm a')}
                  </div>
                </div>
                <div className="hidden md:block min-w-0">
                  <Link href={`/todos/${entry.todoId}`} className="hover:underline">
                    <span className="font-medium text-sm line-clamp-1">
                      {entry.todo?.title || 'Unknown Todo'}
                    </span>
                  </Link>
                </div>
                <div className="hidden lg:block min-w-0">
                  <div className="text-sm text-muted-foreground truncate">
                    {entry.description || 'No description'}
                  </div>
                </div>
                <div className="min-w-0">
                  <span className="font-mono text-sm font-medium">
                    {entry.isRunning ? (
                      <LiveDuration timer={entry} className="text-green-600 dark:text-green-400" />
                    ) : (
                      formatTime(entry.duration)
                    )}
                  </span>
                </div>
                <div>
                  <Badge
                    variant={entry.isRunning ? 'default' : 'secondary'}
                    className={entry.isRunning ? 'bg-green-600' : ''}
                  >
                    {entry.isRunning ? (
                      entry.isPaused ? 'Paused' : 'Running'
                    ) : 'Completed'}
                  </Badge>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function AllTrackersPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, handleTeamChange } = useTeam();
  const [activeTimersOpen, setActiveTimersOpen] = useState(true);
  const [selectedUserId, setSelectedUserId] = useState<string>('all');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [filters, setFilters] = useState({ startDate: '', endDate: '' });
  const [expandedCategory, setExpandedCategory] = useState<'goals' | 'issues' | 'tasks' | null>(null);
  const [sorting, setSorting] = useState({
    sortBy: 'startTime',
    sortOrder: 'desc' as 'asc' | 'desc',
  });

  const isAdmin = user?.role === 'company_admin' || user?.role === 'super_admin';

  const { data: allActiveTimers = [], isLoading: activeTimersLoading } = useQuery<ActiveTimer[]>({
    queryKey: ['/api/timesheets/active-timers'],
    enabled: isAdmin,
    refetchInterval: 10000,
  });

  const { data: companyUsers = [] } = useQuery<CompanyUser[]>({
    queryKey: ['/api/companies/users'],
    enabled: isAdmin,
  });

  const timesheetsQueryParams = useMemo(
    () => ({
      userId: selectedUserId,
      startDate: filters.startDate,
      endDate: filters.endDate,
      sortBy: sorting.sortBy,
      sortOrder: sorting.sortOrder,
    }),
    [selectedUserId, filters.startDate, filters.endDate, sorting.sortBy, sorting.sortOrder],
  );

  const { data: timeEntries = [], isLoading: entriesLoading } = useQuery<TimeEntry[]>({
    queryKey: ['/api/timesheets', timesheetsQueryParams],
    queryFn: async () => {
      const qp = new URLSearchParams();
      if (timesheetsQueryParams.userId !== 'all') qp.set('userId', timesheetsQueryParams.userId);
      if (timesheetsQueryParams.startDate) qp.set('startDate', timesheetsQueryParams.startDate);
      if (timesheetsQueryParams.endDate) qp.set('endDate', timesheetsQueryParams.endDate);
      qp.set('sortBy', timesheetsQueryParams.sortBy);
      qp.set('sortOrder', timesheetsQueryParams.sortOrder);
      const res = await fetch(`/api/timesheets?${qp.toString()}`, { credentials: 'include' });
      if (!res.ok) throw new Error(`${res.status}: ${res.statusText}`);
      return res.json();
    },
    enabled: isAdmin,
    refetchInterval: 30000,
  });

  const handlePresetChange = (preset: DatePreset) => {
    setDatePreset(preset);
    if (preset === 'all') {
      setFilters({ startDate: '', endDate: '' });
      setDateRange(undefined);
    } else if (preset !== 'custom') {
      const range = getDateRangeForPreset(preset);
      setFilters({ startDate: range.start, endDate: range.end });
      setDateRange(undefined);
    }
  };

  const handleDateRangeChange = (range: DateRange | undefined) => {
    setDateRange(range);
    if (range?.from && range?.to) {
      setDatePreset('custom');
      setFilters({
        startDate: format(range.from, 'yyyy-MM-dd'),
        endDate: format(range.to, 'yyyy-MM-dd'),
      });
    }
  };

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

  const getSortIcon = (columnKey: string) => {
    if (sorting.sortBy !== columnKey) return <ArrowUpDown className="h-4 w-4" />;
    return sorting.sortOrder === 'asc' ? <ArrowUpDown className="h-4 w-4" /> : <ArrowUpDown className="h-4 w-4 rotate-180" />;
  };

  const handleExportCsv = () => {
    if (timeEntries.length === 0) return;

    const headers = [
      'User',
      'Start Time',
      'Todo',
      'Description',
      'Duration (seconds)',
      'Duration (h:mm)',
      'Goal / Issue',
      'Status',
    ];

    const rows = timeEntries.map((entry) => {
      const goalOrIssue = entry.goal?.title ?? entry.issue?.title ?? '';
      return [
        csvEscape(entry.user?.name || 'Unknown'),
        csvEscape(format(parseISO(entry.startTime), 'yyyy-MM-dd HH:mm:ss')),
        csvEscape(entry.todo?.title || 'Unknown Todo'),
        csvEscape(entry.description || ''),
        csvEscape(entry.duration ?? 0),
        csvEscape(formatDurationHMM(entry.duration)),
        csvEscape(goalOrIssue),
        csvEscape(entryStatus(entry)),
      ].join(',');
    });

    const csv = [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const parts = ['time-entries'];
    if (selectedUserId !== 'all') {
      const u = companyUsers.find((cu) => cu.id === selectedUserId);
      if (u?.name) parts.push(u.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase());
    }
    if (filters.startDate) parts.push(filters.startDate);
    if (filters.endDate) parts.push(filters.endDate);
    const filename = `${parts.join('_')}.csv`;

    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const { totalDuration, uniqueUsers, avgPerPerson } = useMemo(() => {
    const total = timeEntries.reduce((sum, e) => sum + (e.duration || 0), 0);
    const users = new Set(timeEntries.map(e => e.userId)).size;
    return {
      totalDuration: total,
      uniqueUsers: users,
      avgPerPerson: users > 0 ? Math.round(total / users) : 0,
    };
  }, [timeEntries]);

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

  if (user?.role !== 'company_admin' && user?.role !== 'super_admin') {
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
          <main className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="text-center py-12">
              <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h2 className="text-xl font-semibold mb-2">Access Denied</h2>
              <p className="text-muted-foreground">
                This page is only available to company administrators.
              </p>
            </div>
          </main>
        </div>
      </div>
    );
  }

  type TodoUser = { id: string; name: string };
  type TodoDetail = { id: string; title: string; duration: number; entries: number; users: Record<string, TodoUser> };
  type GoalGroup = { id: string; title: string; priority: string; duration: number; entries: number; todos: Record<string, TodoDetail> };
  type IssueGroup = { id: string; title: string; duration: number; entries: number; todos: Record<string, TodoDetail> };

  const {
    goalTime,
    issueTime,
    standaloneTime,
    goalPct,
    issuePct,
    standalonePct,
    catTotalTime,
    goalEntryCount,
    issueEntryCount,
    standaloneEntryCount,
    goalBreakdown,
    issueBreakdown,
    taskBreakdown,
    goalEntries,
    issueEntries,
    standaloneEntries,
    catTotalTime,
  } = useMemo(() => {
    const goalEntries = timeEntries.filter(e => e.goal);
    const issueEntries = timeEntries.filter(e => e.issue);
    const standaloneEntries = timeEntries.filter(e => !e.goal && !e.issue);
    const gTime = goalEntries.reduce((sum, e) => sum + (e.duration || 0), 0);
    const iTime = issueEntries.reduce((sum, e) => sum + (e.duration || 0), 0);
    const sTime = standaloneEntries.reduce((sum, e) => sum + (e.duration || 0), 0);
    const catTotal = gTime + iTime + sTime;
    const gPct = catTotal > 0 ? Math.round((gTime / catTotal) * 100) : 0;
    const iPct = catTotal > 0 ? Math.round((iTime / catTotal) * 100) : 0;
    const sPct = catTotal > 0 ? 100 - gPct - iPct : 0;

    const goals = Object.values(
      goalEntries.reduce((acc, e) => {
        const gId = e.goal!.id;
        if (!acc[gId]) {
          acc[gId] = { id: gId, title: e.goal!.title, priority: e.goal!.priority || 'personal', duration: 0, entries: 0, todos: {} };
        }
        acc[gId].duration += e.duration || 0;
        acc[gId].entries += 1;
        const tId = e.todoId;
        if (!acc[gId].todos[tId]) {
          acc[gId].todos[tId] = { id: tId, title: e.todo?.title || e.description || 'Untitled Task', duration: 0, entries: 0, users: {} };
        }
        acc[gId].todos[tId].duration += e.duration || 0;
        acc[gId].todos[tId].entries += 1;
        if (e.user) acc[gId].todos[tId].users[e.user.id] = { id: e.user.id, name: e.user.name };
        return acc;
      }, {} as Record<string, GoalGroup>)
    ).sort((a, b) => {
      const order: Record<string, number> = { company: 0, team: 1, personal: 2 };
      const levelDiff = (order[a.priority] ?? 2) - (order[b.priority] ?? 2);
      return levelDiff !== 0 ? levelDiff : b.duration - a.duration;
    });

    const issues = Object.values(
      issueEntries.reduce((acc, e) => {
        const iId = e.issue!.id;
        if (!acc[iId]) {
          acc[iId] = { id: iId, title: e.issue!.title, duration: 0, entries: 0, todos: {} };
        }
        acc[iId].duration += e.duration || 0;
        acc[iId].entries += 1;
        const tId = e.todoId;
        if (!acc[iId].todos[tId]) {
          acc[iId].todos[tId] = { id: tId, title: e.todo?.title || e.description || 'Untitled Task', duration: 0, entries: 0, users: {} };
        }
        acc[iId].todos[tId].duration += e.duration || 0;
        acc[iId].todos[tId].entries += 1;
        if (e.user) acc[iId].todos[tId].users[e.user.id] = { id: e.user.id, name: e.user.name };
        return acc;
      }, {} as Record<string, IssueGroup>)
    ).sort((a, b) => b.duration - a.duration);

    const tasks = Object.values(
      standaloneEntries.reduce((acc, e) => {
        const tId = e.todoId;
        if (!acc[tId]) {
          acc[tId] = { id: tId, title: e.todo?.title || e.description || 'Untitled Task', duration: 0, entries: 0, users: {} };
        }
        acc[tId].duration += e.duration || 0;
        acc[tId].entries += 1;
        if (e.user) acc[tId].users[e.user.id] = { id: e.user.id, name: e.user.name };
        return acc;
      }, {} as Record<string, TodoDetail>)
    ).sort((a, b) => b.duration - a.duration);

    return {
      goalTime: gTime,
      issueTime: iTime,
      standaloneTime: sTime,
      goalPct: gPct,
      issuePct: iPct,
      standalonePct: sPct,
      catTotalTime: catTotal,
      goalEntryCount: goalEntries.length,
      issueEntryCount: issueEntries.length,
      standaloneEntryCount: standaloneEntries.length,
      goalBreakdown: goals,
      issueBreakdown: issues,
      taskBreakdown: tasks,
      goalEntries,
      issueEntries,
      standaloneEntries,
      catTotalTime: catTotal,
    };
  }, [timeEntries]);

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
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold">All Time Trackers</h1>
              <p className="text-muted-foreground">
                View all active timers and time entries across the organization
              </p>
            </div>
            <Button
              variant="outline"
              onClick={handleExportCsv}
              disabled={timeEntries.length === 0}
              className="gap-2 self-start sm:self-auto"
              data-testid="button-export-csv"
            >
              <Download className="h-4 w-4" />
              Download CSV
            </Button>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder="All People" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All People</SelectItem>
                  {companyUsers.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      <div className="flex items-center gap-2">
                        <Avatar className="h-5 w-5">
                          <AvatarFallback className="text-[10px] bg-primary/10 text-primary">{u.name?.charAt(0).toUpperCase()}</AvatarFallback>
                        </Avatar>
                        <span>{u.name}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'today', 'yesterday', 'this_week', 'last_week', 'this_month', 'last_month'] as DatePreset[]).map((preset) => (
                <Button
                  key={preset}
                  variant={datePreset === preset ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => handlePresetChange(preset)}
                >
                  {presetLabels[preset]}
                </Button>
              ))}
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant={datePreset === 'custom' ? 'default' : 'outline'}
                    size="sm"
                    className={cn(
                      "gap-2",
                      datePreset !== 'custom' && !dateRange?.from && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="h-4 w-4" />
                    {datePreset === 'custom' && filters.startDate && filters.endDate ? (
                      <>
                        {format(parseISO(filters.startDate), "LLL dd")} - {format(parseISO(filters.endDate), "LLL dd")}
                      </>
                    ) : (
                      <span>Custom</span>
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
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Time</CardTitle>
                <Clock className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{formatTime(totalDuration)}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">People Tracked</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{uniqueUsers}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Average Per Person</CardTitle>
                <UserIcon className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{formatTime(avgPerPerson)}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Entries</CardTitle>
                <Timer className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{timeEntries.length}</div>
              </CardContent>
            </Card>
          </div>

          <Collapsible open={activeTimersOpen} onOpenChange={setActiveTimersOpen}>
            <Card>
              <CollapsibleTrigger asChild>
                <CardHeader className="cursor-pointer hover:bg-muted/50 transition-colors">
                  <CardTitle className="flex items-center gap-2">
                    <PlayCircle className="h-5 w-5 text-green-500" />
                    Active Timers
                    <Badge variant="default" className="ml-2 bg-green-600">
                      {allActiveTimers.length} running
                    </Badge>
                    <div className="ml-auto">
                      {activeTimersOpen ? (
                        <ChevronUp className="h-5 w-5 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="h-5 w-5 text-muted-foreground" />
                      )}
                    </div>
                  </CardTitle>
                </CardHeader>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <CardContent>
                  {activeTimersLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                    </div>
                  ) : allActiveTimers.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {allActiveTimers.map((timer) => (
                        <ActiveTimerCard key={timer.id} timer={timer} />
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8">
                      <Timer className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                      <p className="text-muted-foreground">No active timers at the moment</p>
                    </div>
                  )}
                </CardContent>
              </CollapsibleContent>
            </Card>
          </Collapsible>

          {timeEntries.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Where the Org's Time Goes</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {catTotalTime > 0 && (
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
                        <div className="text-xs text-muted-foreground">{goalPct}% of total &middot; {goalEntryCount} entries</div>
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
                        <div className="text-xs text-muted-foreground">{issuePct}% of total &middot; {issueEntryCount} entries</div>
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
                        <div className="text-xs text-muted-foreground">{standalonePct}% of total &middot; {standaloneEntryCount} entries</div>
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
                                    {todoList.map((todo) => {
                                      const todoUsers = Object.values(todo.users);
                                      return (
                                        <div key={todo.id} className="flex items-center gap-2 text-xs">
                                          <CheckSquare className="h-3 w-3 text-muted-foreground shrink-0" />
                                          <span className="flex-1 truncate text-muted-foreground">{todo.title}</span>
                                          {todoUsers.length > 0 && (
                                            <div className="flex items-center -space-x-1.5 shrink-0">
                                              {todoUsers.slice(0, 3).map((u) => (
                                                <Avatar key={u.id} className="h-5 w-5 border-2 border-background">
                                                  <AvatarImage src={`/api/avatar/${u.id}`} alt={u.name} />
                                                  <AvatarFallback className="text-[8px] bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300">{u.name?.charAt(0).toUpperCase()}</AvatarFallback>
                                                </Avatar>
                                              ))}
                                              {todoUsers.length > 3 && (
                                                <span className="text-[10px] text-muted-foreground ml-1">+{todoUsers.length - 3}</span>
                                              )}
                                            </div>
                                          )}
                                          <span className="font-medium shrink-0">{formatTime(todo.duration)}</span>
                                          <span className="text-muted-foreground shrink-0">({todo.entries})</span>
                                        </div>
                                      );
                                    })}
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
                                    {todoList.map((todo) => {
                                      const todoUsers = Object.values(todo.users);
                                      return (
                                        <div key={todo.id} className="flex items-center gap-2 text-xs">
                                          <CheckSquare className="h-3 w-3 text-muted-foreground shrink-0" />
                                          <span className="flex-1 truncate text-muted-foreground">{todo.title}</span>
                                          {todoUsers.length > 0 && (
                                            <div className="flex items-center -space-x-1.5 shrink-0">
                                              {todoUsers.slice(0, 3).map((u) => (
                                                <Avatar key={u.id} className="h-5 w-5 border-2 border-background">
                                                  <AvatarImage src={`/api/avatar/${u.id}`} alt={u.name} />
                                                  <AvatarFallback className="text-[8px] bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-300">{u.name?.charAt(0).toUpperCase()}</AvatarFallback>
                                                </Avatar>
                                              ))}
                                              {todoUsers.length > 3 && (
                                                <span className="text-[10px] text-muted-foreground ml-1">+{todoUsers.length - 3}</span>
                                              )}
                                            </div>
                                          )}
                                          <span className="font-medium shrink-0">{formatTime(todo.duration)}</span>
                                          <span className="text-muted-foreground shrink-0">({todo.entries})</span>
                                        </div>
                                      );
                                    })}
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
                          const taskUsers = Object.values(t.users);
                          return (
                            <div key={t.id} className="px-4 py-3 flex items-center gap-3">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-medium truncate">{t.title}</span>
                                  {taskUsers.length > 0 && (
                                    <div className="flex items-center -space-x-1.5 shrink-0">
                                      {taskUsers.slice(0, 3).map((u) => (
                                        <Avatar key={u.id} className="h-5 w-5 border-2 border-background">
                                          <AvatarImage src={`/api/avatar/${u.id}`} alt={u.name} />
                                          <AvatarFallback className="text-[8px] bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300">{u.name?.charAt(0).toUpperCase()}</AvatarFallback>
                                        </Avatar>
                                      ))}
                                      {taskUsers.length > 3 && (
                                        <span className="text-[10px] text-muted-foreground ml-1">+{taskUsers.length - 3}</span>
                                      )}
                                    </div>
                                  )}
                                </div>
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
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5" />
                All Time Entries
                {timeEntries.length > 0 && (
                  <Badge variant="secondary" className="ml-auto">
                    {timeEntries.length} entries
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {entriesLoading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                </div>
              ) : timeEntries.length > 0 ? (
                <VirtualizedTimeEntries
                  entries={timeEntries}
                  formatTime={formatTime}
                  handleSortChange={handleSortChange}
                  getSortIcon={getSortIcon}
                />
              ) : (
                <div className="text-center py-12">
                  <Clock className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">No time entries found</p>
                </div>
              )}
            </CardContent>
          </Card>
        </main>
      </div>
    </div>
  );
}

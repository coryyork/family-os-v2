import { useState, useEffect, useMemo, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Settings, User, Calendar, CheckCircle2, Circle, Target, FolderOpen, AlertTriangle, TrendingUp, Zap, Cpu, Activity, CheckCheck, Plus, Send, Clock, AlertCircle, Users, ExternalLink, ChevronDown, ChevronUp, GripVertical, BarChart3, PlayCircle } from "lucide-react";
import { format, isToday, isYesterday, formatDistanceToNow, startOfDay, endOfDay, parseISO, isBefore, isSameDay } from "date-fns";
import { apiRequest } from "@/lib/queryClient";
import type { Todo, User as UserType, TeamMember, DashboardPreferences } from "@shared/schema";
import { useLocation, Link } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, rectSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

type TeammateWithStats = UserType & {
  stats: {
    pendingTodos: number;
    openProjects: number;
    openIssues: number;
    completedTodos: number;
    goalsOnTrack: number;
    goalsOffTrack: number;
    goalsCompleted: number;
    goalCompletionRate: number;
  }
};
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface TeamMemberTodosProps {
  teamId: string;
}

// UserGoalsCount component - displays the count from the actual API
const UserGoalsCount = ({ userId }: { userId: string }) => {
  const { data: userGoals } = useQuery({
    queryKey: [`/api/users/${userId}/goals`],
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  });
  
  const activeGoals = Array.isArray(userGoals) 
    ? userGoals.filter((g: any) => g.status !== 'completed' && g.status !== 'failed' && g.status !== 'archived')
    : [];
  
  return <span className="text-xs text-muted-foreground">({activeGoals.length} active)</span>;
};

// UserIssuesCount component - displays the count from the actual API
const UserIssuesCount = ({ userId }: { userId: string }) => {
  const { data: userIssues } = useQuery({
    queryKey: [`/api/users/${userId}/issues`],
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  });
  
  const openIssues = Array.isArray(userIssues) 
    ? userIssues.filter((i: any) => i.status !== 'resolved' && i.status !== 'cancelled')
    : [];
  
  return <span className="text-xs text-muted-foreground">({openIssues.length} open)</span>;
};

// UserTodosCount component - displays the count from the actual API with overdue info
const UserTodosCount = ({ userId }: { userId: string }) => {
  const { data: userTodos } = useQuery({
    queryKey: ['/api/users', userId, 'assigned-todos'],
    queryFn: async () => {
      const response = await fetch(`/api/users/${userId}/assigned-todos`, { credentials: 'include' });
      if (!response.ok) return [];
      return response.json();
    },
    enabled: !!userId,
    staleTime: 2 * 60 * 1000,
  });
  
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  
  const openTodos = Array.isArray(userTodos) 
    ? userTodos.filter((t: any) => t.status !== 'completed')
    : [];
  
  const overdueTodos = openTodos.filter((t: any) => 
    t.dueDate && new Date(t.dueDate) < today
  );
  
  if (overdueTodos.length > 0) {
    return (
      <span className="text-xs text-muted-foreground">
        ({openTodos.length} open, <span className="text-red-500 font-medium">{overdueTodos.length} overdue</span>)
      </span>
    );
  }
  
  return <span className="text-xs text-muted-foreground">({openTodos.length} open)</span>;
};

// UserOverdueTodos component - always shows overdue todos even when collapsed
const UserOverdueTodos = ({ userId, onNavigate }: { userId: string; onNavigate: (path: string) => void }) => {
  const { data: userTodos } = useQuery({
    queryKey: ['/api/users', userId, 'assigned-todos'],
    queryFn: async () => {
      const response = await fetch(`/api/users/${userId}/assigned-todos`, { credentials: 'include' });
      if (!response.ok) return [];
      return response.json();
    },
    enabled: !!userId,
    staleTime: 2 * 60 * 1000,
  });
  
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  
  const overdueTodos = Array.isArray(userTodos) 
    ? userTodos.filter((t: any) => t.status !== 'completed' && t.dueDate && new Date(t.dueDate) < today)
        .sort((a: any, b: any) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())
    : [];
  
  if (overdueTodos.length === 0) return null;
  
  return (
    <div className="mt-2 space-y-1">
      {overdueTodos.map((todo: any) => {
        const dueDate = new Date(todo.dueDate);
        return (
          <div 
            key={todo.id}
            className="flex items-start gap-2 p-2 rounded bg-gradient-to-r from-red-500/20 to-orange-500/20 border border-red-500/30 shadow-lg shadow-red-500/20 cursor-pointer hover:from-red-500/30 hover:to-orange-500/30 transition-all"
            onClick={() => onNavigate(`/todos/${todo.id}`)}
            data-testid={`overdue-todo-${todo.id}`}
          >
            <AlertCircle className="h-4 w-4 text-red-400 animate-pulse flex-shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-black dark:text-white line-clamp-2">{todo.title}</p>
              <div className="flex items-center gap-1 mt-1">
                <Clock className="h-3 w-3 text-red-400" />
                <span className="text-[10px] text-red-400 font-medium">
                  {format(dueDate, 'MMM d, h:mm a')} ⚠
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

// UserOffTrackGoals component - always shows off-track goals even when collapsed
const UserOffTrackGoals = ({ userId }: { userId: string }) => {
  const { data: userGoals } = useQuery({
    queryKey: [`/api/users/${userId}/goals`],
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  });
  
  const offTrackGoals = Array.isArray(userGoals) 
    ? userGoals.filter((g: any) => g.status === 'off_track')
    : [];
  
  if (offTrackGoals.length === 0) return null;
  
  return (
    <div className="mt-2 space-y-1">
      {offTrackGoals.map((goal: any) => (
        <Link 
          key={goal.id}
          href={`/goals/${goal.id}`}
          className="flex items-start gap-2 p-2 rounded bg-gradient-to-r from-red-500/20 to-orange-500/20 border border-red-500/30 shadow-lg shadow-red-500/20 cursor-pointer hover:from-red-500/30 hover:to-orange-500/30 transition-all block"
          data-testid={`offtrack-goal-${goal.id}`}
        >
          <Target className="h-4 w-4 text-red-400 animate-pulse flex-shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-black dark:text-white line-clamp-2">{goal.title}</p>
            <div className="flex items-center gap-1 mt-1">
              <TrendingUp className="h-3 w-3 text-red-400" />
              <span className="text-[10px] text-red-400 font-medium">Off Track ⚠</span>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
};

// UserGoals component
const UserGoals = ({ userId }: { userId: string }) => {
  const { data: userGoals, isLoading } = useQuery({
    queryKey: [`/api/users/${userId}/goals`],
    enabled: !!userId,
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes to reduce API calls
  });

  if (isLoading) {
    return <div className="text-xs text-muted-foreground">Loading goals...</div>;
  }

  if (!userGoals || !Array.isArray(userGoals) || userGoals.length === 0) {
    return <div className="text-xs text-muted-foreground italic">No active goals</div>;
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'on_track': return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300';
      case 'off_track': return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300';
      case 'completed': return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300';
      case 'failed': return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-300';
      default: return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-300';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'on_track': return 'On Track';
      case 'off_track': return 'Off Track';
      case 'completed': return 'Completed';
      case 'failed': return 'Failed';
      default: return 'Unknown';
    }
  };

  return (
    <div className="space-y-2">
      {(Array.isArray(userGoals) ? userGoals.slice(0, 3) : []).map((goal: any) => (
        <Link 
          key={goal.id} 
          href={`/goals/${goal.id}`}
          className="flex items-start gap-2 p-2 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors cursor-pointer block"
          data-testid={`link-goal-${goal.id}`}
        >
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium leading-tight line-clamp-2 hover:text-primary transition-colors">{goal.title}</p>
            {goal.dueDate && (
              <p className="text-[10px] text-muted-foreground mt-0.5">
                Due: {format(new Date(goal.dueDate), "MMM d, yyyy")}
              </p>
            )}
          </div>
          <Badge className={`text-[10px] px-2 py-0.5 flex-shrink-0 ${getStatusColor(goal.status)}`}>
            {getStatusLabel(goal.status)}
          </Badge>
        </Link>
      ))}
      {Array.isArray(userGoals) && userGoals.length > 3 && (
        <p className="text-[10px] text-muted-foreground text-center">+{userGoals.length - 3} more goals</p>
      )}
    </div>
  );
};

// UserIssues component
const UserIssues = ({ userId }: { userId: string }) => {
  const { data: userIssues, isLoading } = useQuery({
    queryKey: [`/api/users/${userId}/issues`],
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return <div className="text-xs text-muted-foreground">Loading issues...</div>;
  }

  // Filter to only show open issues (not resolved or cancelled)
  const openIssues = (userIssues || []).filter((issue: any) => 
    issue.status !== 'resolved' && issue.status !== 'cancelled'
  );

  if (!openIssues || openIssues.length === 0) {
    return <div className="text-xs text-muted-foreground italic">No open issues</div>;
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'critical': return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300';
      case 'high': return 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-300';
      case 'medium': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300';
      case 'low': return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300';
      default: return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-300';
    }
  };

  const getPriorityLabel = (priority: string) => {
    switch (priority) {
      case 'critical': return 'Critical';
      case 'high': return 'High';
      case 'medium': return 'Medium';
      case 'low': return 'Low';
      default: return priority;
    }
  };

  return (
    <div className="space-y-2">
      {openIssues.slice(0, 3).map((issue: any) => (
        <Link 
          key={issue.id} 
          href={`/issues/${issue.id}`}
          className="flex items-start gap-2 p-2 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors cursor-pointer block"
          data-testid={`link-issue-${issue.id}`}
        >
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium leading-tight line-clamp-2 hover:text-primary transition-colors">{issue.title}</p>
            {issue.teamName && (
              <p className="text-[10px] text-muted-foreground mt-0.5">
                {issue.teamName}
              </p>
            )}
          </div>
          <Badge className={`text-[10px] px-2 py-0.5 flex-shrink-0 ${getPriorityColor(issue.priority)}`}>
            {getPriorityLabel(issue.priority)}
          </Badge>
        </Link>
      ))}
      {openIssues.length > 3 && (
        <p className="text-[10px] text-muted-foreground text-center">+{openIssues.length - 3} more issues</p>
      )}
    </div>
  );
};

// UserScorecardCount component - displays the count of daily metrics
const UserScorecardCount = ({ userId }: { userId: string }) => {
  const { data: lineItems } = useQuery({
    queryKey: [`/api/users/${userId}/scorecard-line-items`],
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  });
  
  const dailyMetrics = Array.isArray(lineItems) 
    ? lineItems.filter((item: any) => item.frequency === 'daily')
    : [];
  
  return <span className="text-xs text-muted-foreground">({dailyMetrics.length} daily)</span>;
};

// UserScorecard component - displays daily metrics owned by the user
const UserScorecard = ({ userId }: { userId: string }) => {
  const { data: lineItems, isLoading } = useQuery({
    queryKey: [`/api/users/${userId}/scorecard-line-items`],
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return <div className="text-xs text-muted-foreground">Loading metrics...</div>;
  }

  // Filter to only show daily metrics
  const dailyMetrics = Array.isArray(lineItems) 
    ? lineItems.filter((item: any) => item.frequency === 'daily')
    : [];

  if (!dailyMetrics || dailyMetrics.length === 0) {
    return <div className="text-xs text-muted-foreground italic">No daily metrics</div>;
  }

  const formatValue = (value: number | null | undefined, format: string) => {
    if (value === null || value === undefined) return '-';
    if (format === 'currency') return `$${value.toLocaleString()}`;
    if (format === 'percentage') return `${value}%`;
    return value.toLocaleString();
  };

  const getValueColor = (item: any) => {
    if (!item.latestEntry?.value || !item.goal) return '';
    const value = item.latestEntry.value;
    const goal = item.goal;
    const direction = item.goalDirection || 'above';
    
    if (direction === 'above') {
      return value >= goal ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400';
    } else {
      return value <= goal ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400';
    }
  };

  return (
    <div className="space-y-2">
      {dailyMetrics.slice(0, 4).map((item: any) => (
        <div 
          key={item.id}
          className="flex items-center justify-between p-2 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
          data-testid={`scorecard-item-${item.id}`}
        >
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium leading-tight line-clamp-1">{item.name}</p>
            {item.unit && (
              <p className="text-[10px] text-muted-foreground">{item.unit}</p>
            )}
          </div>
          <div className={`text-sm font-semibold ${getValueColor(item)}`}>
            {formatValue(item.latestEntry?.value, item.format || 'number')}
          </div>
        </div>
      ))}
      {dailyMetrics.length > 4 && (
        <p className="text-[10px] text-muted-foreground text-center">+{dailyMetrics.length - 4} more metrics</p>
      )}
    </div>
  );
};

// Active Timer interface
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
}

// UserActiveTimer component - displays active timer for a team member
const UserActiveTimer = ({ userId }: { userId: string }) => {
  const [currentTime, setCurrentTime] = useState(new Date());
  
  // Update current time every second for live timer display
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);
  
  const { data: activeTimers = [] } = useQuery<ActiveTimer[]>({
    queryKey: [`/api/users/${userId}/active-timers`],
    enabled: !!userId,
    staleTime: 10000,
    refetchInterval: 15000,
  });
  
  const calculateDuration = (timer: ActiveTimer) => {
    const start = new Date(timer.startTime);
    let diff = Math.floor((currentTime.getTime() - start.getTime()) / 1000);
    
    // Subtract paused duration
    if (timer.pausedDuration) {
      diff -= timer.pausedDuration;
    }
    
    // If currently paused, also subtract time since pause started
    if (timer.isPaused && timer.pausedAt) {
      const pausedTime = Math.floor((currentTime.getTime() - new Date(timer.pausedAt).getTime()) / 1000);
      diff -= pausedTime;
    }
    
    const hours = Math.floor(diff / 3600);
    const minutes = Math.floor((diff % 3600) / 60);
    const seconds = diff % 60;
    
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };
  
  if (!activeTimers || activeTimers.length === 0) {
    return null;
  }
  
  return (
    <div className="w-full mt-2 space-y-1.5">
      {activeTimers.map((timer) => (
        <Link 
          key={timer.id} 
          href={`/todos/${timer.todoId}`}
          className="flex items-center gap-2 p-2 rounded-lg bg-gradient-to-r from-green-50/80 to-blue-50/80 dark:from-green-900/20 dark:to-blue-900/20 border border-green-200/50 dark:border-green-800/30 hover:from-green-100 hover:to-blue-100 dark:hover:from-green-900/30 dark:hover:to-blue-900/30 transition-colors cursor-pointer block"
          data-testid={`active-timer-${timer.id}`}
        >
          <div className={`w-2 h-2 rounded-full flex-shrink-0 ${timer.isPaused ? 'bg-yellow-500' : 'bg-green-500 animate-pulse'}`} />
          <PlayCircle className="h-3.5 w-3.5 text-green-600 dark:text-green-400 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-green-800 dark:text-green-300 line-clamp-1">{timer.todoTitle}</p>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            <Clock className="h-3 w-3 text-green-600 dark:text-green-400" />
            <span className="text-xs font-mono font-semibold text-green-700 dark:text-green-300 tabular-nums">
              {calculateDuration(timer)}
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
};

// Sortable Member Card wrapper component
interface SortableMemberCardProps {
  id: string;
  children: React.ReactNode;
  memberName: string;
  avatarUrl: string;
  ringsNode: React.ReactNode;
  userId: string;
}

const SortableMemberCard = ({ id, children, memberName, avatarUrl, ringsNode, userId }: SortableMemberCardProps) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 1000 : 1,
  };

  return (
    <Card 
      ref={setNodeRef} 
      style={style} 
      className={`p-4 hover:shadow-lg transition-shadow ${isDragging ? 'shadow-xl ring-2 ring-primary' : ''}`} 
      data-testid={`player-card-${id}`}
    >
      {/* Profile Header with integrated drag handle */}
      <div className="flex items-center gap-2 mb-2">
        <div
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing p-1 rounded hover:bg-muted/50 transition-colors flex-shrink-0"
          data-testid={`drag-handle-${id}`}
        >
          <GripVertical className="h-4 w-4 text-muted-foreground" />
        </div>
        <Avatar className="h-12 w-12 flex-shrink-0">
          <AvatarImage src={avatarUrl} alt={memberName} />
          <AvatarFallback className="bg-primary/10 text-primary font-medium text-lg">
            {memberName.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-base leading-tight line-clamp-2" data-testid={`text-member-name-${id}`}>
            {memberName}
          </h3>
        </div>
        {ringsNode}
      </div>
      {/* Active Timer for this team member */}
      <UserActiveTimer userId={userId} />
      <div className="mt-2">
        {children}
      </div>
    </Card>
  );
};

// MiniRings component for team member profile cards
const MiniRings = ({ userId }: { userId: string }) => {
  const today = new Date();
  const dateStr = format(today, 'yyyy-MM-dd');
  
  // Fetch time-boxing data for this user with explicit queryFn
  const { data: timeBoxingData, isLoading: timeBoxingLoading } = useQuery<{ totalSeconds: number; companyGoalSeconds: number }>({
    queryKey: ['/api/time-boxing', 'user', userId, dateStr],
    queryFn: async () => {
      const params = new URLSearchParams({
        startDate: dateStr,
        endDate: dateStr,
        userId: userId,
      });
      const response = await fetch(`/api/time-boxing?${params}`, { credentials: 'include' });
      if (!response.ok) return { totalSeconds: 0, companyGoalSeconds: 0 };
      return response.json();
    },
    enabled: !!userId,
    staleTime: 2 * 60 * 1000, // Cache for 2 minutes to reduce API calls
  });

  // Fetch todos for this user with explicit queryFn
  const { data: userTodos = [], isLoading: todosLoading } = useQuery<Todo[]>({
    queryKey: ['/api/users', userId, 'assigned-todos'],
    queryFn: async () => {
      const response = await fetch(`/api/users/${userId}/assigned-todos`, { credentials: 'include' });
      if (!response.ok) return [];
      return response.json();
    },
    enabled: !!userId,
    staleTime: 2 * 60 * 1000, // Cache for 2 minutes to reduce API calls
  });

  // Show loading placeholder while data is being fetched
  const isLoading = timeBoxingLoading || todosLoading;
  if (isLoading) {
    const size = 44;
    return (
      <div 
        className="animate-pulse bg-muted/30 rounded-full" 
        style={{ width: size, height: size }}
        data-testid={`mini-rings-loading-${userId}`}
      />
    );
  }

  // Calculate metrics
  const totalSeconds = timeBoxingData?.totalSeconds || 0;
  const companyGoalSeconds = timeBoxingData?.companyGoalSeconds || 0;
  const TOTAL_GOAL_SECONDS = 8 * 3600;
  const COMPANY_GOAL_SECONDS = 4 * 3600;

  // Calculate todos due today OR overdue (matches main ring logic)
  const todayEnd = endOfDay(today);
  const todosDueOrOverdue = userTodos.filter((todo) => {
    if (!todo.dueDate) return false;
    const dueDate = typeof todo.dueDate === 'string' ? parseISO(todo.dueDate) : todo.dueDate;
    // Include todos due today or earlier (overdue)
    return isBefore(dueDate, todayEnd) || isSameDay(dueDate, today);
  });
  const todosDueTodayCount = todosDueOrOverdue.length;
  const todosCompletedCount = todosDueOrOverdue.filter((todo) => todo.status === 'completed').length;

  // Ring calculations
  const size = 44;
  const centerX = size / 2;
  const centerY = size / 2;
  
  const outerStrokeWidth = 4;
  const outerRadius = (size / 2) - (outerStrokeWidth / 2) - 2;
  const outerCircumference = 2 * Math.PI * outerRadius;
  const outerPercentage = Math.min((totalSeconds / TOTAL_GOAL_SECONDS) * 100, 100);
  const outerOffset = outerCircumference - (outerPercentage / 100) * outerCircumference;
  
  const middleStrokeWidth = 4;
  const middleRadius = outerRadius - outerStrokeWidth - 2;
  const middleCircumference = 2 * Math.PI * middleRadius;
  const middlePercentage = Math.min((companyGoalSeconds / COMPANY_GOAL_SECONDS) * 100, 100);
  const middleOffset = middleCircumference - (middlePercentage / 100) * middleCircumference;
  
  const innerStrokeWidth = 4;
  const innerRadius = middleRadius - middleStrokeWidth - 2;
  const innerCircumference = 2 * Math.PI * innerRadius;
  const rawPercentage = todosDueTodayCount === 0 ? 100 : (todosCompletedCount / todosDueTodayCount) * 100;
  const innerPercentage = rawPercentage >= 100 ? 100 : Math.floor(rawPercentage / 25) * 25;
  const innerOffset = innerCircumference - (innerPercentage / 100) * innerCircumference;

  // Colors
  const getProgressColor = (value: number, max: number): string => {
    const percentage = (value / max) * 100;
    if (percentage >= 100) return '#FF6B35';
    if (percentage >= 87.5) return '#7ED321';
    if (percentage >= 50) return '#FFD23F';
    return '#D0021B';
  };

  const getTodoProgressColor = (completed: number, total: number): string => {
    if (total === 0) return '#7ED321';
    const percentage = (completed / total) * 100;
    if (percentage >= 100) return '#7ED321';
    if (percentage >= 75) return '#34D399';
    if (percentage >= 50) return '#FFD23F';
    return '#D0021B';
  };

  const outerColor = getProgressColor(totalSeconds, TOTAL_GOAL_SECONDS);
  const middleColor = getProgressColor(companyGoalSeconds, COMPANY_GOAL_SECONDS);
  const innerColor = todosDueTodayCount === 0 ? '#7ED321' : getTodoProgressColor(todosCompletedCount, todosDueTodayCount);

  return (
    <svg width={size} height={size} className="transform -rotate-90" data-testid={`mini-rings-${userId}`}>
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
      />
    </svg>
  );
};

export default function TeamMemberTodos({ teamId }: TeamMemberTodosProps) {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [quickTodoForm, setQuickTodoForm] = useState<{ memberId: string | null; isOpen: boolean }>({ memberId: null, isOpen: false });
  const [todoTitle, setTodoTitle] = useState("");
  const [todoDescription, setTodoDescription] = useState("");
  const [todoDueDate, setTodoDueDate] = useState("");
  const [quickAddTodo, setQuickAddTodo] = useState("");
  const [quickAddDueDate, setQuickAddDueDate] = useState("");
  const [showQuickAddForMember, setShowQuickAddForMember] = useState<string | null>(null);
  const [todosToShow, setTodosToShow] = useState<Record<string, number>>({});
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null);
  const [editingDueDate, setEditingDueDate] = useState("");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [selectedTime, setSelectedTime] = useState("");
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  
  // Collapsible state with localStorage persistence
  const [isExpanded, setIsExpanded] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('teamMemberTodos_expanded');
      return saved !== null ? saved === 'true' : true; // Default to expanded
    }
    return true;
  });
  
  // Persist expanded state to localStorage
  useEffect(() => {
    localStorage.setItem('teamMemberTodos_expanded', String(isExpanded));
  }, [isExpanded]);
  
  // Mobile detection
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.matchMedia('(max-width: 768px)').matches);
    };
    checkMobile();
    const mediaQuery = window.matchMedia('(max-width: 768px)');
    mediaQuery.addListener(checkMobile);
    return () => mediaQuery.removeListener(checkMobile);
  }, []);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const { user } = useAuth();

  // Get dashboard preferences
  const { data: preferences } = useQuery<DashboardPreferences>({
    queryKey: ["/api/dashboard/preferences"],
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
  });

  // Get all teammates (users who share any team with current user)
  const { data: teamMembers } = useQuery<TeammateWithStats[]>({
    queryKey: ["/api/dashboard/teammates"],
    staleTime: 2 * 60 * 1000, // Cache for 2 minutes
  });

  // Get current user's teams for smart defaults
  const { data: userTeams, isLoading: userTeamsLoading } = useQuery({
    queryKey: ["/api/teams"],
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
  });

  // Local state for member order (enables instant drag-and-drop feedback)
  // Initialize from cached preferences to avoid empty first render
  const [localMemberOrder, setLocalMemberOrder] = useState<string[]>(() => {
    const cachedPrefs = queryClient.getQueryData<DashboardPreferences>(["/api/dashboard/preferences"]);
    return cachedPrefs?.selectedTeamMemberIds || [];
  });

  // Sync local order with preferences when preferences change (but not on every render)
  const prevPreferencesRef = useRef<string[] | undefined>();
  useEffect(() => {
    const newIds = preferences?.selectedTeamMemberIds;
    const prevIds = prevPreferencesRef.current;
    // Update if preferences changed from server, or if local is empty and we have server data
    const shouldUpdate = newIds && (
      JSON.stringify(newIds) !== JSON.stringify(prevIds) ||
      (localMemberOrder.length === 0 && newIds.length > 0)
    );
    if (shouldUpdate) {
      prevPreferencesRef.current = newIds;
      setLocalMemberOrder(newIds);
    }
  }, [preferences?.selectedTeamMemberIds, localMemberOrder.length]);

  // Use local order for rendering (enables instant UI updates)
  const selectedMemberIds = localMemberOrder;
  
  // Check if current user is in selected members
  const isCurrentUserSelected = user ? selectedMemberIds.includes(user.id) : false;
  const isCurrentUserInTeammates = user ? teamMembers?.some(member => member.id === user.id) : false;
  
  const { data: todos, isLoading: todosLoading } = useQuery<Todo[]>({
    queryKey: ["/api/dashboard/team-todos", selectedMemberIds],
    queryFn: async () => {
      if (selectedMemberIds.length === 0) return [];
      const params = new URLSearchParams();
      selectedMemberIds.forEach(id => params.append('userIds[]', id));
      const response = await fetch(`/api/dashboard/team-todos?${params}`);
      if (!response.ok) throw new Error('Failed to fetch todos');
      return response.json();
    },
    enabled: selectedMemberIds.length > 0,
    staleTime: 60000, // Cache for 1 minute to reduce API calls
  });

  // Update preferences mutation with optimistic updates
  const updatePreferencesMutation = useMutation({
    mutationFn: async (newPrefs: { selectedTeamMemberIds: string[] }) => {
      const response = await fetch("/api/dashboard/preferences", {
        method: "PUT",
        body: JSON.stringify(newPrefs),
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        throw new Error('Failed to update preferences');
      }
      return response.json();
    },
    onMutate: async (newPrefs) => {
      // Cancel any outgoing refetches
      await queryClient.cancelQueries({ queryKey: ["/api/dashboard/preferences"] });

      // Snapshot the previous value
      const previousPreferences = queryClient.getQueryData<DashboardPreferences>(["/api/dashboard/preferences"]);

      // Optimistically update to the new value - create a completely new object
      if (previousPreferences) {
        const updatedPreferences: DashboardPreferences = {
          id: previousPreferences.id,
          userId: previousPreferences.userId,
          selectedTeamMemberIds: [...newPrefs.selectedTeamMemberIds], // New array reference
          scorecardOrder: previousPreferences.scorecardOrder ? [...previousPreferences.scorecardOrder] : null,
          createdAt: previousPreferences.createdAt,
          updatedAt: new Date(),
        };
        queryClient.setQueryData(["/api/dashboard/preferences"], updatedPreferences);
      }

      return { previousPreferences };
    },
    onError: (err, newPrefs, context) => {
      // Rollback on error
      if (context?.previousPreferences) {
        queryClient.setQueryData(["/api/dashboard/preferences"], context.previousPreferences);
        // Also rollback local state
        setLocalMemberOrder(context.previousPreferences.selectedTeamMemberIds || []);
      }
    },
    onSettled: () => {
      // Sync with server
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/preferences"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/team-todos"] });
      setIsSettingsOpen(false);
    },
  });

  const createTodoMutation = useMutation({
    mutationFn: async (todoData: { title: string; description?: string; assigneeId: string; teamId: string; dueDate?: string }) => {
      const res = await apiRequest("POST", "/api/todos", todoData);
      return await res.json();
    },
    onSuccess: () => {
      // Force refetch teammates to get updated stats
      queryClient.removeQueries({ queryKey: ["/api/dashboard/teammates"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/team-todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
      setQuickTodoForm({ memberId: null, isOpen: false });
      setTodoTitle("");
      setTodoDescription("");
      setTodoDueDate("");
    },
  });

  // Drag-and-drop sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Handle drag end for reordering
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = localMemberOrder.indexOf(active.id as string);
      const newIndex = localMemberOrder.indexOf(over.id as string);

      if (oldIndex !== -1 && newIndex !== -1) {
        const newOrder = arrayMove(localMemberOrder, oldIndex, newIndex);
        // Update local state immediately for instant UI feedback
        setLocalMemberOrder(newOrder);
        // Persist to server
        updatePreferencesMutation.mutate({ selectedTeamMemberIds: newOrder });
      }
    }
  };

  const handleMemberToggle = (memberId: string, checked: boolean) => {
    let newSelected: string[];
    if (checked) {
      // Add member if not already present (dedupe)
      newSelected = localMemberOrder.includes(memberId) 
        ? localMemberOrder 
        : [...localMemberOrder, memberId];
    } else {
      newSelected = localMemberOrder.filter(id => id !== memberId);
    }
    
    // Update local state first for instant UI
    setLocalMemberOrder(newSelected);
    updatePreferencesMutation.mutate({ selectedTeamMemberIds: newSelected });
  };

  const handleAddSelfToTeam = () => {
    if (user && !isCurrentUserSelected) {
      // Dedupe before adding
      const newSelected = localMemberOrder.includes(user.id)
        ? localMemberOrder
        : [...localMemberOrder, user.id];
      // Update local state first for instant UI
      setLocalMemberOrder(newSelected);
      updatePreferencesMutation.mutate({ selectedTeamMemberIds: newSelected });
      toast({
        title: "Added yourself to team view",
        description: "You can now see your todos and goals in the team members area.",
      });
    }
  };

  const handleQuickTodo = (memberId: string) => {
    setQuickTodoForm({ memberId, isOpen: true });
  };

  const handleSubmitQuickTodo = async () => {
    if (!todoTitle.trim() || !quickTodoForm.memberId) return;
    
    // Get a valid team ID - if teamId is "ALL", find a shared team
    let validTeamId = teamId;
    if (teamId === "ALL") {
      // Wait for userTeams to load before proceeding
      if (userTeamsLoading) {
        toast({
          title: "Loading",
          description: "Please wait while team data loads...",
        });
        return;
      }
      
      // Find a shared team between current user and assignee
      try {
        const response = await fetch(`/api/users/${quickTodoForm.memberId}/teams`);
        if (!response.ok) {
          throw new Error(`Failed to fetch assignee teams: ${response.status}`);
        }
        
        const assigneeTeams = await response.json();
        
        // Find intersection of current user's teams and assignee's teams
        if (!userTeams || !Array.isArray(userTeams) || userTeams.length === 0) {
          toast({
            title: "Error",
            description: "You must belong to at least one team to create todos.",
            variant: "destructive",
          });
          return;
        }
        
        if (!Array.isArray(assigneeTeams) || assigneeTeams.length === 0) {
          toast({
            title: "Error",
            description: "Assignee doesn't belong to any teams. Cannot create todo.",
            variant: "destructive",
          });
          return;
        }
        
        // Normalize team IDs to ensure proper matching, filtering out teams without valid IDs
        const normalizeTeam = (team: any) => {
          const id = team.id || team.teamId;
          return id ? { id, ...team } : null;
        };
        
        const normalizedUserTeams = userTeams.map(normalizeTeam).filter(Boolean);
        const normalizedAssigneeTeams = assigneeTeams.map(normalizeTeam).filter(Boolean);
        
        // Check if we have valid teams after normalization
        if (normalizedUserTeams.length === 0) {
          toast({
            title: "Error",
            description: "Unable to find valid team IDs. Please refresh and try again.",
            variant: "destructive",
          });
          return;
        }
        
        if (normalizedAssigneeTeams.length === 0) {
          toast({
            title: "Error",
            description: "Assignee has no valid teams. Cannot create todo.",
            variant: "destructive",
          });
          return;
        }
        
        // Find first shared team
        const sharedTeam = normalizedUserTeams.find((userTeam: any) => 
          normalizedAssigneeTeams.some((assigneeTeam: any) => assigneeTeam.id === userTeam.id)
        );
        
        if (!sharedTeam || !sharedTeam.id) {
          toast({
            title: "Error",
            description: "No shared team found with assignee. Please select a specific team.",
            variant: "destructive",
          });
          return;
        }
        
        validTeamId = sharedTeam.id;
      } catch (error) {
        console.error("Error finding shared team:", error);
        toast({
          title: "Error",
          description: "Unable to find a shared team. Please try again or select a specific team.",
          variant: "destructive",
        });
        return;
      }
    }
    
    createTodoMutation.mutate({
      title: todoTitle.trim(),
      description: todoDescription.trim() || undefined,
      assigneeId: quickTodoForm.memberId,
      teamId: validTeamId,
      dueDate: todoDueDate ? new Date(todoDueDate).toISOString() : undefined,
    });
  };

  const handleQuickAddTodo = async (memberId: string) => {
    if (!quickAddTodo.trim()) return;
    
    // Get a valid team ID - if teamId is "ALL", find a shared team
    let validTeamId = teamId;
    if (teamId === "ALL") {
      // Wait for userTeams to load before proceeding
      if (userTeamsLoading) {
        toast({
          title: "Loading",
          description: "Please wait while team data loads...",
        });
        return;
      }
      
      // Find a shared team between current user and assignee
      try {
        const response = await fetch(`/api/users/${memberId}/teams`);
        if (!response.ok) {
          throw new Error(`Failed to fetch assignee teams: ${response.status}`);
        }
        
        const assigneeTeams = await response.json();
        
        // Find intersection of current user's teams and assignee's teams
        if (!userTeams || !Array.isArray(userTeams) || userTeams.length === 0) {
          toast({
            title: "Error",
            description: "You must belong to at least one team to create todos.",
            variant: "destructive",
          });
          setQuickAddTodo("");
          setQuickAddDueDate("");
          setShowQuickAddForMember(null);
          return;
        }
        
        if (!Array.isArray(assigneeTeams) || assigneeTeams.length === 0) {
          toast({
            title: "Error",
            description: "Assignee doesn't belong to any teams. Cannot create todo.",
            variant: "destructive",
          });
          setQuickAddTodo("");
          setQuickAddDueDate("");
          setShowQuickAddForMember(null);
          return;
        }
        
        // Normalize team IDs to ensure proper matching, filtering out teams without valid IDs
        const normalizeTeam = (team: any) => {
          const id = team.id || team.teamId;
          return id ? { id, ...team } : null;
        };
        
        const normalizedUserTeams = userTeams.map(normalizeTeam).filter(Boolean);
        const normalizedAssigneeTeams = assigneeTeams.map(normalizeTeam).filter(Boolean);
        
        // Check if we have valid teams after normalization
        if (normalizedUserTeams.length === 0) {
          toast({
            title: "Error",
            description: "Unable to find valid team IDs. Please refresh and try again.",
            variant: "destructive",
          });
          setQuickAddTodo("");
          setQuickAddDueDate("");
          setShowQuickAddForMember(null);
          return;
        }
        
        if (normalizedAssigneeTeams.length === 0) {
          toast({
            title: "Error",
            description: "Assignee has no valid teams. Cannot create todo.",
            variant: "destructive",
          });
          setQuickAddTodo("");
          setQuickAddDueDate("");
          setShowQuickAddForMember(null);
          return;
        }
        
        // Find first shared team
        const sharedTeam = normalizedUserTeams.find((userTeam: any) => 
          normalizedAssigneeTeams.some((assigneeTeam: any) => assigneeTeam.id === userTeam.id)
        );
        
        if (!sharedTeam || !sharedTeam.id) {
          toast({
            title: "Error",
            description: "No shared team found with assignee. Please select a specific team.",
            variant: "destructive",
          });
          setQuickAddTodo("");
          setQuickAddDueDate("");
          setShowQuickAddForMember(null);
          return;
        }
        
        validTeamId = sharedTeam.id;
      } catch (error) {
        console.error("Error finding shared team:", error);
        toast({
          title: "Error",
          description: "Unable to find a shared team. Please try again or select a specific team.",
          variant: "destructive",
        });
        setQuickAddTodo("");
        setQuickAddDueDate("");
        setShowQuickAddForMember(null);
        return;
      }
    }
    
    createTodoMutation.mutate({
      title: quickAddTodo.trim(),
      assigneeId: memberId, // Use the specific member ID
      teamId: validTeamId,
      dueDate: quickAddDueDate ? new Date(quickAddDueDate).toISOString() : undefined,
    });
    
    setQuickAddTodo("");
    setQuickAddDueDate("");
    setShowQuickAddForMember(null);
  };

  const handleShowMoreTodos = (memberId: string) => {
    const currentShowing = todosToShow[memberId] || 2;
    setTodosToShow(prev => ({
      ...prev,
      [memberId]: currentShowing + 5
    }));
  };


  const updateTodoMutation = useMutation({
    mutationFn: async ({ todoId, updates }: { todoId: string; updates: { dueDate?: string | null } }) => {
      const res = await apiRequest("PATCH", `/api/todos/${todoId}`, updates);
      return await res.json();
    },
    onSuccess: (updatedTodo) => {
      // Update the specific todo in cache without full refresh
      queryClient.setQueryData(["/api/dashboard/team-todos"], (oldData: any) => {
        if (!oldData) return oldData;
        return oldData.map((todo: any) => 
          todo.id === updatedTodo.id ? updatedTodo : todo
        );
      });
      
      queryClient.setQueryData(["/api/dashboard/teammates"], (oldData: any) => {
        if (!oldData) return oldData;
        return oldData.map((member: any) => ({
          ...member,
          todos: member.todos?.map((todo: any) => 
            todo.id === updatedTodo.id ? updatedTodo : todo
          ) || []
        }));
      });
      
      setEditingTodoId(null);
      setEditingDueDate("");
      setIsDatePickerOpen(false);
      
      // Force refetch to ensure UI is up to date
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/teammates"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/team-todos"] });
    },
  });

  const toggleTodoMutation = useMutation({
    mutationFn: async ({ todoId, completed }: { todoId: string; completed: boolean }) => {
      const status = completed ? 'completed' : 'not_started';
      const res = await apiRequest("PATCH", `/api/todos/${todoId}`, { status });
      return await res.json();
    },
    onSuccess: (updatedTodo) => {
      // Update the specific todo in cache without full refresh
      queryClient.setQueryData(["/api/dashboard/team-todos"], (oldData: any) => {
        if (!oldData) return oldData;
        return oldData.map((todo: any) => 
          todo.id === updatedTodo.id ? updatedTodo : todo
        );
      });
      
      queryClient.setQueryData(["/api/dashboard/teammates"], (oldData: any) => {
        if (!oldData) return oldData;
        return oldData.map((member: any) => ({
          ...member,
          todos: member.todos?.map((todo: any) => 
            todo.id === updatedTodo.id ? updatedTodo : todo
          ) || []
        }));
      });
      
      // Force refetch to ensure UI is up to date
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/teammates"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/team-todos"] });
    },
  });

  const handleStartEditDate = (todoId: string, currentDueDate: string | null) => {
    setEditingTodoId(todoId);
    if (currentDueDate) {
      const date = new Date(currentDueDate);
      setSelectedDate(date);
      setSelectedTime(format(date, "HH:mm"));
    } else {
      setSelectedDate(new Date());
      setSelectedTime("09:00");
    }
    setIsDatePickerOpen(true);
  };

  const handleSaveDueDate = () => {
    if (!editingTodoId) return;
    
    const updates: { dueDate?: string | null } = {};
    if (selectedDate && selectedTime) {
      const [hours, minutes] = selectedTime.split(':');
      const finalDate = new Date(selectedDate);
      finalDate.setHours(parseInt(hours), parseInt(minutes));
      updates.dueDate = finalDate.toISOString();
    } else {
      updates.dueDate = null; // Remove due date if empty
    }
    
    updateTodoMutation.mutate({
      todoId: editingTodoId,
      updates,
    });
  };

  const handleCancelEdit = () => {
    setEditingTodoId(null);
    setEditingDueDate("");
    setSelectedDate(undefined);
    setSelectedTime("");
    setIsDatePickerOpen(false);
  };

  // Group todos by assignee
  const todosByMember = todos?.reduce((acc, todo) => {
    const assigneeId = todo.assigneeId;
    if (!assigneeId) return acc;
    
    if (!acc[assigneeId]) {
      acc[assigneeId] = [];
    }
    acc[assigneeId].push(todo);
    return acc;
  }, {} as Record<string, Todo[]>) || {};

  // Sort selected members based on the order in preferences (preserves drag-and-drop order)
  const selectedMembers = useMemo(() => {
    if (!teamMembers) return [];
    const memberMap = new Map(teamMembers.map(m => [m.id, m]));
    // Maintain order from selectedMemberIds
    return selectedMemberIds
      .map(id => memberMap.get(id))
      .filter((m): m is TeammateWithStats => m !== undefined);
  }, [teamMembers, selectedMemberIds]);

  return (
    <Collapsible open={isExpanded} onOpenChange={setIsExpanded} className="block">
      <Card className="h-fit bg-card overflow-hidden" data-testid="card-team-member-todos">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-2 sm:space-y-0 py-3 sm:py-4">
          <CollapsibleTrigger asChild>
            <button 
              className="flex items-center justify-between gap-2 hover:bg-accent/50 active:bg-accent/70 transition-colors cursor-pointer min-h-[44px] -mx-2 px-2 rounded-md w-full sm:w-auto"
              data-testid="button-toggle-team-members"
            >
              <CardTitle className="text-base sm:text-lg font-medium flex items-center gap-2">
                <User className="h-5 w-5" />
                Team Members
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
          <div className="flex items-center gap-2">
            {user && !isCurrentUserSelected && isCurrentUserInTeammates && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleAddSelfToTeam}
                className="bg-gradient-to-r from-blue-50 to-cyan-50 hover:from-blue-100 hover:to-cyan-100 border-blue-200 text-blue-700 dark:from-blue-900/20 dark:to-cyan-900/20 dark:hover:from-blue-900/30 dark:hover:to-cyan-900/30 dark:border-blue-700 dark:text-blue-300"
                data-testid="button-add-self-header"
              >
                <User className="h-3 w-3 mr-1" />
                Add Me
              </Button>
            )}
            <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm" data-testid="button-settings">
                  <Settings className="h-4 w-4" />
                </Button>
              </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Select Team Members</DialogTitle>
              </DialogHeader>
              <ScrollArea className="max-h-96">
                <div className="space-y-4" data-testid="list-team-members">
                  {teamMembers?.map((member) => (
                    <div key={member.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={member.id}
                        checked={selectedMemberIds.includes(member.id)}
                        onCheckedChange={(checked) =>
                          handleMemberToggle(member.id, checked as boolean)
                        }
                        data-testid={`checkbox-member-${member.id}`}
                      />
                      <label
                        htmlFor={member.id}
                        className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                      >
                        {member.username}
                      </label>
                      <Badge variant="secondary" className="text-xs">
                        Member
                      </Badge>
                    </div>
                  ))}
                </div>
              </ScrollArea>
              {updatePreferencesMutation.isPending && (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
              )}
            </DialogContent>
          </Dialog>
          </div>
        </CardHeader>
        <CollapsibleContent>
          <CardContent>
        {selectedMembers.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground" data-testid="text-no-members">
            <User className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>No team members selected</p>
            <p className="text-sm">Click the settings button to select team members</p>
          </div>
        ) : todosLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        ) : selectedMembers.length === 0 ? (
          <div className="text-center py-12">
            <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">No team members selected</h3>
            <p className="text-muted-foreground mb-4">
              Add team members to see their goals and todos here.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              {user && !isCurrentUserSelected && isCurrentUserInTeammates && (
                <Button
                  onClick={handleAddSelfToTeam}
                  className="bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600"
                  data-testid="button-add-self-to-team"
                >
                  <User className="h-4 w-4 mr-2" />
                  Add Myself
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() => setIsSettingsOpen(true)}
                data-testid="button-open-team-settings"
              >
                <Settings className="h-4 w-4 mr-2" />
                Select Team Members
              </Button>
            </div>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
            autoScroll={false}
          >
            <SortableContext
              items={selectedMembers.map(m => m.id)}
              strategy={rectSortingStrategy}
            >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="list-member-todos">
            {selectedMembers.map((member) => {
              const memberTodos = todosByMember[member.id] || [];
              
              // Calculate todo-specific stats
              const now = new Date();
              const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
              const tomorrow = new Date(today);
              tomorrow.setDate(tomorrow.getDate() + 1);
              
              const openTodos = memberTodos.filter(todo => todo.status !== 'completed').length;
              const overdueTodos = memberTodos.filter(todo => 
                todo.status !== 'completed' && todo.dueDate && new Date(todo.dueDate) < today
              ).length;
              const dueTodayTodos = memberTodos.filter(todo => 
                todo.status !== 'completed' && todo.dueDate && 
                new Date(todo.dueDate) >= today && new Date(todo.dueDate) < tomorrow
              ).length;
              const completedTodos = memberTodos.filter(todo => todo.status === 'completed').length;
              
              const totalTasks = openTodos + completedTodos;
              const completionRate = totalTasks > 0 ? (completedTodos / totalTasks) * 100 : 0;
              
              return (
                <SortableMemberCard 
                  key={member.id} 
                  id={member.id}
                  userId={member.id}
                  memberName={member.name}
                  avatarUrl={`/api/avatar/${member.id}`}
                  ringsNode={<MiniRings userId={member.id} />}
                >
                  {/* Goals Section - Collapsible */}
                  <Collapsible defaultOpen={false} className="mb-4">
                    <CollapsibleTrigger className="flex items-center gap-2 w-full hover:bg-muted/50 rounded-lg p-1 -m-1 transition-colors group">
                      <Target className="h-4 w-4 text-purple-500" />
                      <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Goals</h4>
                      <UserGoalsCount userId={member.id} />
                      <ChevronDown className="h-4 w-4 ml-auto text-muted-foreground group-data-[state=open]:hidden" />
                      <ChevronUp className="h-4 w-4 ml-auto text-muted-foreground group-data-[state=closed]:hidden" />
                    </CollapsibleTrigger>
                    
                    {/* Always show off-track goals even when collapsed */}
                    <UserOffTrackGoals userId={member.id} />
                    
                    <CollapsibleContent className="mt-3">
                      <UserGoals userId={member.id} />
                    </CollapsibleContent>
                  </Collapsible>

                  {/* Issues Section - Collapsible */}
                  <Collapsible defaultOpen={false} className="mb-4">
                    <CollapsibleTrigger className="flex items-center gap-2 w-full hover:bg-muted/50 rounded-lg p-1 -m-1 transition-colors group">
                      <AlertTriangle className="h-4 w-4 text-orange-500" />
                      <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Issues</h4>
                      <UserIssuesCount userId={member.id} />
                      <ChevronDown className="h-4 w-4 ml-auto text-muted-foreground group-data-[state=open]:hidden" />
                      <ChevronUp className="h-4 w-4 ml-auto text-muted-foreground group-data-[state=closed]:hidden" />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="mt-3">
                      <UserIssues userId={member.id} />
                    </CollapsibleContent>
                  </Collapsible>

                  {/* Todos Section - Collapsible */}
                  <Collapsible defaultOpen={false}>
                    <div className="flex items-center justify-between">
                      <CollapsibleTrigger className="flex items-center gap-2 hover:bg-muted/50 rounded-lg p-1 -m-1 transition-colors group flex-1">
                        <CheckCircle2 className="h-4 w-4 text-blue-500" />
                        <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Todos</h4>
                        <UserTodosCount userId={member.id} />
                        <ChevronDown className="h-4 w-4 ml-auto text-muted-foreground group-data-[state=open]:hidden" />
                        <ChevronUp className="h-4 w-4 ml-auto text-muted-foreground group-data-[state=closed]:hidden" />
                      </CollapsibleTrigger>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowQuickAddForMember(showQuickAddForMember === member.id ? null : member.id);
                        }}
                        className="h-6 px-2 text-xs hover:bg-primary/10"
                        data-testid={`button-quick-add-${member.id}`}
                      >
                        <Plus className="h-3 w-3 mr-1" />
                        Add
                      </Button>
                    </div>
                    
                    {/* Always show overdue todos even when collapsed */}
                    <UserOverdueTodos userId={member.id} onNavigate={setLocation} />
                    
                    <CollapsibleContent className="mt-3">
                    
                    {/* Quick Add Todo Interface - only show for this specific member */}
                    {showQuickAddForMember === member.id && (
                      <div className="space-y-2 mb-3 p-2 bg-gradient-to-r from-blue-500/10 to-cyan-500/10 border border-blue-500/20 rounded-lg">
                        <Input
                          placeholder="Type new task..."
                          value={quickAddTodo}
                          onChange={(e) => setQuickAddTodo(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && quickAddTodo.trim()) {
                              handleQuickAddTodo(member.id);
                            }
                            if (e.key === 'Escape') {
                              setShowQuickAddForMember(null);
                              setQuickAddTodo("");
                            }
                          }}
                          className="text-xs h-8"
                          data-testid={`input-quick-add-todo-${member.id}`}
                          autoFocus
                        />
                        <div className="flex gap-2 items-center">
                          <Input
                            type="date"
                            value={quickAddDueDate}
                            onChange={(e) => setQuickAddDueDate(e.target.value)}
                            className="text-xs h-7 flex-1 min-w-0"
                            data-testid={`input-quick-add-due-date-${member.id}`}
                          />
                          <div className="text-xs h-7 flex-1 min-w-0 px-2 py-1 bg-blue-500/20 border border-blue-500/30 rounded text-center flex items-center justify-center">
                            <Users className="h-3 w-3 mr-1 flex-shrink-0" />
                            <span className="truncate">{member.name}</span>
                          </div>
                          <Button
                            size="sm"
                            onClick={() => handleQuickAddTodo(member.id)}
                            disabled={!quickAddTodo.trim() || createTodoMutation.isPending}
                            className="h-7 px-2 text-xs bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600 flex-shrink-0"
                            data-testid={`button-quick-add-submit-${member.id}`}
                          >
                            <Send className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    )}
                    
                    {memberTodos.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic" data-testid={`text-no-todos-${member.id}`}>
                        All caught up! ✨
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {memberTodos
                          .sort((a, b) => {
                            // Sort by due date: todos with due dates first (oldest first), then todos without due dates
                            if (!a.dueDate && !b.dueDate) return 0;
                            if (!a.dueDate) return 1; // a goes after b
                            if (!b.dueDate) return -1; // a goes before b
                            return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
                          })
                          .slice(0, todosToShow[member.id] || 2)
                          .map((todo) => {
                          const isOverdue = todo.dueDate && todo.status !== 'completed' && new Date(todo.dueDate) < new Date();
                          const dueDate = todo.dueDate ? new Date(todo.dueDate) : null;
                          
                          // Check if todo is due today
                          const today = new Date();
                          today.setHours(0, 0, 0, 0);
                          const todoDueDate = dueDate ? new Date(dueDate) : null;
                          if (todoDueDate) todoDueDate.setHours(0, 0, 0, 0);
                          const isDueToday = todoDueDate && todoDueDate.getTime() === today.getTime();
                          
                          return (
                            <div 
                              key={todo.id} 
                              className={`flex items-start gap-2 p-2 rounded transition-all duration-300 ${
                                isOverdue 
                                  ? 'bg-gradient-to-r from-red-500/20 to-orange-500/20 border border-red-500/30 shadow-lg shadow-red-500/20' 
                                  : isDueToday && todo.status !== 'completed'
                                  ? 'bg-muted/30 hover:bg-muted/50 border-2 border-green-500/60 shadow-md shadow-green-500/20'
                                  : 'bg-muted/30 hover:bg-muted/50'
                              }`} 
                              data-testid={`todo-item-${todo.id}`}
                            >
                              <button
                                onClick={() => toggleTodoMutation.mutate({ todoId: todo.id, completed: todo.status !== 'completed' })}
                                className={`relative group transition-all duration-300 transform hover:scale-110 active:scale-95 rounded-full p-1 ${
                                  todo.status === 'completed' 
                                    ? 'hover:bg-green-500/20 animate-pulse' 
                                    : 'hover:bg-blue-500/20 hover:shadow-lg hover:shadow-blue-500/30'
                                } ${
                                  toggleTodoMutation.isPending ? 'animate-spin' : ''
                                }`}
                                disabled={toggleTodoMutation.isPending}
                                data-testid={`button-toggle-todo-${todo.id}`}
                              >
                                {todo.status === 'completed' ? (
                                  <CheckCircle2 className="h-5 w-5 text-green-500 drop-shadow-[0_0_6px_rgba(34,197,94,0.8)] transition-all duration-300 group-hover:text-green-400 group-hover:drop-shadow-[0_0_12px_rgba(34,197,94,1)]" />
                                ) : isOverdue ? (
                                  <AlertCircle className="h-5 w-5 text-red-400 animate-pulse drop-shadow-[0_0_6px_rgba(248,113,113,0.8)] transition-all duration-300 group-hover:text-red-300 group-hover:drop-shadow-[0_0_12px_rgba(248,113,113,1)]" />
                                ) : (
                                  <Circle className="h-5 w-5 text-muted-foreground transition-all duration-300 group-hover:text-blue-400 group-hover:drop-shadow-[0_0_8px_rgba(59,130,246,0.6)]" />
                                )}
                                
                                {/* Ripple effect on click */}
                                <div className={`absolute inset-0 rounded-full bg-gradient-to-r ${
                                  todo.status === 'completed' 
                                    ? 'from-green-400/30 to-emerald-400/30' 
                                    : 'from-blue-400/30 to-cyan-400/30'
                                } opacity-0 group-active:opacity-100 group-active:animate-ping`} />
                              </button>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-start gap-1 group/title">
                                  <p 
                                    className={`text-xs font-medium leading-tight line-clamp-2 cursor-pointer hover:underline transition-colors ${
                                      isOverdue ? 'text-black hover:text-gray-800' : 'hover:text-primary'
                                    }`}
                                    onClick={() => setLocation(`/todos/${todo.id}`)}
                                    title="Click to view todo details"
                                  >
                                    {todo.title}
                                  </p>
                                  <ExternalLink className="h-2 w-2 text-muted-foreground/50 opacity-0 group-hover/title:opacity-100 transition-opacity flex-shrink-0 mt-0.5" />
                                </div>
                                {/* Due Date Display or Add Due Date */}
                                <div className={`flex items-center gap-2 mt-0.5 ${
                                  dueDate && isOverdue 
                                    ? 'text-black' 
                                    : 'text-muted-foreground'
                                }`}>
                                  <div className="flex items-center gap-1">
                                    <Clock className={`h-2 w-2 ${
                                      dueDate && isOverdue ? 'text-black animate-pulse' : 'text-muted-foreground/60'
                                    }`} />
                                    
                                    {editingTodoId === todo.id && isDatePickerOpen ? (
                                      isMobile ? (
                                        // Mobile: Use Dialog modal instead of Popover
                                        <Dialog open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                                          <DialogTrigger asChild>
                                            <div className="flex items-center gap-1">
                                              <p className="text-[10px] font-medium text-blue-400">
                                                Editing...
                                              </p>
                                              {updateTodoMutation.isPending && (
                                                <Loader2 className="h-2 w-2 animate-spin" />
                                              )}
                                            </div>
                                          </DialogTrigger>
                                          <DialogContent className="w-[90vw] max-w-md bg-gradient-to-br from-slate-900/95 to-slate-800/95 backdrop-blur-sm border border-blue-500/30 shadow-2xl shadow-blue-500/20">
                                            <DialogHeader>
                                              <DialogTitle className="text-white">Set Due Date & Time</DialogTitle>
                                              <p className="text-xs text-muted-foreground">for "{todo.title}"</p>
                                            </DialogHeader>
                                            <div className="space-y-4">
                                              <CalendarComponent
                                                mode="single"
                                                selected={selectedDate}
                                                onSelect={setSelectedDate}
                                                className="rounded-md border-blue-500/20 bg-slate-800/30 mx-auto max-w-64"
                                                classNames={{
                                                  months: "text-white",
                                                  month: "text-white",
                                                  caption: "text-white",
                                                  caption_label: "text-white font-medium",
                                                  nav: "text-white",
                                                  nav_button: "text-white hover:bg-blue-500/20 border-blue-500/30",
                                                  nav_button_previous: "text-white hover:bg-blue-500/20",
                                                  nav_button_next: "text-white hover:bg-blue-500/20",
                                                  table: "text-white w-full",
                                                  head_row: "text-white",
                                                  head_cell: "text-blue-300 font-medium text-xs",
                                                  row: "text-white",
                                                  cell: "text-white p-0",
                                                  day: "h-8 w-8 text-xs text-white hover:bg-blue-500/20 aria-selected:bg-blue-500 aria-selected:text-white",
                                                  day_selected: "bg-blue-500 text-white hover:bg-blue-600 font-bold",
                                                  day_today: "bg-blue-500/30 text-blue-200 font-bold border border-blue-400",
                                                  day_outside: "text-slate-500",
                                                  day_disabled: "text-slate-600",
                                                  day_range_middle: "aria-selected:bg-blue-500/20 aria-selected:text-white",
                                                  day_hidden: "invisible",
                                                }}
                                              />
                                              
                                              <div className="space-y-2">
                                                <label className="text-xs font-medium text-white">Time</label>
                                                <Input
                                                  type="time"
                                                  value={selectedTime}
                                                  onChange={(e) => setSelectedTime(e.target.value)}
                                                  className="h-8 bg-slate-800/50 border-blue-500/20 text-white focus:border-blue-500"
                                                />
                                              </div>
                                              
                                              <div className="flex gap-2 justify-end">
                                                <Button
                                                  variant="outline"
                                                  size="sm"
                                                  onClick={handleCancelEdit}
                                                  className="border-blue-500/30 text-white hover:bg-blue-500/20"
                                                >
                                                  Cancel
                                                </Button>
                                                <Button
                                                  size="sm"
                                                  onClick={handleSaveDueDate}
                                                  disabled={!selectedDate || updateTodoMutation.isPending}
                                                  className="bg-blue-500 hover:bg-blue-600 text-white"
                                                >
                                                  {updateTodoMutation.isPending ? (
                                                    <><Loader2 className="h-3 w-3 animate-spin mr-1" /> Saving...</>
                                                  ) : (
                                                    "Save"
                                                  )}
                                                </Button>
                                              </div>
                                            </div>
                                          </DialogContent>
                                        </Dialog>
                                      ) : (
                                        // Desktop: Use Popover as before
                                        <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                                          <PopoverTrigger asChild>
                                            <div className="flex items-center gap-1">
                                              <p className="text-[10px] font-medium text-blue-400">
                                                Editing...
                                              </p>
                                              {updateTodoMutation.isPending && (
                                                <Loader2 className="h-2 w-2 animate-spin" />
                                              )}
                                            </div>
                                          </PopoverTrigger>
                                          <PopoverContent 
                                            className="w-72 p-3 bg-gradient-to-br from-slate-900/95 to-slate-800/95 backdrop-blur-sm border border-blue-500/30 shadow-2xl shadow-blue-500/20"
                                            align="start"
                                            side="right"
                                            sideOffset={8}
                                          >
                                            <div className="space-y-3">
                                              <div className="text-center">
                                                <h3 className="text-xs font-semibold text-white mb-1">Set Due Date</h3>
                                                <p className="text-[10px] text-muted-foreground truncate max-w-[200px]">for "{todo.title}"</p>
                                              </div>
                                              
                                              <CalendarComponent
                                                mode="single"
                                                selected={selectedDate}
                                                onSelect={setSelectedDate}
                                                className="rounded-md border-blue-500/20 bg-slate-800/30 p-2 max-w-64 mx-auto"
                                                classNames={{
                                                  months: "text-white flex-col",
                                                  month: "text-white space-y-2",
                                                  caption: "text-white text-xs",
                                                  caption_label: "text-white font-medium text-xs",
                                                  nav: "text-white space-x-1",
                                                  nav_button: "text-white hover:bg-blue-500/20 border-blue-500/30 h-6 w-6",
                                                  nav_button_previous: "text-white hover:bg-blue-500/20",
                                                  nav_button_next: "text-white hover:bg-blue-500/20",
                                                  table: "text-white w-full border-collapse",
                                                  head_row: "text-white flex",
                                                  head_cell: "text-blue-300 font-medium text-xs w-7 text-center",
                                                  row: "text-white flex w-full",
                                                  cell: "text-white text-center w-7 h-7 p-0",
                                                  day: "text-white hover:bg-blue-500/20 aria-selected:bg-blue-500 aria-selected:text-white w-7 h-7 text-xs",
                                                  day_selected: "bg-blue-500 text-white hover:bg-blue-600 font-bold",
                                                  day_today: "bg-blue-500/30 text-blue-200 font-bold border border-blue-400",
                                                  day_outside: "text-slate-500",
                                                  day_disabled: "text-slate-600",
                                                  day_range_middle: "aria-selected:bg-blue-500/20 aria-selected:text-white",
                                                  day_hidden: "invisible",
                                                }}
                                              />
                                              
                                              <div className="space-y-1">
                                                <label className="text-[10px] font-medium text-white">Time</label>
                                                <Input
                                                  type="time"
                                                  value={selectedTime}
                                                  onChange={(e) => setSelectedTime(e.target.value)}
                                                  className="h-6 text-xs bg-slate-800/50 border-blue-500/20 text-white focus:border-blue-500"
                                                />
                                              </div>
                                              
                                              <div className="flex gap-1 justify-end">
                                                <Button
                                                  variant="outline"
                                                  size="sm"
                                                  onClick={handleCancelEdit}
                                                className="h-6 px-2 text-[10px] border-slate-600 hover:bg-slate-700"
                                              >
                                                Cancel
                                              </Button>
                                              <Button
                                                size="sm"
                                                onClick={handleSaveDueDate}
                                                disabled={!selectedDate || updateTodoMutation.isPending}
                                                className="h-6 px-2 text-[10px] bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600"
                                              >
                                                {updateTodoMutation.isPending ? (
                                                  <Loader2 className="h-2 w-2 animate-spin" />
                                                ) : (
                                                  "Save"
                                                )}
                                              </Button>
                                            </div>
                                          </div>
                                        </PopoverContent>
                                      </Popover>
                                      )
                                    ) : (
                                      <div 
                                        onClick={() => handleStartEditDate(todo.id, todo.dueDate ? new Date(todo.dueDate).toISOString() : null)}
                                        className="cursor-pointer hover:bg-white/10 rounded px-1 py-0.5 transition-colors"
                                        data-testid={`button-edit-due-date-${todo.id}`}
                                      >
                                        {dueDate ? (
                                          <p className={`text-[10px] font-medium ${
                                            isOverdue ? 'text-black' : 'text-muted-foreground'
                                          }`}>
                                            {format(dueDate, "MMM d, h:mm a")}
                                            {isOverdue && (
                                              <span className="ml-1 text-black font-bold animate-pulse">⚠</span>
                                            )}
                                          </p>
                                        ) : (
                                          <p className="text-[10px] font-medium text-muted-foreground/70 hover:text-blue-400 transition-colors">
                                            Add due date
                                          </p>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                        {memberTodos.length > (todosToShow[member.id] || 2) && (
                          <button 
                            onClick={() => handleShowMoreTodos(member.id)}
                            className="text-xs text-muted-foreground hover:text-primary text-center py-1 w-full transition-colors cursor-pointer" 
                            data-testid={`button-more-todos-${member.id}`}
                          >
                            +{memberTodos.length - (todosToShow[member.id] || 2)} more tasks
                          </button>
                        )}
                      </div>
                    )}
                    </CollapsibleContent>
                  </Collapsible>

                  {/* Scorecard Section - Collapsible */}
                  <Collapsible defaultOpen={false}>
                    <CollapsibleTrigger className="flex items-center gap-2 w-full hover:bg-muted/50 rounded-lg p-1 -m-1 transition-colors group">
                      <BarChart3 className="h-4 w-4 text-cyan-500" />
                      <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Scorecard</h4>
                      <UserScorecardCount userId={member.id} />
                      <ChevronDown className="h-4 w-4 ml-auto text-muted-foreground group-data-[state=open]:hidden" />
                      <ChevronUp className="h-4 w-4 ml-auto text-muted-foreground group-data-[state=closed]:hidden" />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="mt-3">
                      <UserScorecard userId={member.id} />
                    </CollapsibleContent>
                  </Collapsible>
                </SortableMemberCard>
              );
            })}
          </div>
            </SortableContext>
          </DndContext>
        )}
          </CardContent>
        </CollapsibleContent>
      
        {/* Quick Todo Creation Dialog */}
        <Dialog open={quickTodoForm.isOpen} onOpenChange={(open) => !open && setQuickTodoForm({ memberId: null, isOpen: false })}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Quick Todo for {teamMembers?.find(m => m.id === quickTodoForm.memberId)?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium" htmlFor="quick-todo-title">
                Task Title
              </label>
              <Input
                id="quick-todo-title"
                placeholder="What needs to be done?"
                value={todoTitle}
                onChange={(e) => setTodoTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && todoTitle.trim()) {
                    handleSubmitQuickTodo();
                  }
                }}
                data-testid="input-quick-todo-title"
              />
            </div>
            <div>
              <label className="text-sm font-medium" htmlFor="quick-todo-description">
                Description (optional)
              </label>
              <Textarea
                id="quick-todo-description"
                placeholder="Add more details..."
                value={todoDescription}
                onChange={(e) => setTodoDescription(e.target.value)}
                rows={2}
                data-testid="textarea-quick-todo-description"
              />
            </div>
            <div>
              <label className="text-sm font-medium" htmlFor="quick-todo-due-date">
                Due Date (optional)
              </label>
              <Input
                id="quick-todo-due-date"
                type="date"
                value={todoDueDate}
                onChange={(e) => setTodoDueDate(e.target.value)}
                data-testid="input-quick-todo-due-date"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setQuickTodoForm({ memberId: null, isOpen: false })}
                data-testid="button-cancel-quick-todo"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleSubmitQuickTodo}
                disabled={!todoTitle.trim() || createTodoMutation.isPending}
                className="bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600"
                data-testid="button-submit-quick-todo"
              >
                {createTodoMutation.isPending ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <>
                    <Send className="h-3 w-3 mr-1" />
                    Create
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
        </Dialog>
      </Card>
    </Collapsible>
  );
}
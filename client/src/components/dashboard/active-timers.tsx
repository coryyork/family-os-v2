import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { useUIInteraction } from "@/contexts/ui-interaction-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Clock, Square, PlayCircle, Pause, Play, ChevronDown, ChevronUp } from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";
import { Link } from "wouter";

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

interface TodayEntry {
  id: string;
  todoId: string;
  duration: number;
  isRunning: boolean;
  todo: { id: string; title: string } | null;
}

export default function ActiveTimers() {
  const [currentTime, setCurrentTime] = useState(new Date());
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { isEditingForm } = useUIInteraction();
  const [isExpanded, setIsExpanded] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('activeTimers_expanded');
      return saved !== null ? saved === 'true' : true;
    }
    return true;
  });

  useEffect(() => {
    localStorage.setItem('activeTimers_expanded', String(isExpanded));
  }, [isExpanded]);

  // Update current time every second for live timer display
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Get user's active timers with smart polling
  const { data: activeTimers = [], isLoading } = useQuery<ActiveTimer[]>({
    queryKey: [`/api/users/${user?.id}/active-timers`],
    enabled: !!user?.id,
    refetchInterval: () => {
      if (isEditingForm) return false;
      return 15000;
    },
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    staleTime: 10000,
  });

  // Today's date string for filtering
  const todayStr = format(new Date(), 'yyyy-MM-dd');

  // Get today's completed time entries when no active timers
  const { data: todayEntries = [] } = useQuery<TodayEntry[]>({
    queryKey: ['/api/time-entries', todayStr],
    queryFn: () =>
      fetch(`/api/time-entries?startDate=${todayStr}&endDate=${todayStr}`, { credentials: 'include' })
        .then(r => r.json()),
    enabled: !!user?.id && activeTimers.length === 0,
    staleTime: 30000,
  });

  // Stop timer mutation
  const stopTimerMutation = useMutation({
    mutationFn: async ({ todoId }: { todoId: string }) => {
      return await apiRequest("POST", `/api/todos/${todoId}/timer/stop`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/active-timers`] });
      queryClient.invalidateQueries({ queryKey: ['/api/time-entries', todayStr] });
      queryClient.invalidateQueries({ queryKey: ['/api/todos'] });
      toast({
        title: "Timer stopped",
        description: "Your timer has been stopped and time logged.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error stopping timer",
        description: error.message || "Failed to stop timer. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Pause timer mutation
  const pauseTimerMutation = useMutation({
    mutationFn: async ({ todoId }: { todoId: string }) => {
      return await apiRequest("POST", `/api/todos/${todoId}/timer/pause`);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/active-timers`] });
      await queryClient.refetchQueries({ queryKey: [`/api/users/${user?.id}/active-timers`] });
      toast({
        title: "Timer paused",
        description: "Your timer has been paused.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error pausing timer",
        description: error.message || "Failed to pause timer. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Resume timer mutation
  const resumeTimerMutation = useMutation({
    mutationFn: async ({ todoId }: { todoId: string }) => {
      return await apiRequest("POST", `/api/todos/${todoId}/timer/resume`);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/active-timers`] });
      await queryClient.refetchQueries({ queryKey: [`/api/users/${user?.id}/active-timers`] });
      toast({
        title: "Timer resumed",
        description: "Your timer has been resumed.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error resuming timer",
        description: error.message || "Failed to resume timer. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleStopTimer = (todoId: string) => {
    stopTimerMutation.mutate({ todoId });
  };

  const handlePauseTimer = (todoId: string) => {
    pauseTimerMutation.mutate({ todoId });
  };

  const handleResumeTimer = (todoId: string) => {
    resumeTimerMutation.mutate({ todoId });
  };

  const calculateDuration = (timer: ActiveTimer) => {
    const start = new Date(timer.startTime);
    let diff = Math.floor((currentTime.getTime() - start.getTime()) / 1000);
    
    if (timer.pausedDuration) {
      diff -= timer.pausedDuration;
    }
    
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

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hours > 0) return `${hours}h ${minutes}m`;
    if (minutes > 0) return `${minutes}m`;
    return `${secs}s`;
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <PlayCircle className="h-5 w-5 text-green-500" />
            Active Timers
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="animate-pulse">
            <div className="h-4 bg-muted rounded w-3/4 mb-2"></div>
            <div className="h-4 bg-muted rounded w-1/2"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Build today's task summary from completed entries
  const completedEntries = todayEntries.filter(e => !e.isRunning && (e.duration || 0) > 0);
  const taskMap = new Map<string, { title: string; todoId: string; totalSeconds: number }>();
  for (const entry of completedEntries) {
    const key = entry.todoId || 'unknown';
    const existing = taskMap.get(key);
    if (existing) {
      existing.totalSeconds += entry.duration || 0;
    } else {
      taskMap.set(key, {
        todoId: entry.todoId,
        title: entry.todo?.title || 'Unknown task',
        totalSeconds: entry.duration || 0,
      });
    }
  }
  const taskSummary = Array.from(taskMap.values()).sort((a, b) => b.totalSeconds - a.totalSeconds);
  const totalSecondsToday = taskSummary.reduce((sum, t) => sum + t.totalSeconds, 0);

  // No active timers — show Today's Work if there are completed entries, otherwise nothing
  if (activeTimers.length === 0) {
    if (taskSummary.length === 0) return null;

    return (
      <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
        <Card className={isExpanded ? "" : "h-fit"}>
          <CardHeader className="py-3 sm:py-4">
            <CollapsibleTrigger asChild>
              <button
                className="flex items-center justify-between gap-2 hover:bg-accent/50 active:bg-accent/70 transition-colors cursor-pointer w-full min-h-[44px] -mx-2 px-2 rounded-md"
              >
                <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                  <Clock className="h-5 w-5 text-blue-500" />
                  Today's Work
                  <Badge variant="secondary" className="text-xs">
                    {formatTime(totalSecondsToday)} total
                  </Badge>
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
          </CardHeader>
          <CollapsibleContent>
            <CardContent>
              <div className="space-y-2">
                {taskSummary.map((task) => (
                  <div
                    key={task.todoId}
                    className="flex items-center justify-between p-3 border rounded-lg bg-gradient-to-r from-blue-50/50 to-indigo-50/50 dark:from-blue-900/10 dark:to-indigo-900/10"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <div className="w-2 h-2 rounded-full bg-blue-400 flex-shrink-0"></div>
                      <Link href={`/todos/${task.todoId}`} className="min-w-0 flex-1">
                        <span className="text-sm font-medium hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer transition-colors hover:underline underline-offset-4 break-words">
                          {task.title}
                        </span>
                      </Link>
                    </div>
                    <span className="text-sm font-mono font-semibold text-blue-600 dark:text-blue-400 flex-shrink-0 ml-3">
                      {formatTime(task.totalSeconds)}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </CollapsibleContent>
        </Card>
      </Collapsible>
    );
  }

  return (
    <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
      <Card className={isExpanded ? "" : "h-fit"}>
        <CardHeader className="py-3 sm:py-4">
          <CollapsibleTrigger asChild>
            <button 
              className="flex items-center justify-between gap-2 hover:bg-accent/50 active:bg-accent/70 transition-colors cursor-pointer w-full min-h-[44px] -mx-2 px-2 rounded-md"
              data-testid="toggle-active-timers"
            >
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                <PlayCircle className="h-5 w-5 text-green-500" />
                Active Timers
                <Badge variant="secondary" className="text-xs">
                  {activeTimers?.length || 0}
                </Badge>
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
        </CardHeader>
        <CollapsibleContent>
          <CardContent>
        <div className="space-y-4">
          {activeTimers?.map((timer) => (
            <div 
              key={timer.id} 
              className="flex items-center justify-between p-4 border rounded-lg bg-gradient-to-r from-green-50/50 to-blue-50/50 dark:from-green-900/10 dark:to-blue-900/10"
            >
              <div className="flex-1 min-w-0 pr-3">
                <div className="flex items-center gap-2 mb-1">
                  <div className={`w-2 h-2 rounded-full flex-shrink-0 ${timer.isPaused ? 'bg-yellow-500' : 'bg-green-500 animate-pulse'}`}></div>
                  <Link href={`/todos/${timer.todoId}`} className="min-w-0 flex-1">
                    <h4 className="font-medium text-sm hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer transition-colors underline-offset-4 hover:underline break-words">
                      {timer.todoTitle}
                    </h4>
                  </Link>
                  {timer.isPaused && (
                    <Badge variant="secondary" className="text-xs">Paused</Badge>
                  )}
                </div>
                
                {timer.description && (
                  <p className="text-xs text-muted-foreground mb-2 line-clamp-2">{timer.description}</p>
                )}
                
                <div className="flex items-center gap-2 sm:gap-4 text-xs text-muted-foreground">
                  <span className="whitespace-nowrap">Started {format(new Date(timer.startTime), 'h:mm a')}</span>
                  <span className="hidden sm:inline">•</span>
                  <span className="hidden sm:inline">{formatDistanceToNow(new Date(timer.startTime), { addSuffix: true })}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
                <div className="text-right">
                  <div className={`text-sm sm:text-lg font-mono font-bold ${timer.isPaused ? 'text-yellow-600 dark:text-yellow-400' : 'text-green-600 dark:text-green-400'}`}>
                    {calculateDuration(timer)}
                  </div>
                  <div className="text-xs text-muted-foreground hidden sm:block">Duration</div>
                </div>
                
                {timer.isPaused ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleResumeTimer(timer.todoId)}
                    disabled={resumeTimerMutation.isPending}
                    className="border-green-200 hover:border-green-300 hover:bg-green-50 dark:border-green-800 dark:hover:border-green-700 dark:hover:bg-green-900/20"
                    data-testid={`button-resume-timer-${timer.id}`}
                  >
                    <Play className="h-4 w-4 sm:mr-1 text-green-500" />
                    <span className="hidden sm:inline">Resume</span>
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePauseTimer(timer.todoId)}
                    disabled={pauseTimerMutation.isPending}
                    className="border-yellow-200 hover:border-yellow-300 hover:bg-yellow-50 dark:border-yellow-800 dark:hover:border-yellow-700 dark:hover:bg-yellow-900/20"
                    data-testid={`button-pause-timer-${timer.id}`}
                  >
                    <Pause className="h-4 w-4 sm:mr-1 text-yellow-600" />
                    <span className="hidden sm:inline">Pause</span>
                  </Button>
                )}
                
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleStopTimer(timer.todoId)}
                  disabled={stopTimerMutation.isPending}
                  className="border-red-200 hover:border-red-300 hover:bg-red-50 dark:border-red-800 dark:hover:border-red-700 dark:hover:bg-red-900/20"
                  data-testid={`button-stop-timer-${timer.id}`}
                >
                  <Square className="h-4 w-4 sm:mr-1 text-red-500" />
                  <span className="hidden sm:inline">Stop</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}

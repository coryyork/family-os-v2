import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { useUIInteraction } from "@/contexts/ui-interaction-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Clock, Square, PlayCircle } from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";
import { Link } from "wouter";

interface ActiveTimer {
  id: string;
  todoId: string;
  todoTitle: string;
  startTime: string;
  description?: string;
  isRunning: boolean;
}

export default function ActiveTimers() {
  const [currentTime, setCurrentTime] = useState(new Date());
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { isEditingForm } = useUIInteraction();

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
      // Don't poll if user is editing forms or if not focused on the page
      const shouldSkipPolling = isEditingForm || !document.hasFocus();
      console.log('⏱️ Active timers polling check:', { 
        isEditingForm, 
        documentHasFocus: document.hasFocus(), 
        shouldSkipPolling,
        willPoll: !shouldSkipPolling 
      });
      if (shouldSkipPolling) {
        return false;
      }
      return 15000; // Poll every 15 seconds when idle
    },
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    staleTime: 10000, // Data is fresh for 10 seconds
  });

  // Stop timer mutation
  const stopTimerMutation = useMutation({
    mutationFn: async ({ todoId }: { todoId: string }) => {
      return await apiRequest("POST", `/api/todos/${todoId}/timer/stop`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/active-timers`] });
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

  const handleStopTimer = (todoId: string) => {
    stopTimerMutation.mutate({ todoId });
  };

  const calculateDuration = (startTime: string) => {
    const start = new Date(startTime);
    const diff = Math.floor((currentTime.getTime() - start.getTime()) / 1000);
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
    return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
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

  if (activeTimers.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PlayCircle className="h-5 w-5 text-green-500" />
          Active Timers
          <Badge variant="secondary" className="ml-auto">
            {activeTimers.length} running
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {activeTimers.map((timer) => (
            <div 
              key={timer.id} 
              className="flex items-center justify-between p-4 border rounded-lg bg-gradient-to-r from-green-50/50 to-blue-50/50 dark:from-green-900/10 dark:to-blue-900/10"
            >
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                  <Link href={`/todos/${timer.todoId}`}>
                    <h4 className="font-medium text-sm hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer transition-colors underline-offset-4 hover:underline">
                      {timer.todoTitle}
                    </h4>
                  </Link>
                </div>
                
                {timer.description && (
                  <p className="text-xs text-muted-foreground mb-2">{timer.description}</p>
                )}
                
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <span>Started {format(new Date(timer.startTime), 'h:mm a')}</span>
                  <span>•</span>
                  <span>{formatDistanceToNow(new Date(timer.startTime), { addSuffix: true })}</span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="text-lg font-mono font-bold text-green-600 dark:text-green-400">
                    {calculateDuration(timer.startTime)}
                  </div>
                  <div className="text-xs text-muted-foreground">Duration</div>
                </div>
                
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleStopTimer(timer.todoId)}
                  disabled={stopTimerMutation.isPending}
                  className="border-red-200 hover:border-red-300 hover:bg-red-50 dark:border-red-800 dark:hover:border-red-700 dark:hover:bg-red-900/20"
                  data-testid={`button-stop-timer-${timer.id}`}
                >
                  <Square className="h-4 w-4 mr-1 text-red-500" />
                  Stop
                </Button>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
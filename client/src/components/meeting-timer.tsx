import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { 
  Play, 
  Pause, 
  Square, 
  Clock,
  Timer
} from "lucide-react";
import { formatDuration, intervalToDuration } from "date-fns";
import type { Meeting } from "@shared/schema";

interface MeetingTimerProps {
  meeting: Meeting;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onComplete: () => void;
  isLoading?: boolean;
}

interface TimerState {
  isRunning: boolean;
  startTime: Date | null;
  pausedTime: number; // accumulated paused time in milliseconds
  elapsedTime: number; // current elapsed time in milliseconds
}

export function MeetingTimer({ 
  meeting, 
  onStart, 
  onPause, 
  onResume, 
  onComplete, 
  isLoading = false 
}: MeetingTimerProps) {
  const [timer, setTimer] = useState<TimerState>({
    isRunning: false,
    startTime: null,
    pausedTime: 0,
    elapsedTime: 0
  });

  // Timer effect
  useEffect(() => {
    let interval: NodeJS.Timeout;
    
    if (timer.isRunning && timer.startTime) {
      interval = setInterval(() => {
        const now = Date.now();
        const elapsed = now - timer.startTime!.getTime() - timer.pausedTime;
        setTimer(prev => ({ ...prev, elapsedTime: Math.max(0, elapsed) }));
      }, 1000);
    }
    
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [timer.isRunning, timer.startTime, timer.pausedTime]);

  // CRITICAL FIX: Initialize timer based on meeting status with proper pause tracking
  useEffect(() => {
    if (!meeting) {
      // DEFENSIVE: Reset timer state when meeting is undefined
      setTimer({
        isRunning: false,
        startTime: null,
        pausedTime: 0,
        elapsedTime: 0
      });
      return;
    }

    const totalPausedMs = Math.max(0, meeting.totalPausedMs || 0); // DEFENSIVE: Ensure non-negative
    
    if (meeting.status === "in_progress" && meeting.startedAt) {
        const startTime = new Date(meeting.startedAt);
        // FIXED: Calculate elapsed time properly by subtracting accumulated paused time
        const rawElapsed = Date.now() - startTime.getTime();
        const elapsed = Math.max(0, rawElapsed - totalPausedMs);
        
      setTimer({
        isRunning: true,
        startTime,
        pausedTime: totalPausedMs, // CRITICAL: Use server's totalPausedMs
        elapsedTime: elapsed
      });
    } else if (meeting.status === "paused" && meeting.startedAt) {
        const startTime = new Date(meeting.startedAt);
        // CRITICAL: For paused meetings, calculate time up to when it was paused
        let elapsed = 0;
        if (meeting.pausedAt && meeting.startedAt) {
          try {
            // DEFENSIVE: Validate timestamps before calculation
            const pausedAtTime = new Date(meeting.pausedAt).getTime();
            const startedAtTime = new Date(meeting.startedAt).getTime();
            if (!isNaN(pausedAtTime) && !isNaN(startedAtTime) && pausedAtTime >= startedAtTime) {
              elapsed = Math.max(0, pausedAtTime - startedAtTime - totalPausedMs);
            }
          } catch (error) {
            console.error("Error calculating paused meeting elapsed time:", error);
            elapsed = 0;
          }
        }
      
      setTimer({
        isRunning: false,
        startTime,
        pausedTime: totalPausedMs, // CRITICAL: Use server's totalPausedMs
        elapsedTime: elapsed
      });
    } else if (meeting.status === "completed" && meeting.actualDuration) {
      setTimer({
        isRunning: false,
        startTime: meeting.startedAt ? new Date(meeting.startedAt) : null,
        pausedTime: totalPausedMs,
        elapsedTime: meeting.actualDuration * 60 * 1000 // Convert minutes to milliseconds
      });
    }
  }, [meeting]);

  // Format timer display
  const formatTimer = useCallback((milliseconds: number): string => {
    const duration = intervalToDuration({ start: 0, end: milliseconds });
    const hours = duration.hours || 0;
    const minutes = duration.minutes || 0;
    const seconds = duration.seconds || 0;
    
    if (hours > 0) {
      return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }, []);

  // Calculate progress percentage
  const progressPercentage = useCallback(() => {
    if (!meeting.plannedDuration) return 0;
    const plannedMs = meeting.plannedDuration * 60 * 1000;
    return Math.min((timer.elapsedTime / plannedMs) * 100, 100);
  }, [timer.elapsedTime, meeting.plannedDuration]);

  // Get timer color based on status and time
  const getTimerColor = () => {
    if (meeting.status === "completed") return "text-blue-600 dark:text-blue-400";
    if (meeting.status === "cancelled") return "text-red-600 dark:text-red-400";
    if (meeting.status === "paused") return "text-yellow-600 dark:text-yellow-400";
    
    // Check if over planned duration
    if (meeting.plannedDuration && timer.elapsedTime > meeting.plannedDuration * 60 * 1000) {
      return "text-red-600 dark:text-red-400";
    }
    
    return timer.isRunning ? "text-green-600 dark:text-green-400" : "text-muted-foreground";
  };

  // Get status badge
  const getStatusBadge = () => {
    const statusMap: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
      scheduled: { label: "Scheduled", variant: "outline" },
      in_progress: { label: "In Progress", variant: "default" },
      paused: { label: "Paused", variant: "secondary" },
      completed: { label: "Completed", variant: "default" },
      cancelled: { label: "Cancelled", variant: "destructive" }
    };
    
    const status = statusMap[meeting.status || "scheduled"];
    return (
      <Badge variant={status.variant} className="ml-3">
        {status.label}
      </Badge>
    );
  };

  const handleStart = () => {
    setTimer({
      isRunning: true,
      startTime: new Date(),
      pausedTime: 0,
      elapsedTime: 0
    });
    onStart();
  };

  const handlePause = () => {
    setTimer(prev => ({
      ...prev,
      isRunning: false
    }));
    onPause();
  };

  const handleResume = () => {
    setTimer(prev => ({
      ...prev,
      isRunning: true
    }));
    onResume();
  };

  const handleComplete = () => {
    setTimer(prev => ({
      ...prev,
      isRunning: false
    }));
    onComplete();
  };

  return (
    <Card className="border-2 border-primary/20 bg-gradient-to-r from-primary/5 to-primary/10">
      <CardContent className="p-3 sm:p-6">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          {/* Timer Display */}
          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-8">
            <div className="text-center">
              <div className={`text-4xl sm:text-5xl font-mono font-bold ${getTimerColor()}`} data-testid="text-meeting-timer">
                {formatTimer(timer.elapsedTime)}
              </div>
              <div className="text-xs sm:text-sm text-muted-foreground mt-1 flex items-center justify-center gap-2">
                <Clock className="h-3 w-3 sm:h-4 sm:w-4" />
                Meeting Time
                {getStatusBadge()}
              </div>
            </div>
            
            {/* Progress Indicator */}
            {meeting.plannedDuration && (
              <div className="space-y-2 w-full sm:min-w-[200px] sm:max-w-[300px]">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="text-muted-foreground">Progress</span>
                  <span className="text-muted-foreground">
                    {Math.round(progressPercentage())}%
                  </span>
                </div>
                <Progress 
                  value={progressPercentage()} 
                  className="h-2 sm:h-3"
                  data-testid="progress-meeting-duration"
                />
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>0 min</span>
                  <span>{meeting.plannedDuration} min planned</span>
                </div>
              </div>
            )}
          </div>
          
          {/* Control Buttons */}
          <div className="flex items-center gap-2 sm:gap-3 justify-center sm:justify-end">
            {meeting.status === "scheduled" && (
              <Button
                onClick={handleStart}
                disabled={isLoading}
                size="lg"
                className="bg-green-600 hover:bg-green-700 text-white flex-1 sm:flex-none touch-manipulation min-h-[44px]"
                data-testid="button-start-meeting"
              >
                <Play className="h-4 w-4 sm:h-5 sm:w-5 mr-2" />
                <span className="text-sm sm:text-base">Start Meeting</span>
              </Button>
            )}
            
            {meeting.status === "in_progress" && timer.isRunning && (
              <Button
                onClick={handlePause}
                disabled={isLoading}
                variant="secondary"
                size="lg"
                className="flex-1 sm:flex-none touch-manipulation min-h-[44px]"
                data-testid="button-pause-meeting"
              >
                <Pause className="h-4 w-4 sm:h-5 sm:w-5 mr-2" />
                <span className="text-sm sm:text-base">Pause</span>
              </Button>
            )}
            
            {meeting.status === "paused" && (
              <Button
                onClick={handleResume}
                disabled={isLoading}
                size="lg"
                className="bg-green-600 hover:bg-green-700 text-white flex-1 sm:flex-none touch-manipulation min-h-[44px]"
                data-testid="button-resume-meeting"
              >
                <Play className="h-4 w-4 sm:h-5 sm:w-5 mr-2" />
                <span className="text-sm sm:text-base">Resume</span>
              </Button>
            )}
            
            {(meeting.status === "in_progress" || meeting.status === "paused") && (
              <Button
                onClick={handleComplete}
                disabled={isLoading}
                variant="destructive"
                size="lg"
                className="flex-1 sm:flex-none touch-manipulation min-h-[44px]"
                data-testid="button-complete-meeting"
              >
                <Square className="h-4 w-4 sm:h-5 sm:w-5 mr-2" />
                <span className="text-sm sm:text-base">End Meeting</span>
              </Button>
            )}
          </div>
        </div>

        {/* Meeting Info */}
        <div className="mt-3 sm:mt-4 pt-3 sm:pt-4 border-t border-border/50">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 text-xs sm:text-sm text-muted-foreground">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-6 w-full sm:w-auto">
              <div>
                <span className="font-medium">Planned:</span> {meeting.plannedDuration || 30} min
              </div>
              {meeting.startedAt && (
                <div>
                  <span className="font-medium">Started:</span> {new Date(meeting.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              )}
              {meeting.endedAt && (
                <div>
                  <span className="font-medium">Ended:</span> {new Date(meeting.endedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              )}
            </div>
            
            {timer.elapsedTime > 0 && (
              <div className="text-left sm:text-right w-full sm:w-auto">
                <div className="font-medium">
                  Actual: {Math.round(timer.elapsedTime / (60 * 1000))} min
                </div>
                {meeting.plannedDuration && timer.elapsedTime > meeting.plannedDuration * 60 * 1000 && (
                  <div className="text-red-600 dark:text-red-400 text-xs">
                    {Math.round((timer.elapsedTime - meeting.plannedDuration * 60 * 1000) / (60 * 1000))} min over
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
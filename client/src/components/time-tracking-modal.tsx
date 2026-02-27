import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Calendar, Clock, Play, Square, User, Pause } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

interface TimeTrackingModalProps {
  todoId: string;
  todoTitle: string;
  children: React.ReactNode;
}

interface User {
  id: string;
  name: string;
}

interface TimeEntry {
  id: string;
  duration: number;
  description: string;
  startTime: string;
  endTime: string;
  isRunning: boolean;
  user: User;
}

interface ActiveTimer {
  id: string;
  todoId: string;
  startTime: string;
  isRunning: boolean;
  isPaused?: boolean;
  pausedAt?: string;
  pausedDuration?: number;
  description?: string;
}

export function TimeTrackingModal({ todoId, todoTitle, children }: TimeTrackingModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [manualTimeInput, setManualTimeInput] = useState("");
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("17:00");
  const [description, setDescription] = useState("");
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [currentTime, setCurrentTime] = useState(new Date());
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Update current time for timer display
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Get all users for assignment
  const { data: allUsers = [] } = useQuery<User[]>({
    queryKey: ['/api/users'],
  });

  // Get time entries for this todo
  const { data: timeEntries = [] } = useQuery<TimeEntry[]>({
    queryKey: [`/api/todos/${todoId}/time-entries`],
  });

  // Get total time for this todo
  const { data: totalTimeData } = useQuery<{ totalTime: number }>({
    queryKey: [`/api/todos/${todoId}/total-time`],
  });

  // Get active timer
  const { data: activeTimer } = useQuery<ActiveTimer | null>({
    queryKey: ['/api/timer/active'],
  });

  // Start timer mutation
  const startTimerMutation = useMutation({
    mutationFn: async ({ description }: { description?: string }) => {
      return apiRequest('POST', `/api/todos/${todoId}/timer/start`, { description });
    },
    onSuccess: () => {
      toast({ title: "Timer started successfully" });
      queryClient.invalidateQueries({ queryKey: ['/api/timer/active'] });
      queryClient.invalidateQueries({ queryKey: [`/api/todos/${todoId}/time-entries`] });
      queryClient.invalidateQueries({ queryKey: [`/api/todos/${todoId}/total-time`] });
      queryClient.invalidateQueries({ queryKey: [`/api/todos/${todoId}/active-timers`] });
    },
  });

  // Stop timer mutation
  const stopTimerMutation = useMutation({
    mutationFn: async () => {
      return apiRequest('POST', `/api/todos/${todoId}/timer/stop`);
    },
    onSuccess: async () => {
      toast({ title: "Timer stopped and time logged" });
      queryClient.setQueryData(['/api/timer/active'], null);
      queryClient.invalidateQueries({ queryKey: [`/api/todos/${todoId}/time-entries`] });
      queryClient.invalidateQueries({ queryKey: [`/api/todos/${todoId}/total-time`] });
      queryClient.invalidateQueries({ queryKey: [`/api/todos/${todoId}/active-timers`] });
    },
  });

  // Pause timer mutation
  const pauseTimerMutation = useMutation({
    mutationFn: async () => {
      return apiRequest('POST', `/api/todos/${todoId}/timer/pause`);
    },
    onSuccess: async () => {
      toast({ title: "Timer paused" });
      await queryClient.invalidateQueries({ queryKey: ['/api/timer/active'] });
      await queryClient.refetchQueries({ queryKey: ['/api/timer/active'] });
    },
  });

  // Resume timer mutation
  const resumeTimerMutation = useMutation({
    mutationFn: async () => {
      return apiRequest('POST', `/api/todos/${todoId}/timer/resume`);
    },
    onSuccess: async () => {
      toast({ title: "Timer resumed" });
      await queryClient.invalidateQueries({ queryKey: ['/api/timer/active'] });
      await queryClient.refetchQueries({ queryKey: ['/api/timer/active'] });
    },
  });

  // Manual time entry mutation
  const addTimeEntryMutation = useMutation({
    mutationFn: async (data: any) => {
      return apiRequest('POST', '/api/time-entries', data);
    },
    onSuccess: () => {
      toast({ title: "Time entry added successfully" });
      queryClient.invalidateQueries({ queryKey: [`/api/todos/${todoId}/time-entries`] });
      queryClient.invalidateQueries({ queryKey: [`/api/todos/${todoId}/total-time`] });
      setManualTimeInput("");
      setDescription("");
      setIsOpen(false);
    },
  });

  const handleStartTimer = () => {
    startTimerMutation.mutate({ description });
  };

  const handleStopTimer = () => {
    stopTimerMutation.mutate();
  };

  const handlePauseTimer = () => {
    pauseTimerMutation.mutate();
  };

  const handleResumeTimer = () => {
    resumeTimerMutation.mutate();
  };

  const handleAddManualTime = () => {
    if (!manualTimeInput.trim()) {
      toast({ title: "Please enter time duration", variant: "destructive" });
      return;
    }

    // Parse manual time input (e.g., "2h 30m", "1.5h", "90m")
    const duration = parseTimeInput(manualTimeInput);
    if (duration === null) {
      toast({ title: "Invalid time format. Use formats like '2h 30m', '1.5h', or '90m'", variant: "destructive" });
      return;
    }

    const startDateTime = new Date(selectedDate);
    const [startHour, startMin] = startTime.split(':').map(Number);
    startDateTime.setHours(startHour, startMin, 0, 0);

    const endDateTime = new Date(startDateTime.getTime() + duration * 1000);

    addTimeEntryMutation.mutate({
      todoId,
      startTime: startDateTime.toISOString(),
      endTime: endDateTime.toISOString(),
      duration,
      description,
    });
  };

  const parseTimeInput = (input: string): number | null => {
    const trimmed = input.trim().toLowerCase();
    let totalSeconds = 0;

    // Match patterns like "2h 30m", "1h", "30m", "1.5h"
    const hoursMatch = trimmed.match(/(\d+(?:\.\d+)?)h/);
    const minutesMatch = trimmed.match(/(\d+)m/);

    if (hoursMatch) {
      totalSeconds += parseFloat(hoursMatch[1]) * 3600;
    }
    if (minutesMatch) {
      totalSeconds += parseInt(minutesMatch[1]) * 60;
    }

    // If no pattern matched, try to parse as pure minutes
    if (!hoursMatch && !minutesMatch) {
      const minutes = parseInt(trimmed);
      if (!isNaN(minutes)) {
        totalSeconds = minutes * 60;
      }
    }

    return totalSeconds > 0 ? totalSeconds : null;
  };

  const formatDuration = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hours > 0) {
      return `${hours}h${minutes > 0 ? ` ${minutes}m` : ''}`;
    }
    if (minutes > 0) {
      return `${minutes}m`;
    }
    return `${secs}s`;
  };

  const formatRunningTimer = (startTime: string): string => {
    const start = new Date(startTime);
    let elapsed = Math.floor((currentTime.getTime() - start.getTime()) / 1000);
    
    // Subtract paused duration if exists
    if (activeTimer?.pausedDuration) {
      elapsed -= activeTimer.pausedDuration;
    }
    
    // If currently paused, also subtract time since pause started
    if (activeTimer?.isPaused && activeTimer?.pausedAt) {
      const pausedTime = Math.floor((currentTime.getTime() - new Date(activeTimer.pausedAt).getTime()) / 1000);
      elapsed -= pausedTime;
    }
    
    const hours = Math.floor(elapsed / 3600);
    const minutes = Math.floor((elapsed % 3600) / 60);
    const seconds = elapsed % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  const isActiveTimerForThisTodo = activeTimer?.todoId === todoId && activeTimer?.isRunning;

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {children}
      </DialogTrigger>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader className="pb-1">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Clock className="h-4 w-4" />
            Time tracking for "{todoTitle}"
          </DialogTitle>
          <DialogDescription className="text-xs">
            Track your time with timers or add manual entries for this task.
            {totalTimeData && ` Total time tracked: ${formatDuration(totalTimeData.totalTime)}`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {/* Timer Section */}
          <div className="p-3 border rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold">Timer</h3>
              {isActiveTimerForThisTodo && (
                <div className="flex items-center gap-2">
                  {activeTimer.isPaused && (
                    <Badge variant="secondary" className="text-xs">Paused</Badge>
                  )}
                  <Badge variant={activeTimer.isPaused ? "secondary" : "destructive"} className={activeTimer.isPaused ? "text-xs" : "text-xs animate-pulse"}>
                    {formatRunningTimer(activeTimer.startTime)}
                  </Badge>
                </div>
              )}
            </div>
            
            <div className="space-y-2">
              <div>
                <Label htmlFor="timer-description" className="text-xs">What are you working on?</Label>
                <Textarea
                  id="timer-description"
                  placeholder="Enter description..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 text-sm"
                  rows={2}
                  disabled={isActiveTimerForThisTodo}
                />
              </div>
              
              <div className="flex gap-2">
                {!isActiveTimerForThisTodo ? (
                  <Button
                    onClick={handleStartTimer}
                    disabled={startTimerMutation.isPending}
                    size="sm"
                    className="flex items-center gap-1.5"
                    data-testid="button-start-timer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Start Timer
                  </Button>
                ) : (
                  <>
                    {activeTimer.isPaused ? (
                      <Button
                        onClick={handleResumeTimer}
                        disabled={resumeTimerMutation.isPending}
                        variant="default"
                        size="sm"
                        className="flex items-center gap-1.5"
                        data-testid="button-resume-timer"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Resume Timer
                      </Button>
                    ) : (
                      <Button
                        onClick={handlePauseTimer}
                        disabled={pauseTimerMutation.isPending}
                        variant="secondary"
                        size="sm"
                        className="flex items-center gap-1.5"
                        data-testid="button-pause-timer"
                      >
                        <Pause className="h-3.5 w-3.5" />
                        Pause Timer
                      </Button>
                    )}
                    <Button
                      onClick={handleStopTimer}
                      disabled={stopTimerMutation.isPending}
                      variant="destructive"
                      size="sm"
                      className="flex items-center gap-1.5"
                      data-testid="button-stop-timer"
                    >
                      <Square className="h-3.5 w-3.5" />
                      Stop Timer
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Manual Time Entry */}
          <div className="p-3 border rounded-lg">
            <h3 className="text-sm font-semibold mb-2">Add Time Manually</h3>
            
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="manual-time" className="text-xs">Time Duration</Label>
                <Input
                  id="manual-time"
                  placeholder="e.g., 2h 30m, 1.5h, 90m"
                  value={manualTimeInput}
                  onChange={(e) => setManualTimeInput(e.target.value)}
                  className="text-sm h-8 mt-0.5"
                  data-testid="input-manual-time"
                />
                <p className="text-xs text-muted-foreground mt-0.5">
                  Examples: 2h 30m, 1.5h, 90m
                </p>
              </div>
              
              <div>
                <Label className="text-xs">Date</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className={cn(
                        "w-full justify-start text-left font-normal h-8 mt-0.5 text-xs",
                        !selectedDate && "text-muted-foreground"
                      )}
                    >
                      <Calendar className="mr-1.5 h-3.5 w-3.5" />
                      {selectedDate ? format(selectedDate, "MMM dd, yyyy") : "Select date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <CalendarComponent
                      mode="single"
                      selected={selectedDate}
                      onSelect={(date) => date && setSelectedDate(date)}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div>
                <Label htmlFor="start-time" className="text-xs">Start Time</Label>
                <Input
                  id="start-time"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="text-sm h-8 mt-0.5"
                />
              </div>

              <div>
                <Label htmlFor="manual-description" className="text-xs">Notes</Label>
                <Textarea
                  id="manual-description"
                  placeholder="What did you work on?"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  className="text-sm mt-0.5"
                  data-testid="textarea-manual-description"
                />
              </div>
            </div>

            <Button
              onClick={handleAddManualTime}
              disabled={addTimeEntryMutation.isPending}
              size="sm"
              className="w-full mt-3"
              data-testid="button-add-manual-time"
            >
              Add Time Entry
            </Button>
          </div>

          {/* Time Entries List */}
          {timeEntries.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold mb-2">Time Entries</h3>
              <div className="space-y-1.5">
                {timeEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between p-2 border rounded-lg"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <User className="h-3.5 w-3.5 text-muted-foreground" />
                        <span className="text-xs font-medium">{entry.user.name}</span>
                      </div>
                      <Badge variant="outline" className="text-xs">
                        {formatDuration(entry.duration || 0)}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {format(new Date(entry.startTime), "MMM dd, HH:mm")}
                        {entry.endTime && ` - ${format(new Date(entry.endTime), "HH:mm")}`}
                      </span>
                    </div>
                    {entry.description && (
                      <p className="text-xs text-muted-foreground max-w-xs truncate">
                        {entry.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
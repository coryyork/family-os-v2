import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Skeleton } from "@/components/ui/skeleton";
import { CheckSquare, Plus, Calendar as CalendarIcon, Clock, ExternalLink, MoreHorizontal, RefreshCw, Archive, Timer } from "lucide-react";
import { Todo } from "@shared/schema";
import { Link } from "wouter";
import { format, addDays, addWeeks, setHours, setMinutes, nextMonday } from "date-fns";
import { cn } from "@/lib/utils";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { RecurringTodoDialog } from "@/components/forms/recurring-todo-dialog";
import { TimeTrackingModal } from "@/components/time-tracking-modal";
// @ts-ignore
import confetti from "canvas-confetti";

interface MyTodosProps {
  teamId: string;
}

const getPriorityColor = (priority: string) => {
  switch (priority) {
    case "1": return "bg-red-500";
    case "2": return "bg-orange-500"; 
    case "3": return "bg-yellow-500";
    case "4": return "bg-green-500";
    case "5": return "bg-blue-500";
    default: return "bg-gray-500";
  }
};

const formatDueDate = (dueDate: string) => {
  const date = new Date(dueDate);
  const today = new Date();
  const tomorrow = addDays(today, 1);
  
  // Check if the time is not default (not 00:00)
  const hasTime = date.getHours() !== 0 || date.getMinutes() !== 0;
  const timeStr = hasTime ? ` ${format(date, "h:mm a")}` : "";
  
  if (date.toDateString() === today.toDateString()) {
    return `Today${timeStr}`;
  }
  if (date.toDateString() === tomorrow.toDateString()) {
    return `Tomorrow${timeStr}`;
  }
  if (date < today) {
    return `Overdue (${format(date, "MMM d")}${timeStr})`;
  }
  return `${format(date, "MMM d")}${timeStr}`;
};

export default function MyTodos({ teamId }: MyTodosProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTodoTitle, setNewTodoTitle] = useState("");
  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    const today = new Date();
    today.setHours(17, 0, 0, 0); // Set to 5:00 PM today
    return today;
  });
  const [selectedTime, setSelectedTime] = useState({ hours: "17", minutes: "00" });
  const [selectedTeamId, setSelectedTeamId] = useState<string>("");
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [editingDueDate, setEditingDueDate] = useState<string | null>(null);
  const [editingPriority, setEditingPriority] = useState<string | null>(null);
  const [rescheduleLoading, setRescheduleLoading] = useState<{ [todoId: string]: string }>({});
  const [editingTime, setEditingTime] = useState({ hours: "5", minutes: "00", period: "PM" });
  const [recurringDialogOpen, setRecurringDialogOpen] = useState(false);
  const [selectedTodoForRecurring, setSelectedTodoForRecurring] = useState<Todo | null>(null);
  const [tempSelectedDate, setTempSelectedDate] = useState<Date | undefined>(undefined);
  
  // Viewport detection for proper mobile/desktop separation
  const [isDesktop, setIsDesktop] = useState(() => {
    // Avoid hydration mismatch by checking if window exists
    if (typeof window !== 'undefined') {
      return window.matchMedia('(min-width: 640px)').matches;
    }
    return false;
  });
  
  useEffect(() => {
    const mediaQuery = window.matchMedia('(min-width: 640px)');
    setIsDesktop(mediaQuery.matches);
    
    const handleChange = (e: MediaQueryListEvent) => {
      setIsDesktop(e.matches);
    };
    
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  const { data: userTodos, isLoading } = useQuery<Todo[]>({
    queryKey: [`/api/users/${user?.id}/todos`],
    enabled: !!user?.id,
  });

  // Fetch user's teams for team picker
  const { data: userTeams } = useQuery<any[]>({
    queryKey: ["/api/teams"],
    enabled: !!user?.id,
  });

  // Set default team to user's private team when teams are loaded
  useEffect(() => {
    if (userTeams && userTeams.length > 0 && !selectedTeamId) {
      // Find user's private team or default to first team
      const privateTeam = userTeams.find((team: any) => team.name?.includes("Private") || team.isPrivate);
      const defaultTeam = privateTeam || userTeams[0];
      setSelectedTeamId(defaultTeam.id);
    }
  }, [userTeams, selectedTeamId]);

  const createTodoMutation = useMutation({
    mutationFn: (todoData: any) => apiRequest("POST", "/api/todos", todoData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/todos`] });
      setNewTodoTitle("");
      const today = new Date();
      today.setHours(17, 0, 0, 0);
      setSelectedDate(today);
      setSelectedTime({ hours: "17", minutes: "00" });
      // Reset to user's private team
      if (userTeams && userTeams.length > 0) {
        const privateTeam = userTeams.find((team: any) => team.name?.includes("Private") || team.isPrivate);
        const defaultTeam = privateTeam || userTeams[0];
        setSelectedTeamId(defaultTeam.id);
      }
      setShowCreateForm(false);
    },
  });

  const updateTodoMutation = useMutation({
    mutationFn: ({ todoId, updates }: { todoId: string; updates: any }) => 
      apiRequest("PATCH", `/api/todos/${todoId}`, updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/todos`] });
      // Clear loading state for all reschedule operations
      setRescheduleLoading({});
    },
  });

  const archiveCompletedMutation = useMutation({
    mutationFn: async () => {
      const completedTodos = userTodos?.filter(todo => todo.status === "completed") || [];
      return Promise.all(
        completedTodos.map(todo => 
          apiRequest("PATCH", `/api/todos/${todo.id}`, { archived: true })
        )
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/todos`] });
      toast({
        title: "Success",
        description: `Archived ${completedTodosCount} completed todo${completedTodosCount !== 1 ? 's' : ''}.`,
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to archive completed todos. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleCreateTodo = () => {
    if (!newTodoTitle.trim() || !user?.id || !selectedTeamId) return;

    let dueDate: string | undefined;
    if (selectedDate) {
      // Combine date and time (already in 24-hour format)
      const combinedDateTime = new Date(selectedDate);
      combinedDateTime.setHours(parseInt(selectedTime.hours), parseInt(selectedTime.minutes), 0, 0);
      dueDate = combinedDateTime.toISOString();
    }

    createTodoMutation.mutate({
      title: newTodoTitle,
      description: "",
      teamId: selectedTeamId,
      assigneeId: user.id,
      priority: "3",
      status: "not_started",
      dueDate,
    });
  };

  const handleToggleComplete = (todo: Todo) => {
    const isCompleting = todo.status !== "completed";
    
    updateTodoMutation.mutate({
      todoId: todo.id,
      updates: { status: todo.status === "completed" ? "not_started" : "completed" },
    });
    
    // Trigger celebration effect when completing a todo
    if (isCompleting) {
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 }
      });
    }
  };

  const handleReschedule = (todo: Todo, newDate: Date, type: string) => {
    console.log("Rescheduling todo:", todo.title, "to:", newDate.toISOString());
    
    // Set loading state
    setRescheduleLoading(prev => ({ ...prev, [todo.id]: type }));
    
    updateTodoMutation.mutate({
      todoId: todo.id,
      updates: { dueDate: newDate.toISOString() },
    });
    
    // Show toast notification
    const formatDate = (date: Date) => {
      const today = new Date();
      const tomorrow = addDays(today, 1);
      
      if (date.toDateString() === today.toDateString()) {
        return 'today at 5PM';
      } else if (date.toDateString() === tomorrow.toDateString()) {
        return 'tomorrow at 5PM';
      } else {
        return format(date, 'MMM d \'at\' h:mm a');
      }
    };
    
    toast({
      title: "Todo Rescheduled",
      description: `"${todo.title}" has been rescheduled to ${formatDate(newDate)}`,
      duration: 3000,
    });
  };

  const getQuickRescheduleDate = (type: 'today' | 'tomorrow' | 'nextMonday' | 'nextWeek') => {
    const baseDate = new Date();
    
    let newDate: Date;
    switch (type) {
      case 'today':
        newDate = setMinutes(setHours(baseDate, 17), 0); // Today 5 PM
        break;
      case 'tomorrow':
        newDate = setMinutes(setHours(addDays(baseDate, 1), 17), 0); // Tomorrow 5 PM
        break;
      case 'nextMonday':
        newDate = setMinutes(setHours(nextMonday(baseDate), 17), 0); // Next Monday 5 PM
        break;
      case 'nextWeek':
        newDate = setMinutes(setHours(addWeeks(baseDate, 1), 17), 0); // 1 week later 5 PM
        break;
      default:
        newDate = setMinutes(setHours(baseDate, 17), 0);
    }
    
    return newDate;
  };

  const handleUpdatePriority = (todo: Todo, newPriority: string) => {
    updateTodoMutation.mutate({
      todoId: todo.id,
      updates: { priority: newPriority },
    });
    setEditingPriority(null);
  };

  const handleUpdateDueDate = (todo: Todo, newDate: Date | undefined) => {
    if (!newDate) {
      updateTodoMutation.mutate({
        todoId: todo.id,
        updates: { dueDate: null },
      });
      setEditingDueDate(null);
      return;
    }

    // Combine the selected date with the selected time
    const combinedDateTime = new Date(newDate);
    let hours = parseInt(editingTime.hours);
    if (editingTime.period === "PM" && hours !== 12) {
      hours += 12;
    } else if (editingTime.period === "AM" && hours === 12) {
      hours = 0;
    }
    combinedDateTime.setHours(hours, parseInt(editingTime.minutes), 0, 0);
    
    updateTodoMutation.mutate({
      todoId: todo.id,
      updates: { dueDate: combinedDateTime.toISOString() },
    });
    setEditingDueDate(null);
  };

  const handleStartEditDueDate = (todo: Todo) => {
    // First set up the date/time state
    if (todo.dueDate) {
      const currentDate = new Date(todo.dueDate);
      setTempSelectedDate(currentDate);
      const hours24 = currentDate.getHours();
      const period = hours24 >= 12 ? "PM" : "AM";
      let hours12 = hours24 % 12;
      if (hours12 === 0) hours12 = 12;
      setEditingTime({
        hours: hours12.toString(),
        minutes: currentDate.getMinutes().toString().padStart(2, '0'),
        period: period
      });
    } else {
      const today = new Date();
      today.setHours(17, 0, 0, 0);
      setTempSelectedDate(today);
      setEditingTime({ hours: "5", minutes: "00", period: "PM" });
    }
    
    // Then open the inline date picker by setting the state
    setEditingDueDate(todo.id);
  };

  if (isLoading) {
    return (
      <Card className="h-[500px] flex flex-col">
        <CardHeader>
          <CardTitle>My Todos</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="p-3 bg-muted rounded-lg">
                <Skeleton className="h-5 w-3/4 mb-2" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  // Sort todos by due date (overdue first, then due today, then upcoming, then no due date)
  // Completed todos stay in their position with strikethrough styling
  // Clone the array to avoid mutating the React Query cache
  const sortedTodos = [...(userTodos ?? [])].sort((a, b) => {
      const now = new Date();
      const aDate = a.dueDate ? new Date(a.dueDate) : null;
      const bDate = b.dueDate ? new Date(b.dueDate) : null;
      
      // Both have no due date
      if (!aDate && !bDate) return 0;
      // Only a has no due date - goes to end
      if (!aDate) return 1;
      // Only b has no due date - goes to end
      if (!bDate) return -1;
      
      const aIsOverdue = aDate < now;
      const bIsOverdue = bDate < now;
      
      // Both overdue - earlier overdue items first
      if (aIsOverdue && bIsOverdue) return aDate.getTime() - bDate.getTime();
      // Only a is overdue - a comes first
      if (aIsOverdue && !bIsOverdue) return -1;
      // Only b is overdue - b comes first
      if (!aIsOverdue && bIsOverdue) return 1;
      
      // Both upcoming - earlier due dates first
      return aDate.getTime() - bDate.getTime();
    }) || [];

  const dueTodayCount = sortedTodos.filter(todo => 
    todo.status !== "completed" &&
    todo.dueDate && 
    new Date(todo.dueDate).toDateString() === new Date().toDateString()
  ).length;

  const overdueTodosCount = sortedTodos.filter(todo => {
    if (!todo.dueDate || todo.status === "completed") return false;
    const dueDate = new Date(todo.dueDate);
    const today = new Date();
    dueDate.setHours(0, 0, 0, 0);
    today.setHours(0, 0, 0, 0);
    return dueDate < today;
  }).length;

  const totalNotArchivedCount = sortedTodos.filter(todo => !todo.archived).length;

  const completedTodosCount = sortedTodos.filter(todo => todo.status === "completed").length;

  return (
    <Card className="h-[500px] md:h-auto md:min-h-[400px] md:max-h-[600px] flex flex-col overflow-hidden">
      <CardHeader className="border-b border-border pb-3 sm:pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-col gap-2 min-w-0">
            <CardTitle className="text-lg font-semibold text-card-foreground">My Todos</CardTitle>
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <Badge variant="outline" className="text-[10px] sm:text-xs px-1.5 sm:px-2 py-0.5 whitespace-nowrap" data-testid="badge-due-today-stat">
                {dueTodayCount} Due Today
              </Badge>
              <Badge variant="outline" className="text-[10px] sm:text-xs px-1.5 sm:px-2 py-0.5 whitespace-nowrap bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 border-red-200 dark:border-red-800" data-testid="badge-overdue-stat">
                {overdueTodosCount} Overdue
              </Badge>
              <Badge variant="outline" className="text-[10px] sm:text-xs px-1.5 sm:px-2 py-0.5 whitespace-nowrap" data-testid="badge-total-stat">
                {totalNotArchivedCount} Total
              </Badge>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {completedTodosCount > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => archiveCompletedMutation.mutate()}
                disabled={archiveCompletedMutation.isPending}
                data-testid="button-archive-completed"
                className="text-muted-foreground hover:text-foreground text-xs sm:text-sm h-8"
              >
                <Archive className="h-3 w-3 sm:h-4 sm:w-4 sm:mr-1" />
                <span className="hidden sm:inline">{archiveCompletedMutation.isPending ? "Archiving..." : `Archive ${completedTodosCount}`}</span>
                <span className="sm:hidden">{completedTodosCount}</span>
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowCreateForm(!showCreateForm)}
              data-testid="button-toggle-create-todo"
              className="text-xs sm:text-sm h-8"
            >
              <Plus className="h-3 w-3 sm:h-4 sm:w-4 sm:mr-1" />
              <span className="hidden sm:inline">Add Todo</span>
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-3 sm:p-6 flex-1 flex flex-col min-h-0 overflow-hidden">
        {/* Quick Create Form */}
        {showCreateForm && (
          <div className="mb-6 p-4 bg-muted rounded-lg border">
            <div className="space-y-3">
              <Input
                placeholder="What needs to be done?"
                value={newTodoTitle}
                onChange={(e) => setNewTodoTitle(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleCreateTodo()}
                data-testid="input-new-todo-title"
                autoFocus
              />
              <div className="space-y-3">
                {/* Team Selection */}
                <div>
                  <label className="text-sm font-medium mb-1 block">Team</label>
                  <Select value={selectedTeamId} onValueChange={setSelectedTeamId}>
                    <SelectTrigger data-testid="select-team">
                      <SelectValue placeholder="Select team" />
                    </SelectTrigger>
                    <SelectContent>
                      {userTeams?.map((team: any) => (
                        <SelectItem key={team.id} value={team.id}>
                          {team.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="flex items-center space-x-2">
                  <Popover open={showDatePicker} onOpenChange={setShowDatePicker}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className={cn(
                          "justify-start text-left font-normal",
                          !selectedDate && "text-muted-foreground"
                        )}
                        data-testid="button-select-due-date"
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {selectedDate ? `${format(selectedDate, "PPP")} at ${selectedTime.hours}:${selectedTime.minutes}` : "Pick due date & time"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-80 p-0 shadow-lg border border-border" align="start">
                      <div className="p-3">
                        <Calendar
                          mode="single"
                          selected={selectedDate}
                          onSelect={(date) => date && setSelectedDate(date)}
                          initialFocus
                        />
                        <div className="border-t pt-3 mt-3">
                          <div className="flex items-center space-x-2">
                            <Clock className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm font-medium">Time:</span>
                            <Select value={selectedTime.hours} onValueChange={(value) => setSelectedTime(prev => ({ ...prev, hours: value }))}>
                              <SelectTrigger className="w-16">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {Array.from({ length: 24 }, (_, i) => (
                                  <SelectItem key={i} value={i.toString().padStart(2, '0')}>
                                    {i.toString().padStart(2, '0')}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <span className="text-muted-foreground">:</span>
                            <Select value={selectedTime.minutes} onValueChange={(value) => setSelectedTime(prev => ({ ...prev, minutes: value }))}>
                              <SelectTrigger className="w-16">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {['00', '15', '30', '45'].map((minute) => (
                                  <SelectItem key={minute} value={minute}>
                                    {minute}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </div>
                    </PopoverContent>
                  </Popover>
                  <Button
                    size="sm"
                    onClick={handleCreateTodo}
                    disabled={!newTodoTitle.trim() || createTodoMutation.isPending}
                    data-testid="button-create-todo"
                  >
                    {createTodoMutation.isPending ? "Creating..." : "Create"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setShowCreateForm(false);
                      setNewTodoTitle("");
                      const today = new Date();
                      today.setHours(17, 0, 0, 0);
                      setSelectedDate(today);
                      setSelectedTime({ hours: "17", minutes: "00" });
                      // Reset to user's private team
                      if (userTeams && userTeams.length > 0) {
                        const privateTeam = userTeams.find((team: any) => team.name?.includes("Private") || team.isPrivate);
                        const defaultTeam = privateTeam || userTeams[0];
                        setSelectedTeamId(defaultTeam.id);
                      }
                    }}
                    data-testid="button-cancel-create-todo"
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {sortedTodos.length === 0 ? (
          <div className="text-center py-8">
            <CheckSquare className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">No todos yet</p>
            <p className="text-sm text-muted-foreground mt-1">Create your first todo to get started!</p>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto space-y-2 sm:space-y-3">
            {sortedTodos.map((todo, index) => {
              const isOverdue = todo.dueDate && new Date(todo.dueDate) < new Date() && todo.status !== "completed";
              const isDueToday = todo.dueDate && 
                new Date(todo.dueDate).toDateString() === new Date().toDateString();

              return (
                <div key={todo.id} className={cn(
                  "group border border-border/50 bg-card hover:bg-muted/30 rounded-lg transition-all duration-200",
                  isOverdue && "animate-pulse border-red-500 bg-red-50 dark:bg-red-950 dark:border-red-700",
                  isDueToday && !isOverdue && "border-green-400 bg-green-50/30 dark:bg-green-950/30 shadow-md shadow-green-300/30 dark:shadow-green-800/30 ring-1 ring-green-200 dark:ring-green-700"
                )} data-testid={`card-todo-${index}`}>
                  {/* Mobile: Redesigned layout with separated click areas */}
                  <div className="block sm:hidden p-3">
                    {/* Top section: Title and Navigation Link (clickable) */}
                    <Link href={`/todos/${todo.id}`} data-testid={`link-todo-mobile-${index}`}>
                      <div className="flex items-start justify-between gap-3 mb-3 py-2 px-1 rounded hover:bg-muted/20 transition-colors">
                        <div className="flex items-start space-x-3 flex-1 min-w-0">
                          <div 
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleToggleComplete(todo);
                            }}
                            className="flex-shrink-0 mt-0.5 p-1"
                          >
                            <Checkbox 
                              checked={todo.status === "completed"}
                              className="text-blue-500 h-5 w-5"
                              data-testid={`checkbox-todo-mobile-${index}`}
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className={cn(
                              "text-sm font-medium leading-tight break-words word-break overflow-wrap-anywhere",
                              todo.status === "completed" ? "line-through text-muted-foreground" : 
                              isOverdue ? "text-card-foreground dark:text-white" : "text-card-foreground"
                            )} data-testid={`text-todo-title-mobile-${index}`}
                               title={todo.title}>
                              {todo.title}
                            </p>
                            {/* Recurring indicator */}
                            {todo.recurrenceType && todo.recurrenceType !== 'none' && (
                              <div className={cn(
                                "flex items-center mt-1",
                                isOverdue ? "text-blue-600 dark:text-blue-300" : "text-blue-600 dark:text-blue-400"
                              )} title={`Recurring ${todo.recurrenceType}`}>
                                <RefreshCw className="h-3 w-3 mr-1" />
                                <span className="text-xs">{todo.recurrenceType}</span>
                              </div>
                            )}
                          </div>
                        </div>
                        <ExternalLink className={cn(
                          "h-4 w-4 flex-shrink-0 mt-0.5",
                          isOverdue ? "text-muted-foreground dark:text-gray-300" : "text-muted-foreground"
                        )} />
                      </div>
                    </Link>

                    {/* Bottom section: Interactive controls (separate click areas) */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/30 overflow-hidden">
                      {/* Left: Due Date (large clickable button) */}
                      <div className="flex-1 min-w-0">
                        <Button
                          variant="ghost"
                          size="sm"
                          className={cn(
                            "h-8 px-3 py-2 text-xs font-medium rounded-md border transition-all duration-200 w-full justify-start gap-2 touch-manipulation",
                            isOverdue 
                              ? "text-red-600 dark:text-red-400 border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950 hover:bg-red-100 dark:hover:bg-red-900 hover:border-red-300 dark:hover:border-red-700" 
                              : isDueToday 
                              ? "text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950 hover:bg-amber-100 dark:hover:bg-amber-900 hover:border-amber-300 dark:hover:border-amber-700"
                              : todo.dueDate
                              ? "text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950 hover:bg-blue-100 dark:hover:bg-blue-900 hover:border-blue-300 dark:hover:border-blue-700"
                              : "text-muted-foreground border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 hover:border-gray-300 dark:hover:border-gray-600"
                          )}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleStartEditDueDate(todo);
                          }}
                          data-testid={`button-edit-due-date-mobile-${index}`}
                        >
                          <CalendarIcon className="h-3 w-3 flex-shrink-0" />
                          <span className="truncate">
                            {todo.dueDate ? formatDueDate(typeof todo.dueDate === 'string' ? todo.dueDate : todo.dueDate.toISOString()) : "Set due date"}
                          </span>
                        </Button>
                      </div>
                      
                      {/* Right: Priority and Quick Actions */}
                      <div className="flex items-center gap-1 flex-shrink-0">
                        {/* Priority */}
                        {editingPriority === todo.id ? (
                          <Select 
                            value={todo.priority || '3'} 
                            onValueChange={(value) => handleUpdatePriority(todo, value)}
                          >
                            <SelectTrigger className="h-8 text-xs border-none p-2 w-auto min-w-16">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="1">Critical</SelectItem>
                              <SelectItem value="2">High</SelectItem>
                              <SelectItem value="3">Medium</SelectItem>
                              <SelectItem value="4">Low</SelectItem>
                              <SelectItem value="5">Lowest</SelectItem>
                            </SelectContent>
                          </Select>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            className={cn(
                              "h-8 px-3 py-1 text-xs font-medium rounded-md",
                              todo.priority === "1" ? "text-white bg-red-500 hover:bg-red-600 border-red-500" :
                              todo.priority === "2" ? "text-white bg-orange-500 hover:bg-orange-600 border-orange-500" :
                              todo.priority === "3" ? "text-white bg-blue-500 hover:bg-blue-600 border-blue-500" :
                              todo.priority === "4" ? "text-white bg-green-500 hover:bg-green-600 border-green-500" :
                              "text-white bg-gray-500 hover:bg-gray-600 border-gray-500"
                            )}
                            onClick={() => setEditingPriority(todo.id)}
                            data-testid={`button-edit-priority-mobile-${index}`}
                          >
                            {todo.priority === "1" ? "Critical" : 
                             todo.priority === "2" ? "High" : 
                             todo.priority === "3" ? "Medium" : 
                             todo.priority === "4" ? "Low" : "Lowest"}
                          </Button>
                        )}
                        
                        {/* Mobile Quick Actions - N/T/M/W shortcuts */}
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className={cn(
                            "h-7 w-7 p-0 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900 transition-all shrink-0 rounded",
                            rescheduleLoading[todo.id] === 'today' && "bg-blue-100 dark:bg-blue-800 animate-pulse"
                          )}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const newDate = getQuickRescheduleDate('today');
                            handleReschedule(todo, newDate, 'today');
                          }}
                          disabled={rescheduleLoading[todo.id] === 'today'}
                          data-testid={`button-reschedule-today-mobile-${index}`}
                          title="Reschedule to Today 5PM"
                        >
                          {rescheduleLoading[todo.id] === 'today' ? '⏳' : 'N'}
                        </Button>
                        
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className={cn(
                            "h-7 w-7 p-0 text-xs font-medium text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-900 transition-all shrink-0 rounded",
                            rescheduleLoading[todo.id] === 'tomorrow' && "bg-orange-100 dark:bg-orange-800 animate-pulse"
                          )}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const newDate = getQuickRescheduleDate('tomorrow');
                            handleReschedule(todo, newDate, 'tomorrow');
                          }}
                          disabled={rescheduleLoading[todo.id] === 'tomorrow'}
                          data-testid={`button-reschedule-tomorrow-mobile-${index}`}
                          title="Reschedule to Tomorrow 5PM"
                        >
                          {rescheduleLoading[todo.id] === 'tomorrow' ? '⏳' : 'T'}
                        </Button>
                        
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className={cn(
                            "h-7 w-7 p-0 text-xs font-medium text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900 transition-all shrink-0 rounded",
                            rescheduleLoading[todo.id] === 'nextMonday' && "bg-green-100 dark:bg-green-800 animate-pulse"
                          )}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const newDate = getQuickRescheduleDate('nextMonday');
                            handleReschedule(todo, newDate, 'nextMonday');
                          }}
                          disabled={rescheduleLoading[todo.id] === 'nextMonday'}
                          data-testid={`button-reschedule-monday-mobile-${index}`}
                          title="Reschedule to Next Monday 5PM"
                        >
                          {rescheduleLoading[todo.id] === 'nextMonday' ? '⏳' : 'M'}
                        </Button>
                        
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className={cn(
                            "h-7 w-7 p-0 text-xs font-medium text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-900 transition-all shrink-0 rounded",
                            rescheduleLoading[todo.id] === 'nextWeek' && "bg-purple-100 dark:bg-purple-800 animate-pulse"
                          )}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const newDate = getQuickRescheduleDate('nextWeek');
                            handleReschedule(todo, newDate, 'nextWeek');
                          }}
                          disabled={rescheduleLoading[todo.id] === 'nextWeek'}
                          data-testid={`button-reschedule-week-mobile-${index}`}
                          title="Reschedule to 1 Week Later 5PM"
                        >
                          {rescheduleLoading[todo.id] === 'nextWeek' ? '⏳' : 'W'}
                        </Button>
                        
                        <TimeTrackingModal todoId={todo.id} todoTitle={todo.title}>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-7 w-7 p-0 text-xs font-medium text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-900 transition-all shrink-0 rounded"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            data-testid={`button-time-track-mobile-${index}`}
                            title="Track Time"
                          >
                            <Timer className="h-3.5 w-3.5" />
                          </Button>
                        </TimeTrackingModal>
                      </div>
                    </div>
                  </div>
                  
                  {/* Desktop: Non-clickable card with separate controls */}
                  <div className="hidden sm:block p-2 sm:p-4">
                    <div className="flex items-start justify-between gap-2 sm:gap-4 min-w-0 w-full">
                      {/* Left side: Checkbox and Content */}
                      <div className="flex items-start space-x-2 sm:space-x-3 flex-1 min-w-0">
                        <Checkbox 
                          checked={todo.status === "completed"}
                          onCheckedChange={() => handleToggleComplete(todo)}
                          className="text-blue-500 flex-shrink-0 mt-0.5"
                          data-testid={`checkbox-todo-${index}`}
                        />
                        <div className="flex-1 min-w-0 space-y-2 overflow-hidden">
                          {/* Title and Link */}
                          <div className="flex items-start space-x-1 sm:space-x-2">
                            <div className="flex-1 min-w-0">
                              <p className={cn(
                                "text-sm md:text-base font-medium leading-tight break-words word-break overflow-wrap-anywhere",
                                todo.status === "completed" ? "line-through text-muted-foreground" : 
                                isOverdue ? "text-card-foreground dark:text-white" : "text-card-foreground"
                              )} data-testid={`text-todo-title-${index}`}
                                 title={todo.title}>
                                {todo.title}
                              </p>
                            </div>
                            <Link href={`/todos/${todo.id}`} className="flex-shrink-0">
                              <Button variant="ghost" size="sm" className="opacity-0 group-hover:opacity-100 transition-opacity h-5 w-5 p-0" data-testid={`link-todo-details-${index}`}>
                                <ExternalLink className="h-3 w-3" />
                              </Button>
                            </Link>
                            {/* More options menu */}
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button 
                                  variant="ghost" 
                                  size="sm" 
                                  className="opacity-0 group-hover:opacity-100 transition-opacity h-5 w-5 p-0"
                                >
                                  <MoreHorizontal className="h-3 w-3" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem 
                                  onClick={() => {
                                    setSelectedTodoForRecurring(todo);
                                    setRecurringDialogOpen(true);
                                  }}
                                  disabled={!todo.dueDate || !!(todo.recurrenceType && todo.recurrenceType !== 'none')}
                                >
                                  <RefreshCw className="h-4 w-4 mr-2" />
                                  Make Recurring
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                          
                          {/* Metadata row */}
                          <div className="flex items-center flex-wrap gap-1 sm:gap-2 text-xs">
                            {/* Recurring indicator */}
                            {todo.recurrenceType && todo.recurrenceType !== 'none' && (
                              <span className={cn(
                                "flex items-center",
                                isOverdue ? "text-blue-600 dark:text-blue-300" : "text-blue-600 dark:text-blue-400"
                              )} title={`Recurring ${todo.recurrenceType}`}>
                                <RefreshCw className="h-3 w-3 mr-1" />
                                {todo.recurrenceType}
                              </span>
                            )}
                            {/* Due Date - Desktop Only */}
                            {isDesktop && editingDueDate === todo.id ? (
                                <Popover open={true} onOpenChange={(open) => !open && setEditingDueDate(null)}>
                                  <PopoverTrigger asChild>
                                    <Button variant="ghost" className="h-auto p-0 text-xs">
                                      <CalendarIcon className="h-3 w-3 mr-1" />
                                      {todo.dueDate ? format(new Date(todo.dueDate), "MMM d h:mm a") : "Set date"}
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-80 p-0 shadow-lg border border-border" align="start">
                                  <div className="bg-card rounded-lg overflow-hidden">
                                    {/* Calendar */}
                                    <div className="p-3">
                                      <Calendar
                                        mode="single"
                                        selected={tempSelectedDate}
                                        onSelect={setTempSelectedDate}
                                        initialFocus
                                        className="rounded-md border-0 p-0 w-full"
                                        classNames={{
                                          months: "flex w-full flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0 flex-1",
                                          month: "space-y-4 w-full flex flex-col",
                                          caption: "flex justify-center pt-1 pb-3 relative items-center",
                                          caption_label: "text-sm font-medium text-foreground",
                                          caption_dropdowns: "flex justify-center gap-1",
                                          nav: "space-x-1 flex items-center",
                                          nav_button: "inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 border border-input bg-transparent shadow-sm hover:bg-accent hover:text-accent-foreground h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100",
                                          nav_button_previous: "absolute left-1",
                                          nav_button_next: "absolute right-1",
                                          table: "w-full border-collapse space-y-1",
                                          head_row: "flex",
                                          head_cell: "text-muted-foreground rounded-md w-8 font-normal text-[0.8rem]",
                                          row: "flex w-full mt-2",
                                          cell: "relative p-0 text-center text-sm focus-within:relative focus-within:z-20 [&:has([aria-selected])]:bg-accent [&:has([aria-selected].day-outside)]:bg-accent/50 [&:has([aria-selected].day-range-end)]:rounded-r-md",
                                          day: "inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 hover:bg-accent hover:text-accent-foreground h-8 w-8 p-0 font-normal aria-selected:opacity-100",
                                          day_selected: "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
                                          day_today: "bg-accent text-accent-foreground",
                                          day_outside: "day-outside text-muted-foreground opacity-50 aria-selected:bg-accent/50 aria-selected:text-muted-foreground aria-selected:opacity-30",
                                          day_disabled: "text-muted-foreground opacity-50",
                                          day_range_middle: "aria-selected:bg-accent aria-selected:text-accent-foreground",
                                          day_hidden: "invisible",
                                        }}
                                        components={{
                                          IconLeft: ({ ...props }) => <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>,
                                          IconRight: ({ ...props }) => <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>,
                                        }}
                                      />
                                    </div>
                                    
                                    {/* Time Selection */}
                                    <div className="px-3 py-3 border-t border-border bg-muted/20">
                                      <div className="space-y-3">
                                        <div className="flex items-center justify-between">
                                          <div className="flex items-center space-x-2">
                                            <Clock className="h-4 w-4 text-muted-foreground" />
                                            <span className="text-sm font-medium text-foreground">Time</span>
                                          </div>
                                          <div className="text-xs text-muted-foreground">
                                            {tempSelectedDate ? format(tempSelectedDate, "EEE, MMM d") : "Select date first"}
                                          </div>
                                        </div>
                                        <div className="flex items-center justify-center space-x-2">
                                          <Select value={editingTime.hours} onValueChange={(value) => setEditingTime({...editingTime, hours: value})}>
                                            <SelectTrigger className="w-20 h-10 text-center">
                                              <SelectValue placeholder="--" />
                                            </SelectTrigger>
                                            <SelectContent>
                                              {Array.from({ length: 12 }, (_, i) => (
                                                <SelectItem key={i + 1} value={(i + 1).toString()}>
                                                  {(i + 1).toString().padStart(2, '0')}
                                                </SelectItem>
                                              ))}
                                            </SelectContent>
                                          </Select>
                                          <span className="text-lg font-medium text-muted-foreground">:</span>
                                          <Select value={editingTime.minutes} onValueChange={(value) => setEditingTime({...editingTime, minutes: value})}>
                                            <SelectTrigger className="w-20 h-10 text-center">
                                              <SelectValue placeholder="--" />
                                            </SelectTrigger>
                                            <SelectContent>
                                              {["00", "15", "30", "45"].map((minute) => (
                                                <SelectItem key={minute} value={minute}>
                                                  {minute}
                                                </SelectItem>
                                              ))}
                                            </SelectContent>
                                          </Select>
                                          <Select value={editingTime.period} onValueChange={(value) => setEditingTime({...editingTime, period: value})}>
                                            <SelectTrigger className="w-20 h-10 text-center">
                                              <SelectValue placeholder="--" />
                                            </SelectTrigger>
                                            <SelectContent>
                                              <SelectItem value="AM">AM</SelectItem>
                                              <SelectItem value="PM">PM</SelectItem>
                                            </SelectContent>
                                          </Select>
                                        </div>
                                      </div>
                                      
                                      {/* Action Buttons */}
                                      <div className="flex justify-between items-center space-x-2 pt-4">
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => {
                                            updateTodoMutation.mutate({
                                              todoId: todo.id,
                                              updates: { dueDate: null },
                                            });
                                            setEditingDueDate(null);
                                          }}
                                          className="text-muted-foreground hover:text-foreground"
                                        >
                                          Remove Date
                                        </Button>
                                        <div className="flex space-x-2">
                                          <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setEditingDueDate(null)}
                                          >
                                            Cancel
                                          </Button>
                                          <Button
                                            size="sm"
                                            onClick={() => handleUpdateDueDate(todo, tempSelectedDate)}
                                            disabled={!tempSelectedDate}
                                            className="min-w-16"
                                          >
                                            Save
                                          </Button>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </PopoverContent>
                              </Popover>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                className={cn(
                                  "h-7 px-2 py-1 text-xs font-medium rounded-md border transition-all duration-200 hover:scale-105",
                                  "min-w-[80px] justify-start gap-1",
                                  isOverdue 
                                    ? "text-red-600 border-red-200 bg-red-50 hover:bg-red-100 hover:border-red-300" 
                                    : isDueToday 
                                    ? "text-amber-600 border-amber-200 bg-amber-50 hover:bg-amber-100 hover:border-amber-300"
                                    : todo.dueDate
                                    ? "text-blue-600 border-blue-200 bg-blue-50 hover:bg-blue-100 hover:border-blue-300"
                                    : "text-muted-foreground border-gray-200 bg-gray-50 hover:bg-gray-100 hover:border-gray-300"
                                )}
                                onClick={() => handleStartEditDueDate(todo)}
                                data-testid={`button-edit-due-date-${index}`}
                              >
                                <CalendarIcon className="h-3 w-3 flex-shrink-0" />
                                <span className="truncate">
                                  {todo.dueDate ? formatDueDate(typeof todo.dueDate === 'string' ? todo.dueDate : todo.dueDate.toISOString()) : "Set date"}
                                </span>
                              </Button>
                            )}
                            
                            <span className="text-muted-foreground">•</span>
                            
                            {/* Priority */}
                            {editingPriority === todo.id ? (
                              <Select 
                                value={todo.priority || '3'} 
                                onValueChange={(value) => handleUpdatePriority(todo, value)}
                              >
                                <SelectTrigger className="h-6 text-xs border-none p-0 w-auto">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="1">Critical</SelectItem>
                                  <SelectItem value="2">High</SelectItem>
                                  <SelectItem value="3">Medium</SelectItem>
                                  <SelectItem value="4">Low</SelectItem>
                                  <SelectItem value="5">Lowest</SelectItem>
                                </SelectContent>
                              </Select>
                            ) : (
                              <span 
                                className={cn(
                                  "cursor-pointer hover:underline",
                                  todo.priority === "1" ? "text-red-600 font-medium" :
                                  todo.priority === "2" ? "text-orange-600 font-medium" :
                                  "text-muted-foreground"
                                )}
                                onClick={() => setEditingPriority(todo.id)}
                              >
                                <span className="hidden sm:inline">
                                  {todo.priority === "1" ? "Critical" : 
                                   todo.priority === "2" ? "High" : 
                                   todo.priority === "3" ? "Medium" : 
                                   todo.priority === "4" ? "Low" : "Lowest"}
                                </span>
                                <span className="sm:hidden">
                                  P{todo.priority || "3"}
                                </span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right side: Quick Actions */}
                      <div className="flex items-center space-x-1 sm:space-x-1 flex-shrink-0 min-w-[160px]">
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className={cn(
                            "h-6 w-6 sm:h-7 sm:w-7 p-0 text-xs font-medium text-blue-600 hover:bg-blue-50 transition-all shrink-0 rounded-sm",
                            rescheduleLoading[todo.id] === 'today' && "bg-blue-100 animate-pulse"
                          )}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            console.log('Today button clicked for:', todo.title);
                            const newDate = getQuickRescheduleDate('today');
                            handleReschedule(todo, newDate, 'today');
                          }}
                          disabled={rescheduleLoading[todo.id] === 'today'}
                          data-testid={`button-reschedule-today-${index}`}
                          title="Reschedule to Today 5PM"
                        >
                          {rescheduleLoading[todo.id] === 'today' ? '⏳' : 'N'}
                        </Button>
                        
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className={cn(
                            "h-6 w-6 sm:h-7 sm:w-7 p-0 text-xs font-medium text-orange-600 hover:bg-orange-50 transition-all shrink-0 rounded-sm",
                            rescheduleLoading[todo.id] === 'tomorrow' && "bg-orange-100 animate-pulse"
                          )}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            console.log('Tomorrow button clicked for:', todo.title);
                            const newDate = getQuickRescheduleDate('tomorrow');
                            handleReschedule(todo, newDate, 'tomorrow');
                          }}
                          disabled={rescheduleLoading[todo.id] === 'tomorrow'}
                          data-testid={`button-reschedule-tomorrow-${index}`}
                          title="Reschedule to Tomorrow 5PM"
                        >
                          {rescheduleLoading[todo.id] === 'tomorrow' ? '⏳' : 'T'}
                        </Button>
                        
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className={cn(
                            "h-6 w-6 sm:h-7 sm:w-7 p-0 text-xs font-medium text-green-600 hover:bg-green-50 transition-all shrink-0 rounded-sm",
                            rescheduleLoading[todo.id] === 'nextMonday' && "bg-green-100 animate-pulse"
                          )}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            console.log('Monday button clicked for:', todo.title);
                            const newDate = getQuickRescheduleDate('nextMonday');
                            handleReschedule(todo, newDate, 'nextMonday');
                          }}
                          disabled={rescheduleLoading[todo.id] === 'nextMonday'}
                          data-testid={`button-reschedule-monday-${index}`}
                          title="Reschedule to Next Monday 5PM"
                        >
                          {rescheduleLoading[todo.id] === 'nextMonday' ? '⏳' : 'M'}
                        </Button>
                        
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className={cn(
                            "h-6 w-6 sm:h-7 sm:w-7 p-0 text-xs font-medium text-purple-600 hover:bg-purple-50 transition-all shrink-0 rounded-sm",
                            rescheduleLoading[todo.id] === 'nextWeek' && "bg-purple-100 animate-pulse"
                          )}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const newDate = getQuickRescheduleDate('nextWeek');
                            handleReschedule(todo, newDate, 'nextWeek');
                          }}
                          disabled={rescheduleLoading[todo.id] === 'nextWeek'}
                          data-testid={`button-reschedule-week-${index}`}
                          title="Reschedule to 1 Week Later 5PM"
                        >
                          {rescheduleLoading[todo.id] === 'nextWeek' ? '⏳' : 'W'}
                        </Button>
                        
                        <TimeTrackingModal todoId={todo.id} todoTitle={todo.title}>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-6 w-6 sm:h-7 sm:w-7 p-0 text-xs font-medium text-teal-600 hover:bg-teal-50 transition-all shrink-0 rounded-sm"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            data-testid={`button-time-track-${index}`}
                            title="Track Time"
                          >
                            <Timer className="h-3.5 w-3.5" />
                          </Button>
                        </TimeTrackingModal>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        
        {/* Mobile Due Date Editor - Fixed positioning to prevent state resets */}
        {!isDesktop && editingDueDate && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setEditingDueDate(null)}>
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
              <div className="p-4">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold">Set Due Date</h3>
                  <Button variant="ghost" size="sm" onClick={() => setEditingDueDate(null)}>×</Button>
                </div>
                <div className="space-y-4">
                  <Calendar
                    mode="single"
                    selected={tempSelectedDate}
                    onSelect={setTempSelectedDate}
                    initialFocus
                    className="rounded-md border w-full"
                  />
                  <div className="space-y-3">
                    <div className="flex items-center space-x-2">
                      <Clock className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm font-medium">Time</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Select value={editingTime.hours} onValueChange={(value) => setEditingTime({...editingTime, hours: value})}>
                        <SelectTrigger className="w-16" data-testid="select-hours">
                          <SelectValue placeholder="--" />
                        </SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 12 }, (_, i) => (
                            <SelectItem key={i + 1} value={(i + 1).toString()}>
                              {(i + 1).toString().padStart(2, '0')}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <span>:</span>
                      <Select value={editingTime.minutes} onValueChange={(value) => setEditingTime({...editingTime, minutes: value})}>
                        <SelectTrigger className="w-16" data-testid="select-minutes">
                          <SelectValue placeholder="--" />
                        </SelectTrigger>
                        <SelectContent>
                          {["00", "15", "30", "45"].map((minute) => (
                            <SelectItem key={minute} value={minute}>
                              {minute}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Select value={editingTime.period} onValueChange={(value) => setEditingTime({...editingTime, period: value})}>
                        <SelectTrigger className="w-16" data-testid="select-period">
                          <SelectValue placeholder="--" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="AM">AM</SelectItem>
                          <SelectItem value="PM">PM</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="flex justify-between space-x-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (editingDueDate) {
                          updateTodoMutation.mutate({
                            todoId: editingDueDate,
                            updates: { dueDate: null },
                          });
                        }
                        setEditingDueDate(null);
                      }}
                      data-testid="button-remove-date"
                    >
                      Remove
                    </Button>
                    <div className="flex space-x-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditingDueDate(null)}
                        data-testid="button-cancel-date"
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          if (editingDueDate && tempSelectedDate) {
                            const selectedTodo = sortedTodos.find(t => t.id === editingDueDate);
                            if (selectedTodo) {
                              handleUpdateDueDate(selectedTodo, tempSelectedDate);
                            }
                          }
                          setEditingDueDate(null);
                        }}
                        disabled={!tempSelectedDate}
                        data-testid="button-save-date"
                      >
                        Save
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Recurring Todo Dialog */}
        {selectedTodoForRecurring && (
          <RecurringTodoDialog
            isOpen={recurringDialogOpen}
            onClose={() => {
              setRecurringDialogOpen(false);
              setSelectedTodoForRecurring(null);
            }}
            todo={selectedTodoForRecurring}
          />
        )}
      </CardContent>
    </Card>
  );
}
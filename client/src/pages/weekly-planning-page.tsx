import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { 
  DndContext, 
  DragEndEvent, 
  DragOverlay, 
  DragStartEvent,
  useDraggable,
  useDroppable,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors
} from "@dnd-kit/core";
import { format, startOfWeek, addDays, addWeeks, subWeeks, isSameDay, setHours, setMinutes, isWithinInterval, parseISO } from "date-fns";
import { ChevronLeft, ChevronRight, GripVertical, CheckCircle2, Circle, Clock, Target, Bug, Calendar as CalendarIcon, Flag, ListTodo, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import type { Todo, Goal, Issue } from "@shared/schema";

const HOURS = Array.from({ length: 18 }, (_, i) => i + 6);
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  type: 'google-calendar' | 'todo' | 'issue' | 'goal' | 'milestone';
  allDay?: boolean;
}

interface DraggableTodoProps {
  todo: Todo;
  isDragging?: boolean;
  goalName?: string;
}

function getPriorityBadge(priority: string | null | undefined) {
  switch (priority) {
    case 'high':
      return <Badge variant="destructive" className="text-[10px] px-1 py-0 h-4">High</Badge>;
    case 'medium':
      return <Badge variant="secondary" className="text-[10px] px-1 py-0 h-4 bg-yellow-500/20 text-yellow-700 dark:text-yellow-300">Med</Badge>;
    case 'low':
      return <Badge variant="secondary" className="text-[10px] px-1 py-0 h-4">Low</Badge>;
    default:
      return null;
  }
}

function DraggableTodo({ todo, isDragging, goalName }: DraggableTodoProps) {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: `todo-${todo.id}`,
    data: { todo },
  });

  const style = transform ? {
    transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
  } : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={`p-3 bg-card border rounded-lg cursor-grab active:cursor-grabbing transition-all ${
        isDragging ? 'opacity-50' : 'hover:border-primary/50 hover:shadow-sm'
      }`}
      data-testid={`draggable-todo-${todo.id}`}
    >
      <div className="flex items-start gap-2">
        <GripVertical className="h-4 w-4 text-muted-foreground mt-0.5 flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            {todo.status === 'completed' ? (
              <CheckCircle2 className="h-4 w-4 text-green-500 flex-shrink-0" />
            ) : (
              <Circle className="h-4 w-4 text-muted-foreground flex-shrink-0" />
            )}
            <span className={`text-sm font-medium truncate ${todo.status === 'completed' ? 'line-through text-muted-foreground' : ''}`}>
              {todo.title}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
            {getPriorityBadge(todo.priority)}
            {goalName && (
              <div className="flex items-center gap-1 text-[10px] text-green-600 dark:text-green-400">
                <Target className="h-3 w-3" />
                <span className="truncate max-w-[100px]">{goalName}</span>
              </div>
            )}
          </div>
          {todo.dueDate && (
            <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" />
              {format(new Date(todo.dueDate), "MMM d, h:mm a")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function getEventStyle(type: CalendarEvent['type']) {
  switch (type) {
    case 'google-calendar':
      return 'bg-blue-500/20 border-blue-500/40 text-blue-700 dark:text-blue-300';
    case 'todo':
      return 'bg-primary/10 border-primary/20';
    case 'issue':
      return 'bg-red-500/20 border-red-500/40 text-red-700 dark:text-red-300';
    case 'goal':
      return 'bg-green-500/20 border-green-500/40 text-green-700 dark:text-green-300';
    case 'milestone':
      return 'bg-purple-500/20 border-purple-500/40 text-purple-700 dark:text-purple-300';
    default:
      return 'bg-muted border-border';
  }
}

function getEventIcon(type: CalendarEvent['type']) {
  switch (type) {
    case 'google-calendar':
      return <CalendarIcon className="h-3 w-3 flex-shrink-0" />;
    case 'todo':
      return <CheckCircle2 className="h-3 w-3 flex-shrink-0" />;
    case 'issue':
      return <Bug className="h-3 w-3 flex-shrink-0" />;
    case 'goal':
      return <Target className="h-3 w-3 flex-shrink-0" />;
    case 'milestone':
      return <Flag className="h-3 w-3 flex-shrink-0" />;
    default:
      return null;
  }
}

interface DraggableCalendarItemProps {
  event: CalendarEvent;
  isDragging?: boolean;
}

function DraggableCalendarItem({ event, isDragging }: DraggableCalendarItemProps) {
  const isDraggable = event.type === 'google-calendar' || event.type === 'todo';
  
  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: event.id,
    data: { calendarEvent: event },
    disabled: !isDraggable,
  });

  const style = transform ? {
    transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
    zIndex: 50,
  } : undefined;

  return (
    <div
      ref={isDraggable ? setNodeRef : undefined}
      style={style}
      {...(isDraggable ? listeners : {})}
      {...(isDraggable ? attributes : {})}
      className={`px-1.5 py-0.5 border rounded text-xs truncate mb-0.5 flex items-center gap-1 ${getEventStyle(event.type)} ${
        isDraggable ? 'cursor-grab active:cursor-grabbing' : ''
      } ${isDragging ? 'opacity-50' : ''}`}
      data-testid={`calendar-item-${event.id}`}
      title={event.title}
    >
      {getEventIcon(event.type)}
      <span className="truncate">{event.title}</span>
    </div>
  );
}

function CalendarSlotItem({ event }: { event: CalendarEvent }) {
  return (
    <div
      className={`px-1.5 py-0.5 border rounded text-xs truncate mb-0.5 flex items-center gap-1 ${getEventStyle(event.type)}`}
      data-testid={`calendar-item-${event.id}`}
      title={event.title}
    >
      {getEventIcon(event.type)}
      <span className="truncate">{event.title}</span>
    </div>
  );
}

interface DroppableSlotProps {
  date: Date;
  hour: number;
  events: CalendarEvent[];
  activeEventId?: string | null;
}

function DroppableSlot({ date, hour, events, activeEventId }: DroppableSlotProps) {
  const slotId = `slot-${format(date, 'yyyy-MM-dd')}-${hour}`;
  const { setNodeRef, isOver } = useDroppable({
    id: slotId,
    data: { date, hour },
  });

  return (
    <div
      ref={setNodeRef}
      className={`min-h-[48px] border-b border-r border-border/50 p-0.5 transition-colors overflow-hidden ${
        isOver ? 'bg-primary/20 ring-2 ring-primary ring-inset' : 'hover:bg-muted/30'
      }`}
      data-testid={`droppable-slot-${slotId}`}
    >
      {events.slice(0, 3).map(event => (
        <DraggableCalendarItem 
          key={event.id} 
          event={event} 
          isDragging={activeEventId === event.id}
        />
      ))}
      {events.length > 3 && (
        <div className="text-xs text-muted-foreground pl-1">+{events.length - 3} more</div>
      )}
    </div>
  );
}

export default function WeeklyPlanningPage() {
  const { user } = useAuth();
  const { teams, selectedTeamId, handleTeamChange } = useTeam();
  const { toast } = useToast();
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 0 }));
  const [activeTodo, setActiveTodo] = useState<Todo | null>(null);
  const [activeCalendarEvent, setActiveCalendarEvent] = useState<CalendarEvent | null>(null);
  const [showIngredients, setShowIngredients] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  const weekEnd = useMemo(() => addDays(weekStart, 7), [weekStart]);
  const calendarFetchEnd = useMemo(() => addWeeks(weekStart, 4), [weekStart]);

  const { data: todos = [], isLoading: isTodosLoading } = useQuery<Todo[]>({
    queryKey: ["/api/users", user?.id, "todos"],
    queryFn: async () => {
      if (!user?.id) return [];
      const response = await fetch(`/api/users/${user.id}/todos`);
      if (!response.ok) throw new Error("Failed to fetch todos");
      return response.json();
    },
    enabled: !!user?.id,
  });

  const { data: goals = [] } = useQuery<Goal[]>({
    queryKey: ["/api/users", user?.id, "goals"],
    queryFn: async () => {
      if (!user?.id) return [];
      const response = await fetch(`/api/users/${user.id}/goals`);
      if (!response.ok) throw new Error("Failed to fetch goals");
      return response.json();
    },
    enabled: !!user?.id,
  });

  const { data: issues = [] } = useQuery<Issue[]>({
    queryKey: ["/api/users/assigned-issues"],
    queryFn: async () => {
      const response = await fetch("/api/users/assigned-issues");
      if (!response.ok) throw new Error("Failed to fetch issues");
      return response.json();
    },
  });

  const { data: googleCalendarConnection } = useQuery({
    queryKey: ["/api/google-calendar/connection"],
  });

  const { data: googleCalendarEvents = { events: [] } } = useQuery<{ events: any[] }>({
    queryKey: ["/api/google-calendar/events", weekStart.toISOString(), calendarFetchEnd.toISOString()],
    queryFn: async () => {
      const params = new URLSearchParams({
        startDate: weekStart.toISOString(),
        endDate: calendarFetchEnd.toISOString(),
      });
      const response = await fetch(`/api/google-calendar/events?${params}`);
      if (!response.ok) throw new Error("Failed to fetch calendar events");
      return response.json();
    },
    enabled: !!(googleCalendarConnection as any)?.connected,
  });

  const updateTodoMutation = useMutation({
    mutationFn: async ({ todoId, dueDate }: { todoId: number | string; dueDate: string }) => {
      return apiRequest("PATCH", `/api/todos/${todoId}`, { dueDate });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users", user?.id, "todos"] });
      toast({
        title: "Todo scheduled",
        description: "The todo has been scheduled to the selected time.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update todo due date.",
        variant: "destructive",
      });
    },
  });

  const updateGoogleCalendarEventMutation = useMutation({
    mutationFn: async ({ eventId, startDateTime, endDateTime }: { eventId: string; startDateTime: string; endDateTime: string }) => {
      return apiRequest("PATCH", `/api/google-calendar/events/${eventId}`, { startDateTime, endDateTime });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/google-calendar/events"] });
      toast({
        title: "Event rescheduled",
        description: "The calendar event has been moved to the new time.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update calendar event.",
        variant: "destructive",
      });
    },
  });

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  }, [weekStart]);

  const goalsMap = useMemo(() => {
    const map = new Map<string, string>();
    goals.forEach(goal => {
      map.set(goal.id, goal.title);
    });
    return map;
  }, [goals]);

  const unscheduledTodos = useMemo(() => {
    return todos.filter(todo => !todo.dueDate && todo.status !== 'completed');
  }, [todos]);

  const allCalendarEvents = useMemo(() => {
    const events: CalendarEvent[] = [];

    todos.forEach(todo => {
      if (todo.dueDate) {
        events.push({
          id: `todo-${todo.id}`,
          title: todo.title,
          start: todo.dueDate as string,
          end: todo.dueDate as string,
          type: 'todo',
        });
      }
    });

    goals.forEach(goal => {
      if (goal.targetDate) {
        events.push({
          id: `goal-${goal.id}`,
          title: goal.title,
          start: goal.targetDate as string,
          end: goal.targetDate as string,
          type: 'goal',
        });
      }
    });

    issues.forEach(issue => {
      if (issue.dueDate) {
        events.push({
          id: `issue-${issue.id}`,
          title: issue.title,
          start: issue.dueDate as string,
          end: issue.dueDate as string,
          type: 'issue',
        });
      }
    });

    (googleCalendarEvents.events || []).forEach((event: any) => {
      if (event.start) {
        const startStr = typeof event.start === 'string' ? event.start : event.start.dateTime || event.start.date;
        const endStr = event.end ? (typeof event.end === 'string' ? event.end : event.end.dateTime || event.end.date) : startStr;
        events.push({
          id: `gcal-${event.id}`,
          title: event.title || event.summary || 'Untitled',
          start: startStr,
          end: endStr,
          type: 'google-calendar',
          allDay: !startStr.includes('T'),
        });
      }
    });

    return events;
  }, [todos, goals, issues, googleCalendarEvents.events]);

  const eventsMap = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    
    allCalendarEvents.forEach(event => {
      try {
        const startDate = new Date(event.start);
        if (isNaN(startDate.getTime())) return;
        
        // Check if the date has a time component (contains 'T' for ISO format)
        const hasTime = typeof event.start === 'string' && event.start.includes('T');
        const dateKey = format(startDate, 'yyyy-MM-dd');
        
        // For all-day events or dates without time, put in the "all-day" row
        if (!hasTime || event.allDay) {
          const key = `${dateKey}-allday`;
          if (!map.has(key)) {
            map.set(key, []);
          }
          map.get(key)!.push(event);
        } else {
          // For timed events, use the actual hour
          const eventHour = startDate.getHours();
          const hour = eventHour >= 6 && eventHour <= 23 ? eventHour : 6;
          const key = `${dateKey}-${hour}`;
          if (!map.has(key)) {
            map.set(key, []);
          }
          map.get(key)!.push(event);
        }
      } catch (e) {
      }
    });
    
    return map;
  }, [allCalendarEvents]);

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const todoData = active.data.current?.todo as Todo | undefined;
    const calendarEventData = active.data.current?.calendarEvent as CalendarEvent | undefined;
    
    if (todoData) {
      setActiveTodo(todoData);
    } else if (calendarEventData) {
      setActiveCalendarEvent(calendarEventData);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveTodo(null);
    setActiveCalendarEvent(null);

    if (!over) return;

    const todoData = active.data.current?.todo as Todo | undefined;
    const calendarEventData = active.data.current?.calendarEvent as CalendarEvent | undefined;
    const slotData = over.data.current as { date: Date; hour: number } | undefined;

    if (todoData && slotData) {
      const newDueDate = setMinutes(setHours(slotData.date, slotData.hour), 0);
      updateTodoMutation.mutate({
        todoId: todoData.id,
        dueDate: newDueDate.toISOString(),
      });
    } else if (calendarEventData && slotData) {
      // Handle Google Calendar event or scheduled todo from calendar
      if (calendarEventData.type === 'google-calendar') {
        // Extract the original event ID (remove 'gcal-' prefix)
        const originalEventId = calendarEventData.id.replace('gcal-', '');
        
        // Calculate original duration
        const originalStart = new Date(calendarEventData.start);
        const originalEnd = new Date(calendarEventData.end);
        const durationMs = originalEnd.getTime() - originalStart.getTime();
        
        // Create new start and end times preserving duration
        const newStart = setMinutes(setHours(slotData.date, slotData.hour), 0);
        const newEnd = new Date(newStart.getTime() + durationMs);
        
        updateGoogleCalendarEventMutation.mutate({
          eventId: originalEventId,
          startDateTime: newStart.toISOString(),
          endDateTime: newEnd.toISOString(),
        });
      } else if (calendarEventData.type === 'todo') {
        // Handle moving a scheduled todo
        const todoId = calendarEventData.id.replace('todo-', '');
        const newDueDate = setMinutes(setHours(slotData.date, slotData.hour), 0);
        updateTodoMutation.mutate({
          todoId,
          dueDate: newDueDate.toISOString(),
        });
      }
    }
  };

  const navigateWeek = (direction: 'prev' | 'next') => {
    setWeekStart(current => 
      direction === 'next' ? addWeeks(current, 1) : subWeeks(current, 1)
    );
  };

  const goToCurrentWeek = () => {
    setWeekStart(startOfWeek(new Date(), { weekStartsOn: 0 }));
  };

  return (
    <div className="flex h-screen bg-background">
      <Sidebar 
        user={user}
        teams={teams ?? []}
        selectedTeamId={selectedTeamId}
        onTeamChange={handleTeamChange}
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
        />
        <main className="flex-1 overflow-hidden p-2 sm:p-4">
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <div className="flex h-full gap-2 sm:gap-4 relative">
              {/* Mobile Ingredients Toggle Button */}
              <Button
                variant="outline"
                size="sm"
                className="lg:hidden fixed bottom-4 right-4 z-50 shadow-lg"
                onClick={() => setShowIngredients(!showIngredients)}
                data-testid="button-toggle-ingredients"
              >
                <ListTodo className="h-4 w-4 mr-2" />
                Todos ({unscheduledTodos.length})
              </Button>

              {/* Ingredients Panel - Slide-over on mobile, fixed on desktop */}
              <div className={`
                fixed lg:relative inset-0 lg:inset-auto z-40 lg:z-auto
                transform transition-transform duration-300 ease-in-out
                ${showIngredients ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
              `}>
                {/* Mobile overlay backdrop */}
                {showIngredients && (
                  <div 
                    className="absolute inset-0 bg-black/50 lg:hidden"
                    onClick={() => setShowIngredients(false)}
                  />
                )}
                <Card className="w-[85vw] sm:w-80 h-full lg:h-auto flex-shrink-0 flex flex-col relative z-10 max-h-screen lg:max-h-none">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="flex items-center gap-2">
                        <span data-testid="text-ingredients-title">Ingredients</span>
                        <Badge variant="secondary" data-testid="badge-todo-count">
                          {unscheduledTodos.length}
                        </Badge>
                      </CardTitle>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="lg:hidden h-8 w-8"
                        onClick={() => setShowIngredients(false)}
                        data-testid="button-close-ingredients"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Drag todos to schedule them
                    </p>
                  </CardHeader>
                  <CardContent className="flex-1 overflow-hidden p-0">
                    <ScrollArea className="h-full px-4 pb-4">
                      <div className="space-y-2">
                        {isTodosLoading ? (
                          <div className="text-center text-muted-foreground py-4">
                            Loading todos...
                          </div>
                        ) : unscheduledTodos.length === 0 ? (
                          <div className="text-center text-muted-foreground py-4">
                            No unscheduled todos
                          </div>
                        ) : (
                          unscheduledTodos.map(todo => (
                            <DraggableTodo 
                              key={todo.id} 
                              todo={todo}
                              isDragging={activeTodo?.id === todo.id}
                              goalName={todo.goalId ? goalsMap.get(todo.goalId) : undefined}
                            />
                          ))
                        )}
                      </div>
                    </ScrollArea>
                  </CardContent>
                </Card>
              </div>

              <Card className="flex-1 flex flex-col overflow-hidden min-w-0">
                <CardHeader className="pb-2 sm:pb-3 flex-shrink-0 px-3 sm:px-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
                    <div className="min-w-0">
                      <CardTitle className="text-base sm:text-lg" data-testid="text-week-title">
                        Your Perfect Week
                      </CardTitle>
                      <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                        {format(weekStart, "MMM d")} - {format(addDays(weekStart, 6), "MMM d, yyyy")}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 w-8 p-0 sm:h-9 sm:w-auto sm:px-3"
                        onClick={() => navigateWeek('prev')}
                        data-testid="button-prev-week"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 px-2 sm:h-9 sm:px-3"
                        onClick={goToCurrentWeek}
                        data-testid="button-today"
                      >
                        Today
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 w-8 p-0 sm:h-9 sm:w-auto sm:px-3"
                        onClick={() => navigateWeek('next')}
                        data-testid="button-next-week"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  {/* Legend - hidden on mobile, shown on larger screens */}
                  <div className="hidden sm:flex items-center gap-3 mt-2 text-xs">
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-3 rounded bg-blue-500/30 border border-blue-500/50" />
                      <span className="text-muted-foreground">Calendar</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-3 rounded bg-primary/30 border border-primary/50" />
                      <span className="text-muted-foreground">Todos</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-3 rounded bg-red-500/30 border border-red-500/50" />
                      <span className="text-muted-foreground">Issues</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-3 rounded bg-green-500/30 border border-green-500/50" />
                      <span className="text-muted-foreground">Goals</span>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="flex-1 overflow-hidden p-0">
                  <div className="h-full overflow-auto">
                    <div className="min-w-[500px] sm:min-w-[700px]">
                      <div className="grid grid-cols-8 sticky top-0 bg-background z-10 border-b">
                        <div className="p-1 sm:p-2 text-center text-[10px] sm:text-xs font-medium text-muted-foreground border-r w-10 sm:w-auto">
                          
                        </div>
                        {weekDays.map((day, idx) => (
                          <div
                            key={idx}
                            className={`p-1 sm:p-2 text-center border-r ${
                              isSameDay(day, new Date()) ? 'bg-primary/10' : ''
                            }`}
                            data-testid={`day-header-${idx}`}
                          >
                            <div className="text-[10px] sm:text-xs font-medium text-muted-foreground">
                              {DAYS[idx].substring(0, 1)}
                              <span className="hidden sm:inline">{DAYS[idx].substring(1)}</span>
                            </div>
                            <div className={`text-sm sm:text-lg font-semibold ${
                              isSameDay(day, new Date()) ? 'text-primary' : ''
                            }`}>
                              {format(day, "d")}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* All Day Row */}
                      <div className="grid grid-cols-8 border-b-2 border-border">
                        <div className="p-1 sm:p-2 text-[10px] sm:text-xs text-muted-foreground text-right border-r sticky left-0 bg-muted/30 font-medium w-10 sm:w-auto">
                          <span className="hidden sm:inline">All Day</span>
                          <span className="sm:hidden">All</span>
                        </div>
                        {weekDays.map((day, dayIdx) => {
                          const slotKey = `${format(day, 'yyyy-MM-dd')}-allday`;
                          const slotEvents = eventsMap.get(slotKey) || [];
                          return (
                            <div
                              key={`allday-${dayIdx}`}
                              className={`min-h-[60px] border-r p-1 overflow-hidden ${
                                isSameDay(day, new Date()) ? 'bg-primary/5' : 'bg-muted/20'
                              }`}
                              data-testid={`allday-slot-${dayIdx}`}
                            >
                              {slotEvents.slice(0, 4).map(event => (
                                <CalendarSlotItem key={event.id} event={event} />
                              ))}
                              {slotEvents.length > 4 && (
                                <div className="text-xs text-muted-foreground pl-1">+{slotEvents.length - 4} more</div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Timed Slots */}
                      <div className="grid grid-cols-8">
                        {HOURS.map(hour => (
                          <div key={hour} className="contents">
                            <div className="p-1 sm:p-2 text-[10px] sm:text-xs text-muted-foreground text-right border-r border-b sticky left-0 bg-background w-10 sm:w-auto">
                              {hour === 12 ? '12' : hour > 12 ? `${hour - 12}` : `${hour}`}
                              <span className="hidden sm:inline">{hour >= 12 ? 'pm' : 'am'}</span>
                              <span className="sm:hidden text-[8px]">{hour >= 12 ? 'p' : 'a'}</span>
                            </div>
                            {weekDays.map((day, dayIdx) => {
                              const slotKey = `${format(day, 'yyyy-MM-dd')}-${hour}`;
                              const slotEvents = eventsMap.get(slotKey) || [];
                              return (
                                <DroppableSlot
                                  key={`${dayIdx}-${hour}`}
                                  date={day}
                                  hour={hour}
                                  events={slotEvents}
                                  activeEventId={activeCalendarEvent?.id}
                                />
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <DragOverlay>
              {activeTodo ? (
                <div className="p-3 bg-card border rounded-lg shadow-lg opacity-90 w-64">
                  <div className="flex items-center gap-2">
                    <Circle className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium truncate">{activeTodo.title}</span>
                  </div>
                </div>
              ) : activeCalendarEvent ? (
                <div className={`px-2 py-1 border rounded shadow-lg opacity-90 flex items-center gap-1 ${getEventStyle(activeCalendarEvent.type)}`}>
                  {getEventIcon(activeCalendarEvent.type)}
                  <span className="text-sm truncate">{activeCalendarEvent.title}</span>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        </main>
      </div>
    </div>
  );
}

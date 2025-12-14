import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, ExternalLink, MapPin, Video, Clock, X, Edit2, GripVertical, CheckCircle2, Target, AlertCircle } from "lucide-react";
import { format, startOfMonth, endOfMonth, startOfDay, endOfDay, getHours, getMinutes, isSameDay, addDays, subDays } from "date-fns";
import { cn } from "@/lib/utils";
import { Link, useLocation } from "wouter";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { DndContext, DragEndEvent, DragStartEvent, DragOverlay, useDraggable, useDroppable, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";

interface CalendarEvent {
  id: string;
  title: string;
  type: 'todo' | 'goal' | 'issue' | 'milestone' | 'google-calendar';
  date: Date;
  dueDate?: string;
  startDate?: string;
  priority?: string;
  status?: string;
  isUndated?: boolean;
  startTime?: Date;
  endTime?: Date;
  allDay?: boolean;
  isReadOnly?: boolean;
  location?: string;
  description?: string;
  htmlLink?: string;
}

interface UserCalendarData {
  todos: any[];
  goals: any[];
  issues: any[];
  milestones: any[];
}

interface GoogleCalendarConnection {
  connected: boolean;
  userEmail?: string;
}

interface GoogleCalendarEvent {
  id: string;
  title?: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start?: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  } | string;
  end?: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  } | string;
}

interface CalendarDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

function DraggableEvent({ event, children, isAllDay }: { event: CalendarEvent; children: React.ReactNode; isAllDay?: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: event.id,
    data: { event, isAllDay },
    disabled: event.type === 'google-calendar',
  });

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      style={{ opacity: isDragging ? 0.5 : 1 }}
      className="relative"
    >
      {event.type !== 'google-calendar' && (
        <div
          {...listeners}
          className="absolute left-0 top-0 bottom-0 w-6 flex items-center justify-center cursor-grab active:cursor-grabbing z-10"
        >
          <GripVertical className="h-3 w-3 text-white/60" />
        </div>
      )}
      {children}
    </div>
  );
}

function DroppableTimeSlot({ hour, children }: { hour: number; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({
    id: `time-slot-${hour}`,
    data: { hour },
  });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "absolute left-0 right-0 border-t border-border/50 transition-colors",
        isOver && "bg-primary/10"
      )}
      style={{ top: `${(hour - 6) * 60}px`, height: '60px' }}
    >
      {children}
    </div>
  );
}

export default function CalendarDrawer({ isOpen, onClose }: CalendarDrawerProps) {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [currentDate, setCurrentDate] = useState(new Date());
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [editDueDate, setEditDueDate] = useState("");
  const [editStartTime, setEditStartTime] = useState("");
  const [editEndTime, setEditEndTime] = useState("");
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const { toast } = useToast();

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  const { data: calendarData, isLoading } = useQuery<UserCalendarData>({
    queryKey: ["/api/users/calendar-data"],
    enabled: !!user?.id && isOpen,
  });

  const { data: googleCalendarConnection } = useQuery<GoogleCalendarConnection>({
    queryKey: ["/api/google-calendar/connection"],
    enabled: !!user?.id && isOpen,
    staleTime: 0,
  });

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const { data: googleCalendarEventsData } = useQuery<{events: GoogleCalendarEvent[]}>({
    queryKey: ["/api/google-calendar/events", monthStart.toISOString(), monthEnd.toISOString()],
    queryFn: async () => {
      const params = new URLSearchParams({
        startDate: monthStart.toISOString(),
        endDate: monthEnd.toISOString()
      });
      const response = await fetch(`/api/google-calendar/events?${params}`);
      if (!response.ok) {
        throw new Error(`Failed to fetch Google Calendar events: ${response.status}`);
      }
      return response.json();
    },
    enabled: !!user?.id && !!googleCalendarConnection?.connected && isOpen,
  });

  const googleCalendarEvents = googleCalendarEventsData?.events || [];

  const updateTodoMutation = useMutation({
    mutationFn: async ({ id, dueDate }: { id: string; dueDate: string }) => {
      return apiRequest("PATCH", `/api/todos/${id}`, { dueDate });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users/calendar-data"] });
      toast({ title: "Todo updated", description: "Due date has been changed." });
      setSelectedEvent(null);
      setIsEditMode(false);
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update todo.", variant: "destructive" });
    },
  });

  const updateIssueMutation = useMutation({
    mutationFn: async ({ id, dueDate }: { id: string; dueDate: string }) => {
      return apiRequest("PATCH", `/api/issues/${id}`, { dueDate });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users/calendar-data"] });
      toast({ title: "Issue updated", description: "Due date has been changed." });
      setSelectedEvent(null);
      setIsEditMode(false);
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update issue.", variant: "destructive" });
    },
  });

  const updateGoalMutation = useMutation({
    mutationFn: async ({ id, dueDate }: { id: string; dueDate: string }) => {
      return apiRequest("PATCH", `/api/goals/${id}`, { dueDate });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users/calendar-data"] });
      toast({ title: "Goal updated", description: "Due date has been changed." });
      setSelectedEvent(null);
      setIsEditMode(false);
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update goal.", variant: "destructive" });
    },
  });

  useEffect(() => {
    if (isOpen && isSameDay(currentDate, new Date()) && scrollContainerRef.current) {
      const now = new Date();
      const nowHour = getHours(now);
      const nowMinute = getMinutes(now);
      
      if (nowHour >= 6 && nowHour <= 22) {
        const currentTimeTop = ((nowHour - 6) * 60 + nowMinute);
        const scrollTo = Math.max(0, currentTimeTop - 120);
        
        setTimeout(() => {
          if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTo({
              top: scrollTo,
              behavior: 'smooth'
            });
          }
        }, 100);
      }
    }
  }, [isOpen, currentDate]);

  const parseEventDate = (dateString: string): Date => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
      return new Date(`${dateString}T12:00:00`);
    }
    return new Date(dateString);
  };

  const getCalendarEvents = (): CalendarEvent[] => {
    if (!calendarData) return [];
    
    const events: CalendarEvent[] = [];
    
    if (googleCalendarEvents && Array.isArray(googleCalendarEvents)) {
      googleCalendarEvents.forEach(googleEvent => {
        try {
          let startTime: Date | null = null;
          if (typeof googleEvent.start === 'object' && googleEvent.start?.dateTime) {
            startTime = new Date(googleEvent.start.dateTime);
          } else if (typeof googleEvent.start === 'object' && googleEvent.start?.date) {
            startTime = new Date(`${googleEvent.start.date}T00:00:00`);
          } else if (typeof googleEvent.start === 'string') {
            if (/^\d{4}-\d{2}-\d{2}$/.test(googleEvent.start)) {
              startTime = new Date(`${googleEvent.start}T00:00:00`);
            } else {
              startTime = new Date(googleEvent.start);
            }
          }
          
          let endTime: Date | null = null;
          if (typeof googleEvent.end === 'object' && googleEvent.end?.dateTime) {
            endTime = new Date(googleEvent.end.dateTime);
          } else if (typeof googleEvent.end === 'object' && googleEvent.end?.date) {
            const exclusiveEndDate = new Date(`${googleEvent.end.date}T12:00:00`);
            endTime = new Date(exclusiveEndDate.getTime() - 24 * 60 * 60 * 1000);
            endTime.setHours(23, 59, 59, 999);
          } else if (typeof googleEvent.end === 'string') {
            if (/^\d{4}-\d{2}-\d{2}$/.test(googleEvent.end)) {
              const exclusiveEndDate = new Date(`${googleEvent.end}T12:00:00`);
              endTime = new Date(exclusiveEndDate.getTime() - 24 * 60 * 60 * 1000);
              endTime.setHours(23, 59, 59, 999);
            } else {
              endTime = new Date(googleEvent.end);
            }
          }
          
          if (startTime && !isNaN(startTime.getTime())) {
            const isAllDay = (typeof googleEvent.start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(googleEvent.start)) ||
                            (typeof googleEvent.start === 'object' && googleEvent.start?.date && !googleEvent.start?.dateTime);
            
            events.push({
              id: `google-${googleEvent.id}`,
              title: googleEvent.title || googleEvent.summary || 'Untitled Event',
              type: "google-calendar",
              date: startTime,
              startTime: startTime,
              endTime: endTime && !isNaN(endTime.getTime()) ? endTime : startTime,
              allDay: !!isAllDay,
              isReadOnly: true,
              location: googleEvent.location,
              description: googleEvent.description,
              htmlLink: googleEvent.htmlLink
            });
          }
        } catch (error) {
          console.warn('Failed to process Google Calendar event:', googleEvent, error);
        }
      });
    }
    
    calendarData.todos?.forEach(todo => {
      if (todo.dueDate) {
        events.push({
          id: `todo-${todo.id}`,
          title: todo.title,
          type: 'todo',
          date: parseEventDate(todo.dueDate),
          dueDate: todo.dueDate,
          priority: todo.priority,
          status: todo.status
        });
      } else if (todo.startDate) {
        events.push({
          id: `todo-start-${todo.id}`,
          title: todo.title,
          type: 'todo', 
          date: parseEventDate(todo.startDate),
          startDate: todo.startDate,
          priority: todo.priority,
          status: todo.status
        });
      }
    });

    calendarData.goals?.forEach(goal => {
      if (goal.dueDate) {
        events.push({
          id: `goal-${goal.id}`,
          title: goal.title,
          type: 'goal',
          date: parseEventDate(goal.dueDate),
          dueDate: goal.dueDate,
          status: goal.status
        });
      }
    });

    calendarData.issues?.forEach(issue => {
      if (issue.dueDate) {
        events.push({
          id: `issue-${issue.id}`,
          title: issue.title,
          type: 'issue',
          date: parseEventDate(issue.dueDate),
          dueDate: issue.dueDate,
          priority: issue.priority,
          status: issue.status
        });
      }
    });

    return events.sort((a, b) => a.date.getTime() - b.date.getTime());
  };

  const events = getCalendarEvents();

  const getDayEvents = () => {
    const dayStart = startOfDay(currentDate);
    const dayEnd = endOfDay(currentDate);
    const today = startOfDay(new Date());
    const isToday = isSameDay(currentDate, new Date());
    
    const filtered = events.filter(event => {
      if (event.type === 'google-calendar' && event.startTime && event.endTime) {
        return event.startTime < dayEnd && event.endTime > dayStart;
      }
      
      if (event.date >= dayStart && event.date <= dayEnd) {
        return true;
      }
      
      if (isToday && event.type === 'todo') {
        if (event.dueDate && isSameDay(parseEventDate(event.dueDate), today)) {
          return true;
        }
        if (event.dueDate && parseEventDate(event.dueDate) < today) {
          return true;
        }
      }
      
      return false;
    });
    
    if (isToday && calendarData?.todos) {
      const undatedTodos = calendarData.todos.filter(todo => 
        !todo.dueDate && !todo.startDate && todo.status !== 'completed'
      );
      
      undatedTodos.forEach(todo => {
        const noonToday = new Date(today);
        noonToday.setHours(12, 0, 0, 0);
        
        filtered.push({
          id: `todo-undated-${todo.id}`,
          title: `${todo.title} (no due date)`,
          type: 'todo',
          date: noonToday,
          priority: todo.priority,
          status: todo.status,
          isUndated: true
        });
      });
    }
    
    return filtered.sort((a, b) => a.date.getTime() - b.date.getTime());
  };

  const isAllDayEvent = (event: CalendarEvent) => {
    if (event.allDay === true) return true;
    const dueDateIsDateOnly = event.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(event.dueDate);
    const startDateIsDateOnly = event.startDate && /^\d{4}-\d{2}-\d{2}$/.test(event.startDate);
    return dueDateIsDateOnly || startDateIsDateOnly;
  };

  const extractEntityId = (eventId: string): string => {
    if (eventId.startsWith('todo-undated-')) return eventId.replace('todo-undated-', '');
    if (eventId.startsWith('todo-start-')) return eventId.replace('todo-start-', '');
    if (eventId.startsWith('todo-')) return eventId.replace('todo-', '');
    if (eventId.startsWith('goal-start-')) return eventId.replace('goal-start-', '');
    if (eventId.startsWith('goal-')) return eventId.replace('goal-', '');
    if (eventId.startsWith('issue-created-')) return eventId.replace('issue-created-', '');
    if (eventId.startsWith('issue-')) return eventId.replace('issue-', '');
    if (eventId.startsWith('milestone-')) return eventId.replace('milestone-', '');
    return eventId;
  };

  const handleEventClick = (event: CalendarEvent) => {
    setSelectedEvent(event);
    setIsEditMode(false);
    if (event.dueDate) {
      setEditDueDate(event.dueDate.split('T')[0]);
    } else if (event.startDate) {
      setEditDueDate(event.startDate.split('T')[0]);
    } else {
      setEditDueDate(format(event.date, 'yyyy-MM-dd'));
    }
    if (event.startTime) {
      setEditStartTime(format(event.startTime, 'HH:mm'));
    } else {
      setEditStartTime("");
    }
    if (event.endTime) {
      setEditEndTime(format(event.endTime, 'HH:mm'));
    } else {
      setEditEndTime("");
    }
  };

  const handleViewDetails = () => {
    if (!selectedEvent) return;
    
    if (selectedEvent.type === 'google-calendar') {
      if (selectedEvent.htmlLink) {
        window.open(selectedEvent.htmlLink, '_blank');
      }
      return;
    }
    
    const originalId = extractEntityId(selectedEvent.id);
    setSelectedEvent(null);
    onClose();
    
    switch (selectedEvent.type) {
      case 'todo':
        setLocation(`/todos/${originalId}`);
        break;
      case 'goal':
        setLocation(`/goals/${originalId}`);
        break;
      case 'issue':
        setLocation(`/issues/${originalId}`);
        break;
    }
  };

  const handleSaveChanges = () => {
    if (!selectedEvent || !editDueDate) return;
    
    const originalId = extractEntityId(selectedEvent.id);
    
    let finalDueDate = editDueDate;
    if (editStartTime) {
      finalDueDate = `${editDueDate}T${editStartTime}:00`;
    }
    
    switch (selectedEvent.type) {
      case 'todo':
        updateTodoMutation.mutate({ id: originalId, dueDate: finalDueDate });
        break;
      case 'goal':
        updateGoalMutation.mutate({ id: originalId, dueDate: finalDueDate });
        break;
      case 'issue':
        updateIssueMutation.mutate({ id: originalId, dueDate: finalDueDate });
        break;
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragId(null);
    
    const { active, over } = event;
    if (!over || !active.data.current) return;
    
    const draggedEvent = active.data.current.event as CalendarEvent;
    if (draggedEvent.type === 'google-calendar') return;
    
    const overId = over.id as string;
    
    if (overId.startsWith('time-slot-')) {
      const newDate = new Date(currentDate);
      newDate.setHours(12, 0, 0, 0);
      const newDueDate = format(newDate, 'yyyy-MM-dd');
      
      const existingDueDate = draggedEvent.dueDate?.split('T')[0] || draggedEvent.startDate?.split('T')[0];
      if (existingDueDate === newDueDate && !draggedEvent.isUndated) {
        toast({ title: "No change", description: "Navigate to a different day to reschedule." });
        return;
      }
      
      const originalId = extractEntityId(draggedEvent.id);
      const formattedDate = format(newDate, 'MMM d, yyyy');
      
      switch (draggedEvent.type) {
        case 'todo':
          updateTodoMutation.mutate({ id: originalId, dueDate: newDueDate }, {
            onSuccess: () => toast({ title: "Todo rescheduled", description: `Moved to ${formattedDate}` })
          });
          break;
        case 'goal':
          updateGoalMutation.mutate({ id: originalId, dueDate: newDueDate }, {
            onSuccess: () => toast({ title: "Goal rescheduled", description: `Moved to ${formattedDate}` })
          });
          break;
        case 'issue':
          updateIssueMutation.mutate({ id: originalId, dueDate: newDueDate }, {
            onSuccess: () => toast({ title: "Issue rescheduled", description: `Moved to ${formattedDate}` })
          });
          break;
      }
    }
  };

  const generateTimeSlots = () => {
    const slots = [];
    for (let hour = 6; hour <= 22; hour++) {
      slots.push(hour);
    }
    return slots;
  };

  const getEventPosition = (event: CalendarEvent) => {
    const eventStart = event.startTime || new Date(event.date);
    const hours = getHours(eventStart);
    const minutes = getMinutes(eventStart);
    
    const topPosition = ((hours - 6) * 60 + minutes);
    const clampedTop = Math.max(0, Math.min(topPosition, 960 - 30));
    
    let eventHeight = 60;
    
    if (event.startTime && event.endTime) {
      const durationMs = event.endTime.getTime() - event.startTime.getTime();
      const durationMinutes = durationMs / (1000 * 60);
      eventHeight = Math.max(28, durationMinutes);
    }
    
    return {
      top: clampedTop,
      height: Math.max(28, eventHeight - 2)
    };
  };

  const getEventTypeColor = (type: string) => {
    switch (type) {
      case 'todo': return 'bg-amber-500';
      case 'goal': return 'bg-orange-500';
      case 'issue': return 'bg-red-500';
      case 'milestone': return 'bg-purple-500';
      case 'google-calendar': return 'bg-blue-500';
      default: return 'bg-gray-500';
    }
  };

  const getEventTypeIcon = (type: string) => {
    switch (type) {
      case 'todo': return CheckCircle2;
      case 'goal': return Target;
      case 'issue': return AlertCircle;
      case 'google-calendar': return CalendarIcon;
      default: return CalendarIcon;
    }
  };

  const getMeetingLink = (event: CalendarEvent): string | null => {
    if (event.location) {
      const urlMatch = event.location.match(/https?:\/\/[^\s]+/);
      if (urlMatch) return urlMatch[0];
    }
    if (event.description) {
      const meetingPatterns = [
        /https:\/\/meet\.google\.com\/[^\s<"]+/,
        /https:\/\/[^\s]*zoom\.us\/[^\s<"]+/,
        /https:\/\/teams\.microsoft\.com\/[^\s<"]+/,
      ];
      for (const pattern of meetingPatterns) {
        const match = event.description.match(pattern);
        if (match) return match[0];
      }
    }
    return null;
  };

  const dayEvents = getDayEvents();
  const timeSlots = generateTimeSlots();
  const allDayEvents = dayEvents.filter(isAllDayEvent);
  const timedEvents = dayEvents.filter(e => !isAllDayEvent(e));
  const draggedEvent = activeDragId ? events.find(e => e.id === activeDragId) : null;

  return (
    <>
      <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <SheetContent side="right" className="w-[350px] sm:w-[400px] p-0 flex flex-col top-[57px] h-[calc(100vh-57px)]">
          <SheetHeader className="p-4 border-b">
            <SheetTitle className="flex items-center gap-2">
              <CalendarIcon className="h-5 w-5 text-amber-600" />
              Today's Calendar
            </SheetTitle>
            <SheetDescription className="sr-only">
              View your calendar events for today
            </SheetDescription>
          </SheetHeader>
          
          <div className="flex items-center justify-between px-4 py-2 border-b">
            <Button 
              variant="ghost" 
              size="sm"
              onClick={() => setCurrentDate(subDays(currentDate, 1))}
              data-testid="button-drawer-prev-day"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="flex flex-col items-center">
              <h3 className="font-semibold text-sm">
                {format(currentDate, "EEEE, MMMM d")}
              </h3>
              {!isSameDay(currentDate, new Date()) && (
                <Button
                  variant="link"
                  size="sm"
                  className="h-auto p-0 text-xs text-muted-foreground"
                  onClick={() => setCurrentDate(new Date())}
                  data-testid="button-drawer-go-to-today"
                >
                  Go to Today
                </Button>
              )}
            </div>
            <Button 
              variant="ghost" 
              size="sm"
              onClick={() => setCurrentDate(addDays(currentDate, 1))}
              data-testid="button-drawer-next-day"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex-1 overflow-hidden flex flex-col">
            {isLoading ? (
              <div className="p-4">
                <Skeleton className="h-full w-full min-h-[200px]" />
              </div>
            ) : (
              <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
                <>
                  {allDayEvents.length > 0 && (
                    <div className="p-3 border-b bg-gradient-to-r from-orange-50 to-amber-50 dark:from-orange-950/20 dark:to-amber-950/20">
                      <div className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-2">
                        <span>All Day / Tasks</span>
                        <Badge variant="secondary" className="text-xs">{allDayEvents.length}</Badge>
                      </div>
                      <div className="space-y-1 max-h-28 overflow-y-auto">
                        {allDayEvents.map((event) => (
                          <DraggableEvent key={event.id} event={event} isAllDay>
                            <div
                              className={cn(
                                "rounded-md p-2 text-xs font-medium text-white cursor-pointer hover:opacity-90 transition-opacity pl-6",
                                getEventTypeColor(event.type)
                              )}
                              onClick={() => handleEventClick(event)}
                              data-testid={`drawer-all-day-event-${event.id}`}
                            >
                              <div className="truncate">{event.title}</div>
                            </div>
                          </DraggableEvent>
                        ))}
                      </div>
                    </div>
                  )}

                  <div 
                    ref={scrollContainerRef}
                    className="flex-1 overflow-y-auto p-3"
                  >
                    {dayEvents.length === 0 ? (
                      <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                        <CalendarIcon className="h-12 w-12 mb-2 opacity-50" />
                        <p className="text-sm">No events for this day</p>
                        <Link href="/calendar">
                          <Button variant="link" size="sm" className="mt-2" onClick={onClose} data-testid="link-drawer-view-full-calendar-empty">
                            View full calendar
                          </Button>
                        </Link>
                      </div>
                    ) : (
                      <div className="relative" style={{ height: `${(22 - 6 + 1) * 60}px` }}>
                        {timeSlots.map((hour) => (
                          <DroppableTimeSlot key={hour} hour={hour}>
                            <span className="text-xs text-muted-foreground absolute -top-2 left-0 bg-background px-1">
                              {format(new Date().setHours(hour, 0, 0, 0), 'h a')}
                            </span>
                          </DroppableTimeSlot>
                        ))}
                        
                        {isSameDay(currentDate, new Date()) && (
                          <div
                            className="absolute left-8 right-0 border-t-2 border-red-500 z-20"
                            style={{
                              top: `${(getHours(new Date()) - 6) * 60 + getMinutes(new Date())}px`,
                            }}
                          >
                            <div className="absolute -left-1 -top-1.5 w-3 h-3 bg-red-500 rounded-full" />
                          </div>
                        )}
                        
                        {timedEvents.map((event) => {
                          const pos = getEventPosition(event);
                          const meetingLink = getMeetingLink(event);
                          
                          return (
                            <DraggableEvent key={event.id} event={event}>
                              <div
                                className={cn(
                                  "absolute left-10 right-2 rounded-md p-2 text-xs text-white cursor-pointer hover:opacity-90 transition-opacity overflow-hidden border-2 border-white/40",
                                  getEventTypeColor(event.type),
                                  event.type !== 'google-calendar' && "pl-6"
                                )}
                                style={{
                                  top: `${pos.top + 1}px`,
                                  height: `${Math.max(pos.height - 3, 24)}px`,
                                  minHeight: '24px'
                                }}
                                onClick={() => handleEventClick(event)}
                                data-testid={`drawer-event-${event.id}`}
                              >
                                <div className="font-medium truncate">{event.title}</div>
                                {event.startTime && event.endTime && pos.height > 40 && (
                                  <div className="text-xs opacity-80 flex items-center gap-1 mt-0.5">
                                    <Clock className="h-3 w-3" />
                                    {format(event.startTime, 'h:mm a')} - {format(event.endTime, 'h:mm a')}
                                  </div>
                                )}
                                {event.location && pos.height > 55 && (
                                  <div className="text-xs opacity-80 flex items-center gap-1 mt-0.5 truncate">
                                    <MapPin className="h-3 w-3 flex-shrink-0" />
                                    <span className="truncate">{event.location}</span>
                                  </div>
                                )}
                                {meetingLink && (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    className="absolute top-1 right-1 h-6 px-2 text-xs bg-white/20 hover:bg-white/30"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      window.open(meetingLink, '_blank');
                                    }}
                                    data-testid={`drawer-join-meeting-${event.id}`}
                                  >
                                    <Video className="h-3 w-3 mr-1" />
                                    Join
                                  </Button>
                                )}
                              </div>
                            </DraggableEvent>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <DragOverlay>
                    {draggedEvent && (
                      <div
                        className={cn(
                          "rounded-md p-2 text-xs text-white shadow-lg",
                          getEventTypeColor(draggedEvent.type)
                        )}
                        style={{ width: 200 }}
                      >
                        <div className="font-medium truncate">{draggedEvent.title}</div>
                      </div>
                    )}
                  </DragOverlay>
                </>
              </DndContext>
            )}
          </div>

          <div className="p-3 border-t">
            <Link href="/calendar">
              <Button variant="outline" className="w-full" onClick={onClose} data-testid="button-view-full-calendar-drawer">
                <CalendarIcon className="h-4 w-4 mr-2" />
                View Full Calendar
              </Button>
            </Link>
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={!!selectedEvent} onOpenChange={(open) => !open && setSelectedEvent(null)}>
        <DialogContent className="max-w-md" data-testid="event-detail-dialog">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {selectedEvent && (() => {
                const Icon = getEventTypeIcon(selectedEvent.type);
                return <Icon className={cn("h-5 w-5", 
                  selectedEvent.type === 'todo' && "text-amber-500",
                  selectedEvent.type === 'goal' && "text-orange-500",
                  selectedEvent.type === 'issue' && "text-red-500",
                  selectedEvent.type === 'google-calendar' && "text-blue-500"
                )} />;
              })()}
              {selectedEvent?.title}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Event details and actions
            </DialogDescription>
          </DialogHeader>

          {selectedEvent && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="capitalize">
                  {selectedEvent.type === 'google-calendar' ? 'Calendar Event' : selectedEvent.type}
                </Badge>
                {selectedEvent.priority && (
                  <Badge variant={selectedEvent.priority === 'high' ? 'destructive' : 'outline'}>
                    {selectedEvent.priority}
                  </Badge>
                )}
                {selectedEvent.status && (
                  <Badge variant="outline">{selectedEvent.status}</Badge>
                )}
              </div>

              <div className="space-y-2 text-sm">
                {selectedEvent.startTime && selectedEvent.endTime && (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Clock className="h-4 w-4" />
                    <span>{format(selectedEvent.startTime, 'h:mm a')} - {format(selectedEvent.endTime, 'h:mm a')}</span>
                  </div>
                )}
                
                {selectedEvent.dueDate && (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <CalendarIcon className="h-4 w-4" />
                    <span>Due: {format(parseEventDate(selectedEvent.dueDate), 'MMMM d, yyyy')}</span>
                  </div>
                )}
                
                {selectedEvent.location && (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <MapPin className="h-4 w-4" />
                    <span>{selectedEvent.location}</span>
                  </div>
                )}
                
                {selectedEvent.description && (
                  <div className="mt-3 p-3 bg-muted/50 rounded-md text-muted-foreground text-xs max-h-32 overflow-y-auto">
                    {selectedEvent.description}
                  </div>
                )}
              </div>

              {(() => {
                const meetingLink = getMeetingLink(selectedEvent);
                if (meetingLink) {
                  return (
                    <Button 
                      className="w-full bg-green-600 hover:bg-green-700"
                      onClick={() => window.open(meetingLink, '_blank')}
                      data-testid="event-detail-join-meeting"
                    >
                      <Video className="h-4 w-4 mr-2" />
                      Join Meeting
                    </Button>
                  );
                }
                return null;
              })()}

              {selectedEvent.type !== 'google-calendar' && (
                <div className="border-t pt-4 space-y-3">
                  {isEditMode ? (
                    <div className="space-y-3">
                      <div>
                        <Label htmlFor="edit-due-date">Due Date</Label>
                        <Input
                          id="edit-due-date"
                          type="date"
                          value={editDueDate}
                          onChange={(e) => setEditDueDate(e.target.value)}
                          data-testid="event-detail-edit-due-date"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Label htmlFor="edit-start-time">Start Time</Label>
                          <Input
                            id="edit-start-time"
                            type="time"
                            value={editStartTime}
                            onChange={(e) => setEditStartTime(e.target.value)}
                            data-testid="event-detail-edit-start-time"
                          />
                        </div>
                        <div>
                          <Label htmlFor="edit-end-time">End Time</Label>
                          <Input
                            id="edit-end-time"
                            type="time"
                            value={editEndTime}
                            onChange={(e) => setEditEndTime(e.target.value)}
                            data-testid="event-detail-edit-end-time"
                          />
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          onClick={() => setIsEditMode(false)}
                          className="flex-1"
                          data-testid="event-detail-cancel-edit"
                        >
                          Cancel
                        </Button>
                        <Button
                          onClick={handleSaveChanges}
                          className="flex-1"
                          disabled={updateTodoMutation.isPending || updateIssueMutation.isPending || updateGoalMutation.isPending}
                          data-testid="event-detail-save-changes"
                        >
                          Save Changes
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        onClick={() => setIsEditMode(true)}
                        className="flex-1"
                        data-testid="event-detail-edit-button"
                      >
                        <Edit2 className="h-4 w-4 mr-2" />
                        Edit
                      </Button>
                      <Button
                        onClick={handleViewDetails}
                        className="flex-1"
                        data-testid="event-detail-view-details"
                      >
                        <ExternalLink className="h-4 w-4 mr-2" />
                        View Details
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {selectedEvent.type === 'google-calendar' && selectedEvent.htmlLink && (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => window.open(selectedEvent.htmlLink, '_blank')}
                  data-testid="event-detail-open-google-calendar"
                >
                  <ExternalLink className="h-4 w-4 mr-2" />
                  Open in Google Calendar
                </Button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, ExternalLink, MapPin, Video, Clock } from "lucide-react";
import { format, startOfMonth, endOfMonth, startOfDay, endOfDay, getHours, getMinutes, isSameDay, addDays, subDays } from "date-fns";
import { cn } from "@/lib/utils";
import { Link, useLocation } from "wouter";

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

export default function CalendarDrawer({ isOpen, onClose }: CalendarDrawerProps) {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [currentDate, setCurrentDate] = useState(new Date());
  const scrollContainerRef = useRef<HTMLDivElement>(null);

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
    if (event.type === 'google-calendar') {
      if (event.htmlLink) {
        window.open(event.htmlLink, '_blank');
      }
      return;
    }
    
    const originalId = extractEntityId(event.id);
    onClose();
    
    switch (event.type) {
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

  return (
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
            <>
              {allDayEvents.length > 0 && (
                <div className="p-3 border-b bg-gradient-to-r from-orange-50 to-amber-50 dark:from-orange-950/20 dark:to-amber-950/20">
                  <div className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-2">
                    <span>All Day / Tasks</span>
                    <Badge variant="secondary" className="text-xs">{allDayEvents.length}</Badge>
                  </div>
                  <div className="space-y-1 max-h-28 overflow-y-auto">
                    {allDayEvents.map((event) => (
                      <div
                        key={event.id}
                        className={cn(
                          "rounded-md p-2 text-xs font-medium text-white cursor-pointer hover:opacity-90 transition-opacity",
                          getEventTypeColor(event.type)
                        )}
                        onClick={() => handleEventClick(event)}
                        data-testid={`drawer-all-day-event-${event.id}`}
                      >
                        <div className="truncate">{event.title}</div>
                      </div>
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
                      <div
                        key={hour}
                        className="absolute left-0 right-0 border-t border-border/50"
                        style={{ top: `${(hour - 6) * 60}px`, height: '60px' }}
                      >
                        <span className="text-xs text-muted-foreground absolute -top-2 left-0 bg-background px-1">
                          {format(new Date().setHours(hour, 0, 0, 0), 'h a')}
                        </span>
                      </div>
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
                        <div
                          key={event.id}
                          className={cn(
                            "absolute left-10 right-2 rounded-md p-2 text-xs text-white cursor-pointer hover:opacity-90 transition-opacity overflow-hidden border-2 border-white/40",
                            getEventTypeColor(event.type)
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
                      );
                    })}
                  </div>
                )}
              </div>
            </>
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
  );
}

import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Clock, Calendar, CalendarDays, MapPin, ExternalLink, FileText, RefreshCw } from "lucide-react";
import { format, startOfMonth, endOfMonth, startOfWeek, endOfWeek, addDays, isSameDay, isSameMonth, addMonths, subMonths, startOfDay, endOfDay, getHours, getMinutes, subDays } from "date-fns";
import { cn } from "@/lib/utils";
import { Link, useLocation } from "wouter";

interface CalendarEvent {
  id: string;
  title: string;
  type: 'todo' | 'goal' | 'issue' | 'milestone' | 'google-calendar' | 'company-event' | 'personal-event';
  date: Date;
  dueDate?: string;
  startDate?: string;
  priority?: string;
  status?: string;
  isUndated?: boolean; // Flag for synthetic undated todo events
  // Google Calendar specific fields
  startTime?: Date;
  endTime?: Date;
  allDay?: boolean;
  isReadOnly?: boolean;
  location?: string;
  description?: string;
  htmlLink?: string;
  eventColor?: string;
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
  title?: string;  // Added title field that API actually returns
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start?: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  } | string;  // Also handle flat string format
  end?: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  } | string;  // Also handle flat string format
}

export default function UserCalendarWidget() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<'month' | 'day'>('day');
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [draggedEvent, setDraggedEvent] = useState<CalendarEvent | null>(null);
  const [dropTargetTime, setDropTargetTime] = useState<number | null>(null);
  const [selectedGoogleEvent, setSelectedGoogleEvent] = useState<CalendarEvent | null>(null);

  // Collapsible state with localStorage persistence
  const [isExpanded, setIsExpanded] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('userCalendar_expanded');
      return saved !== null ? saved === 'true' : true;
    }
    return true;
  });

  // Persist expanded state to localStorage
  useEffect(() => {
    localStorage.setItem('userCalendar_expanded', String(isExpanded));
  }, [isExpanded]);

  // Clear old cached query keys on mount (migration from old key format)
  useEffect(() => {
    if (user?.id) {
      queryClient.removeQueries({ queryKey: ["/api/google-calendar/connection", user.id] });
      queryClient.removeQueries({ queryKey: ["/api/google-calendar/calendars", user.id] });
    }
  }, [user?.id]);

  // Fetch user's full calendar data across all teams
  const { data: calendarData, isLoading, error } = useQuery<UserCalendarData>({
    queryKey: ["/api/users/calendar-data"],
    enabled: !!user?.id,
  });

  // Fetch Google Calendar connection status
  const { data: googleCalendarConnection, isLoading: connectionLoading, error: connectionError } = useQuery<GoogleCalendarConnection>({
    queryKey: ["/api/google-calendar/connection"],
    enabled: !!user?.id,
    staleTime: 0, // Always refetch on mount
  });

  // Debug: Log connection status changes
  useEffect(() => {
    console.log('🔗 Google Calendar Connection Status:', {
      loading: connectionLoading,
      connected: googleCalendarConnection?.connected,
      error: connectionError?.message,
      fullData: googleCalendarConnection
    });
  }, [googleCalendarConnection, connectionLoading, connectionError]);

  // Fetch Google Calendar events for the month
  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const { data: googleCalendarEventsData, isLoading: eventsLoading, error: eventsError } = useQuery<{events: GoogleCalendarEvent[]}>({
    queryKey: ["/api/google-calendar/events", monthStart.toISOString(), monthEnd.toISOString()],
    queryFn: async () => {
      console.log('📅 Fetching Google Calendar events...');
      const params = new URLSearchParams({
        startDate: monthStart.toISOString(),
        endDate: monthEnd.toISOString()
      });
      const response = await fetch(`/api/google-calendar/events?${params}`);
      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ Google Calendar events fetch failed:', response.status, errorText);
        throw new Error(`Failed to fetch Google Calendar events: ${response.status}`);
      }
      const result = await response.json();
      console.log('📅 Google Calendar events received:', {
        hasEvents: result.events && result.events.length > 0,
        eventCount: result.events?.length || 0,
        eventsArray: result.events || []
      });
      return result;
    },
    enabled: !!user?.id && !!googleCalendarConnection?.connected,
  });

  // Debug: Log when events query is enabled/disabled
  useEffect(() => {
    console.log('📅 Google Calendar Events Query Status:', {
      queryEnabled: !!user?.id && !!googleCalendarConnection?.connected,
      userId: user?.id,
      connectionConnected: googleCalendarConnection?.connected,
      eventsLoading,
      eventsError: eventsError?.message,
      eventsCount: googleCalendarEventsData?.events?.length || 0
    });
  }, [user?.id, googleCalendarConnection?.connected, eventsLoading, eventsError, googleCalendarEventsData]);

  // Extract events array from the response
  const googleCalendarEvents = googleCalendarEventsData?.events || [];

  // Fetch company events for the current year
  const currentYear = currentDate.getFullYear();
  const { data: companyEventsData } = useQuery<any[]>({
    queryKey: ["/api/company-events", currentYear],
    queryFn: async () => {
      const params = new URLSearchParams({ year: currentYear.toString() });
      const response = await fetch(`/api/company-events?${params}`, { credentials: 'include' });
      if (!response.ok) throw new Error('Failed to fetch company events');
      return response.json();
    },
    enabled: !!user?.id,
  });

  // Fetch personal events for the current year
  const { data: personalEventsData } = useQuery<any[]>({
    queryKey: ["/api/personal-events", currentYear],
    queryFn: async () => {
      const params = new URLSearchParams({ year: currentYear.toString() });
      const response = await fetch(`/api/personal-events?${params}`, { credentials: 'include' });
      if (!response.ok) throw new Error('Failed to fetch personal events');
      return response.json();
    },
    enabled: !!user?.id,
  });

  const companyEvents = companyEventsData || [];
  const personalEvents = personalEventsData || [];

  // Update todo mutation for drag and drop
  const updateTodoMutation = useMutation({
    mutationFn: async ({ todoId, dueDate }: { todoId: string; dueDate: string }) => {
      const response = await apiRequest("PATCH", `/api/todos/${todoId}`, { dueDate });
      return response.json();
    },
    onSuccess: () => {
      // Invalidate calendar data to refresh
      queryClient.invalidateQueries({ queryKey: ["/api/users/calendar-data"] });
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/todos`] });
      toast({
        title: "Success",
        description: "Todo time updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to update todo time",
        variant: "destructive",
      });
    },
  });

  // Auto-scroll to current time when day view loads or when calendar data loads
  useEffect(() => {
    if (viewMode === 'day' && isSameDay(currentDate, new Date()) && scrollContainerRef.current && calendarData) {
      const now = new Date();
      const nowHour = getHours(now);
      const nowMinute = getMinutes(now);
      
      // Only scroll if current time is within our display range (6 AM - 10 PM)
      if (nowHour >= 6 && nowHour <= 22) {
        const currentTimeTop = ((nowHour - 6) * 60 + nowMinute);
        // Scroll to current time minus some offset to center it better
        const scrollTo = Math.max(0, currentTimeTop - 120);
        
        // Add a small delay to ensure DOM is ready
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
  }, [viewMode, currentDate, calendarData]);

  // Helper function to parse date strings properly (handling date-only as local dates)
  const parseEventDate = (dateString: string): Date => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
      // Date-only string: parse as local date at noon to avoid timezone issues
      return new Date(`${dateString}T12:00:00`);
    }
    return new Date(dateString);
  };

  // Convert API data to calendar events
  const getCalendarEvents = (): CalendarEvent[] => {
    if (!calendarData) return [];
    
    const events: CalendarEvent[] = [];
    
    // Add Google Calendar events
    if (googleCalendarEvents && Array.isArray(googleCalendarEvents)) {
      googleCalendarEvents.forEach(googleEvent => {
        try {
          // Parse start time - handle both nested and flat structures
          let startTime: Date | null = null;
          if (typeof googleEvent.start === 'object' && googleEvent.start?.dateTime) {
            startTime = new Date(googleEvent.start.dateTime);
          } else if (typeof googleEvent.start === 'object' && googleEvent.start?.date) {
            startTime = new Date(`${googleEvent.start.date}T00:00:00`);
          } else if (typeof googleEvent.start === 'string') {
            // Handle flat structure - check if date-only or datetime
            if (/^\d{4}-\d{2}-\d{2}$/.test(googleEvent.start)) {
              // Date-only: parse as local time to avoid timezone shift
              startTime = new Date(`${googleEvent.start}T00:00:00`);
            } else {
              startTime = new Date(googleEvent.start);
            }
          }
          
          // Parse end time - handle both nested and flat structures
          let endTime: Date | null = null;
          if (typeof googleEvent.end === 'object' && googleEvent.end?.dateTime) {
            endTime = new Date(googleEvent.end.dateTime);
          } else if (typeof googleEvent.end === 'object' && googleEvent.end?.date) {
            // For all-day events, Google's end.date is exclusive (next day)
            const exclusiveEndDate = new Date(`${googleEvent.end.date}T12:00:00`);
            endTime = new Date(exclusiveEndDate.getTime() - 24 * 60 * 60 * 1000);
            endTime.setHours(23, 59, 59, 999); // End of day
          } else if (typeof googleEvent.end === 'string') {
            // Handle flat structure - check if date-only or datetime
            if (/^\d{4}-\d{2}-\d{2}$/.test(googleEvent.end)) {
              // For all-day events, end date is exclusive (next day), so subtract one day and set to end of day
              const exclusiveEndDate = new Date(`${googleEvent.end}T12:00:00`);
              endTime = new Date(exclusiveEndDate.getTime() - 24 * 60 * 60 * 1000);
              endTime.setHours(23, 59, 59, 999);
            } else {
              endTime = new Date(googleEvent.end);
            }
          }
          
          if (startTime && !isNaN(startTime.getTime())) {
            // Determine if it's all-day: check if start is date-only format (YYYY-MM-DD) 
            const isAllDay = (typeof googleEvent.start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(googleEvent.start)) ||
                            (typeof googleEvent.start === 'object' && googleEvent.start?.date && !googleEvent.start?.dateTime);
            
            const calendarEvent: CalendarEvent = {
              id: `google-${googleEvent.id}`,
              title: googleEvent.title || googleEvent.summary || 'Untitled Event',
              type: "google-calendar" as const,
              date: startTime,
              startTime: startTime,
              endTime: endTime && !isNaN(endTime.getTime()) ? endTime : startTime,
              allDay: !!isAllDay,
              isReadOnly: true,
              location: googleEvent.location,
              description: googleEvent.description,
              htmlLink: googleEvent.htmlLink
            };
            
            events.push(calendarEvent);
          }
        } catch (error) {
          console.warn('Failed to process Google Calendar event:', googleEvent, error);
        }
      });
    }
    
    // Add todos (prioritize due dates)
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

    // Add goals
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
      } else if (goal.startDate) {
        events.push({
          id: `goal-start-${goal.id}`,
          title: goal.title,
          type: 'goal',
          date: parseEventDate(goal.startDate),
          startDate: goal.startDate,
          status: goal.status
        });
      }
    });

    // Add issues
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
      } else if (issue.createdAt) {
        // Show recently created issues
        const createdDate = parseEventDate(issue.createdAt);
        const daysSinceCreated = (new Date().getTime() - createdDate.getTime()) / (1000 * 60 * 60 * 24);
        if (daysSinceCreated <= 7) { // Show issues from last week
          events.push({
            id: `issue-created-${issue.id}`,
            title: `New: ${issue.title}`,
            type: 'issue',
            date: createdDate,
            priority: issue.priority,
            status: issue.status
          });
        }
      }
    });

    // Add milestones
    calendarData.milestones?.forEach(milestone => {
      if (milestone.dueDate) {
        events.push({
          id: `milestone-${milestone.id}`,
          title: milestone.title,
          type: 'milestone',
          date: parseEventDate(milestone.dueDate),
          dueDate: milestone.dueDate,
          status: milestone.completed ? 'completed' : 'pending'
        });
      }
    });

    // Add company events (from Preloaded Year) - expand multi-day events
    companyEvents?.forEach(companyEvent => {
      if (companyEvent.startDate) {
        const startDate = new Date(`${companyEvent.startDate}T00:00:00`);
        const endDate = companyEvent.endDate 
          ? new Date(`${companyEvent.endDate}T23:59:59`)
          : new Date(`${companyEvent.startDate}T23:59:59`);
        
        // Create event for each day in the range
        let currentDay = new Date(startDate);
        while (currentDay <= endDate) {
          const dayStart = new Date(currentDay);
          dayStart.setHours(0, 0, 0, 0);
          const dayEnd = new Date(currentDay);
          dayEnd.setHours(23, 59, 59, 999);
          
          events.push({
            id: `company-event-${companyEvent.id}-${format(currentDay, 'yyyy-MM-dd')}`,
            title: companyEvent.name || companyEvent.eventType || 'Company Event',
            type: 'company-event',
            date: new Date(currentDay),
            startTime: dayStart,
            endTime: dayEnd,
            allDay: true,
            isReadOnly: true,
            eventColor: companyEvent.color || 'violet',
            description: companyEvent.eventType
          });
          
          currentDay = addDays(currentDay, 1);
        }
      }
    });

    // Add personal events (from Preloaded Year) - expand multi-day events
    personalEvents?.forEach(personalEvent => {
      if (personalEvent.startDate) {
        const startDate = new Date(`${personalEvent.startDate}T00:00:00`);
        const endDate = personalEvent.endDate 
          ? new Date(`${personalEvent.endDate}T23:59:59`)
          : new Date(`${personalEvent.startDate}T23:59:59`);
        
        // Create event for each day in the range
        let currentDay = new Date(startDate);
        while (currentDay <= endDate) {
          const dayStart = new Date(currentDay);
          dayStart.setHours(0, 0, 0, 0);
          const dayEnd = new Date(currentDay);
          dayEnd.setHours(23, 59, 59, 999);
          
          events.push({
            id: `personal-event-${personalEvent.id}-${format(currentDay, 'yyyy-MM-dd')}`,
            title: personalEvent.name || personalEvent.eventType || 'Personal Event',
            type: 'personal-event',
            date: new Date(currentDay),
            startTime: dayStart,
            endTime: dayEnd,
            allDay: true,
            isReadOnly: true,
            eventColor: personalEvent.color || 'emerald',
            description: personalEvent.eventType
          });
          
          currentDay = addDays(currentDay, 1);
        }
      }
    });

    return events.sort((a, b) => a.date.getTime() - b.date.getTime());
  };

  const events = getCalendarEvents();
  
  // Get events for the current month view
  const getMonthEvents = () => {
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(currentDate);
    return events.filter(event => {
      // For events with start/end times, check if the event overlaps with this month
      if ((event.type === 'google-calendar' || event.type === 'company-event' || event.type === 'personal-event') && event.startTime && event.endTime) {
        // Use half-open interval logic: event.startTime < monthEnd && event.endTime > monthStart
        return event.startTime < monthEnd && event.endTime > monthStart;
      }
      
      // Fallback for events without start/end times
      return event.date >= monthStart && event.date <= monthEnd;
    });
  };

  const monthEvents = getMonthEvents();

  // Generate calendar days for the month view
  const generateCalendarDays = () => {
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(currentDate);
    const calendarStart = startOfWeek(monthStart);
    const calendarEnd = endOfWeek(monthEnd);
    
    const days = [];
    let day = calendarStart;
    
    while (day <= calendarEnd) {
      days.push(day);
      day = addDays(day, 1);
    }
    
    return days;
  };

  const calendarDays = generateCalendarDays();

  // Day view helpers - show more relevant todos for the day
  const getDayEvents = () => {
    const dayStart = startOfDay(currentDate);
    const dayEnd = endOfDay(currentDate);
    const today = startOfDay(new Date());
    const isToday = isSameDay(currentDate, new Date());
    
    // Start with regular events that fall on this day
    const filtered = events.filter(event => {
      // For events with start/end times, check if the event overlaps with this day
      if ((event.type === 'google-calendar' || event.type === 'company-event' || event.type === 'personal-event') && event.startTime && event.endTime) {
        // Use half-open interval logic: event.startTime < dayEnd && event.endTime > dayStart
        return event.startTime < dayEnd && event.endTime > dayStart;
      }
      
      // Show events specifically due on this day (fallback for events without start/end times)
      if (event.date >= dayStart && event.date <= dayEnd) {
        return true;
      }
      
      // For today's view, show additional todos using proper date comparisons
      if (isToday && event.type === 'todo') {
        // Show todos due today (using proper date comparison)
        if (event.dueDate && isSameDay(parseEventDate(event.dueDate), today)) {
          return true;
        }
        
        // Show overdue todos (using proper date comparison)
        if (event.dueDate && parseEventDate(event.dueDate) < today) {
          return true;
        }
      }
      
      return false;
    });
    
    // For today's view, add undated active todos as synthetic events
    if (isToday && calendarData?.todos) {
      const undatedTodos = calendarData.todos.filter(todo => 
        !todo.dueDate && !todo.startDate && todo.status !== 'completed'
      );
      
      undatedTodos.forEach(todo => {
        // Create synthetic calendar events for undated todos (positioned at noon)
        const noonToday = new Date(today);
        noonToday.setHours(12, 0, 0, 0);
        
        filtered.push({
          id: `todo-undated-${todo.id}`,
          title: `${todo.title} (no due date)`,
          type: 'todo',
          date: noonToday,
          priority: todo.priority,
          status: todo.status,
          isUndated: true // Flag to identify synthetic events
        });
      });
    }
    
    return filtered.sort((a, b) => a.date.getTime() - b.date.getTime());
  };

  const generateTimeSlots = () => {
    const slots = [];
    for (let hour = 6; hour <= 22; hour++) {
      slots.push(hour);
    }
    return slots;
  };

  const getEventPosition = (event: CalendarEvent) => {
    // Use startTime for Google Calendar events, otherwise fall back to date
    const eventStart = event.startTime || new Date(event.date);
    const hours = getHours(eventStart);
    const minutes = getMinutes(eventStart);
    
    // Calculate position from 6 AM (hour 6 = 0 position)
    const topPosition = ((hours - 6) * 60 + minutes); // 1px per minute
    
    // Clamp to visible range (6 AM to 10 PM = 0 to 960px for 16 hours)
    const clampedTop = Math.max(0, Math.min(topPosition, 960 - 30));
    
    // Calculate height based on event duration
    let eventHeight = 60; // Default 1 hour (60 minutes = 60px)
    
    if (event.startTime && event.endTime) {
      // Calculate duration in minutes
      const durationMs = event.endTime.getTime() - event.startTime.getTime();
      const durationMinutes = durationMs / (1000 * 60);
      eventHeight = Math.max(28, durationMinutes); // Minimum 28px for readability
    }
    
    // Subtract a small gap (2px) from the height to create visual separation between adjacent events
    const eventGap = 2;
    const heightWithGap = Math.max(28, eventHeight - eventGap);
    
    return {
      top: clampedTop,
      height: heightWithGap
    };
  };

  // Calculate overlapping events and assign column positions
  const getEventLayout = (events: CalendarEvent[]) => {
    const timedEvents = events.filter(e => !isAllDayEvent(e));
    const layout: Map<string, { column: number; totalColumns: number }> = new Map();
    
    // Get event time range for overlap detection
    const getEventTimeRange = (event: CalendarEvent) => {
      const pos = getEventPosition(event);
      return { start: pos.top, end: pos.top + pos.height };
    };
    
    // Check if two events overlap
    const eventsOverlap = (a: CalendarEvent, b: CalendarEvent) => {
      const rangeA = getEventTimeRange(a);
      const rangeB = getEventTimeRange(b);
      return rangeA.start < rangeB.end && rangeA.end > rangeB.start;
    };
    
    // Group overlapping events
    const groups: CalendarEvent[][] = [];
    const assigned = new Set<string>();
    
    timedEvents.forEach(event => {
      if (assigned.has(event.id)) return;
      
      // Find all events that overlap with this one (directly or transitively)
      const group: CalendarEvent[] = [event];
      assigned.add(event.id);
      
      let changed = true;
      while (changed) {
        changed = false;
        timedEvents.forEach(other => {
          if (assigned.has(other.id)) return;
          // Check if other overlaps with any event in the group
          if (group.some(e => eventsOverlap(e, other))) {
            group.push(other);
            assigned.add(other.id);
            changed = true;
          }
        });
      }
      
      groups.push(group);
    });
    
    // Assign columns within each group
    groups.forEach(group => {
      // Sort by start time
      group.sort((a, b) => getEventTimeRange(a).start - getEventTimeRange(b).start);
      
      const columns: CalendarEvent[][] = [];
      
      group.forEach(event => {
        // Find the first column where this event fits
        let placed = false;
        for (let col = 0; col < columns.length; col++) {
          const lastInColumn = columns[col][columns[col].length - 1];
          if (!eventsOverlap(lastInColumn, event)) {
            columns[col].push(event);
            placed = true;
            break;
          }
        }
        if (!placed) {
          columns.push([event]);
        }
      });
      
      // Assign column index and total columns to each event
      const totalColumns = columns.length;
      columns.forEach((col, colIndex) => {
        col.forEach(event => {
          layout.set(event.id, { column: colIndex, totalColumns });
        });
      });
    });
    
    return layout;
  };

  const isAllDayEvent = (event: CalendarEvent) => {
    // Check if the event has allDay property set (for Google Calendar events)
    if (event.allDay === true) {
      return true;
    }
    
    // Check if the original date strings lack time information
    const dueDateIsDateOnly = event.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(event.dueDate);
    const startDateIsDateOnly = event.startDate && /^\d{4}-\d{2}-\d{2}$/.test(event.startDate);
    
    // If we have either dueDate or startDate as date-only, it's all-day
    return dueDateIsDateOnly || startDateIsDateOnly;
  };

  // Helper function to extract the actual entity ID from event IDs with prefixes
  const extractEntityId = (eventId: string): string => {
    // The event IDs follow patterns like "todo-{id}", "todo-start-{id}", "todo-undated-{id}", "goal-{id}", etc.
    // Check longer prefixes first to avoid partial matches
    if (eventId.startsWith('todo-undated-')) {
      return eventId.replace('todo-undated-', '');
    } else if (eventId.startsWith('todo-start-')) {
      return eventId.replace('todo-start-', '');
    } else if (eventId.startsWith('todo-')) {
      return eventId.replace('todo-', '');
    } else if (eventId.startsWith('goal-start-')) {
      return eventId.replace('goal-start-', '');
    } else if (eventId.startsWith('goal-')) {
      return eventId.replace('goal-', '');
    } else if (eventId.startsWith('issue-created-')) {
      return eventId.replace('issue-created-', '');
    } else if (eventId.startsWith('issue-')) {
      return eventId.replace('issue-', '');
    } else if (eventId.startsWith('milestone-')) {
      return eventId.replace('milestone-', '');
    }
    return eventId;
  };

  // Drag and drop handlers
  // Navigate to event detail page when clicked
  const handleEventClick = (event: CalendarEvent, e: React.MouseEvent) => {
    // Don't navigate if we're in the middle of dragging
    if (draggedEvent) {
      return;
    }
    
    // Handle Google Calendar events - show details dialog
    if (event.type === 'google-calendar') {
      setSelectedGoogleEvent(event);
      return;
    }
    
    // Don't navigate if it's a read-only event (non-Google)
    if (event.isReadOnly) {
      return;
    }
    
    // Extract the original ID using the helper function
    const originalId = extractEntityId(event.id);
    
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
      case 'milestone':
        // Milestones don't have their own detail page
        // They're shown within their parent goal's page
        // We would need the goalId to navigate, which we don't have here
        // So we skip navigation for milestones
        break;
    }
  };

  const handleDragStart = (e: React.DragEvent, event: CalendarEvent) => {
    // Only allow dragging todos that have actual due dates (not synthetic/undated events)
    if (event.type !== 'todo' || event.isUndated || !event.dueDate) {
      e.preventDefault();
      return;
    }

    setDraggedEvent(event);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', event.id);
    
    // Add visual feedback and prevent pointer events for reliable dropping
    (e.currentTarget as HTMLElement).style.opacity = '0.5';
    (e.currentTarget as HTMLElement).style.pointerEvents = 'none';
  };

  const handleDragEnd = (e: React.DragEvent) => {
    setDraggedEvent(null);
    setDropTargetTime(null);
    (e.currentTarget as HTMLElement).style.opacity = '1';
    (e.currentTarget as HTMLElement).style.pointerEvents = 'auto';
  };

  const handleDragOver = (e: React.DragEvent, targetHour: number, targetMinute: number = 0) => {
    if (!draggedEvent) return;
    
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDropTargetTime((targetHour - 6) * 60 + targetMinute);
  };

  const handleDragLeave = () => {
    setDropTargetTime(null);
  };

  const handleDrop = (e: React.DragEvent, targetHour: number, targetMinute: number = 0) => {
    e.preventDefault();
    
    if (!draggedEvent || draggedEvent.type !== 'todo') return;

    // Calculate new date/time
    const newDateTime = new Date(currentDate);
    newDateTime.setHours(targetHour, targetMinute, 0, 0);

    // Only allow dropping on today or future times
    const now = new Date();
    if (newDateTime < now) {
      toast({
        title: "Invalid Time",
        description: "Cannot schedule todos in the past",
        variant: "destructive",
      });
      setDraggedEvent(null);
      setDropTargetTime(null);
      return;
    }

    // Extract todo ID from the event ID (format: "todo-{id}")
    const todoId = extractEntityId(draggedEvent.id);
    
    // Update the todo
    updateTodoMutation.mutate({
      todoId,
      dueDate: newDateTime.toISOString(),
    });

    setDraggedEvent(null);
    setDropTargetTime(null);
  };

  const dayEvents = getDayEvents();
  const timeSlots = generateTimeSlots();

  const getEventTypeColor = (type: string) => {
    switch (type) {
      case 'todo': return 'bg-amber-500';
      case 'goal': return 'bg-orange-500';
      case 'issue': return 'bg-red-500';
      case 'milestone': return 'bg-purple-500';
      case 'google-calendar': return 'bg-blue-500';
      case 'company-event': return 'bg-violet-500';
      case 'personal-event': return 'bg-emerald-500';
      default: return 'bg-gray-500';
    }
  };

  const todayEvents = events.filter(event => {
    const today = new Date();
    const todayStart = startOfDay(today);
    const todayEnd = endOfDay(today);
    
    // Check if event overlaps with today
    let overlapsToday = false;
    if ((event.type === 'google-calendar' || event.type === 'company-event' || event.type === 'personal-event') && event.startTime && event.endTime) {
      // Use half-open interval logic: event.startTime < todayEnd && event.endTime > todayStart
      overlapsToday = event.startTime < todayEnd && event.endTime > todayStart;
    } else {
      overlapsToday = isSameDay(event.date, today);
    }
    
    return overlapsToday && event.status !== 'completed' && event.status !== 'closed';
  });

  if (isLoading) {
    return (
      <Card className="h-[480px] flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarIcon className="h-5 w-5" />
            My Calendar
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-full w-full" />
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="h-[480px] flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarIcon className="h-5 w-5 text-amber-600" />
            My Calendar
          </CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-center">
          <div className="text-center text-muted-foreground">
            <p>Unable to load calendar data</p>
            <p className="text-sm">Please try refreshing the page</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
      <Card className={isExpanded ? "h-[480px] flex flex-col" : "h-fit flex flex-col"}>
        <CardHeader className="border-b border-border py-3 sm:py-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <CollapsibleTrigger asChild>
              <button className="flex items-center justify-between gap-2 hover:bg-accent/50 active:bg-accent/70 transition-colors cursor-pointer min-h-[44px] -mx-2 px-2 rounded-md flex-1" data-testid="toggle-user-calendar">
                <CardTitle className="flex items-center gap-2 text-base sm:text-lg font-semibold">
                  <CalendarIcon className="h-5 w-5 text-amber-600" />
                  <span className="hidden sm:inline">My Calendar</span>
                  <span className="sm:hidden">Calendar</span>
                  {/* Google Calendar status indicator */}
                  {googleCalendarConnection?.connected && googleCalendarEvents && googleCalendarEvents.length > 0 && (
                    <div className="flex items-center gap-1 text-xs bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 px-1.5 py-0.5 rounded">
                      <div className="w-1.5 h-1.5 bg-blue-500 rounded-full" />
                      <span className="hidden sm:inline">GCal</span>
                    </div>
                  )}
                </CardTitle>
                <div className="flex items-center justify-center h-8 w-8 rounded-full bg-muted/50 sm:hidden">
                  {isExpanded ? (
                    <ChevronUp className="h-5 w-5 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-muted-foreground" />
                  )}
                </div>
              </button>
            </CollapsibleTrigger>
          <div className="flex items-center gap-2 flex-wrap">
            {todayEvents.length > 0 && (
              <Badge className="bg-blue-500 text-white text-xs" data-testid="badge-today-events">
                {todayEvents.length} Today
              </Badge>
            )}
            <div className="flex items-center bg-muted rounded-lg p-1">
              <Button
                variant={viewMode === 'month' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setViewMode('month')}
                className="h-8 sm:h-7 px-2 text-xs"
                data-testid="button-month-view"
              >
                <Calendar className="h-3 w-3 sm:mr-1" />
                <span className="hidden sm:inline">Month</span>
              </Button>
              <Button
                variant={viewMode === 'day' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setViewMode('day')}
                className="h-8 sm:h-7 px-2 text-xs"
                data-testid="button-day-view"
              >
                <CalendarDays className="h-3 w-3 sm:mr-1" />
                <span className="hidden sm:inline">Day</span>
              </Button>
            </div>
            <Link href="/calendar">
              <Button variant="outline" size="sm" className="h-8 sm:h-7" data-testid="button-view-full-calendar">
                <span className="hidden sm:inline">View Full</span>
                <span className="sm:hidden">Full</span>
              </Button>
            </Link>
            {googleCalendarConnection?.connected && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 sm:h-7 px-2"
                onClick={() => {
                  queryClient.invalidateQueries({ queryKey: ["/api/google-calendar/events"] });
                  queryClient.invalidateQueries({ queryKey: ["/api/google-calendar/connection"] });
                  toast({
                    title: "Refreshing",
                    description: "Syncing your Google Calendar events...",
                  });
                }}
                disabled={eventsLoading}
                data-testid="button-refresh-google-calendar"
              >
                <RefreshCw className={cn("h-4 w-4", eventsLoading && "animate-spin")} />
              </Button>
            )}
            <div className="hidden sm:flex items-center justify-center h-8 w-8 rounded-full bg-muted/50">
              {isExpanded ? (
                <ChevronUp className="h-5 w-5 text-muted-foreground" />
              ) : (
                <ChevronDown className="h-5 w-5 text-muted-foreground" />
              )}
            </div>
          </div>
        </div>
      </CardHeader>
      
      <CollapsibleContent>
        <CardContent className="flex-1 p-3 overflow-hidden">
        {/* Navigation */}
        <div className="flex items-center justify-between mb-4">
          <Button 
            variant="ghost" 
            size="sm"
            onClick={() => setCurrentDate(viewMode === 'month' ? subMonths(currentDate, 1) : subDays(currentDate, 1))}
            data-testid={viewMode === 'month' ? "button-prev-month" : "button-prev-day"}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <h3 className="font-semibold text-sm">
            {viewMode === 'month' 
              ? format(currentDate, "MMMM yyyy")
              : format(currentDate, "EEEE, MMMM d, yyyy")
            }
          </h3>
          <Button 
            variant="ghost" 
            size="sm"
            onClick={() => setCurrentDate(viewMode === 'month' ? addMonths(currentDate, 1) : addDays(currentDate, 1))}
            data-testid={viewMode === 'month' ? "button-next-month" : "button-next-day"}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {/* Calendar View */}
        <div className="flex-1 flex flex-col">
          {viewMode === 'month' ? (
            <>
              {/* Days header */}
              <div className="grid grid-cols-7 gap-1 mb-2">
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => (
                  <div key={`day-header-${index}`} className="text-center text-xs font-medium text-muted-foreground p-1">
                    {day}
                  </div>
                ))}
              </div>
              
              {/* Calendar grid */}
              <div className="grid grid-cols-7 gap-1 flex-1">
                {calendarDays.map((day, index) => {
                  const dayEvents = events.filter(event => {
                    // For events with start/end times, check if the event overlaps with this day
                    if ((event.type === 'google-calendar' || event.type === 'company-event' || event.type === 'personal-event') && event.startTime && event.endTime) {
                      const dayStart = startOfDay(day);
                      const dayEnd = endOfDay(day);
                      // Use half-open interval logic: event.startTime < dayEnd && event.endTime > dayStart
                      return event.startTime < dayEnd && event.endTime > dayStart;
                    }
                    
                    // Fallback for events without start/end times
                    return isSameDay(event.date, day);
                  });
                  const isCurrentMonth = isSameMonth(day, currentDate);
                  const isToday = isSameDay(day, new Date());
                  
                  return (
                    <div
                      key={index}
                      className={cn(
                        "relative flex flex-col items-center justify-center aspect-square text-xs border rounded cursor-pointer hover:bg-muted/50 transition-colors",
                        !isCurrentMonth && "text-muted-foreground bg-muted/20",
                        isToday && "bg-amber-100 dark:bg-amber-900 border-amber-500 font-bold",
                        dayEvents.length > 0 && "border-blue-300"
                      )}
                      data-testid={`calendar-day-${format(day, 'yyyy-MM-dd')}`}
                    >
                      <span className={cn(isToday && "text-amber-700 dark:text-amber-300")}>
                        {format(day, 'd')}
                      </span>
                      {dayEvents.length > 0 && (
                        <div className="absolute bottom-0.5 left-1/2 transform -translate-x-1/2">
                          {dayEvents.length === 1 ? (
                            <div className={cn("w-1.5 h-1.5 rounded-full", getEventTypeColor(dayEvents[0].type))} />
                          ) : (
                            <div className="flex gap-0.5">
                              {dayEvents.slice(0, 3).map((event, i) => (
                                <div 
                                  key={i}
                                  className={cn("w-1 h-1 rounded-full", getEventTypeColor(event.type))} 
                                />
                              ))}
                              {dayEvents.length > 3 && (
                                <div className="w-1 h-1 rounded-full bg-gray-400" />
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            /* Day View */
            <div className="flex-1 flex flex-col">
              {/* All-day events section - Fixed/Sticky - More prominent */}
              {dayEvents.filter(isAllDayEvent).length > 0 && (
                <div className="mb-3 pb-2 border-b border-border bg-gradient-to-r from-orange-50 to-amber-50 dark:from-orange-950/20 dark:to-amber-950/20 sticky top-0 z-10 rounded-md p-2">
                  <div className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-2">
                    <span>All Day / Tasks</span>
                    <span className="bg-orange-500 text-white px-1.5 py-0.5 rounded text-xs">{dayEvents.filter(isAllDayEvent).length}</span>
                  </div>
                  <div className="space-y-1 max-h-28 overflow-y-auto">
                    {dayEvents.filter(isAllDayEvent).map((event) => (
                      <div
                        key={event.id}
                        className={cn(
                          "rounded-md p-2 text-xs font-medium text-white border border-white/20 shadow-sm cursor-pointer hover:opacity-90",
                          getEventTypeColor(event.type)
                        )}
                        onClick={(e) => handleEventClick(event, e)}
                        data-testid={`all-day-event-${event.id}`}
                        title={event.title}
                      >
                        <div className="flex items-start gap-1">
                          <span className="font-medium flex-1 break-words line-clamp-2">{event.title}</span>
                          <span className="text-[10px] opacity-75 capitalize flex-shrink-0">{event.type}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              
              {/* Scrollable time-based events */}
              <div 
                ref={scrollContainerRef}
                className="flex-1 overflow-auto" 
                style={{ 
                  maxHeight: dayEvents.filter(isAllDayEvent).length > 0 ? '220px' : '300px' 
                }}
              >
                <div className="flex" style={{ height: `${17 * 60}px` }}>
                  {/* Time slots */}
                  <div className="flex-shrink-0 w-16 pr-2">
                    {timeSlots.map((hour) => (
                      <div
                        key={hour}
                        className="h-[60px] text-xs text-muted-foreground font-medium flex items-start pt-1"
                      >
                        {format(new Date(currentDate).setHours(hour, 0, 0, 0), 'h a')}
                      </div>
                    ))}
                  </div>
                  
                  {/* Events area */}
                  <div className="flex-1 relative border-l border-border">
                    {/* Hour grid lines */}
                    {timeSlots.map((hour) => (
                      <div
                        key={`grid-${hour}`}
                        className="absolute w-full h-[1px] bg-border"
                        style={{ top: `${(hour - 6) * 60}px` }}
                      />
                    ))}
                    
                    {/* Drop zones for each hour */}
                    {timeSlots.map((hour) => (
                      <div
                        key={`drop-zone-${hour}`}
                        className={cn(
                          "absolute w-full h-[60px] transition-colors",
                          dropTargetTime !== null && dropTargetTime >= (hour - 6) * 60 && dropTargetTime < (hour - 6) * 60 + 60
                            ? "bg-blue-100 dark:bg-blue-900/20 border-2 border-dashed border-blue-400"
                            : "hover:bg-muted/20"
                        )}
                        style={{ top: `${(hour - 6) * 60}px` }}
                        onDragOver={(e) => handleDragOver(e, hour, 0)}
                        onDragLeave={handleDragLeave}
                        onDrop={(e) => handleDrop(e, hour, 0)}
                      />
                    ))}
                    
                    {/* Timed Events */}
                    {(() => {
                      const timedEvents = dayEvents.filter(event => !isAllDayEvent(event));
                      const eventLayout = getEventLayout(dayEvents);
                      
                      return timedEvents.map((event) => {
                        const position = getEventPosition(event);
                        const layout = eventLayout.get(event.id) || { column: 0, totalColumns: 1 };
                        const isDraggable = event.type === 'todo' && !event.isUndated && !!event.dueDate;
                        const isClickable = event.type === 'google-calendar' || (!event.isReadOnly && (event.type === 'todo' || event.type === 'goal' || event.type === 'issue'));
                        
                        // Calculate width and left position based on column layout
                        const gap = 2; // 2px gap between columns
                        const widthPercent = (100 - (layout.totalColumns - 1) * gap) / layout.totalColumns;
                        const leftPercent = layout.column * (widthPercent + gap);
                        
                        return (
                          <div
                            key={event.id}
                            className={cn(
                              "absolute rounded-md p-1.5 text-xs font-medium text-white border-2 border-white/40 shadow-sm overflow-hidden flex flex-col",
                              getEventTypeColor(event.type),
                              isDraggable ? "cursor-move hover:opacity-80" : isClickable ? "cursor-pointer hover:opacity-80" : "cursor-default"
                            )}
                            style={{
                              top: `${position.top + 1}px`,
                              height: `${Math.max(position.height - 3, 24)}px`,
                              minHeight: '24px',
                              left: `calc(${leftPercent}% + 4px)`,
                              width: `calc(${widthPercent}% - 8px)`,
                            }}
                            draggable={isDraggable}
                            onDragStart={(e) => isDraggable && handleDragStart(e, event)}
                            onDragEnd={handleDragEnd}
                            onClick={(e) => isClickable && handleEventClick(event, e)}
                            data-testid={`day-event-${event.id}`}
                            title={event.title}
                          >
                            <div className="font-medium text-[11px] leading-tight break-words line-clamp-3 flex-1">{event.title}</div>
                            {event.dueDate && position.height >= 40 && (
                              <div className="text-[10px] opacity-90 mt-0.5 flex-shrink-0">
                                {format(new Date(event.dueDate), 'h:mm a')}
                              </div>
                            )}
                          </div>
                        );
                      });
                    })()}
                    
                    {/* Current time indicator (if viewing today) - Google Calendar style */}
                    {isSameDay(currentDate, new Date()) && (() => {
                      const now = new Date();
                      const nowHour = getHours(now);
                      const nowMinute = getMinutes(now);
                      const currentTimeTop = ((nowHour - 6) * 60 + nowMinute);
                      const currentTimeString = format(now, 'h:mm a');
                      
                      // Only show if within 6 AM - 10 PM range
                      if (nowHour >= 6 && nowHour <= 22) {
                        return (
                          <div
                            className="absolute left-0 right-0 z-20"
                            style={{ top: `${currentTimeTop}px` }}
                          >
                            {/* Red dot on the left */}
                            <div className="absolute -left-1 w-3 h-3 bg-red-500 rounded-full border-2 border-white shadow-sm -mt-1.5 z-30" />
                            
                            {/* Time label */}
                            <div className="absolute -left-16 -mt-2 text-xs font-medium text-red-500 bg-white px-1 rounded shadow-sm whitespace-nowrap z-30">
                              {currentTimeString}
                            </div>
                            
                            {/* Red line across the timeline */}
                            <div className="w-full border-t-2 border-red-500 shadow-sm" />
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Today's Events Summary */}
        {todayEvents.length > 0 && (
          <div className="mt-3 pt-3 border-t border-border">
            <h4 className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1">
              <Clock className="h-3 w-3" />
              Today ({todayEvents.length})
            </h4>
            <div className="space-y-1 max-h-16 overflow-y-auto">
              {todayEvents.slice(0, 3).map(event => (
                <div key={event.id} className="flex items-center gap-2 text-xs">
                  <div className={cn("w-2 h-2 rounded-full", getEventTypeColor(event.type))} />
                  <span className="truncate flex-1" title={event.title}>
                    {event.title}
                  </span>
                </div>
              ))}
              {todayEvents.length > 3 && (
                <div className="text-xs text-muted-foreground text-center">
                  +{todayEvents.length - 3} more
                </div>
              )}
            </div>
          </div>
        )}
        </CardContent>
      </CollapsibleContent>

      {/* Google Calendar Event Details Dialog */}
      <Dialog open={!!selectedGoogleEvent} onOpenChange={(open) => !open && setSelectedGoogleEvent(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <div className="w-3 h-3 bg-blue-500 rounded-full" />
              {selectedGoogleEvent?.title}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Google Calendar event details
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            {/* Time */}
            {selectedGoogleEvent?.startTime && (
              <div className="flex items-start gap-3">
                <Clock className="h-4 w-4 text-muted-foreground mt-0.5" />
                <div>
                  <div className="font-medium text-sm">
                    {selectedGoogleEvent.allDay 
                      ? format(selectedGoogleEvent.startTime, 'EEEE, MMMM d, yyyy')
                      : format(selectedGoogleEvent.startTime, 'EEEE, MMMM d, yyyy')}
                  </div>
                  {!selectedGoogleEvent.allDay && selectedGoogleEvent.endTime && (
                    <div className="text-sm text-muted-foreground">
                      {format(selectedGoogleEvent.startTime, 'h:mm a')} - {format(selectedGoogleEvent.endTime, 'h:mm a')}
                    </div>
                  )}
                  {selectedGoogleEvent.allDay && (
                    <div className="text-sm text-muted-foreground">All day</div>
                  )}
                </div>
              </div>
            )}
            
            {/* Location */}
            {selectedGoogleEvent?.location && (
              <div className="flex items-start gap-3">
                <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                <div className="text-sm">{selectedGoogleEvent.location}</div>
              </div>
            )}
            
            {/* Description */}
            {selectedGoogleEvent?.description && (
              <div className="flex items-start gap-3">
                <FileText className="h-4 w-4 text-muted-foreground mt-0.5" />
                <div className="text-sm whitespace-pre-wrap max-h-32 overflow-y-auto">
                  {selectedGoogleEvent.description}
                </div>
              </div>
            )}
            
            {/* Open in Google Calendar button */}
            {selectedGoogleEvent?.htmlLink && (
              <div className="pt-2 border-t">
                <a
                  href={selectedGoogleEvent.htmlLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
                >
                  <ExternalLink className="h-4 w-4" />
                  Open in Google Calendar
                </a>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  </Collapsible>
  );
}
import { useState, useEffect, useMemo, useRef } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { 
  Calendar, 
  Filter, 
  ChevronLeft, 
  ChevronRight, 
  Target,
  CheckSquare,
  Bug,
  Milestone,
  Clock,
  MoreHorizontal,
  Plus,
  MapPin,
  ExternalLink,
  FileText,
  Video,
  Pencil
} from "lucide-react";
import { 
  format, 
  startOfWeek, 
  endOfWeek, 
  startOfMonth, 
  endOfMonth, 
  startOfDay,
  endOfDay,
  addDays, 
  addWeeks, 
  addMonths, 
  addYears, 
  subDays, 
  subWeeks, 
  subMonths, 
  subYears, 
  isSameDay, 
  isSameMonth,
  getWeek,
  getDaysInMonth,
  startOfYear,
  endOfYear,
  parse,
  setHours,
  setMinutes,
  getHours,
  getMinutes
} from "date-fns";
import { cn } from "@/lib/utils";
import type { Todo, Goal, Issue, User, CompanyEvent, PersonalEvent } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

type CalendarView = "day" | "week" | "month" | "year";

interface CalendarEvent {
  id: string;
  title: string;
  type: "todo" | "goal" | "issue" | "milestone" | "google-calendar" | "company-event" | "personal-event";
  subtype?: "start" | "due";
  date: Date;
  startTime?: Date;
  endTime?: Date;
  priority?: string;
  status?: string;
  assignee?: User;
  allDay?: boolean;
  isReadOnly?: boolean;
  location?: string;
  description?: string;
  htmlLink?: string;
  eventColor?: string;
  calendarId?: string;
  conferenceData?: {
    entryPoints?: { uri: string; entryPointType: string }[];
  };
}

const TIME_SLOTS = [
  "8:00", "9:00", "10:00", "11:00", "12:00", "13:00", 
  "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", 
  "20:00", "21:00", "22:00", "23:00"
];

const EVENT_COLORS: Record<string, string> = {
  todo: "bg-amber-500",
  goal: "bg-orange-500", 
  issue: "bg-red-500",
  milestone: "bg-purple-500",
  "google-calendar": "bg-blue-500",
  "company-event": "bg-violet-500",
  "personal-event": "bg-emerald-500"
};

export default function CalendarPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  
  // Calendar state
  const [currentView, setCurrentView] = useState<CalendarView>("week");
  const [currentDate, setCurrentDate] = useState(new Date());
  
  // Filter state
  const [showTodos, setShowTodos] = useState(true);
  const [showGoals, setShowGoals] = useState(true);
  const [showIssues, setShowIssues] = useState(true);
  const [showMilestones, setShowMilestones] = useState(true);
  const [showGoogleCalendar, setShowGoogleCalendar] = useState(true);
  const [showCompanyEvents, setShowCompanyEvents] = useState(true);
  const [showPersonalEvents, setShowPersonalEvents] = useState(true);
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("all");
  
  // Mobile state
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  
  // Google Calendar event details dialog
  const [selectedGoogleEvent, setSelectedGoogleEvent] = useState<CalendarEvent | null>(null);
  const [isEditingGoogleEvent, setIsEditingGoogleEvent] = useState(false);
  const [editEventDate, setEditEventDate] = useState<string>("");
  const [editEventStartTime, setEditEventStartTime] = useState<string>("");
  const [editEventEndTime, setEditEventEndTime] = useState<string>("");
  
  // Touch support for mobile drag and drop
  const [touchState, setTouchState] = useState<{
    isDragging: boolean;
    draggedTodo: CalendarEvent | null;
    draggedFromDate: Date | null;
    dragOverHour: number | null;
    dragOverDate: Date | null;
    touchStart: { x: number; y: number } | null;
    dragOffset: { x: number; y: number };
    suppressClickUntil: number;
  }>({
    isDragging: false,
    draggedTodo: null,
    draggedFromDate: null,
    dragOverHour: null,
    dragOverDate: null,
    touchStart: null,
    dragOffset: { x: 0, y: 0 },
    suppressClickUntil: 0
  });
  
  // Touch resize state
  const [touchResizeState, setTouchResizeState] = useState<{
    isResizing: boolean;
    resizeType: 'top' | 'bottom' | null;
    todoId: string | null;
    originalEvent: CalendarEvent | null;
    touchStart: { x: number; y: number } | null;
    previewStart?: Date;
    previewEnd?: Date;
  }>({
    isResizing: false,
    resizeType: null,
    todoId: null,
    originalEvent: null,
    touchStart: null,
    previewStart: undefined,
    previewEnd: undefined
  });
  
  // Detect if device supports touch
  const isTouchDevice = () => {
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  };
  
  // Drag and drop state for better precision
  const [dragState, setDragState] = useState<{
    isDragging: boolean;
    cachedRects: { [key: string]: DOMRect };
    dragIndicator: { show: boolean; x: number; y: number; time: string; day: Date } | null;
  }>({
    isDragging: false,
    cachedRects: {},
    dragIndicator: null
  });

  // Resize state for todo duration adjustment
  const [resizeState, setResizeState] = useState<{
    isResizing: boolean;
    resizeType: 'top' | 'bottom' | null;
    todoId: string | null;
    originalEvent: CalendarEvent | null;
    cachedRects: { [key: string]: DOMRect };
    previewStart?: Date;
    previewEnd?: Date;
    initialMouseY?: number;
  }>({
    isResizing: false,
    resizeType: null,
    todoId: null,
    originalEvent: null,
    cachedRects: {},
    previewStart: undefined,
    previewEnd: undefined,
    initialMouseY: undefined
  });

  // Drag and drop state for day view todos
  const [dayDragState, setDayDragState] = useState<{
    isDragging: boolean;
    draggedTodo: CalendarEvent | null;
    draggedFromDate: Date | null;
    dragOverHour: number | null;
    dragOffset: { x: number; y: number };
  }>({
    isDragging: false,
    draggedTodo: null,
    draggedFromDate: null,
    dragOverHour: null,
    dragOffset: { x: 0, y: 0 }
  });

  // Quick todo/event creation state
  const [quickTodoState, setQuickTodoState] = useState<{
    isCreating: boolean;
    selectedDate: Date | null;
    selectedTime: { hour: number; minute: number } | null;
    title: string;
    creationType: "todo" | "google-calendar";
  }>({
    isCreating: false,
    selectedDate: null,
    selectedTime: null,
    title: "",
    creationType: "todo"
  });

  // Refs for scroll containers
  const dayViewScrollRef = useRef<HTMLDivElement>(null);
  const weekViewScrollRef = useRef<HTMLDivElement>(null);

  // Helper function to scroll to business hours or current time
  const scrollToCurrentTime = (scrollContainer: HTMLDivElement | null) => {
    if (!scrollContainer) return;
    
    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    
    // Use the actual rendered hour range from TIME_SLOTS (8 AM to 11 PM)
    const startHour = 8;
    const endHour = 23;
    const totalHours = endHour - startHour + 1;
    
    // Always scroll to current time when explicitly requested
    const targetTimeDecimal = currentHour + currentMinute / 60;
    
    // Calculate position relative to rendered hour range (8 AM to 11 PM)
    const positionPercent = Math.max(0, (targetTimeDecimal - startHour) / totalHours);
    
    // Get the scroll dimensions
    const scrollHeight = scrollContainer.scrollHeight;
    const containerHeight = scrollContainer.clientHeight;
    const maxScrollTop = scrollHeight - containerHeight;
    
    // Center current time in view
    const targetScrollTop = (positionPercent * scrollHeight) - (containerHeight / 2);
    const clampedScrollTop = Math.max(0, Math.min(targetScrollTop, maxScrollTop));
    
    // Smooth scroll to the position
    scrollContainer.scrollTo({
      top: clampedScrollTop,
      behavior: 'smooth'
    });
  };

  const goToToday = () => {
    setCurrentDate(new Date());
    // Add a small delay to ensure the date change is processed and DOM is updated
    setTimeout(() => {
      if (currentView === 'day') {
        scrollToCurrentTime(dayViewScrollRef.current);
      } else if (currentView === 'week') {
        scrollToCurrentTime(weekViewScrollRef.current);
      }
    }, 150);
  };

  const scrollToRelevantTime = (scrollContainer: HTMLDivElement | null) => {
    if (!scrollContainer) return;
    
    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    
    // Check if we're viewing today or the current week contains today
    const isToday = isSameDay(currentDate, now);
    const currentWeekStart = startOfWeek(currentDate);
    const currentWeekEnd = endOfWeek(currentDate);
    const isCurrentWeek = now >= currentWeekStart && now <= currentWeekEnd;
    const shouldShowCurrentTime = (currentView === 'day' && isToday) || (currentView === 'week' && isCurrentWeek);
    
    // Use the actual rendered hour range from TIME_SLOTS (8 AM to 11 PM)
    const startHour = 8;
    const endHour = 23;
    const totalHours = endHour - startHour + 1;
    
    // Always scroll to current time when viewing today or current week
    // For other dates, scroll to 8 AM (start of business hours)
    let targetTimeDecimal;
    if (shouldShowCurrentTime) {
      // Always show current time when viewing current day/week
      // Clamp to visible range (8 AM - 11 PM)
      targetTimeDecimal = Math.max(startHour, Math.min(currentHour + currentMinute / 60, endHour));
    } else {
      // Default to 8 AM for other dates
      targetTimeDecimal = startHour;
    }
    
    // Calculate position relative to rendered hour range (8 AM to 11 PM)
    const positionPercent = Math.max(0, (targetTimeDecimal - startHour) / totalHours);
    
    // Get the scroll dimensions
    const scrollHeight = scrollContainer.scrollHeight;
    const containerHeight = scrollContainer.clientHeight;
    const maxScrollTop = scrollHeight - containerHeight;
    
    // Center current time in view
    const targetScrollTop = (positionPercent * scrollHeight) - (containerHeight / 2);
    const clampedScrollTop = Math.max(0, Math.min(targetScrollTop, maxScrollTop));
    
    // Smooth scroll to the position
    scrollContainer.scrollTo({
      top: clampedScrollTop,
      behavior: 'smooth'
    });
  };

  // Auto-scroll to business hours or current time when view changes or page loads
  useEffect(() => {
    const timer = setTimeout(() => {
      if (currentView === 'day') {
        scrollToRelevantTime(dayViewScrollRef.current);
      } else if (currentView === 'week') {
        scrollToRelevantTime(weekViewScrollRef.current);
      }
    }, 100); // Small delay to ensure DOM is rendered
    
    return () => clearTimeout(timer);
  }, [currentView, currentDate]); // Re-run when view or date changes

  // Create todo mutation for quick creation
  const createTodoMutation = useMutation({
    mutationFn: async (todoData: { title: string; description?: string; assigneeId: string; teamId: string; dueDate?: string; startDate?: string }) => {
      const res = await apiRequest("POST", "/api/todos", todoData);
      return await res.json();
    },
    onSuccess: () => {
      // Refresh todos data - invalidate all possible todo queries
      queryClient.invalidateQueries({ queryKey: ['/api/users', user?.id, 'todos'] });
      queryClient.invalidateQueries({ queryKey: ['/api/teams', selectedTeamId, 'todos'] });
      queryClient.invalidateQueries({ queryKey: ['/api/dashboard/team-todos'] });
      queryClient.invalidateQueries({ queryKey: ['/api/dashboard/stats'] });
      // Clear quick todo state
      setQuickTodoState({
        isCreating: false,
        selectedDate: null,
        selectedTime: null,
        title: "",
        creationType: "todo"
      });
      toast({
        title: "Success",
        description: "Todo created successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: `Failed to create todo: ${error.message}`,
        variant: "destructive",
      });
    }
  });

  // Handler for clicking on time slots to create new todos
  const handleTimeSlotClick = (date: Date, hour: number) => {
    console.log('handleTimeSlotClick called', { date: format(date, "yyyy-MM-dd"), hour, user: !!user, selectedTeamId });
    if (!user || !selectedTeamId) {
      console.log('Missing user or selectedTeamId', { user: !!user, selectedTeamId });
      return;
    }
    
    // Calculate the clicked time by setting the hour on the clicked date
    const clickedDateTime = setHours(setMinutes(date, 0), hour);
    
    console.log('Setting quickTodoState to creating mode');
    setQuickTodoState({
      isCreating: true,
      selectedDate: date,
      selectedTime: { hour, minute: 0 },
      title: "",
      creationType: "todo"
    });
  };

  // Handler for creating the quick todo
  const handleQuickTodoSubmit = () => {
    if (!quickTodoState.title.trim() || !quickTodoState.selectedDate || !quickTodoState.selectedTime || !user || !selectedTeamId) {
      return;
    }

    const startDateTime = setHours(
      setMinutes(quickTodoState.selectedDate, quickTodoState.selectedTime.minute), 
      quickTodoState.selectedTime.hour
    );
    const endDateTime = setHours(
      setMinutes(quickTodoState.selectedDate, quickTodoState.selectedTime.minute), 
      quickTodoState.selectedTime.hour + 1
    );

    createTodoMutation.mutate({
      title: quickTodoState.title,
      assigneeId: user.id,
      teamId: selectedTeamId,
      startDate: startDateTime.toISOString(),
      dueDate: endDateTime.toISOString()
    });
  };

  // Handler for canceling quick todo creation
  const handleQuickTodoCancel = () => {
    setQuickTodoState({
      isCreating: false,
      selectedDate: null,
      selectedTime: null,
      title: "",
      creationType: "todo"
    });
  };

  // Create Google Calendar event mutation
  const createGoogleEventMutation = useMutation({
    mutationFn: async (eventData: { summary: string; startDateTime: string; endDateTime: string }) => {
      const res = await apiRequest("POST", "/api/google-calendar/events", eventData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/google-calendar/events'] });
      setQuickTodoState({
        isCreating: false,
        selectedDate: null,
        selectedTime: null,
        title: "",
        creationType: "todo"
      });
      toast({
        title: "Success",
        description: "Google Calendar event created successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: `Failed to create event: ${error.message}`,
        variant: "destructive",
      });
    }
  });

  // Handler for creating the quick event (todo or google calendar)
  const handleQuickEventSubmit = () => {
    if (!quickTodoState.title.trim() || !quickTodoState.selectedDate || !quickTodoState.selectedTime || !user) {
      return;
    }

    const startDateTime = setHours(
      setMinutes(quickTodoState.selectedDate, quickTodoState.selectedTime.minute), 
      quickTodoState.selectedTime.hour
    );
    const endDateTime = setHours(
      setMinutes(quickTodoState.selectedDate, quickTodoState.selectedTime.minute), 
      quickTodoState.selectedTime.hour + 1
    );

    if (quickTodoState.creationType === "google-calendar") {
      createGoogleEventMutation.mutate({
        summary: quickTodoState.title,
        startDateTime: startDateTime.toISOString(),
        endDateTime: endDateTime.toISOString()
      });
    } else {
      if (!selectedTeamId) return;
      createTodoMutation.mutate({
        title: quickTodoState.title,
        assigneeId: user.id,
        teamId: selectedTeamId,
        startDate: startDateTime.toISOString(),
        dueDate: endDateTime.toISOString()
      });
    }
  };

  // Fetch team members
  const { data: teamMembers, isLoading: teamMembersLoading } = useQuery<User[]>({
    queryKey: ["/api/teams", selectedTeamId, "members"],
    enabled: !!selectedTeamId
  });

  // Fetch todos for the team
  const { data: todos = [], isLoading: todosLoading } = useQuery<Todo[]>({
    queryKey: ["/api/teams", selectedTeamId, "todos"],
    enabled: !!selectedTeamId
  });

  // Calculate todo statistics
  const todoStats = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const notArchivedTodos = todos.filter(todo => !todo.archived);
    const activeTodos = notArchivedTodos.filter(todo => todo.status !== 'completed');
    
    const dueToday = activeTodos.filter(todo => {
      if (!todo.dueDate) return false;
      const dueDate = new Date(todo.dueDate);
      dueDate.setHours(0, 0, 0, 0);
      return dueDate.getTime() === today.getTime();
    }).length;
    
    const overdue = activeTodos.filter(todo => {
      if (!todo.dueDate) return false;
      const dueDate = new Date(todo.dueDate);
      dueDate.setHours(0, 0, 0, 0);
      return dueDate.getTime() < today.getTime();
    }).length;
    
    const totalNotArchived = notArchivedTodos.length;
    
    return { dueToday, overdue, totalNotArchived };
  }, [todos]);

  // Fetch goals for the team
  const { data: goals = [], isLoading: goalsLoading } = useQuery<Goal[]>({
    queryKey: ["/api/teams", selectedTeamId, "goals"],
    enabled: !!selectedTeamId
  });

  // Fetch issues for the team
  const { data: issues = [], isLoading: issuesLoading } = useQuery<Issue[]>({
    queryKey: ["/api/teams", selectedTeamId, "issues"],
    enabled: !!selectedTeamId
  });

  // Fetch milestones for the team
  const { data: milestones = [], isLoading: milestonesLoading } = useQuery<any[]>({
    queryKey: ["/api/teams", selectedTeamId, "milestones"],
    enabled: !!selectedTeamId
  });

  // Clear old cached query keys on mount (migration from old key format)
  useEffect(() => {
    if (user?.id) {
      queryClient.removeQueries({ queryKey: ["/api/google-calendar/connection", user.id] });
      queryClient.removeQueries({ queryKey: ["/api/google-calendar/calendars", user.id] });
    }
  }, [user?.id]);

  // Check Google Calendar connection status
  const { data: googleCalendarConnection, isLoading: googleConnectionLoading, refetch: refetchConnection } = useQuery<{
    connected: boolean;
    selectedCalendarId?: string;
    selectedCalendarName?: string;
  }>({
    queryKey: ["/api/google-calendar/connection"],
    enabled: !!user,
    staleTime: 0, // Always refetch on mount
  });

  // Fetch available calendars when connected but no calendar selected for auto-selection
  const { data: availableCalendars } = useQuery<{
    id: string;
    summary: string;
    primary?: boolean;
    accessRole?: string;
  }[]>({
    queryKey: ["/api/google-calendar/calendars"],
    enabled: !!user && !!googleCalendarConnection?.connected && !googleCalendarConnection?.selectedCalendarId
  });

  // Auto-select primary calendar if connected but no calendar selected
  const { mutate: selectCalendar } = useMutation({
    mutationFn: async (calendarData: { calendarId: string; calendarName: string }) => {
      const response = await fetch("/api/google-calendar/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(calendarData)
      });
      if (!response.ok) {
        throw new Error("Failed to select calendar");
      }
      return response.json();
    },
    onSuccess: () => {
      // Invalidate connection query to refetch with new selection
      queryClient.invalidateQueries({ queryKey: ["/api/google-calendar/connection"] });
    }
  });

  // Effect to auto-select primary calendar when available calendars are loaded
  useEffect(() => {
    if (availableCalendars && !googleCalendarConnection?.selectedCalendarId) {
      const primaryCalendar = availableCalendars.find(cal => cal.primary);
      if (primaryCalendar) {
        selectCalendar({
          calendarId: primaryCalendar.id,
          calendarName: primaryCalendar.summary
        });
      }
    }
  }, [availableCalendars, googleCalendarConnection?.selectedCalendarId, selectCalendar]);

  // Fetch Google Calendar events based on current date range - moved after getDateRange function

  // Navigation functions
  const navigateDate = (direction: "prev" | "next") => {
    switch (currentView) {
      case "day":
        setCurrentDate(direction === "next" ? addDays(currentDate, 1) : subDays(currentDate, 1));
        break;
      case "week":
        setCurrentDate(direction === "next" ? addWeeks(currentDate, 1) : subWeeks(currentDate, 1));
        break;
      case "month":
        setCurrentDate(direction === "next" ? addMonths(currentDate, 1) : subMonths(currentDate, 1));
        break;
      case "year":
        setCurrentDate(direction === "next" ? addYears(currentDate, 1) : subYears(currentDate, 1));
        break;
    }
  };

  // Navigate to event detail page
  const handleEventClick = (event: CalendarEvent) => {
    // Handle Google Calendar events - show details dialog
    if (event.type === "google-calendar") {
      setSelectedGoogleEvent(event);
      return;
    }
    
    const originalId = event.id.replace(/-start$|-due$/, ''); // Remove subtype suffixes
    
    switch (event.type) {
      case "todo":
        setLocation(`/todos/${originalId}`);
        break;
      case "goal":
        setLocation(`/goals/${originalId}`);
        break;
      case "issue":
        setLocation(`/issues/${originalId}`);
        break;
      case "milestone":
        // Find the parent goal ID for the milestone
        const milestone = milestones.find(m => m.id === originalId);
        if (milestone && milestone.goalId) {
          setLocation(`/goals/${milestone.goalId}`);
        }
        break;
    }
  };

  // Mutation to update todo dates
  const updateTodoDateMutation = useMutation({
    mutationFn: async ({ todoId, dueDate, startDate }: { todoId: string; dueDate?: string; startDate?: string }) => {
      const updates: any = {};
      if (dueDate !== undefined) updates.dueDate = dueDate;
      if (startDate !== undefined) updates.startDate = startDate;
      
      const response = await fetch(`/api/todos/${todoId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      
      if (!response.ok) {
        throw new Error('Failed to update todo date');
      }
      
      return response.json();
    },
    onSuccess: () => {
      // Refresh todos data - invalidate all possible todo queries
      queryClient.invalidateQueries({ queryKey: ['/api/users', user?.id, 'todos'] });
      queryClient.invalidateQueries({ queryKey: ['/api/teams', selectedTeamId, 'todos'] });
      queryClient.invalidateQueries({ queryKey: ['/api/dashboard/team-todos'] });
      queryClient.invalidateQueries({ queryKey: ['/api/dashboard/stats'] });
      // Invalidate any queries that might contain todo data
      queryClient.invalidateQueries({ 
        predicate: (query) => {
          return query.queryKey.some(key => 
            typeof key === 'string' && (key.includes('todos') || key.includes('dashboard'))
          );
        }
      });
    }
  });

  // Mutation to resize todo duration (update both start and end times)
  const resizeTodoMutation = useMutation({
    mutationFn: async ({ todoId, startDate, dueDate }: { todoId: string; startDate: string; dueDate: string }) => {
      const response = await fetch(`/api/todos/${todoId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startDate, dueDate })
      });
      
      if (!response.ok) {
        throw new Error('Failed to resize todo');
      }
      
      return response.json();
    },
    onSuccess: () => {
      // Refresh todos data
      queryClient.invalidateQueries({ queryKey: ['/api/users', user?.id, 'todos'] });
      queryClient.invalidateQueries({ queryKey: ['/api/teams', selectedTeamId, 'todos'] });
    }
  });

  // Mutation to update Google Calendar event times
  const updateGoogleCalendarEventMutation = useMutation({
    mutationFn: async ({ eventId, startDateTime, endDateTime, calendarId }: { 
      eventId: string; 
      startDateTime: string; 
      endDateTime: string;
      calendarId?: string;
    }) => {
      const response = await fetch(`/api/google-calendar/events/${eventId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startDateTime, endDateTime, calendarId })
      });
      
      if (!response.ok) {
        throw new Error('Failed to update Google Calendar event');
      }
      
      return response.json();
    },
    onSuccess: () => {
      // Refresh Google Calendar events
      queryClient.invalidateQueries({ queryKey: ['/api/google-calendar/events'] });
      toast({
        title: "Event updated",
        description: "Google Calendar event has been moved successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: `Failed to update event: ${error.message}`,
        variant: "destructive",
      });
    }
  });

  // Stable refs to avoid re-subscribing on every state change
  const resizeStateRef = useRef(resizeState);
  resizeStateRef.current = resizeState;

  // Drag and drop handlers for day view
  const handleDragStart = (e: React.DragEvent, event: CalendarEvent) => {
    if (event.type !== 'todo' && event.type !== 'google-calendar') return; // Only allow dragging todos and google calendar events
    
    setDayDragState({
      isDragging: true,
      draggedTodo: event,
      draggedFromDate: event.startTime ? new Date(event.startTime) : new Date(event.date),
      dragOverHour: null,
      dragOffset: { x: 0, y: 0 }
    });

    // Set drag data - include type info for handling different event types
    const dragData = {
      id: event.id,
      type: event.type,
      calendarId: event.calendarId
    };
    e.dataTransfer.setData('application/json', JSON.stringify(dragData));
    e.dataTransfer.setData('text/plain', event.id);
    e.dataTransfer.effectAllowed = 'move';
    
    // Add visual feedback
    (e.currentTarget as HTMLElement).style.opacity = '0.5';
  };

  const handleDragEnd = (e: React.DragEvent) => {
    // Reset visual state
    (e.currentTarget as HTMLElement).style.opacity = '1';
    
    setDayDragState({
      isDragging: false,
      draggedTodo: null,
      draggedFromDate: null,
      dragOverHour: null,
      dragOffset: { x: 0, y: 0 }
    });
  };

  const handleDragOver = (e: React.DragEvent, hour: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    
    setDayDragState(prev => ({
      ...prev,
      dragOverHour: hour
    }));
  };

  const handleDragLeave = () => {
    setDayDragState(prev => ({
      ...prev,
      dragOverHour: null
    }));
  };

  const handleDrop = (e: React.DragEvent, hour: number) => {
    e.preventDefault();
    
    let draggedEvent = dayDragState.draggedTodo;
    let eventId: string | null = null;
    let eventType: string | null = null;
    let calendarId: string | undefined;
    
    // Try to get event data from drag transfer
    try {
      const jsonData = e.dataTransfer.getData('application/json');
      if (jsonData) {
        const parsedData = JSON.parse(jsonData);
        eventId = parsedData.id;
        eventType = parsedData.type;
        calendarId = parsedData.calendarId;
      }
    } catch (err) {
      // Fall back to plain text
    }
    
    // If we don't have the event from state, try to get it from drag data
    if (!draggedEvent) {
      const draggedId = eventId || e.dataTransfer.getData('text/plain');
      if (draggedId) {
        // Find the event in our events
        const events = getEventsForRange();
        const dayEvents = events.filter(event => isSameDay(event.date, currentDate));
        draggedEvent = dayEvents.find(event => event.id === draggedId || event.id.startsWith(draggedId)) || null;
        eventId = draggedId;
      }
    }
    
    if (!draggedEvent) {
      console.warn('No dragged event found for drop operation');
      return;
    }
    
    // Determine event type if not already set
    if (!eventType) {
      eventType = draggedEvent.type;
    }
    
    // Calculate new start time based on dropped hour - use the currently viewed date, not today
    const newStartTime = new Date(currentDate);
    newStartTime.setHours(hour, 0, 0, 0);
    
    // Calculate duration from original event
    let duration = 60; // Default to 1 hour
    if (draggedEvent.startTime && draggedEvent.endTime) {
      const originalStart = new Date(draggedEvent.startTime);
      const originalEnd = new Date(draggedEvent.endTime);
      duration = (originalEnd.getTime() - originalStart.getTime()) / (1000 * 60); // minutes
    }
    
    // Calculate new end time
    const newEndTime = new Date(newStartTime.getTime() + duration * 60 * 1000);
    
    console.log('Dropping event', eventId, 'type', eventType, 'at hour', hour, 'new times:', newStartTime.toISOString(), newEndTime.toISOString());
    
    // Handle based on event type
    if (eventType === 'google-calendar') {
      // Extract the Google Calendar event ID (remove 'google-' prefix)
      const googleEventId = (eventId || draggedEvent.id).replace(/^google-/, '').replace(/-start$|-due$/, '');
      updateGoogleCalendarEventMutation.mutate({
        eventId: googleEventId,
        startDateTime: newStartTime.toISOString(),
        endDateTime: newEndTime.toISOString(),
        calendarId: calendarId || draggedEvent.calendarId
      });
    } else if (eventType === 'todo') {
      // Extract the base todo ID (remove -start or -due suffix)
      const todoId = (eventId || draggedEvent.id).replace(/-start$|-due$/, '');
      updateTodoDateMutation.mutate({
        todoId,
        startDate: newStartTime.toISOString(),
        dueDate: newEndTime.toISOString()
      });
    }
    
    // Reset drag state
    setDayDragState({
      isDragging: false,
      draggedTodo: null,
      draggedFromDate: null,
      dragOverHour: null,
      dragOffset: { x: 0, y: 0 }
    });
  };

  // Touch event handlers for mobile drag and drop
  const handleTouchStart = (e: React.TouchEvent, todo: CalendarEvent) => {
    if (todo.type !== 'todo' && todo.type !== 'google-calendar') return; // Only allow dragging todos and google calendar events
    
    const touch = e.touches[0];
    const touchStart = { x: touch.clientX, y: touch.clientY };
    
    setTouchState({
      isDragging: false, // Set to false initially, will become true on move
      draggedTodo: todo,
      draggedFromDate: todo.startTime ? new Date(todo.startTime) : new Date(todo.date),
      dragOverHour: null,
      dragOverDate: null,
      touchStart,
      dragOffset: { x: 0, y: 0 },
      suppressClickUntil: 0
    });
    
    // Add haptic feedback if available to indicate drag readiness
    if ('vibrate' in navigator) {
      navigator.vibrate(10); // Short vibration to indicate drag start
    }
    
    // Prevent default touch behavior
    e.preventDefault();
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchState.touchStart || !touchState.draggedTodo) return;
    
    e.preventDefault(); // Prevent scrolling
    
    const touch = e.touches[0];
    const deltaX = touch.clientX - touchState.touchStart.x;
    const deltaY = touch.clientY - touchState.touchStart.y;
    
    // Start dragging if moved enough (very low threshold for better mobile experience)
    if (!touchState.isDragging && (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3)) {
      setTouchState(prev => ({
        ...prev,
        isDragging: true,
        dragOffset: { x: deltaX, y: deltaY },
        suppressClickUntil: Date.now() + 300 // Suppress clicks for 300ms after drag starts
      }));
      
      // Enhanced visual feedback for mobile
      const target = e.currentTarget as HTMLElement;
      target.style.opacity = '0.7';
      target.style.transform = `translate(${deltaX}px, ${deltaY}px) scale(1.05)`;
      target.style.zIndex = '1000';
      target.style.boxShadow = '0 8px 25px rgba(0,0,0,0.15)';
      target.style.transition = 'none';
      target.style.pointerEvents = 'none'; // Disable pointer events for reliable hit testing
      
      // Add stronger haptic feedback when drag starts
      if ('vibrate' in navigator) {
        navigator.vibrate(25); // Medium vibration for drag start
      }
    } else if (touchState.isDragging) {
      // Update drag position
      setTouchState(prev => ({
        ...prev,
        dragOffset: { x: deltaX, y: deltaY }
      }));
      
      // Update visual position with enhanced feedback
      const target = e.currentTarget as HTMLElement;
      target.style.transform = `translate(${deltaX}px, ${deltaY}px) scale(1.05)`;
      
      // Add subtle haptic feedback during drag (every 30px movement)
      const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
      if ('vibrate' in navigator && Math.floor(distance / 30) > Math.floor((distance - 10) / 30)) {
        navigator.vibrate(5); // Very short vibration for movement feedback
      }
      
      // Determine which day and hour we're over with visual feedback
      const elementUnder = document.elementFromPoint(touch.clientX, touch.clientY);
      if (elementUnder) {
        // For day view - detect hour slot
        const hourSlot = elementUnder.closest('[data-testid^="hour-slot-"]');
        if (hourSlot) {
          const hourMatch = hourSlot.getAttribute('data-testid')?.match(/hour-slot-(\d+)/);
          if (hourMatch) {
            const hour = parseInt(hourMatch[1]);
            setTouchState(prev => ({
              ...prev,
              dragOverHour: hour,
              dragOverDate: currentDate // Day view uses current date
            }));
            
            // Add visual indicator to drop zone
            hourSlot.classList.add('bg-amber-100', 'dark:bg-amber-900/30');
            
            // Remove from other hour slots
            document.querySelectorAll('[data-testid^="hour-slot-"]').forEach(slot => {
              if (slot !== hourSlot) {
                slot.classList.remove('bg-amber-100', 'dark:bg-amber-900/30');
              }
            });
          }
        } else {
          // For week view - detect day column and find specific hour slot
          const dayColumn = elementUnder.closest('[data-testid^="day-column-"]');
          if (dayColumn) {
            const dayMatch = dayColumn.getAttribute('data-testid')?.match(/day-column-([\d-]+)/);
            if (dayMatch) {
              const dateStr = dayMatch[1];
              const targetDate = new Date(dateStr + 'T00:00:00');
              
              // Find the specific hour slot within this day column
              const hourSlots = dayColumn.querySelectorAll('[data-testid^="hour-slot-"]');
              let targetHour = 1; // Default fallback
              let targetSlot = null;
              
              // Find which hour slot contains the touch point
              for (let i = 0; i < hourSlots.length; i++) {
                const slot = hourSlots[i];
                const rect = slot.getBoundingClientRect();
                if (touch.clientY >= rect.top && touch.clientY <= rect.bottom) {
                  const hourMatch = slot.getAttribute('data-testid')?.match(/hour-slot-(\d+)/);
                  if (hourMatch) {
                    targetHour = parseInt(hourMatch[1]);
                    targetSlot = slot;
                    break;
                  }
                }
              }
              
              setTouchState(prev => ({
                ...prev,
                dragOverHour: targetHour,
                dragOverDate: targetDate
              }));
              
              // Add visual indicator to specific hour slot if found
              if (targetSlot) {
                targetSlot.classList.add('bg-amber-100', 'dark:bg-amber-900/30');
              }
              
              // Remove highlights from other slots and columns
              document.querySelectorAll('[data-testid^="hour-slot-"]').forEach(slot => {
                if (slot !== targetSlot) {
                  slot.classList.remove('bg-amber-100', 'dark:bg-amber-900/30');
                }
              });
              document.querySelectorAll('[data-testid^="day-column-"]').forEach(column => {
                if (column !== dayColumn) {
                  column.classList.remove('bg-amber-100', 'dark:bg-amber-900/30');
                }
              });
            }
          }
        }
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchState.isDragging || !touchState.draggedTodo) {
      // Reset touch state if we weren't dragging
      setTouchState({
        isDragging: false,
        draggedTodo: null,
        draggedFromDate: null,
        dragOverHour: null,
        dragOverDate: null,
        touchStart: null,
        dragOffset: { x: 0, y: 0 },
        suppressClickUntil: 0
      });
      
      // Reset visual state smoothly
      const target = e.currentTarget as HTMLElement;
      target.style.transition = 'all 0.1s ease';
      target.style.opacity = '1';
      target.style.transform = '';
      target.style.zIndex = '';
      target.style.boxShadow = '';
      target.style.pointerEvents = ''; // Restore pointer events
      return;
    }
    
    e.preventDefault();
    
    // Reset visual state with smooth transition
    const target = e.currentTarget as HTMLElement;
    target.style.transition = 'all 0.2s ease';
    target.style.opacity = '1';
    target.style.transform = '';
    target.style.zIndex = '';
    target.style.boxShadow = '';
    target.style.pointerEvents = ''; // Restore pointer events
    
    // Clean up drop zone highlights
    document.querySelectorAll('[data-testid^="hour-slot-"], [data-testid^="day-column-"]').forEach(element => {
      element.classList.remove('bg-amber-100', 'dark:bg-amber-900/30');
    });
    
    // Success haptic feedback if dropped successfully
    if (touchState.dragOverHour !== null && touchState.dragOverDate !== null && 'vibrate' in navigator) {
      navigator.vibrate([30, 10, 30]); // Double vibration for successful drop
    }
    
    // Handle drop if we're over a valid hour and date
    if (touchState.dragOverHour !== null && touchState.dragOverDate !== null) {
      const todoId = touchState.draggedTodo.id.replace(/-start$|-due$/, '');
      
      // Calculate new start time based on drop location - use dragOverDate instead of currentDate
      const newStartTime = new Date(touchState.dragOverDate);
      newStartTime.setHours(touchState.dragOverHour, 0, 0, 0);
      
      // Calculate duration from original todo
      let duration = 60; // Default to 1 hour
      if (touchState.draggedTodo.startTime && touchState.draggedTodo.endTime) {
        const originalStart = new Date(touchState.draggedTodo.startTime);
        const originalEnd = new Date(touchState.draggedTodo.endTime);
        duration = (originalEnd.getTime() - originalStart.getTime()) / (1000 * 60); // minutes
      }
      
      // Calculate new end time
      const newEndTime = new Date(newStartTime.getTime() + duration * 60 * 1000);
      
      // Update the todo
      updateTodoDateMutation.mutate({
        todoId,
        startDate: newStartTime.toISOString(),
        dueDate: newEndTime.toISOString()
      });
    }
    
    // Reset touch state with all fields
    setTouchState({
      isDragging: false,
      draggedTodo: null,
      draggedFromDate: null,
      dragOverHour: null,
      dragOverDate: null,
      touchStart: null,
      dragOffset: { x: 0, y: 0 },
      suppressClickUntil: 0
    });
  };

  // Touch event handlers for resize functionality
  const handleResizeTouchStart = (e: React.TouchEvent, resizeType: 'top' | 'bottom', todo: CalendarEvent) => {
    if (todo.type !== 'todo') return;
    
    e.stopPropagation(); // Prevent triggering drag
    e.preventDefault();
    
    const touch = e.touches[0];
    const touchStart = { x: touch.clientX, y: touch.clientY };
    
    setTouchResizeState({
      isResizing: true,
      resizeType,
      todoId: todo.id.replace(/-start$|-due$/, ''),
      originalEvent: todo,
      touchStart,
      previewStart: todo.startTime ? new Date(todo.startTime) : new Date(todo.date),
      previewEnd: todo.endTime ? new Date(todo.endTime) : new Date(todo.date)
    });
  };

  const handleResizeTouchMove = (e: React.TouchEvent) => {
    if (!touchResizeState.isResizing || !touchResizeState.touchStart || !touchResizeState.originalEvent) return;
    
    e.preventDefault();
    e.stopPropagation(); // Prevent triggering drag handlers
    
    const touch = e.touches[0];
    const deltaY = touch.clientY - touchResizeState.touchStart.y;
    
    // Get actual hour height from DOM instead of hardcoded value
    const hourSlot = document.querySelector('[data-testid^="hour-slot-"]');
    let hourHeight = 80; // Fallback
    if (hourSlot) {
      hourHeight = hourSlot.getBoundingClientRect().height;
    }
    
    const minutesPerPixel = 60 / hourHeight; // Minutes per pixel
    const deltaMinutes = Math.round(deltaY * minutesPerPixel);
    
    // Round to 15-minute increments
    const roundedDeltaMinutes = Math.round(deltaMinutes / 15) * 15;
    
    if (touchResizeState.resizeType === 'bottom') {
      // Resizing from bottom (changing end time)
      const newEndTime = new Date(touchResizeState.originalEvent.endTime || touchResizeState.originalEvent.date);
      newEndTime.setMinutes(newEndTime.getMinutes() + roundedDeltaMinutes);
      
      // Ensure minimum 15 minutes duration
      const startTime = new Date(touchResizeState.originalEvent.startTime || touchResizeState.originalEvent.date);
      if (newEndTime.getTime() - startTime.getTime() < 15 * 60 * 1000) {
        newEndTime.setTime(startTime.getTime() + 15 * 60 * 1000);
      }
      
      setTouchResizeState(prev => ({
        ...prev,
        previewEnd: newEndTime
      }));
    } else if (touchResizeState.resizeType === 'top') {
      // Resizing from top (changing start time)
      const newStartTime = new Date(touchResizeState.originalEvent.startTime || touchResizeState.originalEvent.date);
      newStartTime.setMinutes(newStartTime.getMinutes() + roundedDeltaMinutes);
      
      // Ensure minimum 15 minutes duration
      const endTime = new Date(touchResizeState.originalEvent.endTime || touchResizeState.originalEvent.date);
      if (endTime.getTime() - newStartTime.getTime() < 15 * 60 * 1000) {
        newStartTime.setTime(endTime.getTime() - 15 * 60 * 1000);
      }
      
      setTouchResizeState(prev => ({
        ...prev,
        previewStart: newStartTime
      }));
    }
  };

  const handleResizeTouchEnd = (e: React.TouchEvent) => {
    if (!touchResizeState.isResizing || !touchResizeState.originalEvent || !touchResizeState.todoId) {
      setTouchResizeState({
        isResizing: false,
        resizeType: null,
        todoId: null,
        originalEvent: null,
        touchStart: null,
        previewStart: undefined,
        previewEnd: undefined
      });
      return;
    }
    
    e.preventDefault();
    e.stopPropagation(); // Prevent triggering drag handlers
    
    // Use the preview values for the final update
    if (touchResizeState.previewStart && touchResizeState.previewEnd) {
      resizeTodoMutation.mutate({
        todoId: touchResizeState.todoId,
        startDate: touchResizeState.previewStart.toISOString(),
        dueDate: touchResizeState.previewEnd.toISOString()
      });
    }
    
    // Reset touch resize state
    setTouchResizeState({
      isResizing: false,
      resizeType: null,
      todoId: null,
      originalEvent: null,
      touchStart: null,
      previewStart: undefined,
      previewEnd: undefined
    });
  };

  // Touch cancel handler to reset state on interrupted gestures
  const handleTouchCancel = (e: React.TouchEvent) => {
    // Reset visual state
    const target = e.currentTarget as HTMLElement;
    target.style.opacity = '1';
    target.style.transform = '';
    target.style.zIndex = '';
    
    // Reset touch state
    setTouchState({
      isDragging: false,
      draggedTodo: null,
      draggedFromDate: null,
      dragOverHour: null,
      dragOverDate: null,
      touchStart: null,
      dragOffset: { x: 0, y: 0 },
      suppressClickUntil: Date.now() + 200 // Brief click suppression after cancel
    });
  };

  // Touch resize cancel handler
  const handleResizeTouchCancel = (e: React.TouchEvent) => {
    setTouchResizeState({
      isResizing: false,
      resizeType: null,
      todoId: null,
      originalEvent: null,
      touchStart: null,
      previewStart: undefined,
      previewEnd: undefined
    });
  };

  // Render filter content (shared between mobile and desktop)
  const renderFilterContent = () => (
    <div className="space-y-4">
      {/* Event Type Filters */}
      <div className="space-y-3">
        <h4 className="text-sm font-medium">Event Types</h4>
        
        <div className="space-y-2">
          <div className="flex items-center space-x-2">
            <Checkbox 
              id="todos" 
              checked={showTodos} 
              onCheckedChange={(checked) => setShowTodos(checked === true)}
              data-testid="checkbox-show-todos"
            />
            <label htmlFor="todos" className="text-sm flex items-center gap-2">
              <div className="w-3 h-3 bg-amber-500 rounded"></div>
              Todos
            </label>
          </div>
          
          <div className="flex items-center space-x-2">
            <Checkbox 
              id="goals" 
              checked={showGoals} 
              onCheckedChange={(checked) => setShowGoals(checked === true)}
              data-testid="checkbox-show-goals"
            />
            <label htmlFor="goals" className="text-sm flex items-center gap-2">
              <div className="w-3 h-3 bg-orange-500 rounded"></div>
              Goals
            </label>
          </div>
          
          <div className="flex items-center space-x-2">
            <Checkbox 
              id="issues" 
              checked={showIssues} 
              onCheckedChange={(checked) => setShowIssues(checked === true)}
              data-testid="checkbox-show-issues"
            />
            <label htmlFor="issues" className="text-sm flex items-center gap-2">
              <div className="w-3 h-3 bg-red-500 rounded"></div>
              Issues
            </label>
          </div>
          
          <div className="flex items-center space-x-2">
            <Checkbox 
              id="milestones" 
              checked={showMilestones} 
              onCheckedChange={(checked) => setShowMilestones(checked === true)}
              data-testid="checkbox-show-milestones"
            />
            <label htmlFor="milestones" className="text-sm flex items-center gap-2">
              <div className="w-3 h-3 bg-purple-500 rounded"></div>
              Milestones
            </label>
          </div>
          
          <div className="flex items-center space-x-2">
            <Checkbox 
              id="google-calendar" 
              checked={showGoogleCalendar} 
              onCheckedChange={(checked) => setShowGoogleCalendar(checked === true)}
              data-testid="checkbox-show-google-calendar"
            />
            <label htmlFor="google-calendar" className="text-sm flex items-center gap-2">
              <div className="w-3 h-3 bg-blue-500 rounded"></div>
              Google Calendar
            </label>
          </div>
          
          <div className="flex items-center space-x-2">
            <Checkbox 
              id="company-events" 
              checked={showCompanyEvents} 
              onCheckedChange={(checked) => setShowCompanyEvents(checked === true)}
              data-testid="checkbox-show-company-events"
            />
            <label htmlFor="company-events" className="text-sm flex items-center gap-2">
              <div className="w-3 h-3 bg-violet-500 rounded"></div>
              Company Events
            </label>
          </div>
          
          <div className="flex items-center space-x-2">
            <Checkbox 
              id="personal-events" 
              checked={showPersonalEvents} 
              onCheckedChange={(checked) => setShowPersonalEvents(checked === true)}
              data-testid="checkbox-show-personal-events"
            />
            <label htmlFor="personal-events" className="text-sm flex items-center gap-2">
              <div className="w-3 h-3 bg-emerald-500 rounded"></div>
              Personal Events
            </label>
          </div>
        </div>
      </div>

      <Separator />

      {/* Priority Filter */}
      <div className="space-y-2">
        <h4 className="text-sm font-medium">Priority</h4>
        <Select value={priorityFilter} onValueChange={setPriorityFilter}>
          <SelectTrigger data-testid="select-priority-filter">
            <SelectValue placeholder="All priorities" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All priorities</SelectItem>
            <SelectItem value="1">Priority 1 (Highest)</SelectItem>
            <SelectItem value="2">Priority 2</SelectItem>
            <SelectItem value="3">Priority 3</SelectItem>
            <SelectItem value="4">Priority 4</SelectItem>
            <SelectItem value="5">Priority 5 (Lowest)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Separator />

      {/* Assignee Filter */}
      <div className="space-y-2">
        <h4 className="text-sm font-medium">Assignee</h4>
        <Select value={assigneeFilter} onValueChange={setAssigneeFilter}>
          <SelectTrigger data-testid="select-assignee-filter">
            <SelectValue placeholder="All assignees" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All assignees</SelectItem>
            {teamMembers?.map(member => (
              <SelectItem key={member.id} value={member.id}>
                <div className="flex items-center gap-2">
                  <Avatar className="h-4 w-4">
                    <AvatarFallback className="text-xs">
                      {member.name?.charAt(0)}
                    </AvatarFallback>
                  </Avatar>
                  {member.name}
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Separator />

      {/* Quick Stats */}
      <div className="space-y-2">
        <h4 className="text-sm font-medium">Quick Stats</h4>
        <div className="space-y-1 text-sm text-muted-foreground">
          <div data-testid="text-total-events">
            Total events: {getEventsForRange().length}
          </div>
          <div data-testid="text-todos-count">
            Todos: {getEventsForRange().filter(e => e.type === 'todo').length}
          </div>
          <div data-testid="text-goals-count">
            Goals: {getEventsForRange().filter(e => e.type === 'goal').length}
          </div>
          <div data-testid="text-issues-count">
            Issues: {getEventsForRange().filter(e => e.type === 'issue').length}
          </div>
        </div>
      </div>
    </div>
  );

  // Global mouse event handlers for resizing with real-time preview
  useEffect(() => {
    if (!resizeState.isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      const state = resizeStateRef.current;
      if (!state.isResizing || !state.originalEvent || !state.todoId) return;

      const originalEvent = state.originalEvent;
      const dayKey = format(originalEvent.date, "yyyy-MM-dd");
      const rect = state.cachedRects[dayKey];
      
      if (!rect) return;
      
      // Calculate time based on current mouse position
      const scrollContainer = document.querySelector('.overflow-y-auto');
      const scrollTop = scrollContainer ? scrollContainer.scrollTop : 0;
      const relativeY = e.clientY - rect.top + scrollTop;
      
      // Week view hours (1 AM to 11 PM)
      const startHour = 1;
      const endHour = 23;
      const totalHours = endHour - startHour;
      const pixelsPerHour = rect.height / totalHours;
      const pixelsPerMinute = pixelsPerHour / 60;
      
      // Calculate minutes from top with 15-minute snapping
      const minutesFromTop = Math.max(0, Math.min(totalHours * 60, relativeY / pixelsPerMinute));
      const snappedMinutes = Math.round(minutesFromTop / 15) * 15;
      
      // Calculate the new time
      const hours = Math.floor(snappedMinutes / 60) + startHour;
      const minutes = snappedMinutes % 60;
      
      // Create preview date
      const previewDate = new Date(originalEvent.date);
      previewDate.setHours(Math.min(endHour, hours), minutes, 0, 0);
      
      // Calculate preview start and end based on resize type
      const originalStart = originalEvent.startTime ? new Date(originalEvent.startTime) : new Date(originalEvent.date);
      const originalEnd = originalEvent.endTime ? new Date(originalEvent.endTime) : new Date(originalEvent.date);
      
      let newPreviewStart: Date;
      let newPreviewEnd: Date;
      const minDuration = 15 * 60 * 1000; // 15 minutes minimum
      const maxDuration = 8 * 60 * 60 * 1000; // 8 hours maximum
      
      if (resizeState.resizeType === 'top') {
        // Resizing from top: change start time
        newPreviewStart = previewDate;
        newPreviewEnd = originalEnd;
        
        // Enforce minimum duration
        if (newPreviewStart >= newPreviewEnd) {
          newPreviewStart = new Date(newPreviewEnd.getTime() - minDuration);
        }
        
        // Enforce maximum duration
        const duration = newPreviewEnd.getTime() - newPreviewStart.getTime();
        if (duration > maxDuration) {
          newPreviewStart = new Date(newPreviewEnd.getTime() - maxDuration);
        }
      } else {
        // Resizing from bottom: change end time
        newPreviewStart = originalStart;
        newPreviewEnd = previewDate;
        
        // Enforce minimum duration
        if (newPreviewEnd <= newPreviewStart) {
          newPreviewEnd = new Date(newPreviewStart.getTime() + minDuration);
        }
        
        // Enforce maximum duration
        const duration = newPreviewEnd.getTime() - newPreviewStart.getTime();
        if (duration > maxDuration) {
          newPreviewEnd = new Date(newPreviewStart.getTime() + maxDuration);
        }
      }
      
      // Update preview state for real-time visual feedback
      setResizeState(prev => ({
        ...prev,
        previewStart: newPreviewStart,
        previewEnd: newPreviewEnd
      }));
      
      // Visual feedback: update cursor style
      document.body.style.cursor = 'ns-resize';
    };

    const handleMouseUp = (e: MouseEvent) => {
      const state = resizeStateRef.current;
      if (!state.isResizing || !state.originalEvent || !state.todoId) return;

      // Use the preview values if they exist, otherwise fall back to original calculation
      if (state.previewStart && state.previewEnd) {
        // Validate the final times before sending
        const duration = state.previewEnd.getTime() - state.previewStart.getTime();
        const minDuration = 15 * 60 * 1000; // 15 minutes
        const maxDuration = 8 * 60 * 60 * 1000; // 8 hours
        
        if (duration >= minDuration && duration <= maxDuration) {
          // Update the todo with the preview times
          resizeTodoMutation.mutate({
            todoId: state.todoId,
            startDate: state.previewStart.toISOString(),
            dueDate: state.previewEnd.toISOString()
          });
        }
      }

      // Reset resize state and cursor
      setResizeState({
        isResizing: false,
        resizeType: null,
        todoId: null,
        originalEvent: null,
        cachedRects: {},
        previewStart: undefined,
        previewEnd: undefined,
        initialMouseY: undefined
      });
      
      document.body.style.cursor = '';
    };

    // Add global event listeners
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    // Cleanup
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
    };
  }, [resizeState.isResizing, resizeTodoMutation]);

  // Get date range and title based on current view
  const getDateRange = () => {
    switch (currentView) {
      case "day":
        return {
          start: startOfDay(currentDate),
          end: endOfDay(currentDate),
          title: format(currentDate, "EEEE, MMMM d, yyyy")
        };
      case "week":
        const weekStart = startOfWeek(currentDate);
        const weekEnd = endOfWeek(currentDate);
        return {
          start: weekStart,
          end: weekEnd,
          title: `Week ${getWeek(currentDate)}`
        };
      case "month":
        const monthStart = startOfMonth(currentDate);
        const monthEnd = endOfMonth(currentDate);
        return {
          start: monthStart,
          end: monthEnd,
          title: format(currentDate, "MMMM yyyy")
        };
      case "year":
        const yearStart = startOfYear(currentDate);
        const yearEnd = endOfYear(currentDate);
        return {
          start: yearStart,
          end: yearEnd,
          title: format(currentDate, "yyyy")
        };
    }
  };

  // Fetch Google Calendar events based on current date range
  const dateRange = getDateRange();
  const { data: googleCalendarEventsData = { events: [] }, isLoading: googleEventsLoading } = useQuery<{events: any[]}>({
    queryKey: ["/api/google-calendar/events", dateRange.start.toISOString(), dateRange.end.toISOString()],
    queryFn: async () => {
      const params = new URLSearchParams({
        startDate: dateRange.start.toISOString(),
        endDate: dateRange.end.toISOString()
      });
      const response = await fetch(`/api/google-calendar/events?${params}`);
      if (!response.ok) {
        throw new Error(`Failed to fetch Google Calendar events: ${response.status}`);
      }
      const result = await response.json();
      console.log('Google Calendar events response:', result);
      return result;
    },
    enabled: !!user && !!googleCalendarConnection?.connected && showGoogleCalendar
  });

  // Extract events array from the response
  const googleCalendarEvents = googleCalendarEventsData?.events || [];
  
  // Debug Google Calendar state
  console.log('🔍 Google Calendar Debug:', {
    user: !!user,
    connection: googleCalendarConnection,
    connected: googleCalendarConnection?.connected,
    showGoogleCalendar,
    queryEnabled: !!user && !!googleCalendarConnection?.connected && showGoogleCalendar,
    eventsData: googleCalendarEventsData,
    eventsCount: googleCalendarEvents?.length,
    dateRange: getDateRange()
  });

  // Fetch company events from Preloaded Year (always fetch, filter in render)
  const currentYear = currentDate.getFullYear();
  const { data: companyEvents = [], isLoading: companyEventsLoading } = useQuery<CompanyEvent[]>({
    queryKey: ["/api/company-events", currentYear],
    queryFn: async () => {
      const res = await fetch(`/api/company-events?year=${currentYear}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch company events');
      return res.json();
    },
    enabled: !!user
  });

  // Fetch personal events from Preloaded Year (always fetch, filter in render)
  const { data: personalEvents = [], isLoading: personalEventsLoading } = useQuery<PersonalEvent[]>({
    queryKey: ["/api/personal-events", currentYear],
    queryFn: async () => {
      const res = await fetch(`/api/personal-events?year=${currentYear}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch personal events');
      return res.json();
    },
    enabled: !!user
  });

  // Calculate overall loading state (includes all data sources)
  const dataLoading = todosLoading || goalsLoading || issuesLoading || milestonesLoading || teamMembersLoading || googleConnectionLoading || googleEventsLoading || companyEventsLoading || personalEventsLoading;

  // Convert data to calendar events with time positioning
  const getCalendarEvents = (): CalendarEvent[] => {
    const events: CalendarEvent[] = [];


    // Add todos with start and due dates - SIMPLIFIED LOGIC
    todos.forEach(todo => {
      const assignee = teamMembers?.find(m => m.id === todo.assigneeId);
      
      // Add due date event if it exists (prioritize due dates for calendar display)
      if (todo.dueDate) {
        const dueDate = new Date(todo.dueDate);
        const originalHours = getHours(dueDate);
        const originalMinutes = getMinutes(dueDate);
        
        
        // All-day detection: Check if original date string contains time info
        // If the original date string is date-only (like "2025-09-25") it will be stored as midnight
        // If it contains time (like "2025-09-25T14:30"), it will have specific hours/minutes
        const dueDateString = typeof todo.dueDate === 'string' ? todo.dueDate : todo.dueDate.toISOString();
        const hasTimeComponent = dueDateString.includes('T') && !dueDateString.endsWith('T00:00:00.000Z') && 
                               !dueDateString.endsWith('T00:00:00Z') && !dueDateString.endsWith('T00:00:00');
        
        const isAllDay = !hasTimeComponent;
        
        const dueTime = setHours(setMinutes(dueDate, originalMinutes), originalHours);
          
        events.push({
          id: `${todo.id}-due`,
          title: todo.title,
          type: "todo",
          subtype: "due",
          date: dueDate,
          startTime: isAllDay ? undefined : dueTime,
          endTime: isAllDay ? undefined : setHours(setMinutes(dueTime, 0), getHours(dueTime) + 1),
          priority: todo.priority || undefined,
          status: todo.status || undefined,
          assignee,
          allDay: isAllDay
        });
        
      }
      
      // Add start date event if it exists and NO due date (to avoid duplicates)
      if (todo.startDate && !todo.dueDate) {
        const startDate = new Date(todo.startDate);
        const originalHours = getHours(startDate);
        const originalMinutes = getMinutes(startDate);
        
        
        // Same all-day detection logic for start dates
        const startDateString = typeof todo.startDate === 'string' ? todo.startDate : todo.startDate.toISOString();
        const hasTimeComponent = startDateString.includes('T') && !startDateString.endsWith('T00:00:00.000Z') && 
                               !startDateString.endsWith('T00:00:00Z') && !startDateString.endsWith('T00:00:00');
        
        const isAllDay = !hasTimeComponent;
        
        const startTime = setHours(setMinutes(startDate, originalMinutes), originalHours);
          
        events.push({
          id: `${todo.id}-start`,
          title: todo.title,
          type: "todo",
          subtype: "start",
          date: startDate,
          startTime: isAllDay ? undefined : startTime,
          endTime: isAllDay ? undefined : setHours(setMinutes(startTime, 0), getHours(startTime) + 1),
          priority: todo.priority || undefined,
          status: todo.status || undefined,
          assignee,
          allDay: isAllDay
        });
        
      }
      
    });


    // Add goals with start and due dates
    goals.forEach(goal => {
      const assignee = teamMembers?.find(m => m.id === goal.assigneeId);
      
      // Add start date event if it exists
      if (goal.startDate) {
        const startDate = new Date(goal.startDate);
        const startTime = setHours(setMinutes(startDate, 0), getHours(startDate) || 9); // Use existing hour or default to 9 AM
          
        events.push({
          id: `${goal.id}-start`,
          title: goal.title,
          type: "goal",
          subtype: "start",
          date: startDate,
          startTime,
          endTime: setHours(setMinutes(startTime, 0), getHours(startTime) + 1), // Default 1 hour duration
          priority: goal.priority || undefined,
          status: goal.status || undefined,
          assignee,
          allDay: getHours(startDate) === 0 && getMinutes(startDate) === 0
        });
      }
      
      // Add due date event if it exists and different from start date
      if (goal.dueDate && (!goal.startDate || !isSameDay(new Date(goal.dueDate), new Date(goal.startDate)))) {
        const dueDate = new Date(goal.dueDate);
        const dueTime = setHours(setMinutes(dueDate, 0), getHours(dueDate) || 17); // Use existing hour or default to 5 PM
          
        events.push({
          id: `${goal.id}-due`,
          title: goal.title,
          type: "goal",
          subtype: "due",
          date: dueDate,
          startTime: dueTime,
          endTime: setHours(setMinutes(dueTime, 0), getHours(dueTime) + 1),
          priority: goal.priority || undefined,
          status: goal.status || undefined,
          assignee,
          allDay: getHours(dueDate) === 0 && getMinutes(dueDate) === 0
        });
      }
    });

    // Add issues with due dates
    issues.forEach(issue => {
      if (issue.dueDate) {
        const assignee = teamMembers?.find(m => m.id === issue.assigneeId);
        const dueDate = new Date(issue.dueDate);
        const dueTime = setHours(setMinutes(dueDate, 0), getHours(dueDate) || 17); // Use existing hour or default to 5 PM
          
        events.push({
          id: issue.id,
          title: issue.title,
          type: "issue",
          date: dueDate,
          startTime: dueTime,
          endTime: setHours(setMinutes(dueTime, 0), getHours(dueTime) + 1),
          priority: issue.priority || undefined,
          status: issue.status || undefined,
          assignee,
          allDay: getHours(dueDate) === 0 && getMinutes(dueDate) === 0
        });
      }
    });

    // Add milestones with due dates
    milestones.forEach(milestone => {
      if (milestone.dueDate) {
        const assignee = teamMembers?.find(m => m.id === milestone.assigneeId);
        const dueDate = new Date(milestone.dueDate);
        const dueTime = setHours(setMinutes(dueDate, 0), getHours(dueDate) || 17); // Use existing hour or default to 5 PM
          
        events.push({
          id: milestone.id,
          title: milestone.title,
          type: "milestone",
          date: dueDate,
          startTime: dueTime,
          endTime: setHours(setMinutes(dueTime, 0), getHours(dueTime) + 1),
          priority: undefined,
          status: milestone.completed ? "completed" : "not_started",
          assignee,
          allDay: getHours(dueDate) === 0 && getMinutes(dueDate) === 0
        });
      }
    });

    // Add Google Calendar events if enabled and connected
    console.log('📅 Processing Google Calendar events:', {
      showGoogleCalendar,
      hasEvents: !!googleCalendarEvents?.length,
      eventCount: googleCalendarEvents?.length,
      eventsArray: googleCalendarEvents
    });
    
    if (showGoogleCalendar && googleCalendarEvents?.length > 0) {
      console.log('✅ Adding Google Calendar events to calendar');
      try {
        let addedCount = 0;
        googleCalendarEvents.forEach((googleEvent, index) => {
          console.log(`📝 Processing Google event ${index}:`, googleEvent);
          
          // Safely access nested properties with null checks
          if (!googleEvent || !googleEvent.start) {
            console.warn('❌ Invalid Google Calendar event structure:', googleEvent);
            return;
          }

          // Parse start time - handle both nested and flat structures
          let startTime = null;
          if (googleEvent.start?.dateTime) {
            startTime = new Date(googleEvent.start.dateTime);
          } else if (googleEvent.start?.date) {
            startTime = new Date(`${googleEvent.start.date}T00:00:00`);
          } else if (typeof googleEvent.start === 'string') {
            // Handle flat structure where start is directly a date string
            startTime = new Date(googleEvent.start);
          }

          // Parse end time - handle both nested and flat structures  
          let endTime = null;
          if (googleEvent.end?.dateTime) {
            endTime = new Date(googleEvent.end.dateTime);
          } else if (googleEvent.end?.date) {
            // For all-day events, Google's end.date is exclusive (next day)
            const exclusiveEndDate = new Date(`${googleEvent.end.date}T12:00:00`);
            endTime = new Date(exclusiveEndDate.getTime() - 24 * 60 * 60 * 1000);
            endTime.setHours(23, 59, 59, 999);
          } else if (typeof googleEvent.end === 'string') {
            // Handle flat structure where end is directly a date string
            endTime = new Date(googleEvent.end);
          }

          if (startTime && !isNaN(startTime.getTime())) {
            // Determine if it's all-day: check if start is date-only format (YYYY-MM-DD)
            const isAllDay = (typeof googleEvent.start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(googleEvent.start)) ||
                            (googleEvent.start?.date && !googleEvent.start?.dateTime);
            
            const calendarEvent = {
              id: `google-${googleEvent.id}`,
              title: googleEvent.title || googleEvent.summary || 'Untitled Event',
              type: "google-calendar" as const,
              date: startTime,
              startTime: startTime,
              endTime: endTime && !isNaN(endTime.getTime()) ? endTime : startTime,
              allDay: isAllDay,
              isReadOnly: false,
              location: googleEvent.location,
              description: googleEvent.description,
              htmlLink: googleEvent.htmlLink,
              calendarId: googleCalendarConnection?.selectedCalendarId,
              conferenceData: googleEvent.conferenceData
            };
            
            console.log('🎯 Adding calendar event:', calendarEvent);
            events.push(calendarEvent);
            addedCount++;
          } else {
            console.warn('❌ Invalid start time for event:', googleEvent);
          }
        });
        console.log(`✅ Added ${addedCount} Google Calendar events to calendar`);
      } catch (error) {
        console.error('❌ Error processing Google Calendar events:', error);
        // Continue without Google Calendar events if there's an error
      }
    } else {
      console.log('❌ Not adding Google Calendar events:', {
        showGoogleCalendar,
        hasEvents: !!googleCalendarEvents?.length,
        eventCount: googleCalendarEvents?.length
      });
    }

    // Add company events from Preloaded Year (all-day events) - always process, filter later
    if (companyEvents?.length > 0) {
      companyEvents.forEach((companyEvent) => {
        const startDate = new Date(companyEvent.startDate + 'T00:00:00');
        const endDate = new Date(companyEvent.endDate + 'T23:59:59');
        
        let currentDate = new Date(startDate);
        while (currentDate <= endDate) {
          events.push({
            id: `company-event-${companyEvent.id}-${format(currentDate, 'yyyy-MM-dd')}`,
            title: `🏢 ${companyEvent.name || companyEvent.eventType}`,
            type: "company-event",
            date: new Date(currentDate),
            allDay: true,
            isReadOnly: true,
            eventColor: companyEvent.color,
            description: `Company event: ${companyEvent.eventType}`
          });
          currentDate = addDays(currentDate, 1);
        }
      });
    }

    // Add personal events from Preloaded Year (all-day events) - always process, filter later
    if (personalEvents?.length > 0) {
      personalEvents.forEach((personalEvent) => {
        const startDate = new Date(personalEvent.startDate + 'T00:00:00');
        const endDate = new Date(personalEvent.endDate + 'T23:59:59');
        
        let currentDate = new Date(startDate);
        while (currentDate <= endDate) {
          events.push({
            id: `personal-event-${personalEvent.id}-${format(currentDate, 'yyyy-MM-dd')}`,
            title: `📌 ${personalEvent.name || personalEvent.eventType}`,
            type: "personal-event",
            date: new Date(currentDate),
            allDay: true,
            isReadOnly: true,
            eventColor: personalEvent.color,
            description: `Personal event: ${personalEvent.eventType}`
          });
          currentDate = addDays(currentDate, 1);
        }
      });
    }

    
    // Apply filters
    return events.filter(event => {
      // Type filter
      if (event.type === "todo" && !showTodos) return false;
      if (event.type === "goal" && !showGoals) return false;
      if (event.type === "issue" && !showIssues) return false;
      if (event.type === "milestone" && !showMilestones) return false;
      if (event.type === "google-calendar" && !showGoogleCalendar) return false;
      if (event.type === "company-event" && !showCompanyEvents) return false;
      if (event.type === "personal-event" && !showPersonalEvents) return false;

      // Priority filter
      if (priorityFilter !== "all" && event.priority !== priorityFilter) return false;

      // Assignee filter
      if (assigneeFilter !== "all" && event.assignee?.id !== assigneeFilter) return false;

      return true;
    });
  };

  // Get events for current date range
  const getEventsForRange = () => {
    const { start, end } = getDateRange();
    const events = getCalendarEvents();
    
    return events.filter(event => {
      return event.date >= start && event.date <= end;
    });
  };

  // Calculate event position in timeline (0-1 based on hour)
  const getEventPosition = (time: Date) => {
    const hour = getHours(time);
    const minute = getMinutes(time);
    const startHour = 1; // 1 AM
    const endHour = 23; // 11 PM
    
    if (hour < startHour) return 0;
    if (hour >= endHour) return 1;
    
    return ((hour - startHour) + (minute / 60)) / (endHour - startHour);
  };

  // Calculate event duration in hours
  const getEventDuration = (startTime: Date, endTime: Date) => {
    return (endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60);
  };

  // Render event icon
  const getEventIcon = (type: string, subtype?: string) => {
    if (subtype === "start") {
      return <Clock className="h-3 w-3" />;
    }
    
    switch (type) {
      case "todo": return <CheckSquare className="h-3 w-3" />;
      case "goal": return <Target className="h-3 w-3" />;
      case "issue": return <Bug className="h-3 w-3" />;
      case "milestone": return <Milestone className="h-3 w-3" />;
      default: return <Clock className="h-3 w-3" />;
    }
  };

  // Render timeline for day/week views
  const renderTimeline = () => (
    <div className="flex-1 relative">
      {/* Time labels */}
      <div className="absolute left-0 top-0 w-16 h-full">
        {TIME_SLOTS.map((time, index) => (
          <div 
            key={time} 
            className="absolute text-xs text-muted-foreground text-right pr-2"
            style={{ top: `${(index / (TIME_SLOTS.length - 1)) * 100}%` }}
            data-testid={`time-label-${time}`}
          >
            {time}
          </div>
        ))}
      </div>
      
      {/* Timeline grid */}
      <div className="ml-16 h-full relative border-l border-border">
        {TIME_SLOTS.map((_, index) => (
          <div 
            key={index}
            className="absolute w-full border-t border-border/50"
            style={{ top: `${(index / (TIME_SLOTS.length - 1)) * 100}%` }}
          />
        ))}
      </div>
    </div>
  );

  // Render day view
  const renderDayView = () => {
    const events = getEventsForRange();
    const dayEvents = events.filter(event => isSameDay(event.date, currentDate));
    const dayOfWeek = format(currentDate, "EEE").toUpperCase();
    const dayNumber = format(currentDate, "d");
    const monthName = format(currentDate, "MMMM");

    // Define hours from 1 AM to 11 PM for the daily view
    const startHour = 1;
    const endHour = 23;
    const totalHours = endHour - startHour + 1;
    const hours = Array.from({ length: totalHours }, (_, i) => i + startHour);

    // Separate all-day events from timed events
    const allDayEvents = dayEvents.filter(event => event.allDay);
    const timedEvents = dayEvents.filter(event => !event.allDay && event.startTime && event.endTime);

    // Helper function to calculate event position and height
    const getEventStyle = (event: any, column: number = 0, totalColumns: number = 1) => {
      if (!event.startTime || !event.endTime) return { top: 0, height: 60, left: '0%', width: '100%' };
      
      const eventStart = new Date(event.startTime);
      const eventEnd = new Date(event.endTime);
      
      // Calculate hours as decimal (e.g., 8.5 for 8:30 AM)
      const startDecimal = eventStart.getHours() + eventStart.getMinutes() / 60;
      const endDecimal = eventEnd.getHours() + eventEnd.getMinutes() / 60;
      
      // Calculate position relative to 7 AM start
      const topPercent = Math.max(0, (startDecimal - startHour) / totalHours) * 100;
      const duration = Math.max(0.5, endDecimal - startDecimal); // Minimum 30 minutes
      const heightPercent = (duration / totalHours) * 100;
      
      // Subtract a larger gap for clearer visual separation between adjacent events
      const verticalGap = 0.4;
      const adjustedHeightPercent = Math.max(2, heightPercent - verticalGap);
      
      // Calculate horizontal position for overlapping events
      const columnWidth = 100 / totalColumns;
      const leftPercent = column * columnWidth;
      
      return {
        top: `${topPercent}%`,
        height: `${Math.min(adjustedHeightPercent, 100 - topPercent)}%`,
        left: `${leftPercent}%`,
        width: `${columnWidth - 1}%` // Small gap between columns
      };
    };

    // Calculate overlapping events and assign columns
    const getEventColumns = (events: typeof timedEvents) => {
      if (!events.length) return new Map();
      
      // Sort events by start time
      const sortedEvents = [...events].sort((a, b) => {
        const aStart = a.startTime ? new Date(a.startTime).getTime() : 0;
        const bStart = b.startTime ? new Date(b.startTime).getTime() : 0;
        return aStart - bStart;
      });
      
      // Track which column each event is in and how many columns are needed
      const eventColumns = new Map<string, { column: number; totalColumns: number }>();
      
      // Group overlapping events
      const groups: typeof timedEvents[] = [];
      let currentGroup: typeof timedEvents = [];
      let currentGroupEnd = 0;
      
      sortedEvents.forEach(event => {
        const eventStart = event.startTime ? new Date(event.startTime).getTime() : 0;
        const eventEnd = event.endTime ? new Date(event.endTime).getTime() : eventStart + 3600000;
        
        if (currentGroup.length === 0 || eventStart < currentGroupEnd) {
          // Event overlaps with current group
          currentGroup.push(event);
          currentGroupEnd = Math.max(currentGroupEnd, eventEnd);
        } else {
          // No overlap, start new group
          if (currentGroup.length > 0) {
            groups.push(currentGroup);
          }
          currentGroup = [event];
          currentGroupEnd = eventEnd;
        }
      });
      
      if (currentGroup.length > 0) {
        groups.push(currentGroup);
      }
      
      // Assign columns within each group
      groups.forEach(group => {
        const totalColumns = group.length;
        group.forEach((event, index) => {
          eventColumns.set(event.id, { column: index, totalColumns });
        });
      });
      
      return eventColumns;
    };

    // Pre-calculate columns for all timed events
    const eventColumns = getEventColumns(timedEvents);

    return (
      <div className="flex-1 flex flex-col bg-white dark:bg-card rounded-lg border max-w-full md:max-w-md mx-auto relative">
        {/* Family OS Header */}
        <div className="flex items-center justify-between p-3 md:p-4 border-b border-border bg-white dark:bg-card">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              className="touch-manipulation min-h-[44px] min-w-[44px] p-2"
              onClick={() => navigateDate("prev")}
              data-testid="button-prev-day"
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <div className="text-center">
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold text-amber-600" data-testid="text-brand">Family OS</span>
                <span className="text-sm font-medium text-muted-foreground">{monthName}</span>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <Badge variant="outline" className="text-xs" data-testid="badge-due-today">
                  {todoStats.dueToday} Due Today
                </Badge>
                <Badge variant="outline" className="text-xs bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 border-red-200 dark:border-red-800" data-testid="badge-overdue">
                  {todoStats.overdue} Overdue
                </Badge>
                <Badge variant="outline" className="text-xs" data-testid="badge-total">
                  {todoStats.totalNotArchived} Total
                </Badge>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="touch-manipulation min-h-[44px] min-w-[44px] p-2"
              onClick={() => navigateDate("next")}
              data-testid="button-next-day"
            >
              <ChevronRight className="h-5 w-5" />
            </Button>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={goToToday}
            data-testid="button-today"
          >
            Today
          </Button>
        </div>

        {/* Compact Date Display - matching mobile design */}
        <div className="px-3 md:px-4 py-3 bg-slate-50 dark:bg-slate-900 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="text-sm font-semibold text-muted-foreground" data-testid="text-day-of-week">
              {dayOfWeek}
            </div>
            <div className="text-3xl font-bold text-foreground" data-testid="text-day-number">
              {dayNumber}
            </div>
          </div>
        </div>

        {/* All-day events section - Always visible if there are any */}
        {allDayEvents.length > 0 && (
          <div className="px-3 md:px-4 py-3 border-b border-border bg-gradient-to-r from-orange-50 to-amber-50 dark:from-orange-950/30 dark:to-amber-950/30">
            <div className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-2">
              <span>All Day / Tasks</span>
              <span className="bg-orange-500 text-white px-1.5 py-0.5 rounded text-xs">{allDayEvents.length}</span>
            </div>
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {allDayEvents.map((event) => {
                let bgColor = "bg-orange-500";
                switch (event.type) {
                  case "todo": bgColor = "bg-amber-500"; break;
                  case "goal": bgColor = "bg-orange-600"; break;
                  case "issue": bgColor = "bg-red-500"; break;
                  case "milestone": bgColor = "bg-purple-600"; break;
                  case "google-calendar": bgColor = "bg-blue-500"; break;
                }
                return (
                  <div
                    key={event.id}
                    className={cn("rounded-md p-2 text-white text-sm font-medium shadow-sm cursor-pointer hover:shadow-md transition-all border-2 border-white/40", bgColor)}
                    onClick={() => handleEventClick(event)}
                    data-testid={`day-allday-event-${event.id}`}
                  >
                    <div className="flex items-center gap-2">
                      {getEventIcon(event.type, event.subtype)}
                      <span className="truncate">{event.title}</span>
                      <span className="ml-auto text-xs opacity-75 capitalize">{event.type}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        
        {/* Timeline with absolute positioned events */}
        <div ref={dayViewScrollRef} className="flex-1 overflow-y-auto relative">
          {/* Hour grid lines */}
          <div className="relative" style={{ height: `${totalHours * 80}px` }}>
            {hours.map((hour, index) => {
              const hourTime12 = hour > 12 ? `${hour - 12} PM` : hour === 12 ? "12 PM" : `${hour} AM`;
              const isNow = new Date().getHours() === hour && isSameDay(currentDate, new Date());
              
              return (
                <div
                  key={hour}
                  className={cn(
                    "absolute w-full h-20 border-b border-border/20 transition-colors",
                    dayDragState.dragOverHour === hour && dayDragState.isDragging 
                      ? "bg-amber-100 dark:bg-amber-900/20 border-amber-300" 
                      : ""
                  )}
                  style={{ top: `${index * 80}px` }}
                  data-testid={`hour-slot-${hour}`}
                  onDragOver={(e) => handleDragOver(e, hour)}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => handleDrop(e, hour)}
                >
                  <div className="p-3">
                    <div className={cn(
                      "text-sm font-medium",
                      isNow ? "text-amber-600 font-semibold" : "text-muted-foreground"
                    )} data-testid={`time-${hour}`}>
                      {hourTime12}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Absolutely positioned events */}
            <div className="absolute left-0 right-0 top-0 bottom-0 pl-16 pr-4">
              {timedEvents.map((event) => {
                // Check if this event is being resized and use preview values
                let eventToRender = event;
                if (resizeState.isResizing && 
                    resizeState.todoId === event.id.replace(/-start$|-due$/, '') &&
                    resizeState.previewStart && 
                    resizeState.previewEnd) {
                  // Create a temporary event with preview times for visual feedback
                  eventToRender = {
                    ...event,
                    startTime: resizeState.previewStart,
                    endTime: resizeState.previewEnd
                  };
                }
                
                // Get column info for overlapping events
                const columnInfo = eventColumns.get(event.id) || { column: 0, totalColumns: 1 };
                const style = getEventStyle(eventToRender, columnInfo.column, columnInfo.totalColumns);
                let bgColor = "";
                
                // Family OS brand colors
                switch (event.type) {
                  case "todo":
                    bgColor = "bg-amber-500"; // Family OS primary brand color
                    break;
                  case "goal":
                    bgColor = "bg-orange-600"; // Family OS secondary
                    break;
                  case "issue":
                    bgColor = "bg-red-500";
                    break;
                  case "milestone":
                    bgColor = "bg-purple-600";
                    break;
                  case "google-calendar":
                    bgColor = "bg-blue-500";
                    break;
                  default:
                    bgColor = "bg-gray-500";
                }

                const isDraggable = event.type === 'todo' || event.type === 'google-calendar';
                const isNarrow = columnInfo.totalColumns > 1;

                return (
                  <div
                    key={event.id}
                    className={cn(
                      "absolute rounded-lg text-white font-medium shadow-md transition-all border-2 border-white/40 overflow-hidden",
                      bgColor,
                      isDraggable ? "cursor-move hover:shadow-lg touch-manipulation" : "cursor-pointer hover:shadow-lg touch-manipulation",
                      isNarrow ? "p-1.5" : "p-3"
                    )}
                    style={style}
                    draggable={isDraggable}
                    onDragStart={(e) => isDraggable ? handleDragStart(e, event) : undefined}
                    onDragEnd={isDraggable ? handleDragEnd : undefined}
                    onTouchStart={(e) => isDraggable && isTouchDevice() ? handleTouchStart(e, event) : undefined}
                    onTouchMove={(e) => isDraggable && isTouchDevice() ? handleTouchMove(e) : undefined}
                    onTouchEnd={(e) => isDraggable && isTouchDevice() ? handleTouchEnd(e) : undefined}
                    onClick={() => !dayDragState.isDragging && !touchState.isDragging ? handleEventClick(event) : undefined}
                    data-testid={`day-event-${event.id}`}
                  >
                    <div className="flex flex-col h-full">
                      <div className={cn(
                        "font-semibold leading-tight",
                        isNarrow ? "text-xs line-clamp-2" : "text-sm mb-1"
                      )}>
                        {event.title}
                      </div>
                      {!isNarrow && event.description && (
                        <div className="text-xs opacity-90 line-clamp-2">
                          {event.description}
                        </div>
                      )}
                      {!isNarrow && (
                        <div className="text-xs opacity-90 mt-1">
                          {event.startTime && event.endTime ? `${format(event.startTime, "HH:mm")} - ${format(event.endTime, "HH:mm")}` : 'All day'}
                        </div>
                      )}
                      {isNarrow && (
                        <div className="text-[10px] opacity-90">
                          {event.startTime ? format(event.startTime, "HH:mm") : ''}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Current time indicator */}
            {isSameDay(currentDate, new Date()) && (
              <div
                className="absolute left-0 right-0 h-0.5 bg-amber-500 z-10"
                style={{
                  top: `${((new Date().getHours() + new Date().getMinutes() / 60 - startHour) / totalHours) * totalHours * 80}px`
                }}
                data-testid="current-time-indicator"
              >
                <div className="absolute -left-2 -top-1.5 w-3 h-3 bg-amber-500 rounded-full"></div>
              </div>
            )}
          </div>
        </div>

        {/* Floating action button with Family OS branding */}
        <div className="absolute bottom-6 right-6">
          <Button
            size="icon"
            className="h-12 w-12 rounded-full shadow-lg bg-amber-500 hover:bg-amber-600 text-white"
            onClick={() => {
              console.log("Add event clicked");
              // TODO: Implement add event functionality
            }}
            data-testid="button-add-event"
          >
            <Plus className="h-6 w-6" />
          </Button>
        </div>
      </div>
    );
  };

  // Render week view
  const renderWeekView = () => {
    const { start } = getDateRange();
    const events = getEventsForRange();
    const weekDays: Date[] = [];
    
    // Generate week days (Monday to Sunday)
    for (let i = 0; i < 7; i++) {
      weekDays.push(addDays(start, i));
    }

    // Get week number
    const weekNumber = getWeek(start);
    const monthName = format(start, "MMMM");

    // Define hours from 1 AM to 11 PM for the weekly view
    const startHour = 1;
    const endHour = 23;
    const totalHours = endHour - startHour + 1;
    const hours = Array.from({ length: totalHours }, (_, i) => i + startHour);

    // Helper function to calculate event style for weekly view
    const getWeekEventStyle = (event: any, allDayEvents: any[] = []) => {
      if (!event.startTime || !event.endTime) return { top: 0, height: 40, left: '4px', width: 'calc(100% - 8px)' };
      
      const eventStart = new Date(event.startTime);
      const eventEnd = new Date(event.endTime);
      
      // Calculate hours as decimal (e.g., 8.5 for 8:30 AM)
      const startDecimal = eventStart.getHours() + eventStart.getMinutes() / 60;
      const endDecimal = eventEnd.getHours() + eventEnd.getMinutes() / 60;
      
      // Calculate position relative to 8 AM start
      const topPercent = Math.max(0, (startDecimal - startHour) / totalHours) * 100;
      const duration = Math.max(0.5, endDecimal - startDecimal); // Minimum 30 minutes
      const heightPercent = (duration / totalHours) * 100;
      
      // Subtract a larger gap for clearer visual separation between adjacent events
      const verticalGap = 0.4;
      const adjustedHeightPercent = Math.max(2, heightPercent - verticalGap);
      
      // Calculate column positioning for overlapping events
      const overlappingEvents = allDayEvents.filter(e => {
        if (!e.startTime || !e.endTime) return false;
        const eStart = new Date(e.startTime);
        const eEnd = new Date(e.endTime);
        // Check if events overlap in time
        return eStart < eventEnd && eEnd > eventStart;
      });
      
      // Sort overlapping events by start time, then by id for consistent ordering
      overlappingEvents.sort((a, b) => {
        const timeCompare = new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
        if (timeCompare !== 0) return timeCompare;
        return a.id.localeCompare(b.id);
      });
      
      const columnIndex = overlappingEvents.findIndex(e => e.id === event.id);
      const totalColumns = overlappingEvents.length;
      
      // Calculate width and left position with improved spacing
      const outerPadding = 3; // px padding from edge
      const gapBetweenEvents = 4; // px gap between overlapping events
      
      if (totalColumns === 1) {
        return {
          top: `${topPercent}%`,
          height: `${Math.min(adjustedHeightPercent, 100 - topPercent)}%`,
          left: `${outerPadding}px`,
          width: `calc(100% - ${outerPadding * 2}px)`
        };
      }
      
      // For multiple columns, calculate based on available space
      // Each event gets: (100% - outer padding - gaps between events) / totalColumns
      const totalGapSpace = gapBetweenEvents * (totalColumns - 1);
      const columnWidthPercent = (100 - totalGapSpace) / totalColumns;
      const leftPercent = columnIndex * (columnWidthPercent + gapBetweenEvents);
      
      return {
        top: `${topPercent}%`,
        height: `${Math.min(adjustedHeightPercent, 100 - topPercent)}%`,
        left: `calc(${leftPercent}% + ${outerPadding}px)`,
        width: `calc(${columnWidthPercent}% - ${outerPadding}px)`
      };
    };

    return (
      <div className="flex-1 flex flex-col bg-white dark:bg-card rounded-lg border max-h-[calc(100vh-200px)] overflow-hidden">
        {/* Family OS Week Header */}
        <div className="flex items-center justify-between p-3 md:p-4 border-b border-border bg-white dark:bg-card">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              className="touch-manipulation min-h-[44px] min-w-[44px] p-2"
              onClick={() => navigateDate("prev")}
              data-testid="button-prev-week"
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <div className="text-center">
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold text-amber-600" data-testid="text-brand">Family OS</span>
                <span className="text-sm font-medium text-muted-foreground">{monthName}</span>
                {/* Google Calendar status badge */}
                {googleCalendarConnection?.connected && (
                  <div className="flex items-center gap-1 text-xs bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 px-2 py-1 rounded">
                    <div className="w-2 h-2 bg-blue-500 rounded-full" />
                    <span>Google Calendar</span>
                    {googleCalendarEvents && googleCalendarEvents.length > 0 && (
                      <span className="text-blue-600 dark:text-blue-400">• {googleCalendarEvents.length} events</span>
                    )}
                  </div>
                )}
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="touch-manipulation min-h-[44px] min-w-[44px] p-2"
              onClick={() => navigateDate("next")}
              data-testid="button-next-week"
            >
              <ChevronRight className="h-5 w-5" />
            </Button>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={goToToday}
            data-testid="button-today"
          >
            Today
          </Button>
        </div>
        
        {/* Week number and days header - STICKY - Mobile scrollable */}
        <div className="sticky top-0 z-20 overflow-x-auto md:overflow-x-visible">
          <div className="flex border-b border-border bg-slate-50 dark:bg-slate-900 min-w-[640px] md:min-w-0">
            {/* Week number */}
            <div className="w-12 md:w-16 p-2 md:p-3 text-center border-r border-border flex-shrink-0">
              <div className="text-xs font-medium text-muted-foreground">
                {weekNumber}
              </div>
            </div>
          
          {/* Days */}
          {weekDays.map(day => {
            const isToday = isSameDay(day, new Date());
            const dayLetter = format(day, "EEEEE"); // Single letter (M, T, W, T, F, S, S)
            return (
              <div key={day.toISOString()} className="flex-1 min-w-[80px] p-2 md:p-3 text-center border-r border-border last:border-r-0">
                <div className={cn("text-xs font-medium mb-1", isToday ? "text-amber-600" : "text-muted-foreground")}>
                  {dayLetter}
                </div>
                <div className={cn("text-sm md:text-lg font-bold", isToday ? "text-amber-600" : "text-foreground")}>
                  {format(day, "d")}
                </div>
              </div>
            );
            })}
          </div>
        </div>
        
        {/* All-day events row - STICKY below header */}
        <div className="sticky top-[77px] z-10 border-b border-border bg-orange-50 dark:bg-orange-950/20" data-testid="allday-row">
          <div className="flex">
            {/* Time label column */}
            <div className="w-16 p-2 text-xs text-muted-foreground text-right border-r border-border/30" data-testid="allday-label">
              All Day
            </div>
            
            {/* Day columns for all-day events */}
            {weekDays.map((day) => {
              const dayEvents = events.filter(event => {
                // For Google Calendar events with start/end times, check if the event overlaps with this day
                if (event.type === 'google-calendar' && event.startTime && event.endTime) {
                  const dayStart = startOfDay(day);
                  const dayEnd = endOfDay(day);
                  // Use half-open interval logic: event.startTime < dayEnd && event.endTime > dayStart
                  return event.startTime < dayEnd && event.endTime > dayStart;
                }
                
                // Fallback for events without start/end times
                return isSameDay(event.date, day);
              });
              const allDayEvents = dayEvents.filter(event => event.allDay);
              
              return (
                <div 
                  key={day.toISOString()} 
                  className="flex-1 p-2 border-r border-border/30 last:border-r-0 h-[50px]" 
                  data-testid={`allday-column-${format(day, 'yyyy-MM-dd')}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.currentTarget.classList.add('bg-orange-100', 'dark:bg-orange-900/30', 'border-orange-300', 'dark:border-orange-700');
                  }}
                  onDragLeave={(e) => {
                    e.currentTarget.classList.remove('bg-orange-100', 'dark:bg-orange-900/30', 'border-orange-300', 'dark:border-orange-700');
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    
                    // Remove visual feedback immediately on drop
                    e.currentTarget.classList.remove('bg-orange-100', 'dark:bg-orange-900/30', 'border-orange-300', 'dark:border-orange-700');
                    
                    try {
                      const todoData = JSON.parse(e.dataTransfer.getData('application/json'));
                      
                      // Convert to all-day by removing times (set to midnight)
                      const newDate = new Date(day);
                      newDate.setHours(0, 0, 0, 0); // Midnight = all-day
                      
                      // Update the todo based on its subtype, removing times to make it all-day
                      const updateData: { todoId: string; dueDate?: string; startDate?: string } = {
                        todoId: todoData.id
                      };
                      
                      if (todoData.subtype === 'due') {
                        updateData.dueDate = newDate.toISOString();
                      } else {
                        updateData.startDate = newDate.toISOString();
                      }
                      
                      // Call the mutation to update the todo
                      updateTodoDateMutation.mutate(updateData);
                      
                      // Add brief success feedback
                      e.currentTarget.classList.add('bg-green-100', 'dark:bg-green-900/30');
                      setTimeout(() => {
                        e.currentTarget.classList.remove('bg-green-100', 'dark:bg-green-900/30');
                      }, 500);
                      
                    } catch (error) {
                      console.error('Error processing all-day drop:', error);
                      
                      // Add error feedback
                      e.currentTarget.classList.add('bg-red-100', 'dark:bg-red-900/30');
                      setTimeout(() => {
                        e.currentTarget.classList.remove('bg-red-100', 'dark:bg-red-900/30');
                      }, 1000);
                    }
                  }}
                >
                  <div className="space-y-1 h-full overflow-hidden">
                    {allDayEvents.length === 0 ? (
                      <div className="text-xs text-muted-foreground/50 h-6 flex items-center" data-testid="no-allday-events">
                        No all-day events
                      </div>
                    ) : (
                      allDayEvents.slice(0, 1).map((event) => (
                        <div
                          key={event.id}
                          className="p-1 bg-orange-500 text-white text-xs font-medium rounded shadow-sm cursor-pointer hover:shadow-md transition-all h-6 flex items-center"
                          onClick={() => handleEventClick(event)}
                          data-testid={`week-allday-event-${event.id}`}
                        >
                          <div className="flex items-center gap-1 w-full min-w-0">
                            {getEventIcon(event.type, event.subtype)}
                            <span className="truncate flex-1">{event.title}</span>
                          </div>
                        </div>
                      ))
                    )}
                    {allDayEvents.length > 1 && (
                      <div className="text-xs text-muted-foreground/70 truncate">
                        +{allDayEvents.length - 1} more
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        
        {/* Timeline and events */}
        <div ref={weekViewScrollRef} className="flex-1 overflow-y-auto relative">
          <div className="relative" style={{ height: `${totalHours * 60}px` }}>
            {/* Hour grid lines and labels */}
            {hours.map((hour, index) => {
              const hourTime12 = hour > 12 ? `${hour - 12} PM` : hour === 12 ? "12 PM" : `${hour} AM`;
              const isNow = new Date().getHours() === hour;
              
              return (
                <div
                  key={hour}
                  className="absolute w-full h-15 border-b border-border/20"
                  style={{ top: `${index * 60}px` }}
                  data-testid={`hour-slot-${hour}`}
                >
                  {/* Time label */}
                  <div className="absolute left-0 w-16 p-2">
                    <div className={cn(
                      "text-xs font-medium text-right",
                      isNow ? "text-amber-600 font-semibold" : "text-muted-foreground"
                    )} data-testid={`time-${hour}`}>
                      {hourTime12}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Day columns with events */}
            <div className="absolute left-16 top-0 right-0 bottom-0 flex">
              {weekDays.map((day, dayIndex) => {
                const dayEvents = events.filter(event => {
                  // For Google Calendar events with start/end times, check if the event overlaps with this day
                  if (event.type === 'google-calendar' && event.startTime && event.endTime) {
                    const dayStart = startOfDay(day);
                    const dayEnd = endOfDay(day);
                    // Use half-open interval logic: event.startTime < dayEnd && event.endTime > dayStart
                    return event.startTime < dayEnd && event.endTime > dayStart;
                  }
                  
                  // Fallback for events without start/end times
                  return isSameDay(event.date, day);
                });
                const timedEvents = dayEvents.filter(event => !event.allDay && event.startTime && event.endTime);
                const allDayEvents = dayEvents.filter(event => event.allDay);
                
                return (
                  <div 
                    key={day.toISOString()} 
                    className="flex-1 relative border-r border-border/30 last:border-r-0 transition-all duration-200"
                    style={{
                      // Add visual grid lines for 15-minute intervals
                      backgroundImage: `
                        repeating-linear-gradient(
                          to bottom,
                          transparent 0,
                          transparent 14px,
                          rgba(148, 163, 184, 0.15) 14px,
                          rgba(148, 163, 184, 0.15) 15px,
                          transparent 15px,
                          transparent 29px,
                          rgba(148, 163, 184, 0.15) 29px,
                          rgba(148, 163, 184, 0.15) 30px,
                          transparent 30px,
                          transparent 44px,
                          rgba(148, 163, 184, 0.15) 44px,
                          rgba(148, 163, 184, 0.15) 45px,
                          transparent 45px,
                          transparent 59px,
                          rgba(148, 163, 184, 0.3) 59px,
                          rgba(148, 163, 184, 0.3) 60px
                        )
                      `
                    }} 
                    data-testid={`day-column-${format(day, "yyyy-MM-dd")}`}
                    onDragOver={(e) => {
                      e.preventDefault(); // Allow drop
                      e.dataTransfer.dropEffect = 'move';
                      
                      // Add visual feedback for valid drop zone
                      e.currentTarget.classList.add('bg-amber-50', 'dark:bg-amber-950/20', 'border-amber-300', 'dark:border-amber-700');
                    }}
                    onDragLeave={(e) => {
                      // Remove visual feedback when leaving drop zone
                      e.currentTarget.classList.remove('bg-amber-50', 'dark:bg-amber-950/20', 'border-amber-300', 'dark:border-amber-700');
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      
                      // Remove visual feedback immediately on drop
                      e.currentTarget.classList.remove('bg-amber-50', 'dark:bg-amber-950/20', 'border-amber-300', 'dark:border-amber-700');
                      
                      try {
                        const todoData = JSON.parse(e.dataTransfer.getData('application/json'));
                        
                        // Calculate the new time based on drop position using cached rects for precision
                        const dayKey = format(day, "yyyy-MM-dd");
                        const rect = dragState.cachedRects[dayKey] || e.currentTarget.getBoundingClientRect();
                        const scrollContainer = document.querySelector('.overflow-y-auto');
                        const scrollTop = scrollContainer ? scrollContainer.scrollTop : 0;
                        
                        // Calculate relative Y position including scroll offset
                        const relativeY = e.clientY - rect.top + scrollTop;
                        
                        // Calculate total time range and container height
                        const totalHours = endHour - startHour;
                        const totalMinutes = totalHours * 60;
                        
                        // Map Y position to minutes with precise geometry
                        const minutesFromStart = Math.max(0, Math.min(totalMinutes, (relativeY / rect.height) * totalMinutes));
                        
                        // Snap to 15-minute intervals for precision
                        const snapMinutes = 15;
                        const snappedMinutes = Math.round(minutesFromStart / snapMinutes) * snapMinutes;
                        
                        // Convert back to hours and minutes
                        const finalHour = Math.floor(snappedMinutes / 60) + startHour;
                        const finalMinutes = snappedMinutes % 60;
                        
                        // Ensure time is within valid bounds
                        // Allow times up to endHour:59 (e.g., 23:59 when endHour = 23)
                        const clampedHour = Math.max(startHour, Math.min(endHour, finalHour));
                        const clampedMinutes = Math.max(0, Math.min(59, finalMinutes));
                        
                        // If hour equals endHour, ensure we don't exceed the valid range
                        const boundedHour = clampedHour === endHour ? Math.min(endHour, clampedHour) : clampedHour;
                        const boundedMinutes = clampedHour === endHour ? Math.min(59, clampedMinutes) : clampedMinutes;
                        
                        // Create new date with the dropped day and calculated time
                        const newDate = new Date(day);
                        newDate.setHours(boundedHour, boundedMinutes, 0, 0);
                        
                        // Update the todo based on its subtype
                        const updateData: { todoId: string; dueDate?: string; startDate?: string } = {
                          todoId: todoData.id
                        };
                        
                        if (todoData.subtype === 'due') {
                          updateData.dueDate = newDate.toISOString();
                        } else {
                          updateData.startDate = newDate.toISOString();
                        }
                        
                        // Call the mutation to update the todo
                        updateTodoDateMutation.mutate(updateData);
                        
                        // Add brief success feedback
                        e.currentTarget.classList.add('bg-green-100', 'dark:bg-green-900/30');
                        setTimeout(() => {
                          e.currentTarget.classList.remove('bg-green-100', 'dark:bg-green-900/30');
                        }, 500);
                        
                      } catch (error) {
                        console.error('Error processing drop:', error);
                        
                        // Add brief error feedback
                        e.currentTarget.classList.add('bg-red-100', 'dark:bg-red-900/30');
                        setTimeout(() => {
                          e.currentTarget.classList.remove('bg-red-100', 'dark:bg-red-900/30');
                        }, 500);
                      }
                    }}
                  >
                    {/* Invisible hour overlays for visual feedback only - pointer-events: none so they don't block event clicks */}
                    {hours.map((hour, hourIndex) => (
                      <div
                        key={`hour-overlay-${hour}`}
                        className="absolute left-0 right-0 hover:bg-amber-50/20 dark:hover:bg-amber-950/10 transition-colors duration-150 pointer-events-none"
                        style={{
                          top: `${hourIndex * 60}px`,
                          height: "60px"
                        }}
                        data-testid={`time-slot-visual-${format(day, "yyyy-MM-dd")}-${hour}`}
                      />
                    ))}
                    
                    {/* Clickable background for creating new todos - behind events */}
                    <div 
                      className="absolute inset-0 cursor-pointer z-0"
                      onClick={(e) => {
                        // Calculate which hour was clicked based on Y position
                        const rect = e.currentTarget.getBoundingClientRect();
                        const relativeY = e.clientY - rect.top;
                        const hourIndex = Math.floor(relativeY / 60);
                        const hour = hours[Math.min(hourIndex, hours.length - 1)];
                        console.log('Time slot clicked:', format(day, "yyyy-MM-dd"), 'hour:', hour);
                        handleTimeSlotClick(day, hour);
                      }}
                      data-testid={`time-slot-${format(day, "yyyy-MM-dd")}`}
                    />
                  
                    {/* Timed events with resize preview */}
                    {timedEvents.map((event) => {
                      // Check if this event is being resized and use preview values
                      let eventToRender = event;
                      if (resizeState.isResizing && 
                          resizeState.todoId === event.id.replace(/-start$|-due$/, '') &&
                          resizeState.previewStart && 
                          resizeState.previewEnd) {
                        // Create a temporary event with preview times for visual feedback
                        eventToRender = {
                          ...event,
                          startTime: resizeState.previewStart,
                          endTime: resizeState.previewEnd
                        };
                      }
                      
                      // Pass all timed events for column calculation
                      const style = getWeekEventStyle(eventToRender, timedEvents);
                      let bgColor = "";
                      
                      // Family OS brand colors
                      switch (event.type) {
                        case "todo":
                          bgColor = "bg-amber-500"; // Family OS primary
                          break;
                        case "goal":
                          bgColor = "bg-orange-600"; // Family OS secondary
                          break;
                        case "issue":
                          bgColor = "bg-red-500";
                          break;
                        case "milestone":
                          bgColor = "bg-purple-600";
                          break;
                        case "google-calendar":
                          bgColor = "bg-blue-500";
                          break;
                        default:
                          bgColor = "bg-gray-500";
                      }

                      // Make todos and google calendar events draggable
                      const isDraggable = (event.type === "todo" || event.type === "google-calendar") && !event.isReadOnly;

                      return (
                        <div
                          key={event.id}
                          className={cn(
                            "absolute rounded-md px-1.5 py-1 text-white text-xs font-medium shadow-sm cursor-pointer hover:shadow-lg transition-all border-2 border-white/40 group touch-manipulation z-20 pointer-events-auto overflow-hidden",
                            bgColor,
                            isDraggable && !resizeState.isResizing && "cursor-move"
                          )}
                          style={style}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleEventClick(event);
                          }}
                          draggable={isDraggable && !resizeState.isResizing}
                          onTouchStart={(e) => isDraggable && !resizeState.isResizing && isTouchDevice() ? handleTouchStart(e, event) : undefined}
                          onTouchMove={(e) => isDraggable && !resizeState.isResizing && isTouchDevice() ? handleTouchMove(e) : undefined}
                          onTouchEnd={(e) => isDraggable && !resizeState.isResizing && isTouchDevice() ? handleTouchEnd(e) : undefined}
                          onDragStart={(e) => {
                            if (!isDraggable || resizeState.isResizing) return;
                            
                            // Cache all day column rects for precise calculations
                            const newCachedRects: { [key: string]: DOMRect } = {};
                            weekDays.forEach((weekDay) => {
                              const dayElement = document.querySelector(`[data-testid="day-column-${format(weekDay, "yyyy-MM-dd")}"]`) as HTMLElement;
                              if (dayElement) {
                                newCachedRects[format(weekDay, "yyyy-MM-dd")] = dayElement.getBoundingClientRect();
                              }
                            });
                            
                            // Store todo data for the drop handler
                            const todoData = {
                              id: event.id.replace(/-start$|-due$/, ''), // Get original todo ID
                              subtype: event.subtype, // 'start' or 'due'
                              originalDate: event.date,
                              originalTime: event.startTime
                            };
                            
                            e.dataTransfer.setData('application/json', JSON.stringify(todoData));
                            e.dataTransfer.effectAllowed = 'move';
                            
                            // Update drag state
                            setDragState({
                              isDragging: true,
                              cachedRects: newCachedRects,
                              dragIndicator: null
                            });
                            
                            // Add visual feedback
                            e.currentTarget.style.opacity = '0.5';
                          }}
                          onDragEnd={(e) => {
                            // Reset visual feedback and drag state
                            e.currentTarget.style.opacity = '1';
                            setDragState({
                              isDragging: false,
                              cachedRects: {},
                              dragIndicator: null
                            });
                          }}
                          data-testid={`week-event-${event.id}`}
                        >
                          <div className="flex flex-col h-full min-h-0">
                            <div className="font-semibold leading-tight text-[11px] break-words">
                              {event.title}
                            </div>
                          </div>

                          {/* Resize handles for todos only */}
                          {/* Visual resize indicator line */}
                          {resizeState.isResizing && 
                           resizeState.todoId === event.id.replace(/-start$|-due$/, '') && 
                           resizeState.previewStart && 
                           resizeState.previewEnd && (
                            <div 
                              className="absolute left-0 right-0 h-0.5 bg-amber-500 opacity-75 pointer-events-none z-10"
                              style={{
                                [resizeState.resizeType === 'top' ? 'top' : 'bottom']: '0px',
                                boxShadow: '0 0 4px rgba(251, 146, 60, 0.5)'
                              }}
                            />
                          )}

                          {isDraggable && (
                            <>
                              {/* Top resize handle with better visual feedback */}
                              <div
                                className="absolute top-0 left-0 right-0 h-2 cursor-ns-resize opacity-0 group-hover:opacity-100 bg-white/40 hover:bg-white/60 transition-all touch-manipulation"
                                onTouchStart={(e) => isTouchDevice() ? handleResizeTouchStart(e, 'top', event) : undefined}
                                onTouchMove={isTouchDevice() ? handleResizeTouchMove : undefined}
                                onTouchEnd={isTouchDevice() ? handleResizeTouchEnd : undefined}
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  
                                  // Cache column rects for precise calculations
                                  const newCachedRects: { [key: string]: DOMRect } = {};
                                  weekDays.forEach((weekDay) => {
                                    const dayElement = document.querySelector(`[data-testid="day-column-${format(weekDay, "yyyy-MM-dd")}"]`) as HTMLElement;
                                    if (dayElement) {
                                      newCachedRects[format(weekDay, "yyyy-MM-dd")] = dayElement.getBoundingClientRect();
                                    }
                                  });
                                  
                                  setResizeState({
                                    isResizing: true,
                                    resizeType: 'top',
                                    todoId: event.id.replace(/-start$|-due$/, ''),
                                    originalEvent: event,
                                    cachedRects: newCachedRects,
                                    previewStart: event.startTime ? new Date(event.startTime) : undefined,
                                    previewEnd: event.endTime ? new Date(event.endTime) : undefined,
                                    initialMouseY: e.clientY
                                  });
                                }}
                                data-testid={`resize-handle-top-${event.id}`}
                              />

                              {/* Bottom resize handle with better visual feedback */}
                              <div
                                className="absolute bottom-0 left-0 right-0 h-2 cursor-ns-resize opacity-0 group-hover:opacity-100 bg-white/40 hover:bg-white/60 transition-all touch-manipulation"
                                onTouchStart={(e) => isTouchDevice() ? handleResizeTouchStart(e, 'bottom', event) : undefined}
                                onTouchMove={isTouchDevice() ? handleResizeTouchMove : undefined}
                                onTouchEnd={isTouchDevice() ? handleResizeTouchEnd : undefined}
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  
                                  // Cache column rects for precise calculations
                                  const newCachedRects: { [key: string]: DOMRect } = {};
                                  weekDays.forEach((weekDay) => {
                                    const dayElement = document.querySelector(`[data-testid="day-column-${format(weekDay, "yyyy-MM-dd")}"]`) as HTMLElement;
                                    if (dayElement) {
                                      newCachedRects[format(weekDay, "yyyy-MM-dd")] = dayElement.getBoundingClientRect();
                                    }
                                  });
                                  
                                  setResizeState({
                                    isResizing: true,
                                    resizeType: 'bottom',
                                    todoId: event.id.replace(/-start$|-due$/, ''),
                                    originalEvent: event,
                                    cachedRects: newCachedRects,
                                    previewStart: event.startTime ? new Date(event.startTime) : undefined,
                                    previewEnd: event.endTime ? new Date(event.endTime) : undefined,
                                    initialMouseY: e.clientY
                                  });
                                }}
                                data-testid={`resize-handle-bottom-${event.id}`}
                              />
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* Current time indicator */}
            {weekDays.some(day => isSameDay(day, new Date())) && (
              <div
                className="absolute left-16 right-0 h-0.5 bg-amber-500 z-20"
                style={{
                  top: `${((new Date().getHours() + new Date().getMinutes() / 60 - startHour) / totalHours) * totalHours * 60}px`
                }}
                data-testid="current-time-indicator"
              >
                <div className="absolute -left-2 -top-1.5 w-3 h-3 bg-amber-500 rounded-full"></div>
              </div>
            )}
          </div>
        </div>

        {/* Floating action button */}
        <div className="absolute bottom-6 right-6">
          <Button
            size="icon"
            className="h-12 w-12 rounded-full shadow-lg bg-amber-500 hover:bg-amber-600 text-white"
            onClick={() => {
              console.log("Add event clicked");
              // TODO: Implement add event functionality
            }}
            data-testid="button-add-event"
          >
            <Plus className="h-6 w-6" />
          </Button>
        </div>
      </div>
    );
  };

  // Render month view
  const renderMonthView = () => {
    const { start, title } = getDateRange();
    const events = getEventsForRange();
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(currentDate);
    const calendarStart = startOfWeek(monthStart);
    const calendarEnd = endOfWeek(monthEnd);
    
    const calendarDays = [];
    let day = calendarStart;
    
    while (day <= calendarEnd) {
      calendarDays.push(day);
      day = addDays(day, 1);
    }

    return (
      <div className="flex-1 flex flex-col bg-card rounded-lg border overflow-hidden">
        {/* Month header */}
        <div className="p-3 md:p-4 border-b border-border">
          <h3 className="text-lg font-semibold text-center" data-testid="text-month-title">{title}</h3>
        </div>
        
        {/* Days of week header */}
        <div className="grid grid-cols-7 border-b border-border bg-slate-50 dark:bg-slate-900">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => (
            <div key={day} className="p-2 md:p-3 text-center text-xs md:text-sm font-medium border-r border-border last:border-r-0">
              {day}
            </div>
          ))}
        </div>
        
        {/* Calendar grid - Mobile optimized */}
        <div className="flex-1 grid grid-cols-7 auto-rows-fr overflow-y-auto">
          {calendarDays.map(day => {
            const dayEvents = events.filter(event => {
              // For Google Calendar events with start/end times, check if the event overlaps with this day
              if (event.type === 'google-calendar' && event.startTime && event.endTime) {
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
            const weekNumber = getWeek(day);
            
            return (
              <div key={day.toISOString()} className="min-h-[100px] md:min-h-[120px] p-2 md:p-3 border-r border-b border-border last:border-r-0 touch-manipulation" data-testid={`month-day-${format(day, "yyyy-MM-dd")}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className={cn(
                    "text-xs md:text-sm font-medium",
                    !isCurrentMonth && "text-muted-foreground",
                    isToday && "text-amber-500 font-bold"
                  )}>
                    {format(day, "d")}
                  </span>
                  {format(day, "E") === "Sun" && (
                    <span className="text-xs text-muted-foreground hidden md:inline">W{weekNumber}</span>
                  )}
                </div>
                
                <div className="space-y-1">
                  {dayEvents.slice(0, window.innerWidth < 768 ? 2 : 3).map(event => (
                    <div
                      key={event.id}
                      className={cn(
                        "text-xs p-1 md:p-2 rounded text-white font-medium break-words line-clamp-2 cursor-pointer hover:shadow-md transition-shadow touch-manipulation",
                        EVENT_COLORS[event.type]
                      )}
                      onClick={() => handleEventClick(event)}
                      data-testid={`month-event-${event.id}`}
                      title={event.title}
                    >
                      {event.title}
                    </div>
                  ))}
                  {dayEvents.length > (window.innerWidth < 768 ? 2 : 3) && (
                    <div className="text-xs text-muted-foreground" data-testid={`text-more-events-${format(day, "yyyy-MM-dd")}`}>
                      +{dayEvents.length - (window.innerWidth < 768 ? 2 : 3)} more
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // Render year view
  const renderYearView = () => {
    const { title } = getDateRange();
    const events = getEventsForRange();
    const months = [];
    
    // Generate months for the year
    for (let i = 0; i < 12; i++) {
      months.push(new Date(currentDate.getFullYear(), i, 1));
    }

    // Legend items for different event types
    const legendItems = [
      { type: "todo", label: "Todos", color: "bg-amber-500" },
      { type: "goal", label: "Goals", color: "bg-orange-500" },
      { type: "issue", label: "Issues", color: "bg-red-500" },
      { type: "milestone", label: "Milestones", color: "bg-purple-500" },
      { type: "google-calendar", label: "Google Calendar", color: "bg-blue-500" },
      { type: "company-event", label: "Company Events", color: "bg-violet-500" },
      { type: "personal-event", label: "Personal Events", color: "bg-emerald-500" }
    ];

    return (
      <div className="flex-1 flex flex-col lg:flex-row bg-card rounded-lg border overflow-hidden">
        {/* Legend Sidebar - Mobile: Top, Desktop: Side */}
        <div className="w-full lg:w-64 p-4 lg:p-6 border-b lg:border-b-0 lg:border-r border-border bg-card/50">
          <div className="mb-4 lg:mb-6">
            <h3 className="text-base lg:text-lg font-semibold mb-2 lg:mb-4" data-testid="text-year-title">{selectedTeamId && teams?.find(t => t.id === selectedTeamId)?.name} {title}</h3>
          </div>
          
          <div className="mb-4 lg:mb-0">
            <h4 className="text-sm font-semibold text-muted-foreground mb-2 lg:mb-3 uppercase tracking-wide">Legend</h4>
            <div className="grid grid-cols-3 lg:grid-cols-1 gap-2 lg:space-y-2 lg:gap-0">
              {legendItems.map(item => (
                <div key={item.type} className="flex items-center gap-2 text-xs lg:text-sm">
                  <div className={cn("w-3 h-3 rounded", item.color)}></div>
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Event counts for the year - Hidden on mobile to save space */}
          <div className="hidden lg:block mt-6 pt-6 border-t border-border">
            <h4 className="text-sm font-semibold text-muted-foreground mb-3 uppercase tracking-wide">Summary</h4>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total Events:</span>
                <span className="font-medium">{events.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Todos:</span>
                <span className="font-medium">{events.filter(e => e.type === 'todo').length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Goals:</span>
                <span className="font-medium">{events.filter(e => e.type === 'goal').length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Issues:</span>
                <span className="font-medium">{events.filter(e => e.type === 'issue').length}</span>
              </div>
            </div>
          </div>
        </div>
        
        {/* Year grid - Mobile optimized */}
        <div className="flex-1 p-3 lg:p-6 overflow-y-auto">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-6 h-full">
            {months.map(month => {
              const monthEvents = events.filter(event => isSameMonth(event.date, month));
              const monthStart = startOfMonth(month);
              const daysInMonth = getDaysInMonth(month);
              const firstDayOfWeek = monthStart.getDay();
              
              return (
                <div key={month.toISOString()} className="bg-white dark:bg-card border rounded-lg overflow-hidden shadow-sm touch-manipulation" data-testid={`year-month-${format(month, "yyyy-MM")}`}>
                  {/* Month header */}
                  <div className="bg-slate-800 dark:bg-slate-700 text-white px-2 lg:px-3 py-1 lg:py-2 text-center">
                    <h4 className="text-xs lg:text-sm font-semibold">
                      {format(month, "MMMM")}
                    </h4>
                  </div>
                  
                  {/* Mini calendar grid */}
                  <div className="p-2 lg:p-3">
                    {/* Days of week header */}
                    <div className="grid grid-cols-7 mb-1">
                      {["S", "M", "T", "W", "T", "F", "S"].map(day => (
                        <div key={day} className="text-center text-xs font-medium text-muted-foreground p-1">
                          {day}
                        </div>
                      ))}
                    </div>
                    
                    {/* Calendar days */}
                    <div className="grid grid-cols-7 gap-0.5">
                      {/* Empty cells for days before the first day of month */}
                      {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                        <div key={`empty-${i}`} className="aspect-square"></div>
                      ))}
                      
                      {/* Actual days of the month */}
                      {Array.from({ length: daysInMonth }).map((_, i) => {
                        const day = new Date(month.getFullYear(), month.getMonth(), i + 1);
                        const dayEvents = monthEvents.filter(event => {
                          // For Google Calendar events with start/end times, check if the event overlaps with this day
                          if (event.type === 'google-calendar' && event.startTime && event.endTime) {
                            const dayStart = startOfDay(day);
                            const dayEnd = endOfDay(day);
                            // Use half-open interval logic: event.startTime < dayEnd && event.endTime > dayStart
                            return event.startTime < dayEnd && event.endTime > dayStart;
                          }
                          
                          // Fallback for events without start/end times
                          return isSameDay(event.date, day);
                        });
                        const isToday = isSameDay(day, new Date());
                        
                        // Group events by type for color prioritization
                        const eventsByType = dayEvents.reduce((acc, event) => {
                          acc[event.type] = (acc[event.type] || 0) + 1;
                          return acc;
                        }, {} as Record<string, number>);
                        
                        // Determine primary event type for coloring
                        const primaryEventType = Object.keys(eventsByType).length > 0 
                          ? Object.keys(eventsByType).sort((a, b) => eventsByType[b] - eventsByType[a])[0]
                          : null;
                        
                        return (
                          <div key={i + 1} className="aspect-square">
                            <div className={cn(
                              "w-full h-full flex items-center justify-center text-[10px] lg:text-xs font-medium rounded cursor-pointer hover:scale-105 transition-transform",
                              isToday && "ring-1 lg:ring-2 ring-amber-500",
                              primaryEventType && EVENT_COLORS[primaryEventType as keyof typeof EVENT_COLORS] && "text-white",
                              !primaryEventType && "hover:bg-muted/50"
                            )}
                            style={{
                              backgroundColor: primaryEventType ? (() => {
                                const colorMap = {
                                  todo: "#f59e0b",
                                  goal: "#f97316", 
                                  issue: "#ef4444",
                                  milestone: "#a855f7",
                                  "google-calendar": "#3b82f6"
                                };
                                return colorMap[primaryEventType as keyof typeof colorMap] || undefined;
                              })() : undefined
                            }}
                            onClick={() => {
                              if (dayEvents.length > 0) {
                                handleEventClick(dayEvents[0]);
                              }
                            }}
                            data-testid={`year-day-${format(day, "yyyy-MM-dd")}`}
                            >
                              {i + 1}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  // Loading state
  if (teamsLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  // No teams state
  if (!teams || teams.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-foreground mb-2">No Teams Found</h2>
          <p className="text-muted-foreground">You need to be assigned to a team to access the calendar.</p>
        </div>
      </div>
    );
  }

  const { title } = getDateRange();

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar 
        user={user} 
        teams={teams} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={handleTeamChange}
      />
      
      <div className="flex-1 flex flex-col">
        <Header 
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
          user={user || undefined}
        />
        
        <main className="flex-1 p-4 sm:p-6">
          <div className="flex flex-col space-y-6">
            {/* Calendar Header */}
            <div className="flex flex-col space-y-4">
              <div className="flex items-center gap-4">
                <Calendar className="h-6 w-6" />
                <h1 className="text-xl sm:text-2xl font-bold" data-testid="text-calendar-title">Calendar</h1>
              </div>
              
              {/* Mobile View Toggle and Navigation */}
              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                {/* View Selector - Full width on mobile */}
                <Select value={currentView} onValueChange={(value: CalendarView) => setCurrentView(value)}>
                  <SelectTrigger className="w-full sm:w-[120px]" data-testid="select-calendar-view">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="day">Day</SelectItem>
                    <SelectItem value="week">Week</SelectItem>
                    <SelectItem value="month">Month</SelectItem>
                    <SelectItem value="year">Year</SelectItem>
                  </SelectContent>
                </Select>
                
                {/* Navigation - Expanded on mobile */}
                <div className="flex items-center justify-between sm:justify-start gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigateDate("prev")}
                    data-testid="button-prev-date"
                    className="flex-1 sm:flex-none"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span className="sm:hidden ml-1">Prev</span>
                  </Button>
                  
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={goToToday}
                    data-testid="button-today"
                    className="flex-1 sm:flex-none"
                  >
                    Today
                  </Button>
                  
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigateDate("next")}
                    data-testid="button-next-date"
                    className="flex-1 sm:flex-none"
                  >
                    <span className="sm:hidden mr-1">Next</span>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Mobile Filter Toggle */}
            <div className="md:hidden">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
                className="w-full"
                data-testid="button-mobile-filters"
                aria-expanded={mobileFiltersOpen}
                aria-controls="mobile-filter-panel"
              >
                <Filter className="h-4 w-4 mr-2" />
                Filters {mobileFiltersOpen ? '(Hide)' : '(Show)'}
              </Button>
            </div>

            {/* Mobile Filter Panel */}
            {mobileFiltersOpen && (
              <div className="md:hidden" id="mobile-filter-panel">
                <Card>
                  <CardContent className="p-4">
                    {renderFilterContent()}
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Calendar Content */}
            <div className="flex-1 flex flex-col md:flex-row gap-4 md:gap-6 min-h-0">
              {/* Main Calendar View */}
              <div className="flex-1 min-w-0">
                {dataLoading ? (
                  <div className="flex items-center justify-center h-full py-12">
                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
                    <span className="ml-2 text-sm text-muted-foreground">Loading calendar events...</span>
                  </div>
                ) : (
                  <>
                    {currentView === "day" && renderDayView()}
                    {currentView === "week" && renderWeekView()}
                    {currentView === "month" && renderMonthView()}
                    {currentView === "year" && renderYearView()}
                  </>
                )}
              </div>

              {/* Desktop Filter Panel */}
              <div className="hidden md:block w-72 flex-shrink-0">
                <Card className="h-full">
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-sm font-medium">
                      <Filter className="h-4 w-4" />
                      Filters
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {renderFilterContent()}
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </main>
      </div>
      
      {/* Quick Todo/Event Creation Overlay */}
      {quickTodoState.isCreating && quickTodoState.selectedDate && quickTodoState.selectedTime && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" data-testid="quick-todo-overlay">
          <div className="bg-white dark:bg-card rounded-lg shadow-lg p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">
                {quickTodoState.creationType === "todo" ? "Create Todo" : "Create Calendar Event"}
              </h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleQuickTodoCancel}
                data-testid="button-cancel-quick-todo"
              >
                ✕
              </Button>
            </div>
            
            <div className="space-y-4">
              {/* Type Toggle */}
              <div className="flex rounded-lg border overflow-hidden">
                <button
                  type="button"
                  onClick={() => setQuickTodoState(prev => ({ ...prev, creationType: "todo" }))}
                  className={cn(
                    "flex-1 px-4 py-2 text-sm font-medium transition-colors flex items-center justify-center gap-2",
                    quickTodoState.creationType === "todo"
                      ? "bg-amber-500 text-white"
                      : "bg-muted hover:bg-muted/80 text-muted-foreground"
                  )}
                  data-testid="button-toggle-todo"
                >
                  <CheckSquare className="h-4 w-4" />
                  Todo
                </button>
                <button
                  type="button"
                  onClick={() => setQuickTodoState(prev => ({ ...prev, creationType: "google-calendar" }))}
                  disabled={!googleCalendarConnection?.connected}
                  className={cn(
                    "flex-1 px-4 py-2 text-sm font-medium transition-colors flex items-center justify-center gap-2",
                    quickTodoState.creationType === "google-calendar"
                      ? "bg-blue-500 text-white"
                      : "bg-muted hover:bg-muted/80 text-muted-foreground",
                    !googleCalendarConnection?.connected && "opacity-50 cursor-not-allowed"
                  )}
                  data-testid="button-toggle-google-calendar"
                >
                  <Calendar className="h-4 w-4" />
                  Google Calendar
                </button>
              </div>

              {!googleCalendarConnection?.connected && quickTodoState.creationType === "todo" && (
                <p className="text-xs text-muted-foreground">
                  Connect Google Calendar in settings to create calendar events
                </p>
              )}

              <div>
                <label className="text-sm text-muted-foreground">
                  {format(quickTodoState.selectedDate, "EEEE, MMMM d, yyyy")} at{" "}
                  {quickTodoState.selectedTime.hour > 12 
                    ? `${quickTodoState.selectedTime.hour - 12}:00 PM` 
                    : quickTodoState.selectedTime.hour === 12 
                    ? "12:00 PM"
                    : `${quickTodoState.selectedTime.hour}:00 AM`}
                </label>
              </div>
              
              <input
                type="text"
                placeholder={quickTodoState.creationType === "todo" ? "What needs to be done?" : "Event title"}
                value={quickTodoState.title}
                onChange={(e) => setQuickTodoState(prev => ({ ...prev, title: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleQuickEventSubmit();
                  } else if (e.key === 'Escape') {
                    handleQuickTodoCancel();
                  }
                }}
                className={cn(
                  "w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 dark:bg-muted dark:border-muted-foreground/20",
                  quickTodoState.creationType === "todo" ? "focus:ring-amber-500" : "focus:ring-blue-500"
                )}
                autoFocus
                data-testid="input-quick-todo-title"
              />
              
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={handleQuickTodoCancel}
                  data-testid="button-cancel-quick-todo-form"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleQuickEventSubmit}
                  disabled={!quickTodoState.title.trim() || createTodoMutation.isPending || createGoogleEventMutation.isPending}
                  className={quickTodoState.creationType === "google-calendar" ? "bg-blue-500 hover:bg-blue-600" : ""}
                  data-testid="button-create-quick-todo"
                >
                  {(createTodoMutation.isPending || createGoogleEventMutation.isPending) 
                    ? "Creating..." 
                    : quickTodoState.creationType === "todo" 
                      ? "Create Todo" 
                      : "Create Event"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Google Calendar Event Details Dialog */}
      <Dialog 
        open={!!selectedGoogleEvent} 
        onOpenChange={(open) => {
          if (!open) {
            setSelectedGoogleEvent(null);
            setIsEditingGoogleEvent(false);
          }
        }}
      >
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
            {/* Quick Join Button for meetings */}
            {(() => {
              const meetingLink = selectedGoogleEvent?.conferenceData?.entryPoints?.find(
                ep => ep.entryPointType === 'video' || ep.entryPointType === 'more'
              )?.uri;
              
              if (meetingLink) {
                return (
                  <div className="pb-2">
                    <Button 
                      className="w-full bg-green-600 hover:bg-green-700 text-white"
                      onClick={() => window.open(meetingLink, '_blank', 'noopener,noreferrer')}
                      data-testid="button-quick-join"
                    >
                      <Video className="h-4 w-4 mr-2" />
                      Quick Join Meeting
                    </Button>
                  </div>
                );
              }
              return null;
            })()}
            
            {/* Time - View/Edit Mode */}
            {selectedGoogleEvent?.startTime && !isEditingGoogleEvent && (
              <div className="flex items-start gap-3">
                <Clock className="h-4 w-4 text-muted-foreground mt-0.5" />
                <div className="flex-1">
                  <div className="font-medium text-sm">
                    {format(selectedGoogleEvent.startTime, 'EEEE, MMMM d, yyyy')}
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
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (selectedGoogleEvent?.startTime) {
                      setEditEventDate(format(selectedGoogleEvent.startTime, 'yyyy-MM-dd'));
                      setEditEventStartTime(format(selectedGoogleEvent.startTime, 'HH:mm'));
                      if (selectedGoogleEvent.endTime) {
                        setEditEventEndTime(format(selectedGoogleEvent.endTime, 'HH:mm'));
                      }
                    }
                    setIsEditingGoogleEvent(true);
                  }}
                  data-testid="button-edit-event-time"
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              </div>
            )}
            
            {/* Edit Time Form */}
            {isEditingGoogleEvent && (
              <div className="space-y-3 p-3 bg-muted/50 rounded-lg">
                <div>
                  <label className="text-sm font-medium mb-1 block">Date</label>
                  <input
                    type="date"
                    value={editEventDate}
                    onChange={(e) => setEditEventDate(e.target.value)}
                    className="w-full px-3 py-2 border rounded-md text-sm dark:bg-background"
                    data-testid="input-edit-event-date"
                  />
                </div>
                {!selectedGoogleEvent?.allDay && (
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <label className="text-sm font-medium mb-1 block">Start Time</label>
                      <input
                        type="time"
                        value={editEventStartTime}
                        onChange={(e) => setEditEventStartTime(e.target.value)}
                        className="w-full px-3 py-2 border rounded-md text-sm dark:bg-background"
                        data-testid="input-edit-event-start-time"
                      />
                    </div>
                    <div className="flex-1">
                      <label className="text-sm font-medium mb-1 block">End Time</label>
                      <input
                        type="time"
                        value={editEventEndTime}
                        onChange={(e) => setEditEventEndTime(e.target.value)}
                        className="w-full px-3 py-2 border rounded-md text-sm dark:bg-background"
                        data-testid="input-edit-event-end-time"
                      />
                    </div>
                  </div>
                )}
                <div className="flex gap-2 pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsEditingGoogleEvent(false)}
                    data-testid="button-cancel-edit-event"
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    disabled={updateGoogleCalendarEventMutation.isPending}
                    onClick={() => {
                      if (!selectedGoogleEvent) return;
                      
                      const eventId = selectedGoogleEvent.id.replace('google-', '');
                      
                      // Use edited date or fallback to current event date
                      const dateToUse = editEventDate || (selectedGoogleEvent.startTime ? format(selectedGoogleEvent.startTime, 'yyyy-MM-dd') : '');
                      if (!dateToUse) return;
                      
                      const [year, month, day] = dateToUse.split('-').map(Number);
                      
                      let startDateTime: Date;
                      let endDateTime: Date;
                      
                      if (selectedGoogleEvent.allDay) {
                        startDateTime = new Date(year, month - 1, day, 0, 0, 0);
                        endDateTime = new Date(year, month - 1, day, 23, 59, 59);
                      } else {
                        // Fallback to current event times if inputs are empty
                        const startTimeToUse = editEventStartTime || (selectedGoogleEvent.startTime ? format(selectedGoogleEvent.startTime, 'HH:mm') : '09:00');
                        const endTimeToUse = editEventEndTime || (selectedGoogleEvent.endTime ? format(selectedGoogleEvent.endTime, 'HH:mm') : '10:00');
                        
                        const [startHour, startMin] = startTimeToUse.split(':').map(Number);
                        const [endHour, endMin] = endTimeToUse.split(':').map(Number);
                        startDateTime = new Date(year, month - 1, day, startHour || 0, startMin || 0, 0);
                        endDateTime = new Date(year, month - 1, day, endHour || 0, endMin || 0, 0);
                      }
                      
                      updateGoogleCalendarEventMutation.mutate({
                        eventId,
                        startDateTime: startDateTime.toISOString(),
                        endDateTime: endDateTime.toISOString(),
                        calendarId: selectedGoogleEvent.calendarId
                      }, {
                        onSuccess: () => {
                          setIsEditingGoogleEvent(false);
                          setSelectedGoogleEvent(null);
                          toast({
                            title: "Event updated",
                            description: "The event time has been updated in Google Calendar.",
                          });
                        }
                      });
                    }}
                    data-testid="button-save-edit-event"
                  >
                    {updateGoogleCalendarEventMutation.isPending ? "Saving..." : "Save Changes"}
                  </Button>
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
    </div>
  );
}
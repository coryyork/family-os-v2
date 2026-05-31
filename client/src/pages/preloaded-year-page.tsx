import { useState, useRef, useCallback, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ChevronLeft, ChevronRight, GripHorizontal, Plus, Trash2, X, Building2, User } from "lucide-react";
import { Helmet } from "react-helmet-async";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import type { Team, CompanyEvent, PersonalEvent } from "@shared/schema";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

const COMPANY_EVENT_TYPES = [
  { value: "board_meeting", label: "Board Meeting", defaultColor: "#8B5CF6" },
  { value: "annual_planning", label: "Annual Planning", defaultColor: "#10B981" },
  { value: "quarterly_planning", label: "Quarterly Planning", defaultColor: "#F59E0B" },
  { value: "town_hall", label: "Town Hall", defaultColor: "#3B82F6" },
  { value: "custom", label: "Custom", defaultColor: "#EC4899" },
];

const PERSONAL_EVENT_TYPES = [
  { value: "vacation", label: "Vacation", defaultColor: "#22C55E" },
  { value: "personal", label: "Personal", defaultColor: "#8B5CF6" },
  { value: "appointment", label: "Appointment", defaultColor: "#F59E0B" },
  { value: "travel", label: "Travel", defaultColor: "#0EA5E9" },
  { value: "custom", label: "Custom", defaultColor: "#EC4899" },
];

const COLOR_OPTIONS = [
  "#EF4444", "#F97316", "#F59E0B", "#84CC16", "#22C55E", "#10B981",
  "#14B8A6", "#06B6D4", "#0EA5E9", "#3B82F6", "#6366F1", "#8B5CF6",
  "#A855F7", "#D946EF", "#EC4899", "#F43F5E"
];

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfMonth(year: number, month: number): number {
  const day = new Date(year, month, 1).getDay();
  return day === 0 ? 6 : day - 1;
}

function isWeekend(dayOfWeek: number): boolean {
  return dayOfWeek === 5 || dayOfWeek === 6;
}

function formatDateString(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseDateString(dateStr: string): { year: number; month: number; day: number } {
  const [year, month, day] = dateStr.split('-').map(Number);
  return { year, month: month - 1, day };
}

function isDateInRange(dateStr: string, startDate: string, endDate: string): boolean {
  return dateStr >= startDate && dateStr <= endDate;
}

export default function PreloadedYearPage() {
  const { user } = useAuth();
  const { selectedTeamId, setSelectedTeamId } = useTeam();
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [draggingEvent, setDraggingEvent] = useState<{ type: string; label: string; color: string } | null>(null);
  const [dragStartDate, setDragStartDate] = useState<string | null>(null);
  const [dragEndDate, setDragEndDate] = useState<string | null>(null);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [newEventName, setNewEventName] = useState("");
  const [newEventType, setNewEventType] = useState("custom");
  const [newEventColor, setNewEventColor] = useState("#3B82F6");
  const [selectedEvent, setSelectedEvent] = useState<CompanyEvent | null>(null);
  const [selectedPersonalEvent, setSelectedPersonalEvent] = useState<PersonalEvent | null>(null);
  const [movingEvent, setMovingEvent] = useState<{ event: CompanyEvent | PersonalEvent; originalDate: string; isPersonal?: boolean } | null>(null);
  const [viewMode, setViewMode] = useState<"company" | "personal">("company");
  const today = new Date();
  const { toast } = useToast();
  
  const EVENT_TYPES = viewMode === "company" ? COMPANY_EVENT_TYPES : PERSONAL_EVENT_TYPES;

  useEffect(() => {
    setDraggingEvent(null);
    setDragStartDate(null);
    setDragEndDate(null);
    const defaultType = viewMode === "company" ? "custom" : "vacation";
    const defaultColor = viewMode === "company" ? "#3B82F6" : "#10B981";
    setNewEventType(defaultType);
    setNewEventColor(defaultColor);
  }, [viewMode]);

  const { data: teams } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  const { data: companyEvents = [], isLoading: eventsLoading } = useQuery<CompanyEvent[]>({
    queryKey: ["/api/company-events", selectedYear],
    queryFn: async () => {
      const res = await fetch(`/api/company-events?year=${selectedYear}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch events');
      return res.json();
    },
  });

  const createEventMutation = useMutation({
    mutationFn: async (data: { eventType: string; name: string; color: string; startDate: string; endDate: string }) => {
      return apiRequest("POST", "/api/company-events", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/company-events"] });
      toast({ title: "Event created", description: "The event has been added to your calendar." });
      setShowCreateDialog(false);
      setNewEventName("");
      setDragStartDate(null);
      setDragEndDate(null);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to create event", variant: "destructive" });
    },
  });

  const updateEventMutation = useMutation({
    mutationFn: async ({ id, ...data }: { id: string; startDate?: string; endDate?: string; name?: string; color?: string }) => {
      return apiRequest("PATCH", `/api/company-events/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/company-events"] });
      toast({ title: "Event updated" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to update event", variant: "destructive" });
    },
  });

  const deleteEventMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/company-events/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/company-events"] });
      toast({ title: "Event deleted" });
      setSelectedEvent(null);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to delete event", variant: "destructive" });
    },
  });

  // Personal Events
  const { data: personalEvents = [] } = useQuery<PersonalEvent[]>({
    queryKey: ["/api/personal-events", selectedYear],
    queryFn: async () => {
      const res = await fetch(`/api/personal-events?year=${selectedYear}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch personal events');
      return res.json();
    },
  });

  const createPersonalEventMutation = useMutation({
    mutationFn: async (data: { eventType: string; name: string; color: string; startDate: string; endDate: string }) => {
      return apiRequest("POST", "/api/personal-events", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/personal-events"] });
      toast({ title: "Personal event created", description: "Your event has been added." });
      setShowCreateDialog(false);
      setNewEventName("");
      setDragStartDate(null);
      setDragEndDate(null);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to create personal event", variant: "destructive" });
    },
  });

  const updatePersonalEventMutation = useMutation({
    mutationFn: async ({ id, ...data }: { id: string; startDate?: string; endDate?: string; name?: string; color?: string }) => {
      return apiRequest("PATCH", `/api/personal-events/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/personal-events"] });
      toast({ title: "Personal event updated" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to update personal event", variant: "destructive" });
    },
  });

  const deletePersonalEventMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/personal-events/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/personal-events"] });
      toast({ title: "Personal event deleted" });
      setSelectedPersonalEvent(null);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to delete personal event", variant: "destructive" });
    },
  });

  const handleTeamChange = (teamId: string) => {
    setSelectedTeamId(teamId);
  };

  const MIN_YEAR = 2025;
  const canGoBack = selectedYear > MIN_YEAR;
  const canGoForward = selectedYear < currentYear + 3;
  const isAdmin = user?.role === "company_admin";

  const navigateYear = (direction: "prev" | "next") => {
    if (direction === "prev" && canGoBack) {
      setSelectedYear(selectedYear - 1);
    } else if (direction === "next" && canGoForward) {
      setSelectedYear(selectedYear + 1);
    }
  };

  const handleDragStart = (eventType: { value: string; label: string; defaultColor: string }) => {
    setDraggingEvent({ type: eventType.value, label: eventType.label, color: eventType.defaultColor });
  };

  const handleDragEnd = () => {
    if (draggingEvent && dragStartDate && dragEndDate) {
      const start = dragStartDate < dragEndDate ? dragStartDate : dragEndDate;
      const end = dragStartDate < dragEndDate ? dragEndDate : dragStartDate;
      setNewEventType(draggingEvent.type);
      setNewEventColor(draggingEvent.color);
      setNewEventName(draggingEvent.label);
      setDragStartDate(start);
      setDragEndDate(end);
      setShowCreateDialog(true);
    }
    setDraggingEvent(null);
  };

  const handleDayMouseDown = (dateStr: string, eventsOnDay: (CompanyEvent | PersonalEvent)[], isPersonal: boolean = false) => {
    if (draggingEvent) {
      setDragStartDate(dateStr);
      setDragEndDate(dateStr);
    } else if (eventsOnDay.length > 0) {
      if (isPersonal || isAdmin) {
        setMovingEvent({ event: eventsOnDay[0], originalDate: dateStr, isPersonal });
        setDragEndDate(dateStr);
      }
    }
  };

  const handleDayMouseEnter = (dateStr: string) => {
    if (draggingEvent && dragStartDate) {
      setDragEndDate(dateStr);
    }
    if (movingEvent) {
      setDragEndDate(dateStr);
    }
  };

  const handleDayMouseUp = (dateStr: string) => {
    if (draggingEvent && dragStartDate) {
      handleDragEnd();
    }
    if (movingEvent && dragEndDate) {
      const { event, originalDate } = movingEvent;
      if (dragEndDate !== originalDate) {
        const originalStart = new Date(event.startDate);
        const originalEnd = new Date(event.endDate);
        const duration = Math.round((originalEnd.getTime() - originalStart.getTime()) / (1000 * 60 * 60 * 24));
        
        const clickedOriginal = new Date(originalDate);
        const newTarget = new Date(dragEndDate);
        const daysDiff = Math.round((newTarget.getTime() - clickedOriginal.getTime()) / (1000 * 60 * 60 * 24));
        
        const newStartDate = new Date(originalStart);
        newStartDate.setDate(newStartDate.getDate() + daysDiff);
        const newEndDate = new Date(newStartDate);
        newEndDate.setDate(newEndDate.getDate() + duration);
        
        const formatDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        
        const mutation = movingEvent.isPersonal ? updatePersonalEventMutation : updateEventMutation;
        mutation.mutate({
          id: event.id,
          startDate: formatDate(newStartDate),
          endDate: formatDate(newEndDate),
        });
      }
      setMovingEvent(null);
      setDragEndDate(null);
    }
  };

  const handleCreateEvent = () => {
    if (!newEventName || !dragStartDate || !dragEndDate) return;
    const start = dragStartDate < dragEndDate ? dragStartDate : dragEndDate;
    const end = dragStartDate < dragEndDate ? dragEndDate : dragStartDate;
    const eventData = {
      eventType: newEventType as any,
      name: newEventName,
      color: newEventColor,
      startDate: start,
      endDate: end,
    };
    if (viewMode === "personal") {
      createPersonalEventMutation.mutate(eventData);
    } else {
      createEventMutation.mutate(eventData);
    }
  };

  const getCompanyEventsForDate = (dateStr: string): CompanyEvent[] => {
    return companyEvents.filter(event => isDateInRange(dateStr, event.startDate, event.endDate));
  };

  const getPersonalEventsForDate = (dateStr: string): PersonalEvent[] => {
    return personalEvents.filter(event => isDateInRange(dateStr, event.startDate, event.endDate));
  };

  const isInDragRange = (dateStr: string): boolean => {
    if (!draggingEvent || !dragStartDate || !dragEndDate) return false;
    const start = dragStartDate < dragEndDate ? dragStartDate : dragEndDate;
    const end = dragStartDate < dragEndDate ? dragEndDate : dragStartDate;
    return dateStr >= start && dateStr <= end;
  };

  const getMovingEventPreviewRange = (dateStr: string): boolean => {
    if (!movingEvent || !dragEndDate) return false;
    const { event, originalDate } = movingEvent;
    const originalStart = new Date(event.startDate);
    const originalEnd = new Date(event.endDate);
    const duration = Math.round((originalEnd.getTime() - originalStart.getTime()) / (1000 * 60 * 60 * 24));
    
    const clickedOriginal = new Date(originalDate);
    const newTarget = new Date(dragEndDate);
    const daysDiff = Math.round((newTarget.getTime() - clickedOriginal.getTime()) / (1000 * 60 * 60 * 24));
    
    const newStartDate = new Date(originalStart);
    newStartDate.setDate(newStartDate.getDate() + daysDiff);
    const newEndDate = new Date(newStartDate);
    newEndDate.setDate(newEndDate.getDate() + duration);
    
    const formatDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return dateStr >= formatDate(newStartDate) && dateStr <= formatDate(newEndDate);
  };

  const renderMonthRow = (monthIndex: number) => {
    const daysInMonth = getDaysInMonth(selectedYear, monthIndex);
    const firstDay = getFirstDayOfMonth(selectedYear, monthIndex);
    const cells: JSX.Element[] = [];

    for (let i = 0; i < firstDay; i++) {
      cells.push(
        <div key={`empty-${i}`} className="w-6 h-6 flex items-center justify-center text-xs" />
      );
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dayOfWeek = (firstDay + day - 1) % 7;
      const isWeekendDay = isWeekend(dayOfWeek);
      const isToday = 
        selectedYear === today.getFullYear() && 
        monthIndex === today.getMonth() && 
        day === today.getDate();
      
      const dateStr = formatDateString(selectedYear, monthIndex, day);
      const companyEventsOnDay = getCompanyEventsForDate(dateStr);
      const personalEventsOnDay = getPersonalEventsForDate(dateStr);
      const inDragRange = isInDragRange(dateStr);
      const inMovePreview = getMovingEventPreviewRange(dateStr);
      
      const hasCompanyEvents = companyEventsOnDay.length > 0;
      const hasPersonalEvents = personalEventsOnDay.length > 0;
      const hasEvents = hasCompanyEvents || hasPersonalEvents;
      
      const isMovingThisEvent = movingEvent && (
        companyEventsOnDay.some(e => e.id === movingEvent.event.id) ||
        personalEventsOnDay.some(e => e.id === movingEvent.event.id)
      );
      
      const canDragEvent = viewMode === "personal" 
        ? (hasPersonalEvents || (isAdmin && hasCompanyEvents)) 
        : (isAdmin && hasCompanyEvents);

      const cellStyle: React.CSSProperties = {};
      if (inMovePreview && movingEvent) {
        cellStyle.backgroundColor = movingEvent.event.color;
        cellStyle.color = 'white';
        cellStyle.opacity = 0.7;
      } else if (viewMode === "personal" && hasPersonalEvents && !inDragRange && !isMovingThisEvent) {
        cellStyle.backgroundColor = personalEventsOnDay[0].color;
        cellStyle.color = 'white';
        if (hasCompanyEvents) {
          cellStyle.boxShadow = `inset 0 0 0 2px ${companyEventsOnDay[0].color}`;
        }
      } else if (viewMode === "personal" && hasCompanyEvents && !hasPersonalEvents && !inDragRange) {
        cellStyle.backgroundColor = companyEventsOnDay[0].color;
        cellStyle.color = 'white';
        cellStyle.opacity = 0.5;
      } else if (viewMode === "company" && hasCompanyEvents && !inDragRange && !isMovingThisEvent) {
        cellStyle.backgroundColor = companyEventsOnDay[0].color;
        cellStyle.color = 'white';
      } else if (isMovingThisEvent) {
        const eventColor = viewMode === "personal" && hasPersonalEvents 
          ? personalEventsOnDay[0].color 
          : companyEventsOnDay[0]?.color;
        if (eventColor) {
          cellStyle.backgroundColor = eventColor;
          cellStyle.color = 'white';
          cellStyle.opacity = 0.4;
        }
      } else if (inDragRange && draggingEvent) {
        cellStyle.backgroundColor = draggingEvent.color;
        cellStyle.color = 'white';
        cellStyle.opacity = 0.7;
      }

      const allEventNames = [...companyEventsOnDay.map(e => e.name), ...personalEventsOnDay.map(e => `📌 ${e.name}`)];

      cells.push(
        <div
          key={day}
          data-testid={`day-${selectedYear}-${monthIndex + 1}-${day}`}
          className={`w-6 h-6 flex items-center justify-center text-xs rounded cursor-pointer transition-all ${
            isToday && !hasEvents && !inDragRange && !inMovePreview
              ? "ring-2 ring-primary font-bold" 
              : isWeekendDay && !hasEvents && !inDragRange && !inMovePreview
                ? "bg-muted text-muted-foreground" 
                : !hasEvents && !inDragRange && !inMovePreview
                  ? "text-foreground hover:bg-muted/50"
                  : ""
          } ${canDragEvent ? 'cursor-grab active:cursor-grabbing' : ''}`}
          style={cellStyle}
          onMouseDown={() => {
            if (draggingEvent) {
              handleDayMouseDown(dateStr, [], viewMode === "personal");
            } else if (viewMode === "personal" && hasPersonalEvents) {
              handleDayMouseDown(dateStr, personalEventsOnDay as any, true);
            } else if (viewMode === "personal" && hasCompanyEvents && isAdmin) {
              handleDayMouseDown(dateStr, companyEventsOnDay as any, false);
            } else if (viewMode === "company" && hasCompanyEvents) {
              handleDayMouseDown(dateStr, companyEventsOnDay as any, false);
            }
          }}
          onMouseEnter={() => handleDayMouseEnter(dateStr)}
          onMouseUp={() => handleDayMouseUp(dateStr)}
          onClick={() => {
            if (!movingEvent) {
              if (viewMode === "personal" && hasPersonalEvents) {
                setSelectedPersonalEvent(personalEventsOnDay[0]);
              } else if (viewMode === "personal" && hasCompanyEvents && isAdmin && !hasPersonalEvents) {
                setSelectedEvent(companyEventsOnDay[0]);
              } else if (viewMode === "company" && hasCompanyEvents && isAdmin) {
                setSelectedEvent(companyEventsOnDay[0]);
              }
            }
          }}
          title={allEventNames.join(', ')}
        >
          {day}
        </div>
      );
    }

    const totalCells = firstDay + daysInMonth;
    const remainingCells = 37 - totalCells;
    for (let i = 0; i < remainingCells; i++) {
      cells.push(
        <div key={`end-empty-${i}`} className="w-6 h-6 flex items-center justify-center text-xs" />
      );
    }

    return cells;
  };

  const renderWeekdayHeaders = () => {
    const headers: JSX.Element[] = [];
    for (let week = 0; week < 5; week++) {
      WEEKDAYS.forEach((day, index) => {
        const isWeekendDay = index === 5 || index === 6;
        headers.push(
          <div
            key={`${week}-${index}`}
            className={`w-6 h-5 flex items-center justify-center text-[10px] font-medium ${
              isWeekendDay ? "text-muted-foreground" : "text-muted-foreground"
            }`}
          >
            {day}
          </div>
        );
      });
    }
    headers.push(
      <div key="extra-1" className="w-6 h-5 flex items-center justify-center text-[10px] font-medium text-muted-foreground">M</div>,
      <div key="extra-2" className="w-6 h-5 flex items-center justify-center text-[10px] font-medium text-muted-foreground">T</div>
    );
    return headers;
  };

  return (
    <>
      <Helmet>
        <title>The Preloaded Year | Family OS</title>
        <meta name="description" content="View and plan your entire year at a glance with the annual calendar view." />
      </Helmet>
      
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
          <main className="flex-1 overflow-auto p-6">
            <div className="max-w-[1600px] mx-auto">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-4">
                  <h1 className="text-3xl font-light text-foreground">The Preloaded Year™</h1>
                  
                  <div className="flex items-center gap-2 ml-4 px-3 py-1.5 rounded-full bg-muted">
                    <Button
                      variant={viewMode === "company" ? "default" : "ghost"}
                      size="sm"
                      onClick={() => setViewMode("company")}
                      className="gap-1.5 h-7"
                      data-testid="button-view-company"
                    >
                      <Building2 className="h-3.5 w-3.5" />
                      Company
                    </Button>
                    <Button
                      variant={viewMode === "personal" ? "default" : "ghost"}
                      size="sm"
                      onClick={() => setViewMode("personal")}
                      className="gap-1.5 h-7"
                      data-testid="button-view-personal"
                    >
                      <User className="h-3.5 w-3.5" />
                      My Events
                    </Button>
                  </div>
                </div>
                
                <div className="flex items-center gap-4">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => navigateYear("prev")}
                    disabled={!canGoBack}
                    data-testid="button-prev-year"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </Button>
                  
                  <span className="text-3xl font-light text-muted-foreground" data-testid="text-current-year">
                    {selectedYear}
                  </span>
                  
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => navigateYear("next")}
                    disabled={!canGoForward}
                    data-testid="button-next-year"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </Button>
                </div>
              </div>

              {(isAdmin || viewMode === "personal") && (
                <Card className="mb-6">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <GripHorizontal className="h-5 w-5" />
                      {viewMode === "personal" ? "Personal Event Palette" : "Company Event Palette"}
                    </CardTitle>
                    <p className="text-sm text-muted-foreground">
                      {viewMode === "personal" 
                        ? "Plan your vacation, appointments, and personal events around the company schedule"
                        : "Click an event type below, then click and drag across calendar dates to create it"}
                    </p>
                  </CardHeader>
                  <CardContent>
                    <div className="flex flex-wrap gap-3">
                      {(viewMode === "personal" ? PERSONAL_EVENT_TYPES : COMPANY_EVENT_TYPES).map((eventType) => (
                        <div
                          key={eventType.value}
                          onClick={() => {
                            if (draggingEvent?.type === eventType.value) {
                              setDraggingEvent(null);
                            } else {
                              handleDragStart(eventType);
                            }
                          }}
                          className={`flex items-center gap-2 px-4 py-2 rounded-lg cursor-pointer transition-all hover:scale-105 select-none ${
                            draggingEvent?.type === eventType.value ? 'ring-2 ring-offset-2 ring-white scale-105' : ''
                          }`}
                          style={{ backgroundColor: eventType.defaultColor, color: 'white' }}
                          data-testid={`palette-${eventType.value}`}
                        >
                          <GripHorizontal className="h-4 w-4 opacity-70" />
                          <span className="font-medium text-sm">{eventType.label}</span>
                        </div>
                      ))}
                    </div>
                    {draggingEvent && (
                      <p className="mt-3 text-sm text-primary font-medium">
                        ✓ "{draggingEvent.label}" selected - Click and drag across calendar dates to create event
                      </p>
                    )}
                    {movingEvent && (
                      <p className="mt-3 text-sm text-orange-500 font-medium">
                        Moving "{movingEvent.event.name}" - Drag to new location and release
                      </p>
                    )}
                  </CardContent>
                </Card>
              )}

              <div 
                className="overflow-x-auto"
                onMouseLeave={() => {
                  if (draggingEvent) {
                    handleDragEnd();
                  }
                  if (movingEvent) {
                    setMovingEvent(null);
                    setDragEndDate(null);
                  }
                }}
              >
                <div className="min-w-[1200px]">
                  <div className="flex border-b border-border pb-2 mb-2">
                    <div className="w-24 flex-shrink-0" />
                    <div className="flex gap-0">
                      {renderWeekdayHeaders()}
                    </div>
                  </div>

                  {MONTHS.map((month, monthIndex) => (
                    <div
                      key={month}
                      className="flex items-center border-b border-border/50 py-1"
                      data-testid={`row-month-${monthIndex + 1}`}
                    >
                      <div className="w-24 flex-shrink-0 text-sm text-muted-foreground pr-4 text-right">
                        {month}
                      </div>
                      <div className="flex gap-0">
                        {renderMonthRow(monthIndex)}
                      </div>
                    </div>
                  ))}

                  <div className="flex border-t border-border pt-2 mt-2">
                    <div className="w-24 flex-shrink-0" />
                    <div className="flex gap-0">
                      {renderWeekdayHeaders()}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-6 text-sm text-muted-foreground">
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-muted rounded" />
                  <span>Weekend</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 ring-2 ring-primary rounded" />
                  <span>Today</span>
                </div>
                {viewMode === "personal" && companyEvents.length > 0 && (
                  <div className="border-l pl-6 flex flex-wrap gap-4">
                    <span className="text-xs uppercase font-medium text-muted-foreground">Company:</span>
                    {Array.from(new Set(companyEvents.map(e => e.name))).slice(0, 3).map(name => {
                      const event = companyEvents.find(e => e.name === name);
                      return (
                        <div key={name} className="flex items-center gap-2 opacity-60">
                          <div className="w-4 h-4 rounded" style={{ backgroundColor: event?.color }} />
                          <span>{name}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
                {viewMode === "personal" && personalEvents.length > 0 && (
                  <div className="border-l pl-6 flex flex-wrap gap-4">
                    <span className="text-xs uppercase font-medium text-muted-foreground">Personal:</span>
                    {Array.from(new Set(personalEvents.map(e => e.name))).slice(0, 3).map(name => {
                      const event = personalEvents.find(e => e.name === name);
                      return (
                        <div key={name} className="flex items-center gap-2">
                          <div className="w-4 h-4 rounded" style={{ backgroundColor: event?.color }} />
                          <span>📌 {name}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
                {viewMode === "company" && companyEvents.length > 0 && (
                  <div className="border-l pl-6 flex flex-wrap gap-4">
                    {Array.from(new Set(companyEvents.map(e => e.name))).slice(0, 5).map(name => {
                      const event = companyEvents.find(e => e.name === name);
                      return (
                        <div key={name} className="flex items-center gap-2">
                          <div className="w-4 h-4 rounded" style={{ backgroundColor: event?.color }} />
                          <span>{name}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </main>
        </div>
      </div>

      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{viewMode === "personal" ? "Create Personal Event" : "Create Company Event"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Event Name</Label>
              <Input
                value={newEventName}
                onChange={(e) => setNewEventName(e.target.value)}
                placeholder="Enter event name"
                data-testid="input-event-name"
              />
            </div>
            <div>
              <Label>Event Type</Label>
              <Select value={newEventType} onValueChange={setNewEventType}>
                <SelectTrigger data-testid="select-event-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(viewMode === "personal" ? PERSONAL_EVENT_TYPES : COMPANY_EVENT_TYPES).map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Color</Label>
              <div className="flex flex-wrap gap-2 mt-2">
                {COLOR_OPTIONS.map((color) => (
                  <button
                    key={color}
                    className={`w-8 h-8 rounded-full transition-all ${newEventColor === color ? 'ring-2 ring-offset-2 ring-primary' : ''}`}
                    style={{ backgroundColor: color }}
                    onClick={() => setNewEventColor(color)}
                    data-testid={`color-${color}`}
                  />
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Start Date</Label>
                <Input type="date" value={dragStartDate || ''} onChange={(e) => setDragStartDate(e.target.value)} />
              </div>
              <div>
                <Label>End Date</Label>
                <Input type="date" value={dragEndDate || ''} onChange={(e) => setDragEndDate(e.target.value)} />
              </div>
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setShowCreateDialog(false)}>
                Cancel
              </Button>
              <Button 
                onClick={handleCreateEvent} 
                disabled={viewMode === "personal" ? createPersonalEventMutation.isPending : createEventMutation.isPending}
              >
                {(viewMode === "personal" ? createPersonalEventMutation.isPending : createEventMutation.isPending) 
                  ? "Creating..." 
                  : "Create Event"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedEvent} onOpenChange={() => setSelectedEvent(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Event</DialogTitle>
          </DialogHeader>
          {selectedEvent && (
            <div className="space-y-4">
              <div>
                <Label>Event Name</Label>
                <Input
                  value={selectedEvent.name}
                  onChange={(e) => setSelectedEvent({ ...selectedEvent, name: e.target.value })}
                  data-testid="input-edit-event-name"
                />
              </div>
              <div>
                <Label>Color</Label>
                <div className="flex flex-wrap gap-2 mt-2">
                  {COLOR_OPTIONS.map((color) => (
                    <button
                      key={color}
                      className={`w-6 h-6 rounded-full transition-all ${selectedEvent.color === color ? 'ring-2 ring-offset-2 ring-primary' : ''}`}
                      style={{ backgroundColor: color }}
                      onClick={() => setSelectedEvent({ ...selectedEvent, color })}
                    />
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Start Date</Label>
                  <Input 
                    type="date" 
                    value={selectedEvent.startDate} 
                    onChange={(e) => setSelectedEvent({ ...selectedEvent, startDate: e.target.value })}
                    data-testid="input-edit-start-date"
                  />
                </div>
                <div>
                  <Label>End Date</Label>
                  <Input 
                    type="date" 
                    value={selectedEvent.endDate} 
                    onChange={(e) => setSelectedEvent({ ...selectedEvent, endDate: e.target.value })}
                    data-testid="input-edit-end-date"
                  />
                </div>
              </div>
              <div className="text-sm text-muted-foreground">
                Type: {COMPANY_EVENT_TYPES.find(t => t.value === selectedEvent.eventType)?.label || selectedEvent.eventType}
              </div>
              <div className="flex gap-2 justify-end">
                <Button
                  variant="destructive"
                  onClick={() => deleteEventMutation.mutate(selectedEvent.id)}
                  disabled={deleteEventMutation.isPending}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete
                </Button>
                <Button 
                  onClick={() => {
                    const start = selectedEvent.startDate;
                    const end = selectedEvent.endDate;
                    if (start > end) {
                      toast({ title: "Invalid dates", description: "Start date must be before end date", variant: "destructive" });
                      return;
                    }
                    updateEventMutation.mutate({
                      id: selectedEvent.id,
                      name: selectedEvent.name,
                      color: selectedEvent.color,
                      startDate: start,
                      endDate: end,
                    });
                    setSelectedEvent(null);
                  }}
                  disabled={updateEventMutation.isPending}
                >
                  Save Changes
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedPersonalEvent} onOpenChange={() => setSelectedPersonalEvent(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Personal Event</DialogTitle>
          </DialogHeader>
          {selectedPersonalEvent && (
            <div className="space-y-4">
              <div>
                <Label>Event Name</Label>
                <Input
                  value={selectedPersonalEvent.name}
                  onChange={(e) => setSelectedPersonalEvent({ ...selectedPersonalEvent, name: e.target.value })}
                  data-testid="input-edit-personal-event-name"
                />
              </div>
              <div>
                <Label>Color</Label>
                <div className="flex flex-wrap gap-2 mt-2">
                  {COLOR_OPTIONS.map((color) => (
                    <button
                      key={color}
                      className={`w-6 h-6 rounded-full transition-all ${selectedPersonalEvent.color === color ? 'ring-2 ring-offset-2 ring-primary' : ''}`}
                      style={{ backgroundColor: color }}
                      onClick={() => setSelectedPersonalEvent({ ...selectedPersonalEvent, color })}
                    />
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Start Date</Label>
                  <Input 
                    type="date" 
                    value={selectedPersonalEvent.startDate} 
                    onChange={(e) => setSelectedPersonalEvent({ ...selectedPersonalEvent, startDate: e.target.value })}
                    data-testid="input-edit-personal-start-date"
                  />
                </div>
                <div>
                  <Label>End Date</Label>
                  <Input 
                    type="date" 
                    value={selectedPersonalEvent.endDate} 
                    onChange={(e) => setSelectedPersonalEvent({ ...selectedPersonalEvent, endDate: e.target.value })}
                    data-testid="input-edit-personal-end-date"
                  />
                </div>
              </div>
              <div className="text-sm text-muted-foreground">
                Type: {PERSONAL_EVENT_TYPES.find(t => t.value === selectedPersonalEvent.eventType)?.label || selectedPersonalEvent.eventType}
              </div>
              <div className="flex gap-2 justify-end">
                <Button
                  variant="destructive"
                  onClick={() => deletePersonalEventMutation.mutate(selectedPersonalEvent.id)}
                  disabled={deletePersonalEventMutation.isPending}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete
                </Button>
                <Button 
                  onClick={() => {
                    const start = selectedPersonalEvent.startDate;
                    const end = selectedPersonalEvent.endDate;
                    if (start > end) {
                      toast({ title: "Invalid dates", description: "Start date must be before end date", variant: "destructive" });
                      return;
                    }
                    updatePersonalEventMutation.mutate({
                      id: selectedPersonalEvent.id,
                      name: selectedPersonalEvent.name,
                      color: selectedPersonalEvent.color,
                      startDate: start,
                      endDate: end,
                    });
                    setSelectedPersonalEvent(null);
                  }}
                  disabled={updatePersonalEventMutation.isPending}
                >
                  Save Changes
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

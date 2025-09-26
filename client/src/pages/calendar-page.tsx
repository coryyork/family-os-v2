import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { ChevronLeft, ChevronRight, CheckSquare, Target, Bug, Clock, CalendarIcon } from "lucide-react";
import { format, startOfWeek, endOfWeek, addDays, isSameDay, startOfMonth, endOfMonth, addMonths, subMonths } from "date-fns";

type CalendarView = "day" | "week" | "month" | "year";

export default function CalendarPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [currentView, setCurrentView] = useState<CalendarView>("week");

  // Filter state
  const [showTodos, setShowTodos] = useState(true);
  const [showGoals, setShowGoals] = useState(true);
  const [showIssues, setShowIssues] = useState(true);
  const [showMilestones, setShowMilestones] = useState(true);
  const [showGoogleCalendar, setShowGoogleCalendar] = useState(true);

  // Google Calendar connection status
  const { data: googleCalendarConnection } = useQuery({
    queryKey: ["/api/google-calendar/connection"],
    enabled: !!user
  });

  // Get team-based calendar data
  const { data: calendarData } = useQuery({
    queryKey: [`/api/teams/${selectedTeamId}/calendar-data`],
    enabled: !!user && !!selectedTeamId
  });

  const { data: teamGoals = [] } = useQuery({
    queryKey: [`/api/teams/${selectedTeamId}/goals`],
    enabled: !!user && !!selectedTeamId
  });

  const { data: teamIssues = [] } = useQuery({
    queryKey: [`/api/teams/${selectedTeamId}/issues`],
    enabled: !!user && !!selectedTeamId
  });

  // Get date range for Google Calendar events
  const getDateRange = () => {
    switch (currentView) {
      case "day":
        return {
          start: currentDate,
          end: currentDate
        };
      case "week":
        return {
          start: startOfWeek(currentDate),
          end: endOfWeek(currentDate)
        };
      case "month":
      default:
        return {
          start: startOfMonth(currentDate),
          end: endOfMonth(currentDate)
        };
    }
  };

  const dateRange = getDateRange();

  // Fetch Google Calendar events
  const { data: googleCalendarEvents } = useQuery({
    queryKey: [
      "/api/google-calendar/events",
      dateRange.start.toISOString(),
      dateRange.end.toISOString()
    ],
    queryFn: async () => {
      if (!googleCalendarConnection?.connected) return { events: [] };
      
      const response = await fetch(
        `/api/google-calendar/events/${dateRange.start.toISOString()}/${dateRange.end.toISOString()}`,
        { credentials: "same-origin" }
      );
      
      if (!response.ok) return { events: [] };
      return response.json();
    },
    enabled: !!googleCalendarConnection?.connected && !!user && !!selectedTeamId
  });

  // Aggregate all events
  const allEvents = [
    // Todos
    ...(calendarData?.todos || []).map(todo => ({
      id: todo.id,
      title: todo.title,
      type: "todo" as const,
      date: new Date(todo.dueDate),
      completed: todo.completed,
      assignee: todo.assignee
    })),
    
    // Goals  
    ...(teamGoals || []).flatMap(goal => {
      const events = [];
      if (goal.startDate) {
        events.push({
          id: `${goal.id}-start`,
          title: `${goal.title} (Start)`,
          type: "goal" as const,
          subtype: "start",
          date: new Date(goal.startDate),
          assignee: goal.assignee
        });
      }
      if (goal.endDate) {
        events.push({
          id: `${goal.id}-end`,
          title: `${goal.title} (End)`,
          type: "goal" as const,
          subtype: "end",
          date: new Date(goal.endDate),
          assignee: goal.assignee
        });
      }
      return events;
    }),
    
    // Issues
    ...(teamIssues || []).map(issue => ({
      id: issue.id,
      title: issue.title,
      type: "issue" as const,
      date: new Date(issue.createdAt),
      priority: issue.priority,
      assignee: issue.assignee
    })),
    
    // Milestones (from goals)
    ...(teamGoals || []).filter(goal => goal.milestones && goal.milestones.length > 0).flatMap(goal => 
      goal.milestones.map(milestone => ({
        id: `${goal.id}-milestone-${milestone.id}`,
        title: `${milestone.title} (${goal.title})`,
        type: "milestone" as const,
        date: new Date(milestone.targetDate),
        assignee: goal.assignee
      }))
    ),
    
    // Google Calendar events
    ...(googleCalendarEvents?.events || []).map(event => {
      // Parse start and end times
      let startTime, endTime, allDay = false;
      
      if (event.start?.dateTime) {
        startTime = new Date(event.start.dateTime);
        endTime = event.end?.dateTime ? new Date(event.end.dateTime) : startTime;
      } else if (event.start?.date) {
        startTime = new Date(event.start.date);
        endTime = event.end?.date ? new Date(event.end.date) : startTime;
        allDay = true;
      } else {
        startTime = new Date();
        endTime = new Date();
      }
      
      return {
        id: event.id,
        title: event.title || event.summary || "Untitled Event",
        type: "google-calendar" as const,
        date: startTime,
        startTime,
        endTime,
        allDay,
        htmlLink: event.htmlLink
      };
    })
  ];

  // Filter events based on checkboxes
  const filteredEvents = allEvents.filter(event => {
    switch (event.type) {
      case "todo": return showTodos;
      case "goal": return showGoals;
      case "issue": return showIssues;
      case "milestone": return showMilestones;
      case "google-calendar": return showGoogleCalendar;
      default: return true;
    }
  });

  // Helper functions
  const getEventColor = (type: string) => {
    switch (type) {
      case "todo": return "bg-amber-100 dark:bg-amber-900 text-amber-800 dark:text-amber-200";
      case "goal": return "bg-orange-100 dark:bg-orange-900 text-orange-800 dark:text-orange-200";
      case "issue": return "bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200";
      case "milestone": return "bg-purple-100 dark:bg-purple-900 text-purple-800 dark:text-purple-200";
      case "google-calendar": return "bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200";
      default: return "bg-gray-100 dark:bg-gray-900 text-gray-800 dark:text-gray-200";
    }
  };

  const getEventIcon = (type: string) => {
    switch (type) {
      case "todo": return <CheckSquare className="h-3 w-3" />;
      case "goal": return <Target className="h-3 w-3" />;
      case "issue": return <Bug className="h-3 w-3" />;
      case "milestone": return <Clock className="h-3 w-3" />;
      case "google-calendar": return <CalendarIcon className="h-3 w-3" />;
      default: return null;
    }
  };

  // Navigation
  const handlePrevious = () => {
    if (currentView === "month") {
      setCurrentDate(subMonths(currentDate, 1));
    } else if (currentView === "week") {
      setCurrentDate(addDays(currentDate, -7));
    } else {
      setCurrentDate(addDays(currentDate, -1));
    }
  };

  const handleNext = () => {
    if (currentView === "month") {
      setCurrentDate(addMonths(currentDate, 1));
    } else if (currentView === "week") {
      setCurrentDate(addDays(currentDate, 7));
    } else {
      setCurrentDate(addDays(currentDate, 1));
    }
  };

  // Render functions for different views
  const renderWeekView = () => {
    const weekStart = startOfWeek(currentDate);
    const weekDays = [];
    for (let i = 0; i < 7; i++) {
      weekDays.push(addDays(weekStart, i));
    }

    // Generate time slots (24 hours)
    const timeSlots = [];
    for (let hour = 0; hour < 24; hour++) {
      timeSlots.push(hour);
    }

    return (
      <Card>
        <CardHeader>
          <CardTitle>Week of {format(weekStart, "MMMM d, yyyy")}</CardTitle>
        </CardHeader>
        <CardContent>
          {/* Week header with dates */}
          <div className="grid grid-cols-8 gap-0 border-b mb-4">
            <div className="p-2 w-16"></div>
            {weekDays.map((day, index) => {
              const isToday = isSameDay(day, new Date());
              return (
                <div key={index} className={`p-2 text-center border-r ${isToday ? 'bg-blue-50 dark:bg-blue-900/20' : ''}`}>
                  <div className="text-xs text-muted-foreground">{format(day, 'EEE').toUpperCase()}</div>
                  <div className={`text-xl font-bold ${isToday ? 'bg-blue-600 text-white rounded-full w-8 h-8 flex items-center justify-center mx-auto' : ''}`}>
                    {format(day, 'd')}
                  </div>
                </div>
              );
            })}
          </div>

          {/* All-day events section */}
          <div className="grid grid-cols-8 gap-0 border-b mb-2">
            <div className="p-2 text-xs text-muted-foreground w-16">All day</div>
            {weekDays.map((day, index) => {
              const allDayEvents = filteredEvents.filter(event => 
                isSameDay(event.date, day) && (event.allDay || (!event.startTime && event.type !== 'google-calendar'))
              );
              
              return (
                <div key={index} className="p-1 border-r min-h-[40px]">
                  {allDayEvents.slice(0, 2).map((event, eventIndex) => (
                    <div 
                      key={eventIndex} 
                      className={`text-xs p-1 rounded mb-1 ${getEventColor(event.type)}`}
                    >
                      <div className="flex items-center gap-1">
                        {getEventIcon(event.type)}
                        <span className="truncate">{event.title}</span>
                      </div>
                    </div>
                  ))}
                  {allDayEvents.length > 2 && (
                    <div className="text-xs text-muted-foreground">+{allDayEvents.length - 2}</div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Time grid */}
          <div className="relative max-h-[600px] overflow-y-auto">
            <div className="grid grid-cols-8 gap-0">
              {/* Time column */}
              <div className="border-r w-16">
                {timeSlots.map((hour) => (
                  <div key={hour} className="h-12 border-b flex items-start justify-end pr-2 pt-1">
                    <span className="text-xs text-muted-foreground">
                      {hour === 0 ? '12 AM' : hour < 12 ? `${hour} AM` : hour === 12 ? '12 PM' : `${hour - 12} PM`}
                    </span>
                  </div>
                ))}
              </div>

              {/* Day columns */}
              {weekDays.map((day, dayIndex) => (
                <div key={dayIndex} className="border-r relative">
                  {timeSlots.map((hour) => (
                    <div key={hour} className="h-12 border-b"></div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  const renderMonthView = () => {
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(currentDate);
    const startDate = startOfWeek(monthStart);
    const endDate = endOfWeek(monthEnd);
    
    const days = [];
    let day = startDate;
    while (day <= endDate) {
      days.push(day);
      day = addDays(day, 1);
    }

    return (
      <Card>
        <CardHeader>
          <CardTitle>{format(currentDate, "MMMM yyyy")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-0 border">
            {/* Header row */}
            {["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map((dayName) => (
              <div key={dayName} className="p-3 text-center font-medium text-muted-foreground border-r border-b bg-muted/30">
                {dayName}
              </div>
            ))}
            
            {/* Calendar days */}
            {days.map((day, index) => {
              const dayEvents = filteredEvents.filter(event => isSameDay(event.date, day));
              const isToday = isSameDay(day, new Date());
              const isCurrentMonth = day.getMonth() === currentDate.getMonth();
              
              return (
                <div key={index} className={`min-h-[100px] border-r border-b p-2 ${!isCurrentMonth ? 'bg-muted/20' : 'bg-background'}`}>
                  <div className="flex items-center justify-between mb-2">
                    <div className={`text-sm font-medium ${isToday ? 'bg-blue-600 text-white rounded-full w-6 h-6 flex items-center justify-center' : ''} ${!isCurrentMonth ? 'text-muted-foreground' : ''}`}>
                      {format(day, "d")}
                    </div>
                  </div>
                  
                  <div className="space-y-1">
                    {dayEvents.slice(0, 3).map((event, eventIndex) => (
                      <div 
                        key={eventIndex}
                        className={`px-1 py-0.5 rounded text-xs truncate ${getEventColor(event.type)}`}
                      >
                        {event.title}
                      </div>
                    ))}
                    {dayEvents.length > 3 && (
                      <div className="text-xs text-muted-foreground">
                        +{dayEvents.length - 3} more
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    );
  };

  const renderDayView = () => {
    const dayEvents = filteredEvents.filter(event => isSameDay(event.date, currentDate));
    
    return (
      <Card>
        <CardHeader>
          <CardTitle>{format(currentDate, "EEEE, MMMM d, yyyy")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {dayEvents.length === 0 ? (
              <p className="text-muted-foreground text-center py-8">No events scheduled for this day</p>
            ) : (
              dayEvents.map((event, index) => (
                <div
                  key={index}
                  className={`p-3 rounded ${getEventColor(event.type)}`}
                >
                  <div className="flex items-center gap-2">
                    {getEventIcon(event.type)}
                    <span className="font-medium">{event.title}</span>
                  </div>
                  {event.startTime && (
                    <p className="text-xs mt-1 opacity-75">
                      {format(event.startTime, 'h:mm a')}
                      {event.endTime && ` - ${format(event.endTime, 'h:mm a')}`}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  const renderYearView = () => {
    const months = [];
    for (let i = 0; i < 12; i++) {
      months.push(new Date(currentDate.getFullYear(), i, 1));
    }

    return (
      <Card>
        <CardHeader>
          <CardTitle>{currentDate.getFullYear()}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-4 gap-4">
            {months.map((month, index) => {
              const monthEvents = filteredEvents.filter(event => 
                event.date.getFullYear() === month.getFullYear() && 
                event.date.getMonth() === month.getMonth()
              );
              
              return (
                <div key={index} className="border rounded p-3">
                  <h3 className="font-medium mb-2">{format(month, "MMMM")}</h3>
                  <p className="text-sm text-muted-foreground">
                    {monthEvents.length} events
                  </p>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    );
  };

  const renderCalendarView = () => {
    switch (currentView) {
      case "day":
        return renderDayView();
      case "week":
        return renderWeekView();
      case "month":
        return renderMonthView();
      case "year":
        return renderYearView();
      default:
        return renderWeekView();
    }
  };

  if (teamsLoading) {
    return (
      <div className="flex">
        <Sidebar />
        <div className="flex-1 flex flex-col">
          <Header />
          <main className="flex-1 p-6">
            <div className="text-center">Loading teams...</div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="flex">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <Header />
        <main className="flex-1 p-6">
          <div className="space-y-6">
            {/* Header Controls */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <h1 className="text-2xl font-bold">Calendar</h1>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={handlePrevious}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" size="sm" onClick={handleNext}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setCurrentDate(new Date())}>
                    Today
                  </Button>
                </div>
              </div>

              {/* View Buttons */}
              <div className="flex items-center gap-2">
                {(["day", "week", "month", "year"] as CalendarView[]).map((view) => (
                  <Button
                    key={view}
                    variant={currentView === view ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCurrentView(view)}
                    className="capitalize"
                  >
                    {view}
                  </Button>
                ))}
              </div>
            </div>

            {/* Filters */}
            <div className="flex items-center gap-6">
              <div className="text-sm font-medium text-muted-foreground">Filters:</div>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox
                    checked={showTodos}
                    onCheckedChange={setShowTodos}
                    className="h-4 w-4"
                  />
                  <span className="text-amber-600">Todos</span>
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox
                    checked={showGoals}
                    onCheckedChange={setShowGoals}
                    className="h-4 w-4"
                  />
                  <span className="text-orange-600">Goals</span>
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox
                    checked={showMilestones}
                    onCheckedChange={setShowMilestones}
                    className="h-4 w-4"
                  />
                  <span className="text-purple-600">Milestones</span>
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox
                    checked={showIssues}
                    onCheckedChange={setShowIssues}
                    className="h-4 w-4"
                  />
                  <span className="text-red-600">Issues</span>
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox
                    checked={showGoogleCalendar}
                    onCheckedChange={setShowGoogleCalendar}
                    className="h-4 w-4"
                  />
                  <span className="text-blue-600">Google Calendar</span>
                </label>
              </div>
            </div>

            {/* Calendar Status */}
            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              {googleCalendarConnection?.connected && (
                <span>Google Calendar: Connected</span>
              )}
              <span>{filteredEvents.length} events</span>
            </div>

            {/* Calendar View */}
            {renderCalendarView()}
          </div>
        </main>
      </div>
    </div>
  );
}
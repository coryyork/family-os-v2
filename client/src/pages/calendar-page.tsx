import React, { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { format, startOfWeek, endOfWeek, addDays, isSameDay, startOfMonth, endOfMonth, getDaysInMonth } from "date-fns";
import { CheckSquare, Target, Bug, Clock } from "lucide-react";

type CalendarView = "day" | "week" | "month" | "year";

export default function CalendarPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [currentView, setCurrentView] = useState<CalendarView>("week");

  // Google Calendar connection status
  const { data: googleCalendarConnection } = useQuery({
    queryKey: ["/api/google-calendar/connection"],
    enabled: !!user
  });

  // Get team-based calendar data (todos, goals, issues)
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

  // Get date range based on current view
  const getDateRange = () => {
    switch (currentView) {
      case "day":
        const dayStart = new Date(currentDate);
        dayStart.setHours(0, 0, 0, 0);
        const dayEnd = new Date(currentDate);
        dayEnd.setHours(23, 59, 59, 999);
        return { start: dayStart, end: dayEnd };
      case "week":
        return { start: startOfWeek(currentDate), end: endOfWeek(currentDate) };
      case "month":
        const monthStart = startOfMonth(currentDate);
        const monthEnd = endOfMonth(currentDate);
        return { start: monthStart, end: monthEnd };
      case "year":
        const yearStart = new Date(currentDate.getFullYear(), 0, 1);
        const yearEnd = new Date(currentDate.getFullYear(), 11, 31);
        return { start: yearStart, end: yearEnd };
    }
  };

  const dateRange = getDateRange();
  
  const { data: googleCalendarEventsData = { events: [] } } = useQuery<{events: any[]}>({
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
      return response.json();
    },
    enabled: !!user && !!googleCalendarConnection?.connected
  });

  const googleCalendarEvents = googleCalendarEventsData?.events || [];
  
  // Process calendar events
  const allEvents = [
    // Google Calendar events
    ...googleCalendarEvents.map(event => ({
      id: event.id,
      title: event.title || event.summary || "Untitled Event",
      type: "google-calendar" as const,
      date: new Date(event.start?.dateTime || event.start?.date),
      startTime: event.start?.dateTime ? new Date(event.start.dateTime) : undefined,
      endTime: event.end?.dateTime ? new Date(event.end.dateTime) : undefined,
      allDay: !event.start?.dateTime,
      isReadOnly: true,
      htmlLink: event.htmlLink
    })),
    
    // Todos as events
    ...(calendarData?.todos || []).flatMap(todo => {
      const events = [];
      if (todo.startDate) {
        events.push({
          id: `${todo.id}-start`,
          title: `${todo.title} (Start)`,
          type: "todo" as const,
          subtype: "start" as const,
          date: new Date(todo.startDate),
          priority: todo.priority,
          assignee: todo.assignee
        });
      }
      if (todo.dueDate) {
        events.push({
          id: `${todo.id}-due`,
          title: `${todo.title} (Due)`,
          type: "todo" as const,
          subtype: "due" as const,
          date: new Date(todo.dueDate),
          priority: todo.priority,
          assignee: todo.assignee
        });
      }
      return events;
    }),
    
    // Goals as events
    ...(teamGoals || []).flatMap(goal => {
      const events = [];
      if (goal.startDate) {
        events.push({
          id: `${goal.id}-start`,
          title: `${goal.title} (Start)`,
          type: "goal" as const,
          subtype: "start" as const,
          date: new Date(goal.startDate),
          assignee: goal.assignee
        });
      }
      if (goal.targetDate) {
        events.push({
          id: `${goal.id}-target`,
          title: `${goal.title} (Target)`,
          type: "goal" as const,
          subtype: "due" as const,
          date: new Date(goal.targetDate),
          assignee: goal.assignee
        });
      }
      return events;
    }),
    
    // Issues as events
    ...(teamIssues || []).map(issue => ({
      id: issue.id,
      title: issue.title,
      type: "issue" as const,
      date: new Date(issue.createdAt),
      priority: issue.priority,
      assignee: issue.assignee
    })),
    
    // Milestones as events (from goals)
    ...(teamGoals || []).filter(goal => goal.milestones && goal.milestones.length > 0).flatMap(goal => 
      goal.milestones.map(milestone => ({
        id: `${goal.id}-milestone-${milestone.id}`,
        title: `${milestone.title} (${goal.title})`,
        type: "milestone" as const,
        date: new Date(milestone.targetDate),
        assignee: goal.assignee
      }))
    )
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

  // Helper functions for event styling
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
  
  const getEventIcon = (type: string, subtype?: string) => {
    if (subtype === "start") return <Clock className="h-3 w-3" />;
    switch (type) {
      case "todo": return <CheckSquare className="h-3 w-3" />;
      case "goal": return <Target className="h-3 w-3" />;
      case "issue": return <Bug className="h-3 w-3" />;
      case "milestone": return <Clock className="h-3 w-3" />;
      default: return null;
    }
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

  const renderDayView = () => {
    const dayEvents = filteredEvents.filter(event => isSameDay(event.date, currentDate));
    const isToday = isSameDay(currentDate, new Date());
    
    // Separate all-day and timed events
    const allDayEvents = dayEvents.filter(event => event.allDay || (!event.startTime && !event.endTime));
    const timedEvents = dayEvents.filter(event => !event.allDay && event.startTime && event.endTime);
    
    // Generate hour slots from 6 AM to 11 PM
    const hours = [];
    for (let i = 6; i <= 23; i++) {
      hours.push(i);
    }
    
    // Position events on the timeline
    const getEventPosition = (event) => {
      if (!event.startTime || !event.endTime) return { top: 0, height: 60 };
      
      const startHour = event.startTime.getHours() + event.startTime.getMinutes() / 60;
      const endHour = event.endTime.getHours() + event.endTime.getMinutes() / 60;
      
      // Each hour is 80px, starting from 6 AM
      const top = (startHour - 6) * 80;
      const height = (endHour - startHour) * 80;
      
      return { top: Math.max(0, top), height: Math.max(20, height) };
    };
    
    return (
      <Card className="flex-1">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="flex flex-col items-center">
                <div className="text-sm font-medium text-muted-foreground">
                  {format(currentDate, "EEE").toUpperCase()}
                </div>
                <div className={`text-3xl font-bold ${isToday ? 'text-blue-600 bg-blue-100 rounded-full w-12 h-12 flex items-center justify-center' : ''}`}>
                  {format(currentDate, "d")}
                </div>
              </div>
              <div>
                <div className="text-lg font-semibold">{format(currentDate, "MMMM d, yyyy")}</div>
                <div className="text-sm text-muted-foreground">{dayEvents.length} events</div>
              </div>
            </div>
          </div>
          
          {/* All-day events */}
          {allDayEvents.length > 0 && (
            <div className="mt-4 space-y-1">
              {allDayEvents.map((event, index) => (
                <div
                  key={index}
                  className={`p-2 rounded text-sm font-medium ${getEventColor(event.type)} cursor-pointer`}
                  onClick={() => {
                    if (event.htmlLink) {
                      window.open(event.htmlLink, '_blank');
                    }
                  }}
                  title={`${event.title} (All day)`}
                >
                  <div className="flex items-center gap-2">
                    {getEventIcon(event.type, event.subtype)}
                    <span>{event.title}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardHeader>
        <CardContent className="pt-0">
          <div className="relative">
            {/* Hour grid */}
            <div className="grid grid-cols-[60px_1fr] gap-0">
              {hours.map((hour, index) => (
                <React.Fragment key={hour}>
                  {/* Hour label */}
                  <div className="text-xs text-muted-foreground text-right pr-3 py-4 h-20 flex items-start">
                    {hour === 12 ? '12 PM' : hour > 12 ? `${hour - 12} PM` : `${hour} AM`}
                  </div>
                  
                  {/* Hour slot */}
                  <div className="border-t border-border h-20 relative">
                    {/* Current time indicator */}
                    {isToday && (() => {
                      const now = new Date();
                      const currentHour = now.getHours() + now.getMinutes() / 60;
                      if (currentHour >= hour && currentHour < hour + 1) {
                        const offsetPercent = ((currentHour - hour) * 100);
                        return (
                          <div 
                            className="absolute left-0 right-0 h-0.5 bg-red-500 z-10"
                            style={{ top: `${offsetPercent}%` }}
                          >
                            <div className="absolute -left-1 -top-1 w-2 h-2 bg-red-500 rounded-full"></div>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>
                </React.Fragment>
              ))}
            </div>
            
            {/* Timed events overlay */}
            <div className="absolute top-0 left-[60px] right-0 h-full pointer-events-none">
              {timedEvents.map((event, index) => {
                const { top, height } = getEventPosition(event);
                return (
                  <div
                    key={index}
                    className={`absolute left-1 right-1 rounded p-2 text-xs font-medium shadow-sm border-l-4 pointer-events-auto cursor-pointer ${getEventColor(event.type)}`}
                    style={{ top: `${top}px`, height: `${height}px`, minHeight: '20px' }}
                    onClick={() => {
                      if (event.htmlLink) {
                        window.open(event.htmlLink, '_blank');
                      }
                    }}
                    title={`${event.title} - ${format(event.startTime, "h:mm a")} to ${format(event.endTime, "h:mm a")}`}
                  >
                    <div className="font-medium truncate">{event.title}</div>
                    <div className="text-xs opacity-80">
                      {format(event.startTime, "h:mm a")} - {format(event.endTime, "h:mm a")}
                    </div>
                    {event.location && (
                      <div className="text-xs opacity-80 truncate">{event.location}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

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
          <CardTitle>Week View</CardTitle>
        </CardHeader>
        <CardContent>
          {/* Week header with dates */}
          <div className="grid grid-cols-8 gap-0 border-b mb-4">
            <div className="p-2 w-16"></div> {/* Empty corner for time column */}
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
                isSameDay(event.date, day) && (event.allDay || (!event.startTime && !event.endTime && event.type !== 'google-calendar'))
              );
              
              return (
                <div key={index} className="p-1 border-r min-h-[50px]">
                  {allDayEvents.slice(0, 2).map((event, eventIndex) => (
                    <div 
                      key={eventIndex} 
                      className={`text-xs p-1 rounded mb-1 cursor-pointer ${getEventColor(event.type)}`}
                      onClick={() => {
                        if (event.htmlLink) {
                          window.open(event.htmlLink, '_blank');
                        }
                      }}
                      title={event.title}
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
              {weekDays.map((day, dayIndex) => {
                const timedEvents = filteredEvents.filter(event => {
                  if (!isSameDay(event.date, day)) return false;
                  // Include Google Calendar events or events with startTime/endTime
                  return (event.type === 'google-calendar' && event.startTime) || 
                         (event.startTime && event.endTime && !event.allDay);
                });
                
                return (
                  <div key={dayIndex} className="border-r relative">
                    {timeSlots.map((hour) => (
                      <div key={hour} className="h-12 border-b"></div>
                    ))}
                    
                    {/* Position events */}
                    {timedEvents.map((event, eventIndex) => {
                      let eventHour = 0;
                      let eventMinute = 0;
                      let duration = 1; // Default 1 hour
                      
                      if (event.startTime) {
                        eventHour = event.startTime.getHours();
                        eventMinute = event.startTime.getMinutes();
                        
                        if (event.endTime) {
                          const startMs = event.startTime.getTime();
                          const endMs = event.endTime.getTime();
                          duration = (endMs - startMs) / (1000 * 60 * 60); // Hours
                        }
                      }
                      
                      const topPosition = (eventHour * 48) + (eventMinute * 48 / 60) + 1; // 48px per hour + offset
                      const height = Math.max(20, duration * 48 - 2); // Minimum 20px height
                      
                      return (
                        <div
                          key={eventIndex}
                          className={`absolute left-0 right-0 mx-1 p-1 rounded text-xs cursor-pointer z-10 ${getEventColor(event.type)}`}
                          style={{
                            top: `${topPosition}px`,
                            height: `${height}px`
                          }}
                          onClick={() => {
                            if (event.htmlLink) {
                              window.open(event.htmlLink, '_blank');
                            }
                          }}
                          title={`${event.title} ${event.startTime ? format(event.startTime, 'h:mm a') : ''}`}
                        >
                          <div className="flex items-center gap-1">
                            {getEventIcon(event.type)}
                            <span className="truncate font-medium">{event.title}</span>
                          </div>
                          {event.startTime && (
                            <div className="text-xs opacity-75 mt-1">
                              {format(event.startTime, 'h:mm a')}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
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

    // Get event category for styling
    const getEventCategory = (event) => {
      if (event.type === 'google-calendar') return 'Office';
      if (event.type === 'todo') return 'Office';
      if (event.type === 'goal') return 'Home';
      if (event.type === 'milestone') return 'Office';
      if (event.type === 'issue') return 'Home';
      return 'Office';
    };

    const getCategoryColor = (category) => {
      switch (category) {
        case 'Office': return 'bg-orange-500';
        case 'Home': return 'bg-red-500';
        default: return 'bg-blue-500';
      }
    };

    return (
      <Card>
        <CardHeader>
          <CardTitle>Month View - {format(currentDate, "MMMM yyyy")}</CardTitle>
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
              const maxEventsToShow = 4;
              
              return (
                <div key={index} className={`min-h-[120px] border-r border-b p-2 ${!isCurrentMonth ? 'bg-muted/20' : 'bg-background'}`}>
                  {/* Day number */}
                  <div className="flex items-center justify-between mb-2">
                    <div className={`text-sm font-medium ${isToday ? 'bg-blue-600 text-white rounded-full w-6 h-6 flex items-center justify-center' : ''} ${!isCurrentMonth ? 'text-muted-foreground' : ''}`}>
                      {format(day, "d")}
                    </div>
                  </div>
                  
                  {/* Events */}
                  <div className="space-y-1">
                    {dayEvents.slice(0, maxEventsToShow).map((event, eventIndex) => {
                      const category = getEventCategory(event);
                      const showTime = event.startTime && !event.allDay;
                      
                      return (
                        <div 
                          key={eventIndex}
                          className={`group relative px-2 py-1 rounded text-xs cursor-pointer transition-colors hover:opacity-80 ${getEventColor(event.type)}`}
                          onClick={() => {
                            if (event.htmlLink) {
                              window.open(event.htmlLink, '_blank');
                            }
                          }}
                          title={`${event.title}${showTime ? ` - ${format(event.startTime, 'h:mm a')}` : ''}`}
                        >
                          {/* Category indicator */}
                          <div className="flex items-center gap-1">
                            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${getCategoryColor(category)}`}></div>
                            <div className="flex-1 min-w-0">
                              {showTime && (
                                <span className="text-xs opacity-75 mr-1">
                                  {format(event.startTime, 'h:mm a')}
                                </span>
                              )}
                              <span className="truncate font-medium">{event.title}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    
                    {/* More events indicator */}
                    {dayEvents.length > maxEventsToShow && (
                      <div className="text-xs text-muted-foreground pl-2 py-1">
                        {dayEvents.length - maxEventsToShow} more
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

  const renderYearView = () => {
    const months = [];
    for (let i = 0; i < 12; i++) {
      const monthDate = new Date(currentDate.getFullYear(), i, 1);
      months.push(monthDate);
    }

    return (
      <Card>
        <CardHeader>
          <CardTitle>Year View - {format(currentDate, "yyyy")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-4">
            {months.map((month, index) => {
              const monthEvents = filteredEvents.filter(event => 
                event.date.getFullYear() === month.getFullYear() && 
                event.date.getMonth() === month.getMonth()
              );
              
              return (
                <div key={index} className="border rounded p-3">
                  <div className="text-center font-medium mb-2">
                    {format(month, "MMM")}
                  </div>
                  <div className="text-center text-sm text-muted-foreground">
                    {monthEvents.length} events
                  </div>
                  <div className="mt-2 space-y-1">
                    {monthEvents.slice(0, 3).map((event, eventIndex) => (
                      <div 
                        key={eventIndex}
                        className={`px-2 py-1 rounded text-xs truncate ${getEventColor(event.type)}`}
                        title={`${event.title} (${event.type})`}
                      >
                        {event.title}
                      </div>
                    ))}
                    {monthEvents.length > 3 && (
                      <div className="text-xs text-muted-foreground">
                        +{monthEvents.length - 3} more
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

  // Loading state
  if (teamsLoading || !user) {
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

  const navigateDate = (direction: "prev" | "next") => {
    setCurrentDate(prev => {
      switch (currentView) {
        case "day":
          return addDays(prev, direction === "prev" ? -1 : 1);
        case "week":
          return addDays(prev, direction === "prev" ? -7 : 7);
        case "month":
          const newMonth = new Date(prev);
          newMonth.setMonth(prev.getMonth() + (direction === "prev" ? -1 : 1));
          return newMonth;
        case "year":
          const newYear = new Date(prev);
          newYear.setFullYear(prev.getFullYear() + (direction === "prev" ? -1 : 1));
          return newYear;
        default:
          return prev;
      }
    });
  };

  const getViewTitle = () => {
    switch (currentView) {
      case "day":
        return format(currentDate, "EEEE, MMMM d, yyyy");
      case "week":
        const weekStart = startOfWeek(currentDate);
        const weekEnd = endOfWeek(currentDate);
        return `${format(weekStart, "MMM d")} - ${format(weekEnd, "MMM d, yyyy")}`;
      case "month":
        return format(currentDate, "MMMM yyyy");
      case "year":
        return format(currentDate, "yyyy");
    }
  };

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
          onNewItem={() => console.log("New item clicked")} 
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
          user={user}
        />
        
        <main className="flex-1 p-4 sm:p-6">
          <div className="flex flex-col space-y-6">
            {/* Calendar Header */}
            <div className="flex flex-col space-y-4">
              <div className="flex items-center gap-4">
                <Calendar className="h-6 w-6" />
                <h1 className="text-xl sm:text-2xl font-bold">Calendar - Updated</h1>
              </div>
              
              {/* Navigation */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigateDate("prev")}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigateDate("next")}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                  <h2 className="text-lg font-semibold">
                    {getViewTitle()}
                  </h2>
                </div>
                
                {/* View Switch */}
                <div className="flex items-center gap-2">
                  {["day", "week", "month", "year"].map((view) => (
                    <Button
                      key={view}
                      variant={currentView === view ? "default" : "outline"}
                      size="sm"
                      onClick={() => setCurrentView(view as CalendarView)}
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
                <span>{allEvents.length} events total</span>
              </div>
            </div>

            {/* Calendar Grid */}
            {renderCalendarView()}
          </div>
        </main>
      </div>
    </div>
  );
}
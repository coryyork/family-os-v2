import { useState, useMemo } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { ChevronLeft, ChevronRight, Calendar, Filter, ExternalLink } from "lucide-react";
import { format, startOfWeek, addDays, isSameDay, startOfMonth, endOfMonth, addMonths, subMonths, 
         startOfDay, endOfDay, isWithinInterval, addYears, subYears, startOfYear, endOfYear } from "date-fns";

type CalendarView = "day" | "week" | "month" | "year";

interface CalendarEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  type: 'todo' | 'goal' | 'milestone' | 'issue' | 'google';
  color: string;
  isAllDay?: boolean;
  googleEvent?: any;
}

export default function CalendarPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [currentView, setCurrentView] = useState<CalendarView>("month");
  
  // Filter states
  const [showTodos, setShowTodos] = useState(true);
  const [showGoals, setShowGoals] = useState(true);
  const [showMilestones, setShowMilestones] = useState(true);
  const [showIssues, setShowIssues] = useState(true);
  const [showGoogleCalendar, setShowGoogleCalendar] = useState(true);

  // Get team-based calendar data
  const { data: calendarData } = useQuery({
    queryKey: [`/api/teams/${selectedTeamId}/calendar-data`],
    enabled: !!user && !!selectedTeamId
  });

  // Get Google Calendar connection status
  const { data: googleConnection } = useQuery({
    queryKey: ['/api/google-calendar/connection'],
    enabled: !!user
  });

  // Get Google Calendar events for current view
  const getDateRange = () => {
    switch (currentView) {
      case 'day':
        return {
          start: startOfDay(currentDate),
          end: endOfDay(currentDate)
        };
      case 'week':
        const weekStart = startOfWeek(currentDate);
        return {
          start: startOfDay(weekStart),
          end: endOfDay(addDays(weekStart, 6))
        };
      case 'month':
        const monthStart = startOfMonth(currentDate);
        const monthEnd = endOfMonth(currentDate);
        const calendarStart = startOfWeek(monthStart);
        const calendarEnd = endOfDay(addDays(startOfWeek(monthEnd), 6));
        return {
          start: calendarStart,
          end: calendarEnd
        };
      case 'year':
        return {
          start: startOfYear(currentDate),
          end: endOfYear(currentDate)
        };
    }
  };

  const dateRange = getDateRange();
  
  const { data: googleEvents } = useQuery({
    queryKey: ['/api/google-calendar/events', dateRange.start.toISOString(), dateRange.end.toISOString()],
    enabled: !!user && showGoogleCalendar && googleConnection?.connected
  });

  // Process and combine all events
  const allEvents = useMemo(() => {
    const events: CalendarEvent[] = [];
    
    // Debug logging
    console.log('🔍 Calendar Data Debug:', {
      calendarData,
      googleEvents,
      showTodos,
      showGoals,
      showMilestones,
      showIssues,
      showGoogleCalendar
    });
    
    // Add todos
    if (showTodos && calendarData?.todos) {
      console.log('📝 Processing todos:', calendarData.todos.length);
      calendarData.todos.forEach((todo: any) => {
        if (todo.dueDate) {
          const dueDate = new Date(todo.dueDate);
          events.push({
            id: `todo-${todo.id}`,
            title: todo.title,
            start: dueDate,
            end: dueDate,
            type: 'todo',
            color: 'bg-blue-500'
          });
        }
      });
    }

    // Add goals
    if (showGoals && calendarData?.goals) {
      calendarData.goals.forEach((goal: any) => {
        if (goal.targetDate) {
          const targetDate = new Date(goal.targetDate);
          events.push({
            id: `goal-${goal.id}`,
            title: goal.title,
            start: targetDate,
            end: targetDate,
            type: 'goal',
            color: 'bg-green-500'
          });
        }
        
        // Add milestones
        if (showMilestones && goal.milestones) {
          goal.milestones.forEach((milestone: any) => {
            if (milestone.dueDate) {
              const dueDate = new Date(milestone.dueDate);
              events.push({
                id: `milestone-${milestone.id}`,
                title: `${goal.title}: ${milestone.title}`,
                start: dueDate,
                end: dueDate,
                type: 'milestone',
                color: 'bg-purple-500'
              });
            }
          });
        }
      });
    }

    // Add issues
    if (showIssues && calendarData?.issues) {
      calendarData.issues.forEach((issue: any) => {
        if (issue.dueDate) {
          const dueDate = new Date(issue.dueDate);
          events.push({
            id: `issue-${issue.id}`,
            title: issue.title,
            start: dueDate,
            end: dueDate,
            type: 'issue',
            color: 'bg-red-500'
          });
        }
      });
    }

    // Add Google Calendar events
    if (showGoogleCalendar && googleEvents) {
      console.log('📅 Processing Google Calendar events:', googleEvents.length);
      googleEvents.forEach((gEvent: any) => {
        let start: Date, end: Date, isAllDay = false;
        
        if (gEvent.start?.date) {
          // All-day event
          start = startOfDay(new Date(gEvent.start.date));
          end = endOfDay(new Date(gEvent.end.date));
          end.setDate(end.getDate() - 1); // Google's end.date is exclusive
          isAllDay = true;
        } else if (gEvent.start?.dateTime) {
          // Timed event
          start = new Date(gEvent.start.dateTime);
          end = new Date(gEvent.end.dateTime);
        } else {
          console.log('⚠️ Skipping event without proper dates:', gEvent);
          return; // Skip events without proper dates
        }

        events.push({
          id: `google-${gEvent.id}`,
          title: gEvent.title || gEvent.summary || 'Untitled Event',
          start,
          end,
          type: 'google',
          color: 'bg-blue-400',
          isAllDay,
          googleEvent: gEvent
        });
      });
    }

    // Add test events to debug
    events.push({
      id: 'test-1',
      title: 'Test Todo Event',
      start: new Date(),
      end: new Date(),
      type: 'todo',
      color: 'bg-blue-500'
    });
    
    events.push({
      id: 'test-2', 
      title: 'Test Meeting',
      start: new Date(new Date().setHours(14, 0, 0, 0)),
      end: new Date(new Date().setHours(15, 0, 0, 0)),
      type: 'google',
      color: 'bg-blue-400'
    });

    console.log('✅ Total events created:', events.length, events);
    return events;
  }, [calendarData, googleEvents, showTodos, showGoals, showMilestones, showIssues, showGoogleCalendar]);

  // Navigation functions
  const handlePrevious = () => {
    if (currentView === "year") {
      setCurrentDate(subYears(currentDate, 1));
    } else if (currentView === "month") {
      setCurrentDate(subMonths(currentDate, 1));
    } else if (currentView === "week") {
      setCurrentDate(addDays(currentDate, -7));
    } else {
      setCurrentDate(addDays(currentDate, -1));
    }
  };

  const handleNext = () => {
    if (currentView === "year") {
      setCurrentDate(addYears(currentDate, 1));
    } else if (currentView === "month") {
      setCurrentDate(addMonths(currentDate, 1));
    } else if (currentView === "week") {
      setCurrentDate(addDays(currentDate, 7));
    } else {
      setCurrentDate(addDays(currentDate, 1));
    }
  };

  // Filter events for a specific day
  const getEventsForDay = (day: Date) => {
    return allEvents.filter(event => {
      if (event.isAllDay) {
        return isWithinInterval(day, { start: event.start, end: event.end });
      } else {
        return isSameDay(event.start, day) || 
               (isWithinInterval(day, { start: startOfDay(event.start), end: startOfDay(event.end) }));
      }
    });
  };

  // Render different calendar views
  const renderDayView = () => {
    const dayEvents = getEventsForDay(currentDate);
    const hours = Array.from({ length: 24 }, (_, i) => i);

    return (
      <Card>
        <CardHeader>
          <CardTitle>{format(currentDate, "EEEE, MMMM d, yyyy")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {/* All-day events */}
            <div className="border-b pb-2">
              <h4 className="text-sm font-medium text-muted-foreground mb-2">All Day</h4>
              {dayEvents.filter(e => e.isAllDay).map(event => (
                <div key={event.id} className={`p-2 rounded text-white text-sm mb-1 ${event.color}`}>
                  {event.title}
                  {event.googleEvent && (
                    <a 
                      href={event.googleEvent.htmlLink} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="ml-2 inline-block"
                    >
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
            
            {/* Hourly timeline */}
            <div className="space-y-1">
              {hours.map(hour => {
                const hourEvents = dayEvents.filter(event => 
                  !event.isAllDay && event.start.getHours() === hour
                );
                
                return (
                  <div key={hour} className="flex items-start border-b border-border/50 py-2">
                    <div className="w-16 text-sm text-muted-foreground">
                      {format(new Date().setHours(hour, 0, 0, 0), 'h:mm a')}
                    </div>
                    <div className="flex-1 ml-4 space-y-1">
                      {hourEvents.map(event => (
                        <div key={event.id} className={`p-2 rounded text-white text-sm ${event.color}`}>
                          {event.title}
                          {event.googleEvent && (
                            <a 
                              href={event.googleEvent.htmlLink} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="ml-2 inline-block"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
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
    const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
    const hours = Array.from({ length: 24 }, (_, i) => i);

    return (
      <Card>
        <CardHeader>
          <CardTitle>Week of {format(weekStart, "MMMM d, yyyy")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-8 gap-1">
            {/* Time column header */}
            <div className="text-sm font-medium text-center py-2">Time</div>
            
            {/* Day headers */}
            {weekDays.map((day, index) => {
              const isToday = isSameDay(day, new Date());
              return (
                <div key={index} className={`text-sm font-medium text-center py-2 ${isToday ? 'bg-blue-50 text-blue-600' : ''}`}>
                  <div>{format(day, 'EEE')}</div>
                  <div className={`text-lg ${isToday ? 'font-bold' : ''}`}>
                    {format(day, 'd')}
                  </div>
                </div>
              );
            })}

            {/* Time slots */}
            {hours.map(hour => (
              <div key={hour} className="contents">
                <div className="text-xs text-muted-foreground text-right pr-2 py-1 border-r">
                  {format(new Date().setHours(hour, 0, 0, 0), 'h a')}
                </div>
                {weekDays.map((day, dayIndex) => {
                  const dayEvents = getEventsForDay(day).filter(event => 
                    !event.isAllDay && event.start.getHours() === hour
                  );
                  
                  return (
                    <div key={dayIndex} className="min-h-[40px] border border-border/50 p-1">
                      {dayEvents.map(event => (
                        <div key={event.id} className={`text-xs p-1 rounded text-white mb-1 ${event.color}`}>
                          {event.title}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  };

  const renderMonthView = () => {
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(currentDate);
    const startDate = startOfWeek(monthStart);
    const endDate = addDays(startOfWeek(monthEnd), 6);
    
    const days = [];
    let day = startDate;
    while (day <= endDate) {
      days.push(new Date(day));
      day = addDays(day, 1);
    }

    return (
      <Card>
        <CardHeader>
          <CardTitle>{format(currentDate, "MMMM yyyy")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-1">
            {/* Day headers */}
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((dayName) => (
              <div key={dayName} className="p-2 text-center font-medium text-sm border-b">
                {dayName}
              </div>
            ))}
            
            {/* Calendar days */}
            {days.map((day, index) => {
              const isToday = isSameDay(day, new Date());
              const isCurrentMonth = day.getMonth() === currentDate.getMonth();
              const dayEvents = getEventsForDay(day);
              const visibleEvents = dayEvents.slice(0, 3);
              const moreEvents = dayEvents.length - visibleEvents.length;
              
              return (
                <div 
                  key={index} 
                  className={`min-h-[100px] border rounded p-1 ${!isCurrentMonth ? 'opacity-50 bg-muted/50' : ''} ${isToday ? 'bg-blue-50 border-blue-200' : ''}`}
                >
                  <div className={`text-sm mb-1 ${isToday ? 'font-bold text-blue-600' : ''}`}>
                    {format(day, "d")}
                  </div>
                  <div className="space-y-1">
                    {visibleEvents.map(event => (
                      <div key={event.id} className={`text-xs p-1 rounded text-white truncate ${event.color}`}>
                        {event.title}
                      </div>
                    ))}
                    {moreEvents > 0 && (
                      <div className="text-xs text-muted-foreground px-1">
                        +{moreEvents} more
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
    const months = Array.from({ length: 12 }, (_, i) => {
      const monthDate = new Date(currentDate.getFullYear(), i, 1);
      return monthDate;
    });

    return (
      <Card>
        <CardHeader>
          <CardTitle>{format(currentDate, "yyyy")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-4">
            {months.map((month, index) => {
              const monthStart = startOfMonth(month);
              const monthEnd = endOfMonth(month);
              const monthEvents = allEvents.filter(event => 
                isWithinInterval(event.start, { start: monthStart, end: monthEnd })
              );
              
              return (
                <div key={index} className="border rounded p-2">
                  <h4 className="text-sm font-medium text-center mb-2">
                    {format(month, "MMM")}
                  </h4>
                  <div className="text-xs text-center text-muted-foreground">
                    {monthEvents.length} events
                  </div>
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
        return renderMonthView();
    }
  };

  if (teamsLoading) {
    return (
      <div className="flex">
        <Sidebar user={user} teams={teams || []} selectedTeamId={selectedTeamId || ""} onTeamChange={handleTeamChange} />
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
      <Sidebar user={user} teams={teams || []} selectedTeamId={selectedTeamId || ""} onTeamChange={handleTeamChange} />
      <div className="flex-1 flex flex-col">
        <Header />
        <main className="flex-1 p-6">
          <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <Calendar className="h-6 w-6" />
                <h1 className="text-2xl font-bold">Calendar</h1>
              </div>
              <div className="flex items-center gap-2">
                {(["day", "week", "month", "year"] as CalendarView[]).map((view) => (
                  <Button
                    key={view}
                    variant={currentView === view ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCurrentView(view)}
                    data-testid={`button-view-${view}`}
                  >
                    {view.charAt(0).toUpperCase() + view.slice(1)}
                  </Button>
                ))}
              </div>
            </div>

            {/* Navigation and Filters */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <Button variant="outline" size="sm" onClick={handlePrevious} data-testid="button-previous">
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="sm" onClick={() => setCurrentDate(new Date())} data-testid="button-today">
                  Today
                </Button>
                <Button variant="outline" size="sm" onClick={handleNext} data-testid="button-next">
                  <ChevronRight className="h-4 w-4" />
                </Button>
                <span className="text-muted-foreground">
                  {currentView === 'year' ? format(currentDate, "yyyy") : format(currentDate, "MMMM d, yyyy")}
                </span>
              </div>

              {/* Filters */}
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <Filter className="h-4 w-4" />
                  <span className="text-sm font-medium">Show:</span>
                </div>
                
                <div className="flex items-center space-x-2">
                  <Checkbox 
                    id="todos" 
                    checked={showTodos} 
                    onCheckedChange={setShowTodos}
                    data-testid="checkbox-todos"
                  />
                  <label htmlFor="todos" className="text-sm">
                    <Badge variant="secondary" className="bg-blue-500 text-white">Todos</Badge>
                  </label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox 
                    id="goals" 
                    checked={showGoals} 
                    onCheckedChange={setShowGoals}
                    data-testid="checkbox-goals"
                  />
                  <label htmlFor="goals" className="text-sm">
                    <Badge variant="secondary" className="bg-green-500 text-white">Goals</Badge>
                  </label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox 
                    id="milestones" 
                    checked={showMilestones} 
                    onCheckedChange={setShowMilestones}
                    data-testid="checkbox-milestones"
                  />
                  <label htmlFor="milestones" className="text-sm">
                    <Badge variant="secondary" className="bg-purple-500 text-white">Milestones</Badge>
                  </label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox 
                    id="issues" 
                    checked={showIssues} 
                    onCheckedChange={setShowIssues}
                    data-testid="checkbox-issues"
                  />
                  <label htmlFor="issues" className="text-sm">
                    <Badge variant="secondary" className="bg-red-500 text-white">Issues</Badge>
                  </label>
                </div>

                {googleConnection?.connected && (
                  <div className="flex items-center space-x-2">
                    <Checkbox 
                      id="google-calendar" 
                      checked={showGoogleCalendar} 
                      onCheckedChange={setShowGoogleCalendar}
                      data-testid="checkbox-google-calendar"
                    />
                    <label htmlFor="google-calendar" className="text-sm">
                      <Badge variant="secondary" className="bg-blue-400 text-white">Google Calendar</Badge>
                    </label>
                  </div>
                )}
              </div>
            </div>

            {/* Google Calendar Status */}
            {googleConnection && (
              <div className="flex items-center justify-between bg-muted p-3 rounded-lg">
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${googleConnection.connected ? 'bg-green-500' : 'bg-red-500'}`} />
                  <span className="text-sm">
                    Google Calendar: {googleConnection.connected ? 'Connected' : 'Not Connected'}
                  </span>
                  {googleConnection.connected && googleConnection.selectedCalendar && (
                    <Badge variant="outline" className="text-xs">
                      {googleConnection.selectedCalendar}
                    </Badge>
                  )}
                </div>
              </div>
            )}

            {/* Debug Info */}
            <div className="bg-yellow-50 border border-yellow-200 p-3 rounded-lg text-sm">
              <h4 className="font-medium mb-2">📊 Debug Info:</h4>
              <div className="space-y-1">
                <div>Total Events: <span className="font-mono">{allEvents.length}</span></div>
                <div>Calendar Data: <span className="font-mono">{calendarData ? 'Loaded' : 'None'}</span></div>
                <div>Google Events: <span className="font-mono">{googleEvents ? googleEvents.length : 'None'}</span></div>
                <div>Current Date: <span className="font-mono">{format(currentDate, "yyyy-MM-dd")}</span></div>
                <div>Current View: <span className="font-mono">{currentView}</span></div>
                <div>Date Range: <span className="font-mono">{format(dateRange.start, "MM/dd")} - {format(dateRange.end, "MM/dd")}</span></div>
                <div>Filters: 
                  <span className="font-mono ml-2">
                    T:{showTodos ? '✓' : '✗'} 
                    G:{showGoals ? '✓' : '✗'} 
                    M:{showMilestones ? '✓' : '✗'} 
                    I:{showIssues ? '✓' : '✗'} 
                    GC:{showGoogleCalendar ? '✓' : '✗'}
                  </span>
                </div>
                {calendarData && (
                  <div>Team Data: 
                    <span className="font-mono ml-2">
                      Todos: {calendarData.todos?.length || 0}, 
                      Goals: {calendarData.goals?.length || 0}, 
                      Issues: {calendarData.issues?.length || 0}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Calendar View */}
            {renderCalendarView()}
          </div>
        </main>
      </div>
    </div>
  );
}
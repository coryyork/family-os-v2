import React, { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { format, startOfWeek, endOfWeek, addDays, isSameDay } from "date-fns";
import { CheckSquare, Target, Bug, Clock } from "lucide-react";

export default function CalendarPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const [currentDate, setCurrentDate] = useState(new Date());

  // Google Calendar connection status
  const { data: googleCalendarConnection } = useQuery({
    queryKey: ["/api/google-calendar/connection"],
    enabled: !!user
  });

  // Get calendar data (todos, goals, issues)
  const { data: calendarData } = useQuery({
    queryKey: ["/api/users/calendar-data"],
    enabled: !!user
  });

  const { data: userGoals = [] } = useQuery({
    queryKey: [`/api/users/${user?.id}/goals`],
    enabled: !!user
  });

  const { data: assignedIssues = [] } = useQuery({
    queryKey: ["/api/users/assigned-issues"],
    enabled: !!user
  });

  // Get Google Calendar events
  const weekStart = startOfWeek(currentDate);
  const weekEnd = endOfWeek(currentDate);
  
  const { data: googleCalendarEventsData = { events: [] } } = useQuery<{events: any[]}>({
    queryKey: ["/api/google-calendar/events", weekStart.toISOString(), weekEnd.toISOString()],
    queryFn: async () => {
      const params = new URLSearchParams({
        startDate: weekStart.toISOString(),
        endDate: weekEnd.toISOString()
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
    ...(userGoals || []).flatMap(goal => {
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
    ...(assignedIssues || []).map(issue => ({
      id: issue.id,
      title: issue.title,
      type: "issue" as const,
      date: new Date(issue.createdAt),
      priority: issue.priority,
      assignee: issue.assignee
    }))
  ];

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

  const navigateWeek = (direction: "prev" | "next") => {
    setCurrentDate(prev => {
      const days = direction === "prev" ? -7 : 7;
      return addDays(prev, days);
    });
  };

  const weekDays = [];
  for (let i = 0; i < 7; i++) {
    weekDays.push(addDays(weekStart, i));
  }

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
                <h1 className="text-xl sm:text-2xl font-bold">Calendar</h1>
              </div>
              
              {/* Navigation */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigateWeek("prev")}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigateWeek("next")}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                  <h2 className="text-lg font-semibold">
                    {format(weekStart, "MMM d")} - {format(weekEnd, "MMM d, yyyy")}
                  </h2>
                </div>
                
                {/* Calendar Status */}
                <div className="flex items-center gap-4 text-sm text-muted-foreground">
                  {googleCalendarConnection?.connected && (
                    <span>Google Calendar: Connected</span>
                  )}
                  <span>{allEvents.length} events this week</span>
                </div>
              </div>
            </div>

            {/* Calendar Grid */}
            <Card>
              <CardHeader>
                <CardTitle>Week View</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-7 gap-2">
                  {weekDays.map((day, index) => {
                    const dayEvents = allEvents.filter(event => {
                      return isSameDay(event.date, day);
                    });
                    
                    const isToday = isSameDay(day, new Date());
                    
                    const getEventColor = (type: string) => {
                      switch (type) {
                        case "todo": return "bg-amber-100 dark:bg-amber-900 text-amber-800 dark:text-amber-200";
                        case "goal": return "bg-orange-100 dark:bg-orange-900 text-orange-800 dark:text-orange-200";
                        case "issue": return "bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200";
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
                        default: return null;
                      }
                    };
                    
                    return (
                      <div key={index} className="min-h-[200px] border rounded p-2">
                        <div className={`text-center font-medium mb-2 ${isToday ? 'text-blue-600 dark:text-blue-400' : ''}`}>
                          {format(day, "EEE")}
                          <br />
                          {format(day, "d")}
                        </div>
                        
                        <div className="space-y-1">
                          {dayEvents.map((event, eventIndex) => (
                            <div 
                              key={eventIndex}
                              className={`p-1 rounded text-xs flex items-center gap-1 ${getEventColor(event.type)}`}
                              title={`${event.title} (${event.type})`}
                              onClick={() => {
                                if (event.htmlLink) {
                                  window.open(event.htmlLink, '_blank');
                                }
                              }}
                              style={{ cursor: event.htmlLink ? 'pointer' : 'default' }}
                            >
                              {getEventIcon(event.type, event.subtype)}
                              <span className="truncate">{event.title}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    </div>
  );
}
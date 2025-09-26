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

export default function CalendarPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const [currentDate, setCurrentDate] = useState(new Date());

  // Google Calendar connection status
  const { data: googleCalendarConnection } = useQuery({
    queryKey: ["/api/google-calendar/connection"],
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
                
                {/* Google Calendar Status */}
                {googleCalendarConnection?.connected && (
                  <div className="text-sm text-muted-foreground">
                    Google Calendar: Connected ({googleCalendarEvents.length} events this week)
                  </div>
                )}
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
                    const dayEvents = googleCalendarEvents.filter(event => {
                      if (!event.start?.dateTime && !event.start?.date) return false;
                      const eventDate = new Date(event.start.dateTime || event.start.date);
                      return isSameDay(eventDate, day);
                    });
                    
                    const isToday = isSameDay(day, new Date());
                    
                    return (
                      <div key={index} className="min-h-[200px] border rounded p-2">
                        <div className={`text-center font-medium mb-2 ${isToday ? 'text-blue-600' : ''}`}>
                          {format(day, "EEE")}
                          <br />
                          {format(day, "d")}
                        </div>
                        
                        <div className="space-y-1">
                          {dayEvents.map((event, eventIndex) => (
                            <div 
                              key={eventIndex}
                              className="p-1 bg-blue-100 dark:bg-blue-900 rounded text-xs"
                              title={event.summary || event.title || "Google Calendar Event"}
                            >
                              {event.title || event.summary || "Untitled Event"}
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
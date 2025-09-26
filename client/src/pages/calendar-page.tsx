import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { ChevronLeft, ChevronRight, Calendar } from "lucide-react";
import { format, startOfWeek, addDays, isSameDay, startOfMonth, endOfMonth, addMonths, subMonths } from "date-fns";

type CalendarView = "day" | "week" | "month" | "year";

export default function CalendarPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [currentView, setCurrentView] = useState<CalendarView>("month");

  // Get team-based calendar data
  const { data: calendarData } = useQuery({
    queryKey: [`/api/teams/${selectedTeamId}/calendar-data`],
    enabled: !!user && !!selectedTeamId
  });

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

  const renderMonthView = () => {
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(currentDate);
    const startDate = startOfWeek(monthStart);
    const endDate = startOfWeek(monthEnd);
    endDate.setDate(endDate.getDate() + 6);
    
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
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((dayName) => (
              <div key={dayName} className="p-2 text-center font-medium text-sm">
                {dayName}
              </div>
            ))}
            {days.map((day, index) => {
              const isToday = isSameDay(day, new Date());
              const isCurrentMonth = day.getMonth() === currentDate.getMonth();
              
              return (
                <div 
                  key={index} 
                  className={`min-h-[60px] border rounded p-2 ${!isCurrentMonth ? 'opacity-50' : ''} ${isToday ? 'bg-blue-50' : ''}`}
                >
                  <div className={`text-sm ${isToday ? 'font-bold' : ''}`}>
                    {format(day, "d")}
                  </div>
                </div>
              );
            })}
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

    return (
      <Card>
        <CardHeader>
          <CardTitle>Week of {format(weekStart, "MMMM d, yyyy")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-2">
            {weekDays.map((day, index) => {
              const isToday = isSameDay(day, new Date());
              return (
                <div key={index} className={`min-h-[100px] border rounded p-2 ${isToday ? 'bg-blue-50' : ''}`}>
                  <div className={`text-sm font-medium mb-2 ${isToday ? 'text-blue-600' : ''}`}>
                    {format(day, 'EEE')}
                  </div>
                  <div className={`text-lg ${isToday ? 'font-bold' : ''}`}>
                    {format(day, 'd')}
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
    return (
      <Card>
        <CardHeader>
          <CardTitle>{format(currentDate, "EEEE, MMMM d, yyyy")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="min-h-[400px] border rounded p-4">
            <p className="text-center text-muted-foreground">
              Events for {format(currentDate, "MMMM d, yyyy")}
            </p>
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
                {(["day", "week", "month"] as CalendarView[]).map((view) => (
                  <Button
                    key={view}
                    variant={currentView === view ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCurrentView(view)}
                  >
                    {view.charAt(0).toUpperCase() + view.slice(1)}
                  </Button>
                ))}
              </div>
            </div>

            {/* Navigation */}
            <div className="flex items-center gap-4">
              <Button variant="outline" size="sm" onClick={handlePrevious}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" onClick={() => setCurrentDate(new Date())}>
                Today
              </Button>
              <Button variant="outline" size="sm" onClick={handleNext}>
                <ChevronRight className="h-4 w-4" />
              </Button>
              <span className="text-muted-foreground">
                {format(currentDate, "MMMM d, yyyy")}
              </span>
            </div>

            {/* Calendar View */}
            {renderCalendarView()}
          </div>
        </main>
      </div>
    </div>
  );
}
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { ChevronLeft, ChevronRight, CheckSquare, Target, Bug, Clock } from "lucide-react";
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

  const getEventIcon = (type: string) => {
    switch (type) {
      case "todo": return <CheckSquare className="h-3 w-3" />;
      case "goal": return <Target className="h-3 w-3" />;
      case "issue": return <Bug className="h-3 w-3" />;
      case "milestone": return <Clock className="h-3 w-3" />;
      default: return null;
    }
  };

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

  const renderSimpleView = () => {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Calendar - {format(currentDate, "MMMM yyyy")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center p-8">
            <p className="text-lg mb-4">Calendar view is loading...</p>
            <p className="text-sm text-muted-foreground">
              Team: {teams?.find(t => t.id === selectedTeamId)?.name || 'Loading...'}
            </p>
            <p className="text-sm text-muted-foreground">
              Google Calendar: {googleCalendarConnection?.connected ? 'Connected' : 'Not connected'}
            </p>
          </div>
        </CardContent>
      </Card>
    );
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
              <span>View: {currentView}</span>
            </div>

            {/* Calendar View */}
            {renderSimpleView()}
          </div>
        </main>
      </div>
    </div>
  );
}
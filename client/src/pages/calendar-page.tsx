import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { 
  Calendar, 
  CalendarDays, 
  Filter, 
  ChevronLeft, 
  ChevronRight, 
  Target,
  CheckSquare,
  Bug,
  Milestone,
  Clock,
  User as UserIcon
} from "lucide-react";
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, addDays, addWeeks, addMonths, addYears, subDays, subWeeks, subMonths, subYears, isSameDay, isSameMonth } from "date-fns";
import { cn } from "@/lib/utils";
import type { Todo, Goal, Issue, User } from "@shared/schema";

type CalendarView = "day" | "week" | "annual";

interface CalendarEvent {
  id: string;
  title: string;
  type: "todo" | "goal" | "issue" | "milestone";
  subtype?: "start" | "due"; // For todos and goals that have both start and due dates
  date: Date;
  priority?: string;
  status?: string;
  assignee?: User;
}

export default function CalendarPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  
  // Calendar state
  const [currentView, setCurrentView] = useState<CalendarView>("week");
  const [currentDate, setCurrentDate] = useState(new Date());
  
  // Filter state
  const [showTodos, setShowTodos] = useState(true);
  const [showGoals, setShowGoals] = useState(true);
  const [showIssues, setShowIssues] = useState(true);
  const [showMilestones, setShowMilestones] = useState(true);
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("all");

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

  // Calculate overall loading state
  const dataLoading = todosLoading || goalsLoading || issuesLoading || milestonesLoading || teamMembersLoading;

  // Navigation functions
  const navigateDate = (direction: "prev" | "next") => {
    switch (currentView) {
      case "day":
        setCurrentDate(direction === "next" ? addDays(currentDate, 1) : subDays(currentDate, 1));
        break;
      case "week":
        setCurrentDate(direction === "next" ? addWeeks(currentDate, 1) : subWeeks(currentDate, 1));
        break;
      case "annual":
        setCurrentDate(direction === "next" ? addYears(currentDate, 1) : subYears(currentDate, 1));
        break;
    }
  };

  // Get date range based on current view
  const getDateRange = () => {
    switch (currentView) {
      case "day":
        return {
          start: currentDate,
          end: currentDate,
          title: format(currentDate, "EEEE, MMMM d, yyyy")
        };
      case "week":
        const weekStart = startOfWeek(currentDate);
        const weekEnd = endOfWeek(currentDate);
        return {
          start: weekStart,
          end: weekEnd,
          title: `${format(weekStart, "MMM d")} - ${format(weekEnd, "MMM d, yyyy")}`
        };
      case "annual":
        return {
          start: new Date(currentDate.getFullYear(), 0, 1),
          end: new Date(currentDate.getFullYear(), 11, 31),
          title: format(currentDate, "yyyy")
        };
    }
  };

  // Convert data to calendar events
  const getCalendarEvents = (): CalendarEvent[] => {
    const events: CalendarEvent[] = [];

    // Add todos with start and due dates
    todos.forEach(todo => {
      const assignee = teamMembers?.find(m => m.id === todo.assigneeId);
      
      // Add start date event if it exists
      if (todo.startDate) {
        events.push({
          id: `${todo.id}-start`,
          title: todo.title,
          type: "todo",
          subtype: "start",
          date: new Date(todo.startDate),
          priority: todo.priority || undefined,
          status: todo.status || undefined,
          assignee
        });
      }
      
      // Add due date event if it exists
      if (todo.dueDate) {
        events.push({
          id: `${todo.id}-due`,
          title: todo.title,
          type: "todo",
          subtype: "due",
          date: new Date(todo.dueDate),
          priority: todo.priority || undefined,
          status: todo.status || undefined,
          assignee
        });
      }
    });

    // Add goals with start and due dates
    goals.forEach(goal => {
      const assignee = teamMembers?.find(m => m.id === goal.assigneeId);
      
      // Add start date event if it exists
      if (goal.startDate) {
        events.push({
          id: `${goal.id}-start`,
          title: goal.title,
          type: "goal",
          subtype: "start",
          date: new Date(goal.startDate),
          priority: goal.priority || undefined,
          status: goal.status || undefined,
          assignee
        });
      }
      
      // Add due date event if it exists
      if (goal.dueDate) {
        events.push({
          id: `${goal.id}-due`,
          title: goal.title,
          type: "goal",
          subtype: "due",
          date: new Date(goal.dueDate),
          priority: goal.priority || undefined,
          status: goal.status || undefined,
          assignee
        });
      }
    });

    // Add issues with due dates
    issues.forEach(issue => {
      if (issue.dueDate) {
        const assignee = teamMembers?.find(m => m.id === issue.assigneeId);
        events.push({
          id: issue.id,
          title: issue.title,
          type: "issue",
          date: new Date(issue.dueDate),
          priority: issue.priority || undefined,
          status: issue.status || undefined,
          assignee
        });
      }
    });

    // Add milestones with due dates
    milestones.forEach(milestone => {
      if (milestone.dueDate) {
        const assignee = teamMembers?.find(m => m.id === milestone.assigneeId);
        events.push({
          id: milestone.id,
          title: milestone.title,
          type: "milestone",
          date: new Date(milestone.dueDate),
          priority: undefined, // milestones don't have priority
          status: milestone.completed ? "completed" : "pending",
          assignee
        });
      }
    });

    // Apply filters
    return events.filter(event => {
      // Type filter
      if (event.type === "todo" && !showTodos) return false;
      if (event.type === "goal" && !showGoals) return false;
      if (event.type === "issue" && !showIssues) return false;
      if (event.type === "milestone" && !showMilestones) return false;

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

  // Render event icon
  const getEventIcon = (type: string, subtype?: string) => {
    if (subtype === "start") {
      return <Clock className="h-3 w-3" />; // Clock icon for start events
    }
    
    switch (type) {
      case "todo": return <CheckSquare className="h-3 w-3" />;
      case "goal": return <Target className="h-3 w-3" />;
      case "issue": return <Bug className="h-3 w-3" />;
      case "milestone": return <Milestone className="h-3 w-3" />;
      default: return <Clock className="h-3 w-3" />;
    }
  };

  // Get event color based on type, subtype and priority
  const getEventColor = (type: string, subtype?: string, priority?: string) => {
    // Use lighter colors for start events, darker for due events
    const baseColors = {
      todo: subtype === "start" ? "bg-blue-300" : "bg-blue-500",
      goal: subtype === "start" ? "bg-green-300" : "bg-green-500", 
      issue: "bg-red-500", // Issues only have due dates
      milestone: "bg-purple-500" // Milestones only have due dates
    };

    return baseColors[type as keyof typeof baseColors] || "bg-gray-500";
  };

  // Render day view
  const renderDayView = () => {
    const events = getEventsForRange();
    const { title } = getDateRange();

    return (
      <div className="space-y-4">
        <div className="text-center">
          <h3 className="text-lg font-semibold" data-testid="text-day-title">{title}</h3>
        </div>
        
        <div className="space-y-3">
          {events.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground" data-testid="text-no-events">
              No events scheduled for this day
            </div>
          ) : (
            events.map(event => (
              <Card key={event.id} className="p-3" data-testid={`card-event-${event.id}`}>
                <div className="flex items-center gap-3">
                  <div className={cn("p-2 rounded-md text-white", getEventColor(event.type, event.subtype))}>
                    {getEventIcon(event.type, event.subtype)}
                  </div>
                  <div className="flex-1">
                    <h4 className="font-medium" data-testid={`text-event-title-${event.id}`}>
                      {event.title}
                    </h4>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
                      <Badge variant="outline" className="text-xs" data-testid={`badge-event-type-${event.id}`}>
                        {event.subtype ? `${event.type} ${event.subtype}` : event.type}
                      </Badge>
                      {event.assignee && (
                        <div className="flex items-center gap-1">
                          <Avatar className="h-4 w-4">
                            <AvatarFallback className="text-xs">
                              {event.assignee.name?.charAt(0)}
                            </AvatarFallback>
                          </Avatar>
                          <span>{event.assignee.name}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    );
  };

  // Render week view
  const renderWeekView = () => {
    const { start, end, title } = getDateRange();
    const events = getEventsForRange();
    const weekDays = [];
    
    // Generate week days
    for (let i = 0; i < 7; i++) {
      weekDays.push(addDays(start, i));
    }

    return (
      <div className="space-y-4">
        <div className="text-center">
          <h3 className="text-lg font-semibold" data-testid="text-week-title">{title}</h3>
        </div>
        
        <div className="grid grid-cols-7 gap-2">
          {weekDays.map(day => {
            const dayEvents = events.filter(event => isSameDay(event.date, day));
            const isToday = isSameDay(day, new Date());
            
            return (
              <div key={day.toISOString()} className={cn("border rounded-lg p-2 min-h-[120px]", isToday && "ring-2 ring-primary")} data-testid={`day-cell-${format(day, "yyyy-MM-dd")}`}>
                <div className={cn("text-sm font-medium mb-2", isToday && "text-primary")}>
                  {format(day, "EEE d")}
                </div>
                <div className="space-y-1">
                  {dayEvents.slice(0, 3).map(event => (
                    <div key={event.id} className={cn("text-xs p-1 rounded text-white truncate", getEventColor(event.type, event.subtype))} data-testid={`event-${event.id}`}>
                      {event.subtype && (event.subtype === "start" ? "▶ " : "🏁 ")}{event.title}
                    </div>
                  ))}
                  {dayEvents.length > 3 && (
                    <div className="text-xs text-muted-foreground" data-testid={`text-more-events-${format(day, "yyyy-MM-dd")}`}>
                      +{dayEvents.length - 3} more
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

  // Render annual view
  const renderAnnualView = () => {
    const { title } = getDateRange();
    const events = getEventsForRange();
    const months = [];
    
    // Generate months for the year
    for (let i = 0; i < 12; i++) {
      months.push(new Date(currentDate.getFullYear(), i, 1));
    }

    return (
      <div className="space-y-4">
        <div className="text-center">
          <h3 className="text-lg font-semibold" data-testid="text-annual-title">{title}</h3>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {months.map(month => {
            const monthEvents = events.filter(event => isSameMonth(event.date, month));
            
            return (
              <Card key={month.toISOString()} className="p-3" data-testid={`month-card-${format(month, "yyyy-MM")}`}>
                <CardHeader className="p-0 pb-2">
                  <CardTitle className="text-sm font-medium">
                    {format(month, "MMMM")}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="text-sm text-muted-foreground mb-2" data-testid={`text-month-events-count-${format(month, "yyyy-MM")}`}>
                    {monthEvents.length} event{monthEvents.length !== 1 ? 's' : ''}
                  </div>
                  <div className="space-y-1">
                    {monthEvents.slice(0, 3).map(event => (
                      <div key={event.id} className="flex items-center gap-2 text-xs" data-testid={`month-event-${event.id}`}>
                        {getEventIcon(event.type, event.subtype)}
                        <span className="truncate">
                          {event.subtype && (event.subtype === "start" ? "▶ " : "🏁 ")}{event.title}
                        </span>
                      </div>
                    ))}
                    {monthEvents.length > 3 && (
                      <div className="text-xs text-muted-foreground" data-testid={`text-more-month-events-${format(month, "yyyy-MM")}`}>
                        +{monthEvents.length - 3} more
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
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

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar 
        user={user} 
        teams={teams} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={handleTeamChange}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          onNewItem={() => {
            console.log("New item clicked from calendar page");
          }} 
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
          user={user || undefined}
        />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="space-y-6">
            {/* Calendar Header */}
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
              <div className="flex items-center gap-4">
                <Calendar className="h-6 w-6" />
                <h1 className="text-2xl font-bold" data-testid="text-calendar-title">Calendar</h1>
              </div>
              
              {/* View Toggle Buttons */}
              <div className="flex items-center gap-2">
                <div className="flex rounded-lg border bg-muted p-1" data-testid="view-toggle">
                  <Button
                    variant={currentView === "day" ? "default" : "ghost"}
                    size="sm"
                    onClick={() => setCurrentView("day")}
                    data-testid="button-day-view"
                    className="h-8"
                  >
                    Day
                  </Button>
                  <Button
                    variant={currentView === "week" ? "default" : "ghost"}
                    size="sm"
                    onClick={() => setCurrentView("week")}
                    data-testid="button-week-view"
                    className="h-8"
                  >
                    Week
                  </Button>
                  <Button
                    variant={currentView === "annual" ? "default" : "ghost"}
                    size="sm"
                    onClick={() => setCurrentView("annual")}
                    data-testid="button-annual-view"
                    className="h-8"
                  >
                    Annual
                  </Button>
                </div>
              </div>
            </div>

            {/* Navigation and Filters */}
            <div className="flex flex-col lg:flex-row gap-6">
              {/* Calendar Navigation */}
              <div className="lg:flex-1">
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigateDate("prev")}
                        data-testid="button-prev-date"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentDate(new Date())}
                        data-testid="button-today"
                      >
                        Today
                      </Button>
                      
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigateDate("next")}
                        data-testid="button-next-date"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {dataLoading ? (
                      <div className="flex items-center justify-center py-8">
                        <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
                        <span className="ml-2 text-sm text-muted-foreground">Loading calendar events...</span>
                      </div>
                    ) : (
                      <>
                        {currentView === "day" && renderDayView()}
                        {currentView === "week" && renderWeekView()}
                        {currentView === "annual" && renderAnnualView()}
                      </>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Filter Panel */}
              <div className="lg:w-72">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-sm font-medium">
                      <Filter className="h-4 w-4" />
                      Filters
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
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
                            <CheckSquare className="h-3 w-3" />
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
                            <Target className="h-3 w-3" />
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
                            <Bug className="h-3 w-3" />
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
                            <Milestone className="h-3 w-3" />
                            Milestones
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
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
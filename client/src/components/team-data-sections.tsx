import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { 
  Target, 
  CheckCircle, 
  Clock, 
  User,
  BarChart3,
  TrendingUp,
  TrendingDown,
  Newspaper,
  CheckSquare,
  AlertCircle,
  Calendar
} from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";
import type { Goal, Todo, Scorecard, Headline, Meeting, Issue } from "@shared/schema";

interface TeamDataSectionsProps {
  meeting: Meeting;
  section: "goals" | "scorecard" | "headlines" | "todos" | "issues";
}

interface TeamMeetingData {
  goals: Goal[];
  todos: Todo[];
  scorecards: Scorecard[];
  headlines: Headline[];
  issues: Issue[];
  stats: {
    totalGoals: number;
    completedGoals: number;
    activeTodos: number;
    overdueTodos: number;
    openIssues: number;
    completedIssues: number;
  };
}

export function TeamDataSections({ meeting, section }: TeamDataSectionsProps) {
  // Fetch team data for meeting context
  const { data: teamData, isLoading: teamDataLoading, error } = useQuery<TeamMeetingData>({
    queryKey: [`/api/teams/${meeting.teamId}/meeting-data`],
    enabled: !!meeting.teamId
  });


  if (teamDataLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (error || !teamData) {
    return (
      <div className="text-center py-8">
        <AlertCircle className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
        <div className="text-muted-foreground">Unable to load team data</div>
      </div>
    );
  }

  // Render the appropriate section based on the section prop
  switch (section) {
    case "goals":
      return <GoalsSection goals={teamData.goals} stats={teamData.stats} />;
    case "scorecard":
      return <ScorecardSection scorecards={teamData.scorecards} teamId={meeting.teamId} />;
    case "headlines":
      return <HeadlinesSection headlines={teamData.headlines} />;
    case "todos":
      return <TodosSection todos={teamData.todos} stats={teamData.stats} />;
    case "issues":
      return <IssuesSection issues={teamData.issues} stats={teamData.stats} />;
    default:
      return <div>Section not found</div>;
  }
}

// Goals Review Section
function GoalsSection({ goals, stats }: { goals: Goal[]; stats: TeamMeetingData['stats'] }) {
  // DEFENSIVE: Ensure stats object has all required properties
  const safeStats = {
    totalGoals: stats?.totalGoals ?? 0,
    completedGoals: stats?.completedGoals ?? 0,
    activeTodos: stats?.activeTodos ?? 0,
    overdueTodos: stats?.overdueTodos ?? 0,
    openIssues: stats?.openIssues ?? 0,
    completedIssues: stats?.completedIssues ?? 0,
  };

  const getGoalStatusColor = (status: string) => {
    switch (status) {
      case "completed": return "text-green-600 dark:text-green-400";
      case "in_progress": return "text-blue-600 dark:text-blue-400";
      case "on_hold": return "text-yellow-600 dark:text-yellow-400";
      default: return "text-gray-600 dark:text-gray-400";
    }
  };

  const getGoalStatusBadge = (status: string) => {
    switch (status) {
      case "completed": return <Badge variant="default" className="bg-green-100 text-green-800">Completed</Badge>;
      case "in_progress": return <Badge variant="default" className="bg-blue-100 text-blue-800">In Progress</Badge>;
      case "on_hold": return <Badge variant="secondary">On Hold</Badge>;
      default: return <Badge variant="outline">Not Started</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Goals Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-100 dark:bg-blue-900 rounded-lg">
                <Target className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <div className="text-2xl font-bold">{safeStats.totalGoals}</div>
                <div className="text-sm text-muted-foreground">Total Goals</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-green-100 dark:bg-green-900 rounded-lg">
                <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400" />
              </div>
              <div>
                <div className="text-2xl font-bold">{safeStats.completedGoals}</div>
                <div className="text-sm text-muted-foreground">Completed</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-primary/10 rounded-lg">
                <BarChart3 className="h-5 w-5 text-primary" />
              </div>
              <div>
                <div className="text-2xl font-bold">
                  {safeStats.totalGoals > 0 ? Math.round((safeStats.completedGoals / safeStats.totalGoals) * 100) : 0}%
                </div>
                <div className="text-sm text-muted-foreground">Completion Rate</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Goals List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Target className="h-5 w-5" />
            Team Goals
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[400px]">
            <div className="space-y-4">
              {goals.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  No goals found for this team
                </div>
              ) : (
                goals.map((goal) => (
                  <div key={goal.id} className="border rounded-lg p-4" data-testid={`goal-${goal.id}`}>
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1">
                        <h4 className="font-medium text-foreground mb-1">{goal.title}</h4>
                        {goal.description && (
                          <p className="text-sm text-muted-foreground line-clamp-2">
                            {goal.description}
                          </p>
                        )}
                      </div>
                      {getGoalStatusBadge(goal.status || 'not_started')}
                    </div>
                    
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-4">
                        {goal.assigneeId && (
                          <div className="flex items-center gap-2">
                            <User className="h-4 w-4 text-muted-foreground" />
                            <span className="text-muted-foreground">Assigned</span>
                          </div>
                        )}
                        {goal.dueDate && (
                          <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-muted-foreground" />
                            <span className="text-muted-foreground">
                              Due {format(new Date(goal.dueDate), 'MMM d, yyyy')}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="text-muted-foreground">
                        {goal.priority && (
                          <Badge variant="outline" className="text-xs">
                            Priority {goal.priority}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );
}

// Scorecard Section
function ScorecardSection({ scorecards, teamId }: { scorecards: Scorecard[]; teamId: string }) {
  // Use the teamId passed directly from the meeting instead of relying on scorecard data
  const { data: lineItems = [], isLoading: lineItemsLoading } = useQuery<any[]>({
    queryKey: [`/api/scorecard-line-items/team/${teamId}`],
    enabled: !!teamId
  });

  const { data: entries = [] } = useQuery({
    queryKey: [`/api/scorecard-entries`, scorecards.map(s => s.id)],
    queryFn: async () => {
      if (!scorecards?.length) return [];
      
      const entryPromises = scorecards.map(async (scorecard) => {
        const response = await fetch(`/api/scorecards/${scorecard.id}/entries`);
        if (response.ok) {
          return await response.json();
        }
        return [];
      });
      
      const results = await Promise.all(entryPromises);
      return results.flat();
    },
    enabled: !!scorecards?.length,
  });

  // Helper to check if value meets goal
  const isOnGoal = (value: string, goalValue: string | null, orientationRule: string | null): boolean | null => {
    if (!value || !goalValue || !orientationRule) return null;
    
    const numValue = parseFloat(value);
    const numGoal = parseFloat(goalValue);
    
    if (isNaN(numValue) || isNaN(numGoal)) return null;
    
    switch (orientationRule) {
      case 'greater_than_or_equal':
        return numValue >= numGoal;
      case 'less_than_or_equal':
        return numValue <= numGoal;
      case 'equal_to':
        return Math.abs(numValue - numGoal) < 0.01;
      default:
        return null;
    }
  };

  // Get current value for a line item
  const getCurrentValue = (lineItemId: string): string => {
    const entry = entries.find((e: any) => e.lineItemId === lineItemId);
    return entry?.value || '';
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            Team Scorecard
          </CardTitle>
        </CardHeader>
        <CardContent>
          {scorecards.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No scorecards found for this team
            </div>
          ) : (
            <div className="space-y-6">
              {scorecards.map((scorecard) => (
                <div key={scorecard.id} className="space-y-4">
                  <div className="flex items-center justify-between pb-2">
                    <h4 className="font-medium text-foreground">{scorecard.name}</h4>
                    <Badge variant="outline" className="text-xs">
                      {scorecard.period}
                    </Badge>
                  </div>
                  
                  {lineItemsLoading ? (
                    <div className="text-center py-4">
                      <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary mx-auto"></div>
                      <div className="text-muted-foreground text-sm mt-2">Loading measurables...</div>
                    </div>
                  ) : lineItems.length === 0 ? (
                    <div className="text-center py-4 text-muted-foreground text-sm">
                      <div>No measurables configured for this scorecard</div>
                      {!teamId && <div className="text-xs mt-2">Team ID not found in scorecard data</div>}
                    </div>
                  ) : (
                    <ScrollArea className="h-[350px]">
                      <div className="space-y-3">
                        {lineItems.map((lineItem: any) => {
                          const currentValue = getCurrentValue(lineItem.id);
                          const onGoal = isOnGoal(currentValue, lineItem.goalValue, lineItem.orientationRule);
                          
                          return (
                            <div 
                              key={lineItem.id} 
                              className={`border rounded-lg p-4 transition-colors ${
                                onGoal === true 
                                  ? 'bg-green-50 dark:bg-green-900/20 border-green-300 dark:border-green-700'
                                  : onGoal === false
                                  ? 'bg-red-50 dark:bg-red-900/20 border-red-300 dark:border-red-700'
                                  : 'bg-background'
                              }`}
                              data-testid={`measurable-${lineItem.id}`}
                            >
                              <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-2">
                                  {lineItem.unitType === 'percentage' && <TrendingUp className="h-4 w-4 text-muted-foreground" />}
                                  {lineItem.unitType === 'currency' && <span className="text-muted-foreground">$</span>}
                                  {lineItem.unitType === 'number' && <BarChart3 className="h-4 w-4 text-muted-foreground" />}
                                  <span className="font-medium">{lineItem.title}</span>
                                </div>
                                <div className="flex items-center gap-3 text-sm">
                                  <div className="flex items-center gap-1">
                                    <span className="text-muted-foreground">Current:</span>
                                    <span className={`font-bold ${
                                      onGoal === true ? 'text-green-700 dark:text-green-400' 
                                      : onGoal === false ? 'text-red-700 dark:text-red-400'
                                      : 'text-foreground'
                                    }`}>
                                      {currentValue || '-'}
                                      {lineItem.unitType === 'percentage' && currentValue && '%'}
                                    </span>
                                  </div>
                                  <span className="text-muted-foreground">/</span>
                                  <div className="flex items-center gap-1">
                                    <span className="text-muted-foreground">Goal:</span>
                                    <span className="font-medium">
                                      {lineItem.goalValue || '-'}
                                      {lineItem.unitType === 'percentage' && lineItem.goalValue && '%'}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              
                              {lineItem.description && (
                                <p className="text-sm text-muted-foreground">
                                  {lineItem.description}
                                </p>
                              )}
                              
                              <div className="mt-3">
                                <Progress 
                                  value={
                                    lineItem.goalValue && currentValue
                                      ? Math.min((parseFloat(currentValue) / parseFloat(lineItem.goalValue)) * 100, 100)
                                      : 0
                                  }
                                  className={`h-2 ${
                                    onGoal === true ? 'bg-green-200 dark:bg-green-900' 
                                    : onGoal === false ? 'bg-red-200 dark:bg-red-900'
                                    : ''
                                  }`}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </ScrollArea>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// Headlines Section
function HeadlinesSection({ headlines }: { headlines: Headline[] }) {
  const getPriorityColor = (priority: number) => {
    switch (priority) {
      case 1: return "text-red-600 dark:text-red-400";
      case 2: return "text-orange-600 dark:text-orange-400";
      case 3: return "text-yellow-600 dark:text-yellow-400";
      case 4: return "text-blue-600 dark:text-blue-400";
      case 5: return "text-green-600 dark:text-green-400";
      default: return "text-muted-foreground";
    }
  };

  const getPriorityLabel = (priority: number) => {
    switch (priority) {
      case 1: return "Critical";
      case 2: return "High";
      case 3: return "Medium";
      case 4: return "Low";
      case 5: return "FYI";
      default: return "Normal";
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Newspaper className="h-5 w-5" />
            Team Headlines
          </CardTitle>
        </CardHeader>
        <CardContent>
          {headlines.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No headlines for this team
            </div>
          ) : (
            <ScrollArea className="h-[400px]">
              <div className="space-y-4">
                {headlines.map((headline) => (
                  <div key={headline.id} className="border rounded-lg p-4" data-testid={`headline-${headline.id}`}>
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1">
                        <h4 className="font-medium text-foreground mb-1">{headline.title}</h4>
                        {headline.description && (
                          <p className="text-sm text-muted-foreground">
                            {headline.description}
                          </p>
                        )}
                      </div>
                      <Badge variant="outline" className="text-xs">
                        News
                      </Badge>
                    </div>
                    
                    <div className="text-xs text-muted-foreground">
                      {headline.createdAt ? formatDistanceToNow(new Date(headline.createdAt)) : 'unknown'} ago
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// Todos Section
function TodosSection({ todos, stats }: { todos: Todo[]; stats: TeamMeetingData['stats'] }) {

  // DEFENSIVE: Add error boundaries and debugging
  console.log("TodosSection rendered with:", { todos: todos?.length, stats });
  
  if (!todos) {
    console.error("TodosSection: todos is undefined");
    return (
      <div className="text-center py-8 text-red-600">
        Error: Todos data is missing
      </div>
    );
  }

  if (!stats) {
    console.error("TodosSection: stats is undefined");
    return (
      <div className="text-center py-8 text-red-600">
        Error: Stats data is missing
      </div>
    );
  }

  const activeTodos = todos.filter(todo => todo.status === 'not_started' || todo.status === 'in_progress');
  const overdueTodos = todos.filter(todo => 
    (todo.status === 'not_started' || todo.status === 'in_progress') && todo.dueDate && new Date(todo.dueDate) < new Date()
  );

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "1": return "text-red-600 dark:text-red-400";
      case "2": return "text-orange-600 dark:text-orange-400";
      case "3": return "text-yellow-600 dark:text-yellow-400";
      case "4": return "text-blue-600 dark:text-blue-400";
      case "5": return "text-green-600 dark:text-green-400";
      default: return "text-muted-foreground";
    }
  };

  return (
    <div className="space-y-6">
      {/* Todos Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-100 dark:bg-blue-900 rounded-lg">
                <CheckSquare className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <div className="text-2xl font-bold">{stats.activeTodos}</div>
                <div className="text-sm text-muted-foreground">Active Todos</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-red-100 dark:bg-red-900 rounded-lg">
                <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400" />
              </div>
              <div>
                <div className="text-2xl font-bold">{stats.overdueTodos}</div>
                <div className="text-sm text-muted-foreground">Overdue</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-green-100 dark:bg-green-900 rounded-lg">
                <TrendingUp className="h-5 w-5 text-green-600 dark:text-green-400" />
              </div>
              <div>
                <div className="text-2xl font-bold">
                  {overdueTodos.length === 0 ? '✓' : overdueTodos.length}
                </div>
                <div className="text-sm text-muted-foreground">
                  {overdueTodos.length === 0 ? 'On Track' : 'Need Attention'}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Active Todos List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckSquare className="h-5 w-5" />
            Active Action Items
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[400px]">
            <div className="space-y-4">
              {activeTodos.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  No active todos for this team
                </div>
              ) : (
                activeTodos.map((todo) => (
                  <div key={todo.id} className="border rounded-lg p-4" data-testid={`todo-${todo.id}`}>
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1">
                        <h4 className="font-medium text-foreground mb-1">{todo.title}</h4>
                        {todo.description && (
                          <p className="text-sm text-muted-foreground line-clamp-2">
                            {todo.description}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {todo.priority && (
                          <Badge 
                            variant="outline" 
                            className={`text-xs ${getPriorityColor(todo.priority)}`}
                          >
                            P{todo.priority}
                          </Badge>
                        )}
                        {todo.dueDate && new Date(todo.dueDate) < new Date() && (
                          <Badge variant="destructive" className="text-xs">
                            Overdue
                          </Badge>
                        )}
                      </div>
                    </div>
                    
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-4">
                        {todo.assigneeId && (
                          <div className="flex items-center gap-2">
                            <User className="h-4 w-4 text-muted-foreground" />
                            <span className="text-muted-foreground">Assigned</span>
                          </div>
                        )}
                        {todo.dueDate && (
                          <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-muted-foreground" />
                            <span className="text-muted-foreground">
                              Due {format(new Date(todo.dueDate), 'MMM d')}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );
}

// Issues Section
function IssuesSection({ issues, stats }: { issues: Issue[]; stats: TeamMeetingData["stats"] }) {
  // DEFENSIVE: Add error boundaries and debugging
  console.log("IssuesSection rendered with:", { issues: issues?.length, stats });
  
  if (!issues) {
    console.error("IssuesSection: issues is undefined");
    return (
      <div className="text-center py-8 text-red-600">
        Error: Issues data is missing
      </div>
    );
  }

  if (!stats) {
    console.error("IssuesSection: stats is undefined");
    return (
      <div className="text-center py-8 text-red-600">
        Error: Stats data is missing
      </div>
    );
  }

  const openIssues = issues.filter(issue => issue.status === "open" || issue.status === "in_progress");
  const criticalIssues = issues.filter(issue => 
    (issue.status === "open" || issue.status === "in_progress") && issue.priority === "1"
  );

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "1": return "text-red-600 dark:text-red-400";
      case "2": return "text-orange-600 dark:text-orange-400";
      case "3": return "text-yellow-600 dark:text-yellow-400";
      case "4": return "text-blue-600 dark:text-blue-400";
      case "5": return "text-green-600 dark:text-green-400";
      default: return "text-muted-foreground";
    }
  };

  const getPriorityLabel = (priority: string) => {
    switch (priority) {
      case "1": return "Critical";
      case "2": return "High";
      case "3": return "Medium";
      case "4": return "Low";
      case "5": return "Info";
      default: return "Unknown";
    }
  };

  return (
    <div className="space-y-6">
      {/* Issues Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-red-100 dark:bg-red-900 rounded-lg">
                <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400" />
              </div>
              <div>
                <div className="text-2xl font-bold">{openIssues.length}</div>
                <div className="text-sm text-muted-foreground">Open Issues</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-orange-100 dark:bg-orange-900 rounded-lg">
                <AlertCircle className="h-5 w-5 text-orange-600 dark:text-orange-400" />
              </div>
              <div>
                <div className="text-2xl font-bold">{criticalIssues.length}</div>
                <div className="text-sm text-muted-foreground">Critical</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-green-100 dark:bg-green-900 rounded-lg">
                <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400" />
              </div>
              <div>
                <div className="text-2xl font-bold">{stats.completedIssues}</div>
                <div className="text-sm text-muted-foreground">Resolved</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Issues List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5" />
            Team Issues
          </CardTitle>
        </CardHeader>
        <CardContent>
          {openIssues.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No open issues for this team
            </div>
          ) : (
            <ScrollArea className="h-[400px]">
              <div className="space-y-4">
                {openIssues.map((issue) => (
                  <div key={issue.id} className="border rounded-lg p-4" data-testid={`issue-${issue.id}`}>
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1">
                        <h4 className="font-medium text-foreground mb-1">{issue.title}</h4>
                        {issue.description && (
                          <p className="text-sm text-muted-foreground line-clamp-2">
                            {issue.description}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge 
                          className={`text-xs ${getPriorityColor(issue.priority || "3")}`}
                          variant="outline"
                        >
                          {getPriorityLabel(issue.priority || "3")}
                        </Badge>
                        {issue.status === "in_progress" && (
                          <Badge variant="secondary" className="text-xs">
                            In Progress
                          </Badge>
                        )}
                      </div>
                    </div>
                    
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-4">
                        {issue.assigneeId && (
                          <div className="flex items-center gap-2">
                            <User className="h-4 w-4 text-muted-foreground" />
                            <span className="text-muted-foreground">Assigned</span>
                          </div>
                        )}
                        {issue.createdAt && (
                          <div className="flex items-center gap-2">
                            <Clock className="h-4 w-4 text-muted-foreground" />
                            <span className="text-muted-foreground">
                              {formatDistanceToNow(new Date(issue.createdAt))} ago
                            </span>
                          </div>
                        )}
                      </div>
                      {issue.issueType && (
                        <Badge variant="outline" className="text-xs">
                          {issue.issueType === "short_term" ? "Short Term" : "Long Term"}
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

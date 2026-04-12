import { useQuery, useQueries } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Target, CheckCircle2, Circle, Users, TrendingUp, AlertTriangle, Clock, ArrowUpDown, Building, UserCheck, User, ChevronDown, ChevronUp, BarChart2 } from "lucide-react";
import { Goal, GoalMilestone, Team } from "@shared/schema";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/use-auth";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { Link } from "wouter";

interface ScorecardSummary {
  totalMetrics: number;
  onTrack: number;
  offTrack: number;
  progressPercent: number;
}

interface GoalWithMilestones extends Goal {
  milestones?: GoalMilestone[];
  team?: Team;
  teams?: Team[]; // Support for multiple teams
}

interface RecentGoalsProps {
  teamId: string;
}

// Helper function to get status styling
function getStatusConfig(status: string) {
  switch (status) {
    case "on_track":
      return {
        label: "On Track",
        icon: TrendingUp,
        className: "bg-green-50 dark:bg-green-950/30 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-800"
      };
    case "off_track":
      return {
        label: "Off Track", 
        icon: AlertTriangle,
        className: "bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800"
      };
    case "completed":
      return {
        label: "Completed",
        icon: CheckCircle2,
        className: "bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
      };
    case "failed":
      return {
        label: "Failed",
        icon: AlertTriangle,
        className: "bg-gray-50 dark:bg-gray-950/30 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-800"
      };
    case "cancelled":
      return {
        label: "Cancelled",
        icon: Circle,
        className: "bg-yellow-50 dark:bg-yellow-950/30 text-yellow-700 dark:text-yellow-300 border border-yellow-200 dark:border-yellow-800"
      };
    default:
      return {
        label: "Unknown",
        icon: Clock,
        className: "bg-gray-50 dark:bg-gray-950/30 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-800"
      };
  }
}

// Helper function to get priority styling
function getPriorityConfig(priority: string) {
  switch (priority) {
    case "company":
      return {
        label: "Company",
        icon: Building,
        className: "bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
      };
    case "team":
      return {
        label: "Team",
        icon: UserCheck,
        className: "bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
      };
    case "personal":
      return {
        label: "Personal",
        icon: User,
        className: "bg-cyan-50 dark:bg-cyan-950/30 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800"
      };
    default:
      return {
        label: "Personal",
        icon: User,
        className: "bg-cyan-50 dark:bg-cyan-950/30 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800"
      };
  }
}

type SortOption = "priority" | "status" | "due_date" | "team";

export default function RecentGoals({ teamId }: RecentGoalsProps) {
  const { user } = useAuth();
  const [sortBy, setSortBy] = useState<SortOption>("priority");
  
  // Collapsible state with localStorage persistence
  const [isExpanded, setIsExpanded] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('recentGoals_expanded');
      return saved !== null ? saved === 'true' : true;
    }
    return true;
  });
  
  // Persist expanded state to localStorage
  useEffect(() => {
    localStorage.setItem('recentGoals_expanded', String(isExpanded));
  }, [isExpanded]);
  
  const { data: goals, isLoading } = useQuery<GoalWithMilestones[]>({
    queryKey: ["/api/users", user?.id, "goals"],
    enabled: !!user?.id,
  });

  // Filter active goals before fetching summaries
  const activeGoalIds = (goals?.filter(goal =>
    (goal.status === "on_track" || goal.status === "off_track") && !goal.archived
  ) || []).map(g => g.id);

  const scorecardSummaryQueries = useQueries({
    queries: activeGoalIds.map(goalId => ({
      queryKey: ["/api/goals", goalId, "scorecard-summary"],
      queryFn: async () => {
        const res = await fetch(`/api/goals/${goalId}/scorecard-summary`);
        if (!res.ok) return null;
        return res.json() as Promise<ScorecardSummary>;
      },
      enabled: activeGoalIds.length > 0,
    })),
  });

  const scorecardSummaryByGoalId: Record<string, ScorecardSummary | null> = {};
  activeGoalIds.forEach((id, i) => {
    scorecardSummaryByGoalId[id] = scorecardSummaryQueries[i]?.data ?? null;
  });

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Active Goals</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="p-4 bg-muted rounded-lg">
                <Skeleton className="h-5 w-3/4 mb-2" />
                <Skeleton className="h-4 w-1/2 mb-3" />
                <Skeleton className="h-2 w-full" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  // Filter to show only active goals (only on_track and off_track status)
  const activeGoals = goals?.filter(goal => 
    (goal.status === "on_track" || goal.status === "off_track") &&
    !goal.archived
  ) || [];

  // Sorting logic
  const sortGoals = (goals: GoalWithMilestones[], sortBy: SortOption): GoalWithMilestones[] => {
    return [...goals].sort((a, b) => {
      switch (sortBy) {
        case "priority":
          // Priority order: company > team > personal
          const priorityOrder = { company: 1, team: 2, personal: 3 };
          const aPriority = priorityOrder[a.priority as keyof typeof priorityOrder] || 4;
          const bPriority = priorityOrder[b.priority as keyof typeof priorityOrder] || 4;
          return aPriority - bPriority;

        case "status":
          // Status order: off_track > on_track (show urgent ones first)
          const statusOrder = { off_track: 1, on_track: 2 };
          const aStatus = statusOrder[a.status as keyof typeof statusOrder] || 3;
          const bStatus = statusOrder[b.status as keyof typeof statusOrder] || 3;
          return aStatus - bStatus;

        case "due_date":
          // Sort by due date: overdue first, then upcoming dates, no due date last
          if (!a.dueDate && !b.dueDate) return 0;
          if (!a.dueDate) return 1;
          if (!b.dueDate) return -1;
          return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();

        case "team":
          // Sort by team name alphabetically with deterministic multi-team handling
          const getTeamSortKey = (goal: GoalWithMilestones) => {
            if (goal.teams && goal.teams.length > 0) {
              // For multi-team goals, create a sorted, pipe-separated key
              return goal.teams.map(t => t.name.toLowerCase()).sort().join("|");
            }
            if (goal.team) {
              return goal.team.name.toLowerCase();
            }
            // Place no-team goals last with "~zzz" key
            return "~zzz";
          };
          const aTeamKey = getTeamSortKey(a);
          const bTeamKey = getTeamSortKey(b);
          return aTeamKey.localeCompare(bTeamKey);

        default:
          return 0;
      }
    });
  };

  const sortedGoals = sortGoals(activeGoals, sortBy);

  // Compute header metrics from all non-archived goals
  const nonArchivedGoals = goals?.filter(g => !g.archived) || [];
  const totalGoals = nonArchivedGoals.length;
  const offTrackCount = nonArchivedGoals.filter(g => g.status === "off_track").length;
  const completedCount = nonArchivedGoals.filter(g => g.status === "completed").length;
  // Progress denominator: active (on_track + off_track) + completed goals
  const progressDenominator = nonArchivedGoals.filter(
    g => g.status === "on_track" || g.status === "off_track" || g.status === "completed"
  ).length;
  const completionPercentage = progressDenominator > 0 ? Math.round((completedCount / progressDenominator) * 100) : 0;

  return (
    <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
      <Card className={isExpanded ? "" : "h-fit"}>
        <CardHeader className="border-b border-border py-3 sm:py-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <CollapsibleTrigger asChild>
              <button className="flex items-center justify-between gap-2 hover:bg-accent/50 active:bg-accent/70 transition-colors cursor-pointer min-h-[44px] -mx-2 px-2 rounded-md flex-1" data-testid="toggle-recent-goals">
                <CardTitle className="text-base sm:text-lg font-semibold text-card-foreground flex items-center gap-2">
                  Active Goals
                </CardTitle>
                <div className="flex items-center justify-center h-8 w-8 rounded-full bg-muted/50 sm:hidden">
                  {isExpanded ? (
                    <ChevronUp className="h-5 w-5 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-muted-foreground" />
                  )}
                </div>
              </button>
            </CollapsibleTrigger>
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="flex items-center gap-2 flex-1 sm:flex-none">
                <ArrowUpDown className="h-4 w-4 text-muted-foreground hidden sm:block" />
                <Select value={sortBy} onValueChange={(value: SortOption) => setSortBy(value)}>
                  <SelectTrigger className="w-full sm:w-32 h-10 sm:h-8" data-testid="select-goals-sort">
                    <SelectValue placeholder="Sort by..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="priority" data-testid="select-goals-sort-priority">Priority</SelectItem>
                    <SelectItem value="status" data-testid="select-goals-sort-status">Status</SelectItem>
                    <SelectItem value="due_date" data-testid="select-goals-sort-due-date">Due Date</SelectItem>
                    <SelectItem value="team" data-testid="select-goals-sort-team">Team</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Link href="/goals" className="text-primary hover:underline text-sm whitespace-nowrap" data-testid="link-view-all-goals">
                View all
              </Link>
              <div className="hidden sm:flex items-center justify-center h-8 w-8 rounded-full bg-muted/50">
                {isExpanded ? (
                  <ChevronUp className="h-5 w-5 text-muted-foreground" />
                ) : (
                  <ChevronDown className="h-5 w-5 text-muted-foreground" />
                )}
              </div>
            </div>
          </div>

          {/* Stat chips */}
          <div className="flex items-center gap-2 flex-wrap mt-1">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-muted text-muted-foreground text-xs font-medium" data-testid="chip-total-goals">
              <Target className="h-3 w-3" />
              <span>{totalGoals} Total</span>
            </div>
            <div
              className={cn(
                "flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium",
                offTrackCount > 0
                  ? "bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800"
                  : "bg-muted text-muted-foreground"
              )}
              data-testid="chip-off-track"
            >
              <AlertTriangle className="h-3 w-3" />
              <span>{offTrackCount} Off Track</span>
            </div>
            <div
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-green-50 dark:bg-green-950/30 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-800 text-xs font-medium"
              data-testid="chip-completed"
            >
              <CheckCircle2 className="h-3 w-3" />
              <span>{completedCount} Completed</span>
            </div>
          </div>

          {/* Progress bar */}
          {progressDenominator > 0 && (
            <div className="space-y-1 mt-2" data-testid="goals-progress-bar">
              <Progress value={completionPercentage} className="h-2" />
              <p className="text-xs text-muted-foreground">
                {completedCount} of {progressDenominator} goals complete
              </p>
            </div>
          )}
        </CardHeader>
        <CollapsibleContent>
          <CardContent className="p-6">
        {sortedGoals.length === 0 ? (
          <div className="text-center py-8">
            <Target className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">No active goals</p>
            <p className="text-xs text-muted-foreground mt-2">All your goals are completed or you haven't been assigned any goals yet</p>
          </div>
        ) : (
          <ScrollArea className="h-[600px] w-full">
            <div className="space-y-4 pr-4">
              {sortedGoals.map((goal, index) => (
              <div key={goal.id} className="p-4 bg-muted rounded-lg space-y-4" data-testid={`card-goal-${index}`}>
                {/* Goal Header */}
                <div className="flex items-center justify-between">
                  <Link href={`/goals/${goal.id}`} className="flex items-center space-x-4 hover:opacity-80 transition-opacity cursor-pointer flex-1" data-testid={`link-goal-${index}`}>
                    <div className="w-12 h-12 bg-blue-500 bg-opacity-10 rounded-lg flex items-center justify-center">
                      <Target className="text-blue-500" />
                    </div>
                    <div className="flex-1">
                      <h4 className="font-medium text-card-foreground hover:text-blue-600 transition-colors" data-testid={`text-goal-title-${index}`}>
                        {goal.title}
                      </h4>
                      <div className="space-y-2 mt-1">
                        {/* Due Date */}
                        <p className="text-muted-foreground text-sm">
                          {goal.dueDate ? `Due: ${new Date(goal.dueDate).toLocaleDateString()}` : "No due date"}
                        </p>
                        
                        {/* Badges Row */}
                        <div className="flex items-center gap-2 flex-wrap">
                          {/* Goal Status Badge */}
                          {(() => {
                            const statusConfig = getStatusConfig(goal.status || "on_track");
                            const StatusIcon = statusConfig.icon;
                            return (
                              <Badge 
                                className={cn("text-xs flex items-center gap-1", statusConfig.className)}
                                data-testid={`badge-goal-status-${index}`}
                              >
                                <StatusIcon className="h-3 w-3" />
                                {statusConfig.label}
                              </Badge>
                            );
                          })()}

                          {/* Goal Priority Badge */}
                          {(() => {
                            const priorityConfig = getPriorityConfig(goal.priority || "personal");
                            const PriorityIcon = priorityConfig.icon;
                            return (
                              <Badge 
                                className={cn("text-xs flex items-center gap-1", priorityConfig.className)}
                                data-testid={`badge-goal-priority-${index}`}
                              >
                                <PriorityIcon className="h-3 w-3" />
                                {priorityConfig.label}
                              </Badge>
                            );
                          })()}
                          
                          {/* Show all teams for this goal */}
                          {goal.teams && goal.teams.length > 0 && (
                            <>
                              {goal.teams.map((team: Team, teamIndex: number) => (
                                <Badge 
                                  key={team.id}
                                  variant="secondary" 
                                  className="bg-purple-50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-xs flex items-center gap-1"
                                  data-testid={`badge-goal-team-${index}-${teamIndex}`}
                                >
                                  <Users className="h-3 w-3" />
                                  {team.name}
                                </Badge>
                              ))}
                            </>
                          )}
                          {/* Fallback for legacy single team field */}
                          {(!goal.teams || goal.teams.length === 0) && goal.team && (
                            <Badge 
                              variant="secondary" 
                              className="bg-purple-50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-xs flex items-center gap-1"
                              data-testid={`badge-goal-team-${index}`}
                            >
                              <Users className="h-3 w-3" />
                              {goal.team.name}
                            </Badge>
                          )}

                          {/* Scorecard Metrics Summary */}
                          {(() => {
                            const summary = scorecardSummaryByGoalId[goal.id];
                            if (!summary || summary.totalMetrics === 0) return null;
                            return (
                              <div className="flex items-center gap-1.5" data-testid={`scorecard-summary-${index}`}>
                                <BarChart2 className="h-3 w-3 text-muted-foreground" />
                                <span className="text-xs text-muted-foreground">Metrics:</span>
                                {summary.onTrack > 0 && (
                                  <span className="text-xs font-medium text-green-600 dark:text-green-400" data-testid={`metrics-on-track-${index}`}>
                                    {summary.onTrack} on track
                                  </span>
                                )}
                                {summary.onTrack > 0 && summary.offTrack > 0 && (
                                  <span className="text-xs text-muted-foreground">·</span>
                                )}
                                {summary.offTrack > 0 && (
                                  <span className="text-xs font-medium text-red-600 dark:text-red-400" data-testid={`metrics-off-track-${index}`}>
                                    {summary.offTrack} off track
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </div>

                        {/* Scorecard Progress Bar */}
                        {(() => {
                          const summary = scorecardSummaryByGoalId[goal.id];
                          if (!summary || summary.totalMetrics === 0) return null;
                          return (
                            <div className="flex items-center gap-2" data-testid={`scorecard-progress-${index}`}>
                              <BarChart2 className="h-3 w-3 text-muted-foreground shrink-0" />
                              <Progress value={summary.progressPercent} className="h-1.5 flex-1" />
                              <span className="text-xs text-muted-foreground whitespace-nowrap">
                                {summary.progressPercent}% on target
                              </span>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  </Link>
                  <div className="flex items-center space-x-3">
                    <Progress value={goal.progress || 0} className="w-20" />
                    <span className="text-sm font-medium text-card-foreground" data-testid={`text-goal-progress-${index}`}>
                      {goal.progress || 0}%
                    </span>
                  </div>
                </div>

                {/* Milestones Timeline */}
                {goal.milestones && goal.milestones.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        {goal.milestones.filter(m => m.completed).length} of {goal.milestones.length} Complete
                      </span>
                      <span>
                        {goal.milestones.length - goal.milestones.filter(m => m.completed).length} remaining
                      </span>
                    </div>
                    
                    {/* Milestone Indicators */}
                    <div className="flex items-center gap-2 overflow-x-auto pb-2">
                      {goal.milestones
                        .slice()
                        .sort((a, b) => {
                          if (!a.dueDate && !b.dueDate) return 0;
                          if (!a.dueDate) return 1;
                          if (!b.dueDate) return -1;
                          return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
                        })
                        .map((milestone, mIndex) => (
                          <div key={milestone.id} className="flex flex-col items-center min-w-0 flex-shrink-0">
                            <div 
                              className={cn(
                                "w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all",
                                milestone.completed 
                                  ? "bg-green-500 border-green-500 text-white" 
                                  : "bg-background border-gray-300 text-gray-400"
                              )}
                              title={milestone.title}
                            >
                              {milestone.completed ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : (
                                <Circle className="h-2 w-2" />
                              )}
                            </div>
                            <div className="text-[10px] text-center mt-1 max-w-12">
                              <div className="truncate font-medium text-muted-foreground">
                                {milestone.title}
                              </div>
                              {milestone.dueDate && (
                                <div className="text-[9px] text-muted-foreground">
                                  {format(new Date(milestone.dueDate), 'MMM d')}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
                </div>
              ))}
            </div>
          </ScrollArea>
        )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { 
  Target, 
  CheckCircle, 
  CheckCircle2,
  Circle,
  Clock, 
  User,
  Users,
  BarChart3,
  TrendingUp,
  TrendingDown,
  Newspaper,
  CheckSquare,
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  RotateCcw,
  Merge
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { CombineIssuesDialog } from "@/components/combine-issues-dialog";
import { format, formatDistanceToNow, subDays, subWeeks, subMonths, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from "date-fns";
import { DollarSign, Hash, Percent } from "lucide-react";
import { apiRequest, queryClient as globalQueryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { Goal, Todo, Scorecard, Headline, Meeting, Issue, User as UserType, GoalMilestone } from "@shared/schema";

interface TeamDataSectionsProps {
  meeting: Meeting;
  section: "goals" | "scorecard" | "headlines" | "todos" | "issues";
}

interface GoalWithMilestones extends Goal {
  milestones?: GoalMilestone[];
}

interface TeamMeetingData {
  goals: GoalWithMilestones[];
  todos: Todo[];
  scorecards: Scorecard[];
  headlines: Headline[];
  issues: Issue[];
  teamMembers: UserType[];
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
      return <GoalsSection goals={teamData.goals} stats={teamData.stats} teamMembers={teamData.teamMembers || []} teamId={meeting.teamId} />;
    case "scorecard":
      return <ScorecardSection scorecards={teamData.scorecards} teamId={meeting.teamId} />;
    case "headlines":
      return <HeadlinesSection headlines={teamData.headlines} />;
    case "todos":
      return <TodosSection todos={teamData.todos} stats={teamData.stats} />;
    case "issues":
      return <IssuesSection issues={teamData.issues} stats={teamData.stats} teamId={meeting.teamId} />;
    default:
      return <div>Section not found</div>;
  }
}

// Goal Status Options
const GOAL_STATUS_OPTIONS = [
  { value: 'on_track', label: 'On Track', color: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300' },
  { value: 'off_track', label: 'Off Track', color: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300' },
  { value: 'completed', label: 'Completed', color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' },
  { value: 'failed', label: 'Failed', color: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300' },
  { value: 'cancelled', label: 'Cancelled', color: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300' },
];

// Compact Milestone Tracker Component with detailed info
function CompactMilestoneTracker({ milestones, teamMembers = [] }: { milestones: GoalMilestone[]; teamMembers?: UserType[] }) {
  if (!milestones || milestones.length === 0) {
    return null;
  }

  const completedCount = milestones.filter(m => m.completed).length;
  const sortedMilestones = [...milestones].sort((a, b) => {
    if (!a.dueDate && !b.dueDate) return 0;
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
  });

  const getUserInitials = (name: string | null | undefined) => {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const getOwner = (assigneeId: string | null | undefined) => {
    if (!assigneeId) return null;
    return teamMembers.find(m => m.id === assigneeId);
  };

  return (
    <div className="mt-3 p-3 bg-gradient-to-r from-purple-50/50 to-cyan-50/50 dark:from-purple-950/20 dark:to-cyan-950/20 rounded-lg border border-purple-100 dark:border-purple-900/30">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-purple-700 dark:text-purple-300">
          Milestones: {completedCount} of {milestones.length}
        </span>
        <span className="text-xs text-muted-foreground">
          {Math.round((completedCount / milestones.length) * 100)}% complete
        </span>
      </div>
      
      {/* Detailed milestone list */}
      <div className="space-y-2">
        {sortedMilestones.map((milestone) => {
          const owner = getOwner(milestone.assigneeId);
          const isOverdue = milestone.dueDate && !milestone.completed && new Date(milestone.dueDate) < new Date();
          
          return (
            <div 
              key={milestone.id} 
              className={`flex items-start gap-3 p-2 rounded-lg transition-all ${
                milestone.completed 
                  ? 'bg-green-50/50 dark:bg-green-950/20 border border-green-200/50 dark:border-green-800/30' 
                  : isOverdue
                  ? 'bg-red-50/50 dark:bg-red-950/20 border border-red-200/50 dark:border-red-800/30'
                  : 'bg-white/50 dark:bg-gray-800/30 border border-gray-200/50 dark:border-gray-700/30'
              }`}
            >
              {/* Status indicator */}
              <div 
                className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${
                  milestone.completed 
                    ? 'bg-green-500 text-white' 
                    : isOverdue
                    ? 'bg-red-500 text-white'
                    : 'bg-gray-200 dark:bg-gray-700 text-gray-400'
                }`}
              >
                {milestone.completed ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <Circle className="h-2.5 w-2.5" />
                )}
              </div>
              
              {/* Milestone details */}
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-medium leading-tight ${
                      milestone.completed ? 'text-muted-foreground line-through' : 'text-foreground'
                    }`}>
                      {milestone.title}
                    </p>
                    {milestone.description && (
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                        {milestone.description}
                      </p>
                    )}
                  </div>
                  
                  {/* Owner avatar */}
                  {owner && (
                    <Avatar className="h-6 w-6 flex-shrink-0">
                      <AvatarImage src={`/api/avatar/${owner.id}`} alt={owner.name || ''} />
                      <AvatarFallback className="text-[10px] bg-primary/10 text-primary">
                        {getUserInitials(owner.name)}
                      </AvatarFallback>
                    </Avatar>
                  )}
                </div>
                
                {/* Due date and owner name */}
                <div className="flex items-center gap-3 mt-1.5">
                  {milestone.dueDate && (
                    <div className={`flex items-center gap-1 text-xs ${
                      isOverdue && !milestone.completed
                        ? 'text-red-600 dark:text-red-400 font-medium' 
                        : 'text-muted-foreground'
                    }`}>
                      <Calendar className="h-3 w-3" />
                      <span>
                        {isOverdue && !milestone.completed ? 'Overdue: ' : 'Due '}
                        {format(new Date(milestone.dueDate), 'MMM d, yyyy')}
                      </span>
                    </div>
                  )}
                  {owner && (
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <User className="h-3 w-3" />
                      <span>{owner.name}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Goals Review Section
function GoalsSection({ goals, stats, teamMembers, teamId }: { 
  goals: GoalWithMilestones[]; 
  stats: TeamMeetingData['stats'];
  teamMembers: UserType[];
  teamId: string;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [expandedMilestones, setExpandedMilestones] = useState<Set<string>>(new Set());

  // DEFENSIVE: Ensure stats object has all required properties
  const safeStats = {
    totalGoals: stats?.totalGoals ?? 0,
    completedGoals: stats?.completedGoals ?? 0,
    activeTodos: stats?.activeTodos ?? 0,
    overdueTodos: stats?.overdueTodos ?? 0,
    openIssues: stats?.openIssues ?? 0,
    completedIssues: stats?.completedIssues ?? 0,
  };

  // Mutation for updating goal status
  const updateGoalStatusMutation = useMutation({
    mutationFn: async ({ goalId, status }: { goalId: string; status: string }) => {
      const res = await apiRequest('PATCH', `/api/goals/${goalId}`, { status });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/teams/${teamId}/meeting-data`] });
      toast({ title: "Goal status updated" });
    },
    onError: (error: any) => {
      toast({ 
        title: "Failed to update status", 
        description: error.message || "Please try again",
        variant: "destructive" 
      });
    },
  });

  const getStatusBadgeStyle = (status: string) => {
    const option = GOAL_STATUS_OPTIONS.find(o => o.value === status);
    return option?.color || 'bg-gray-100 text-gray-800';
  };

  const getStatusLabel = (status: string) => {
    const option = GOAL_STATUS_OPTIONS.find(o => o.value === status);
    return option?.label || 'Not Set';
  };

  const getUserInitials = (name: string | null | undefined) => {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const toggleMilestoneExpanded = (goalId: string) => {
    setExpandedMilestones(prev => {
      const newSet = new Set(prev);
      if (newSet.has(goalId)) {
        newSet.delete(goalId);
      } else {
        newSet.add(goalId);
      }
      return newSet;
    });
  };

  // Group goals by assignee
  const goalsByMember = goals.reduce((acc, goal) => {
    const memberId = goal.assigneeId || 'unassigned';
    if (!acc[memberId]) {
      acc[memberId] = [];
    }
    acc[memberId].push(goal);
    return acc;
  }, {} as Record<string, GoalWithMilestones[]>);

  // Build ordered list of members who have goals
  const membersWithGoals = teamMembers
    .filter(member => goalsByMember[member.id]?.length > 0)
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));

  const hasUnassignedGoals = goalsByMember['unassigned']?.length > 0;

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

      {/* Goals by Team Member */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Goals by Team Member
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[500px]">
            <div className="space-y-4">
              {goals.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  No goals found for this team
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Team members with goals */}
                  {membersWithGoals.map((member) => {
                    const memberGoals = goalsByMember[member.id] || [];
                    
                    return (
                      <div key={member.id} className="space-y-3">
                        {/* Owner Header */}
                        <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={`/api/avatar/${member.id}`} alt={member.name || ''} />
                            <AvatarFallback className="text-xs bg-primary/10 text-primary">
                              {getUserInitials(member.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="font-medium">{member.name || 'Unknown'}</div>
                            <div className="text-xs text-muted-foreground">
                              {memberGoals.length} goal{memberGoals.length !== 1 ? 's' : ''}
                            </div>
                          </div>
                        </div>
                        
                        {/* Goals directly displayed */}
                        <div className="pl-4 space-y-3">
                          {memberGoals.map((goal) => {
                            const hasMilestones = (goal.milestones || []).length > 0;
                            const isMilestoneExpanded = expandedMilestones.has(goal.id);
                            
                            return (
                              <div key={goal.id} className="border rounded-lg p-4" data-testid={`goal-${goal.id}`}>
                                <div className="flex items-start justify-between mb-2">
                                  <div className="flex-1 pr-4">
                                    <h4 className="font-medium text-foreground">{goal.title}</h4>
                                    {goal.description && (
                                      <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                                        {goal.description}
                                      </p>
                                    )}
                                  </div>
                                  <Select
                                    value={goal.status || 'on_track'}
                                    onValueChange={(value) => updateGoalStatusMutation.mutate({ goalId: goal.id, status: value })}
                                    disabled={updateGoalStatusMutation.isPending}
                                  >
                                    <SelectTrigger 
                                      className={`w-[130px] h-8 text-xs font-medium ${getStatusBadgeStyle(goal.status || 'on_track')}`}
                                      data-testid={`select-goal-status-${goal.id}`}
                                    >
                                      <SelectValue>{getStatusLabel(goal.status || 'on_track')}</SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                      {GOAL_STATUS_OPTIONS.map((option) => (
                                        <SelectItem key={option.value} value={option.value}>
                                          <div className="flex items-center gap-2">
                                            <div className={`w-2 h-2 rounded-full ${option.color.split(' ')[0]}`} />
                                            {option.label}
                                          </div>
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                
                                <div className="flex items-center gap-4 text-sm text-muted-foreground">
                                  {goal.dueDate && (
                                    <div className="flex items-center gap-1">
                                      <Calendar className="h-3.5 w-3.5" />
                                      <span className="text-xs">Due {format(new Date(goal.dueDate), 'MMM d')}</span>
                                    </div>
                                  )}
                                  {goal.priority && (
                                    <Badge variant="outline" className="text-xs h-5">
                                      {goal.priority}
                                    </Badge>
                                  )}
                                </div>

                                {/* Expandable Milestone Tracker */}
                                {hasMilestones && (
                                  <Collapsible 
                                    open={isMilestoneExpanded} 
                                    onOpenChange={() => toggleMilestoneExpanded(goal.id)}
                                  >
                                    <CollapsibleTrigger className="w-full mt-3">
                                      <div className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors">
                                        <ChevronDown className={`h-4 w-4 transition-transform ${isMilestoneExpanded ? 'rotate-180' : ''}`} />
                                        <span>{goal.milestones?.length} milestone{goal.milestones?.length !== 1 ? 's' : ''}</span>
                                        {!isMilestoneExpanded && (
                                          <div className="flex-1 flex items-center gap-1 ml-2">
                                            {(goal.milestones || []).map((m, idx) => (
                                              <div 
                                                key={m.id} 
                                                className={`h-1.5 flex-1 rounded-full max-w-[30px] ${m.status === 'completed' ? 'bg-green-500' : 'bg-gray-200 dark:bg-gray-700'}`}
                                              />
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    </CollapsibleTrigger>
                                    <CollapsibleContent>
                                      <CompactMilestoneTracker milestones={goal.milestones || []} teamMembers={teamMembers} />
                                    </CollapsibleContent>
                                  </Collapsible>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {/* Unassigned goals */}
                  {hasUnassignedGoals && (
                    <div className="space-y-3">
                      {/* Unassigned Header */}
                      <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
                        <Avatar className="h-8 w-8">
                          <AvatarFallback className="text-xs bg-gray-200 dark:bg-gray-700 text-gray-500">
                            ?
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="font-medium text-muted-foreground">Unassigned</div>
                          <div className="text-xs text-muted-foreground">
                            {goalsByMember['unassigned'].length} goal{goalsByMember['unassigned'].length !== 1 ? 's' : ''}
                          </div>
                        </div>
                      </div>
                      
                      {/* Goals directly displayed */}
                      <div className="pl-4 space-y-3">
                        {goalsByMember['unassigned'].map((goal) => {
                          const hasMilestones = (goal.milestones || []).length > 0;
                          const isMilestoneExpanded = expandedMilestones.has(goal.id);
                          
                          return (
                            <div key={goal.id} className="border rounded-lg p-4" data-testid={`goal-${goal.id}`}>
                              <div className="flex items-start justify-between mb-2">
                                <div className="flex-1 pr-4">
                                  <h4 className="font-medium text-foreground">{goal.title}</h4>
                                  {goal.description && (
                                    <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                                      {goal.description}
                                    </p>
                                  )}
                                </div>
                                <Select
                                  value={goal.status || 'on_track'}
                                  onValueChange={(value) => updateGoalStatusMutation.mutate({ goalId: goal.id, status: value })}
                                  disabled={updateGoalStatusMutation.isPending}
                                >
                                  <SelectTrigger 
                                    className={`w-[130px] h-8 text-xs font-medium ${getStatusBadgeStyle(goal.status || 'on_track')}`}
                                    data-testid={`select-goal-status-${goal.id}`}
                                  >
                                    <SelectValue>{getStatusLabel(goal.status || 'on_track')}</SelectValue>
                                  </SelectTrigger>
                                  <SelectContent>
                                    {GOAL_STATUS_OPTIONS.map((option) => (
                                      <SelectItem key={option.value} value={option.value}>
                                        <div className="flex items-center gap-2">
                                          <div className={`w-2 h-2 rounded-full ${option.color.split(' ')[0]}`} />
                                          {option.label}
                                        </div>
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              
                              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                                {goal.dueDate && (
                                  <div className="flex items-center gap-1">
                                    <Calendar className="h-3.5 w-3.5" />
                                    <span className="text-xs">Due {format(new Date(goal.dueDate), 'MMM d')}</span>
                                  </div>
                                )}
                                {goal.priority && (
                                  <Badge variant="outline" className="text-xs h-5">
                                    {goal.priority}
                                  </Badge>
                                )}
                              </div>

                              {/* Expandable Milestone Tracker */}
                              {hasMilestones && (
                                <Collapsible 
                                  open={isMilestoneExpanded} 
                                  onOpenChange={() => toggleMilestoneExpanded(goal.id)}
                                >
                                  <CollapsibleTrigger className="w-full mt-3">
                                    <div className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors">
                                      <ChevronDown className={`h-4 w-4 transition-transform ${isMilestoneExpanded ? 'rotate-180' : ''}`} />
                                      <span>{goal.milestones?.length} milestone{goal.milestones?.length !== 1 ? 's' : ''}</span>
                                      {!isMilestoneExpanded && (
                                        <div className="flex-1 flex items-center gap-1 ml-2">
                                          {(goal.milestones || []).map((m, idx) => (
                                            <div 
                                              key={m.id} 
                                              className={`h-1.5 flex-1 rounded-full max-w-[30px] ${m.status === 'completed' ? 'bg-green-500' : 'bg-gray-200 dark:bg-gray-700'}`}
                                            />
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  </CollapsibleTrigger>
                                  <CollapsibleContent>
                                    <CompactMilestoneTracker milestones={goal.milestones || []} teamMembers={teamMembers} />
                                  </CollapsibleContent>
                                </Collapsible>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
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
  // State for period filter (show all or specific period)
  const [periodFilter, setPeriodFilter] = useState<string>('all');
  
  // State for date navigation offset per period type
  const [dateOffsets, setDateOffsets] = useState<Record<string, number>>({
    daily: 0,
    weekly: 0,
    monthly: 0,
    quarterly: 0,
    annual: 0
  });

  // Fetch line items for the team
  const { data: lineItems = [], isLoading: lineItemsLoading } = useQuery<any[]>({
    queryKey: [`/api/scorecard-line-items/team/${teamId}`],
    enabled: !!teamId
  });

  // Fetch all entries for all line items
  const lineItemIds = lineItems.map(item => item.id);
  const { data: allEntries, isLoading: entriesLoading } = useQuery<Record<string, any[]>>({
    queryKey: ['/api/scorecard-entries', lineItemIds],
    queryFn: async () => {
      if (lineItemIds.length === 0) return {};
      
      const entriesByMetric: Record<string, any[]> = {};
      
      await Promise.all(
        lineItemIds.map(async (metricId) => {
          try {
            const response = await fetch(`/api/scorecard-line-items/${metricId}/entries`);
            if (response.ok) {
              const entries = await response.json();
              entriesByMetric[metricId] = entries;
            } else {
              entriesByMetric[metricId] = [];
            }
          } catch (error) {
            console.error(`Failed to load entries for metric ${metricId}:`, error);
            entriesByMetric[metricId] = [];
          }
        })
      );
      
      return entriesByMetric;
    },
    enabled: lineItemIds.length > 0,
  });

  // Helper functions
  const generateDatePeriods = (period: string, count: number = 6, offset: number = 0) => {
    switch (period) {
      case 'daily':
        return Array.from({ length: count }, (_, i) => {
          const date = subDays(new Date(), i + offset);
          return {
            date,
            dateKey: format(date, 'yyyy-MM-dd'),
            displayDate: format(date, 'MMM d')
          };
        });
      
      case 'weekly':
        return Array.from({ length: count }, (_, i) => {
          const weekStart = startOfWeek(subWeeks(new Date(), i + offset), { weekStartsOn: 1 });
          const weekEnd = endOfWeek(subWeeks(new Date(), i + offset), { weekStartsOn: 1 });
          return {
            date: weekStart,
            dateKey: format(weekStart, 'yyyy-MM-dd'),
            displayDate: format(weekStart, 'MMM d') + ' - ' + format(weekEnd, 'd')
          };
        });
      
      case 'monthly':
        return Array.from({ length: count }, (_, i) => {
          const monthStart = startOfMonth(subMonths(new Date(), i + offset));
          return {
            date: monthStart,
            dateKey: format(monthStart, 'yyyy-MM-dd'),
            displayDate: format(monthStart, 'MMM yyyy')
          };
        });
      
      default:
        return Array.from({ length: count }, (_, i) => {
          const date = subDays(new Date(), i + offset);
          return {
            date,
            dateKey: format(date, 'yyyy-MM-dd'),
            displayDate: format(date, 'MMM d')
          };
        });
    }
  };

  // Navigation handlers
  const goBack = (periodType: string, count: number = 6) => {
    setDateOffsets(prev => ({
      ...prev,
      [periodType]: prev[periodType] + count
    }));
  };

  const goForward = (periodType: string, count: number = 6) => {
    setDateOffsets(prev => ({
      ...prev,
      [periodType]: Math.max(0, prev[periodType] - count)
    }));
  };

  const goToToday = (periodType: string) => {
    setDateOffsets(prev => ({
      ...prev,
      [periodType]: 0
    }));
  };

  const getUnitIcon = (unit: string) => {
    switch (unit) {
      case 'percentage': return <Percent className="h-4 w-4" />;
      case 'currency': return <DollarSign className="h-4 w-4" />;
      case 'number': return <Hash className="h-4 w-4" />;
      default: return <BarChart3 className="h-4 w-4" />;
    }
  };

  const isOnGoal = (value: string | number, goalValue: string | null, orientationRule: string | null): boolean | null => {
    if (!goalValue || !orientationRule || value === '' || value === null || value === undefined) {
      return null;
    }
    
    const numValue = typeof value === 'string' ? parseFloat(value) : value;
    const numGoal = parseFloat(goalValue);
    
    if (isNaN(numValue) || isNaN(numGoal)) {
      return null;
    }
    
    switch (orientationRule) {
      case 'greater_than_or_equal':
        return numValue >= numGoal;
      case 'less_than_or_equal':
        return numValue <= numGoal;
      case 'equal_to':
        return numValue === numGoal;
      default:
        return null;
    }
  };

  const getEntryValue = (metricId: string, dateKey: string): string => {
    if (!allEntries || !allEntries[metricId]) return '';
    
    const entries = allEntries[metricId];
    const entry = entries.find(e => {
      const periodStart = new Date(e.periodStart);
      return format(periodStart, 'yyyy-MM-dd') === dateKey;
    });
    
    return entry?.value || '';
  };

  // Group metrics by period
  const metricsByPeriod = lineItems.reduce((acc, metric) => {
    const period = metric.periodInterval;
    if (!acc[period]) acc[period] = [];
    acc[period].push(metric);
    return acc;
  }, {} as Record<string, any[]>);

  const periodOrder = ['daily', 'weekly', 'monthly', 'quarterly', 'annual'];
  const allAvailablePeriods = periodOrder.filter(period => metricsByPeriod[period]?.length > 0);
  
  // Apply period filter - show all or only selected period
  const sortedPeriods = periodFilter === 'all' 
    ? allAvailablePeriods 
    : allAvailablePeriods.filter(period => period === periodFilter);

  const getPeriodDisplayName = (period: string) => {
    switch (period) {
      case 'daily': return 'Daily Metrics';
      case 'weekly': return 'Weekly Metrics';
      case 'monthly': return 'Monthly Metrics';
      case 'quarterly': return 'Quarterly Metrics';
      case 'annual': return 'Annual Metrics';
      default: return `${period.charAt(0).toUpperCase() + period.slice(1)} Metrics`;
    }
  };

  const isLoading = lineItemsLoading || entriesLoading;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-row items-center justify-between gap-4">
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Team Scorecard
            </CardTitle>
            <Select value={periodFilter} onValueChange={setPeriodFilter}>
              <SelectTrigger className="w-[140px] h-9" data-testid="select-period-filter">
                <SelectValue placeholder="All Periods" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Periods</SelectItem>
                <SelectItem value="daily">Daily</SelectItem>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
                <SelectItem value="quarterly">Quarterly</SelectItem>
                <SelectItem value="annual">Annually</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-8">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary mx-auto mb-2"></div>
              <div className="text-muted-foreground text-sm">Loading scorecard...</div>
            </div>
          ) : lineItems.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No scorecard metrics found for this team
            </div>
          ) : (
            <ScrollArea className="h-[calc(100vh-280px)]">
              <div className="space-y-8">
                {sortedPeriods.map(periodType => {
                  const periodMetrics = metricsByPeriod[periodType];
                  const currentOffset = dateOffsets[periodType] || 0;
                  const periods = generateDatePeriods(periodType, 6, currentOffset);
                  
                  return (
                    <div key={periodType}>
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="text-sm font-semibold text-foreground">
                          {getPeriodDisplayName(periodType)}
                        </h3>
                        
                        <div className="flex items-center gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => goBack(periodType, 6)}
                            className="h-8 px-2 touch-manipulation"
                            data-testid={`button-nav-back-${periodType}`}
                          >
                            <ChevronLeft className="h-4 w-4" />
                            <span className="sr-only">Previous</span>
                          </Button>
                          
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => goForward(periodType, 6)}
                            disabled={currentOffset === 0}
                            className="h-8 px-2 touch-manipulation"
                            data-testid={`button-nav-forward-${periodType}`}
                          >
                            <ChevronRight className="h-4 w-4" />
                            <span className="sr-only">Next</span>
                          </Button>
                          
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => goToToday(periodType)}
                            disabled={currentOffset === 0}
                            className="h-8 px-2 text-xs touch-manipulation"
                            data-testid={`button-nav-today-${periodType}`}
                          >
                            <RotateCcw className="h-4 w-4 mr-1" />
                            Today
                          </Button>
                        </div>
                      </div>
                      
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-sm">
                          <thead>
                            <tr>
                              <th className="text-left p-2 border-b font-semibold text-foreground sticky left-0 bg-background z-10 min-w-[200px]">Measurable</th>
                              <th className="text-center p-2 border-b font-semibold text-foreground bg-blue-50 dark:bg-blue-900/20 min-w-[70px]">
                                <div>Total</div>
                              </th>
                              <th className="text-center p-2 border-b font-semibold text-foreground bg-yellow-50 dark:bg-yellow-900/20 min-w-[70px]">Goal</th>
                              {periods.map((period) => (
                                <th key={period.dateKey} className="text-center p-2 border-b font-semibold text-foreground min-w-[80px] text-xs">
                                  {period.displayDate}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {periodMetrics.map((metric) => {
                              const periodValues = periods.map(period => {
                                const value = getEntryValue(metric.id, period.dateKey);
                                return parseFloat(value) || 0;
                              });
                              const total = periodValues.reduce((sum, val) => sum + val, 0);
                              
                              return (
                                <tr key={metric.id} className="group hover:bg-muted/50">
                                  <td className="p-2 border-b sticky left-0 bg-background z-10 min-w-[200px]">
                                    <div className="flex items-center gap-2">
                                      {getUnitIcon(metric.unitType || 'number')}
                                      <div className="flex-1">
                                        <div className="font-medium text-sm text-foreground leading-tight">
                                          {metric.title}
                                        </div>
                                        {metric.owner && (
                                          <div className="flex items-center gap-1.5 mt-1">
                                            <Avatar className="h-5 w-5">
                                              <AvatarImage src={`/api/avatar/${metric.owner.id}`} alt={metric.owner.name || ''} />
                                              <AvatarFallback className="text-[10px] bg-primary/10 text-primary">
                                                {metric.owner.name?.charAt(0).toUpperCase() || '?'}
                                              </AvatarFallback>
                                            </Avatar>
                                            <span className="text-xs text-muted-foreground">{metric.owner.name}</span>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </td>
                                  
                                  <td className="p-2 border-b bg-blue-50 dark:bg-blue-900/20 text-center">
                                    <div className="font-semibold text-blue-700 dark:text-blue-300">
                                      {total > 0 ? total.toFixed(1).replace(/\.0$/, '') : '—'}
                                    </div>
                                  </td>
                                  
                                  <td className="p-2 border-b bg-yellow-50 dark:bg-yellow-900/20 text-center">
                                    <div className="font-semibold text-yellow-700 dark:text-yellow-300">
                                      {metric.goalValue || '—'}
                                    </div>
                                  </td>
                                  
                                  {periods.map((period) => {
                                    const value = getEntryValue(metric.id, period.dateKey);
                                    const onGoal = isOnGoal(value, metric.goalValue, metric.orientationRule);
                                    
                                    return (
                                      <td 
                                        key={period.dateKey} 
                                        className={`p-2 border-b text-center ${
                                          onGoal === true 
                                            ? 'bg-green-100 dark:bg-green-900/30 text-green-900 dark:text-green-100 font-medium'
                                            : onGoal === false
                                            ? 'bg-red-100 dark:bg-red-900/30 text-red-900 dark:text-red-100 font-medium'
                                            : ''
                                        }`}
                                      >
                                        {value || '—'}
                                      </td>
                                    );
                                  })}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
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
  const queryClient = useQueryClient();
  const { toast } = useToast();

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

  // Get team members from the first todo's teamId
  const teamId = todos[0]?.teamId;
  const { data: teamMembers = [] } = useQuery<any[]>({
    queryKey: [`/api/teams/${teamId}/members`],
    enabled: !!teamId,
  });

  // Show all todos (active and recently completed) to allow strikethrough visibility
  const displayTodos = todos.filter(todo => todo.status !== 'archived');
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

  // Update todo mutation with optimistic updates
  const updateTodoMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: any }) => {
      return await apiRequest("PATCH", `/api/todos/${id}`, updates);
    },
    onMutate: async ({ id, updates }) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({ queryKey: [`/api/teams/${teamId}/meeting-data`] });
      
      // Snapshot previous value
      const previousData = queryClient.getQueryData([`/api/teams/${teamId}/meeting-data`]);
      
      // Optimistically update
      queryClient.setQueryData([`/api/teams/${teamId}/meeting-data`], (old: any) => {
        if (!old) return old;
        return {
          ...old,
          todos: old.todos.map((t: Todo) => 
            t.id === id ? { ...t, ...updates } : t
          )
        };
      });
      
      return { previousData };
    },
    onError: (error: any, variables, context) => {
      // Rollback on error
      if (context?.previousData) {
        queryClient.setQueryData([`/api/teams/${teamId}/meeting-data`], context.previousData);
      }
      toast({
        title: "Error",
        description: error.message || "Failed to update todo",
        variant: "destructive",
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/teams/${teamId}/meeting-data`] });
    },
  });

  const handleToggleComplete = (todo: Todo) => {
    // Preserve the original status when unchecking (toggle back to in_progress, not not_started)
    const newStatus = todo.status === 'completed' 
      ? (todo.status === 'completed' ? 'in_progress' : todo.status)
      : 'completed';
    updateTodoMutation.mutate({ id: todo.id, updates: { status: newStatus } });
  };

  const handleAssigneeChange = (todoId: string, assigneeId: string) => {
    updateTodoMutation.mutate({ id: todoId, updates: { assigneeId: assigneeId || null } });
  };

  const handleDueDateChange = (todoId: string, date: Date | undefined) => {
    updateTodoMutation.mutate({ id: todoId, updates: { dueDate: date || null } });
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
              {displayTodos.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  No todos for this team
                </div>
              ) : (
                displayTodos.map((todo) => {
                  const assignedMember = teamMembers.find(m => m.userId === todo.assigneeId);
                  const isCompleted = todo.status === 'completed';
                  
                  return (
                    <div key={todo.id} className="border rounded-lg p-4 hover:bg-muted/30 transition-colors" data-testid={`todo-${todo.id}`}>
                      <div className="flex items-start gap-3 mb-3">
                        {/* Checkbox */}
                        <Checkbox
                          checked={isCompleted}
                          onCheckedChange={() => handleToggleComplete(todo)}
                          className="mt-1"
                          data-testid={`checkbox-todo-${todo.id}`}
                        />
                        
                        <div className="flex-1 min-w-0">
                          <h4 className={`font-medium mb-1 ${isCompleted ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
                            {todo.title}
                          </h4>
                          {todo.description && (
                            <p className="text-sm text-muted-foreground line-clamp-2">
                              {todo.description}
                            </p>
                          )}
                        </div>
                        
                        <div className="flex items-center gap-2 shrink-0">
                          {todo.priority && (
                            <Badge 
                              variant="outline" 
                              className={`text-xs ${getPriorityColor(todo.priority)}`}
                            >
                              P{todo.priority}
                            </Badge>
                          )}
                          {todo.dueDate && new Date(todo.dueDate) < new Date() && !isCompleted && (
                            <Badge variant="destructive" className="text-xs">
                              Overdue
                            </Badge>
                          )}
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-4 ml-7">
                        {/* Assignee Select */}
                        <Select
                          value={todo.assigneeId || "unassigned"}
                          onValueChange={(value) => handleAssigneeChange(todo.id, value === "unassigned" ? "" : value)}
                        >
                          <SelectTrigger className="w-[180px] h-8 text-xs" data-testid={`select-assignee-${todo.id}`}>
                            <div className="flex items-center gap-2">
                              <User className="h-3 w-3" />
                              <SelectValue placeholder="Assign to..." />
                            </div>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="unassigned">Unassigned</SelectItem>
                            {teamMembers.map((member: any) => (
                              <SelectItem key={member.id} value={member.id}>
                                {member.firstName} {member.lastName}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        
                        {/* Due Date Picker */}
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              className="h-8 text-xs justify-start"
                              data-testid={`button-due-date-${todo.id}`}
                            >
                              <Calendar className="h-3 w-3 mr-2" />
                              {todo.dueDate ? format(new Date(todo.dueDate), 'MMM d, yyyy') : 'Set due date'}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <CalendarComponent
                              mode="single"
                              selected={todo.dueDate ? new Date(todo.dueDate) : undefined}
                              onSelect={(date) => {
                                handleDueDateChange(todo.id, date);
                              }}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );
}

// Issue Priority Options - Level 5 is highest (Critical), Level 1 is lowest (Info)
const ISSUE_PRIORITY_OPTIONS = [
  { value: '5', label: 'Critical', color: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300' },
  { value: '4', label: 'High', color: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300' },
  { value: '3', label: 'Medium', color: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300' },
  { value: '2', label: 'Low', color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' },
  { value: '1', label: 'Info', color: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300' },
];

// Issues Section
function IssuesSection({ issues, stats, teamId }: { issues: Issue[]; stats: TeamMeetingData["stats"]; teamId: string }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [combineDialogOpen, setCombineDialogOpen] = useState(false);
  const [selectedIssueForCombine, setSelectedIssueForCombine] = useState<Issue | null>(null);
  
  // Mutation for updating issue priority
  const updateIssuePriorityMutation = useMutation({
    mutationFn: async ({ issueId, priority }: { issueId: string; priority: string }) => {
      const res = await apiRequest('PATCH', `/api/issues/${issueId}`, { priority });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/teams/${teamId}/meeting-data`] });
      toast({ title: "Issue priority updated" });
    },
    onError: (error: any) => {
      toast({ 
        title: "Failed to update priority", 
        description: error.message || "Please try again",
        variant: "destructive" 
      });
    },
  });

  // Mutation for updating issue type (short term / long term)
  const updateIssueTypeMutation = useMutation({
    mutationFn: async ({ issueId, issueType }: { issueId: string; issueType: string }) => {
      const res = await apiRequest('PATCH', `/api/issues/${issueId}`, { issueType });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/teams/${teamId}/meeting-data`] });
      toast({ title: "Issue type updated" });
    },
    onError: (error: any) => {
      toast({ 
        title: "Failed to update issue type", 
        description: error.message || "Please try again",
        variant: "destructive" 
      });
    },
  });
  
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

  const getPriorityBadgeStyle = (priority: string) => {
    const option = ISSUE_PRIORITY_OPTIONS.find(o => o.value === priority);
    return option?.color || 'bg-gray-100 text-gray-800';
  };

  const handleCombineClick = (issue: Issue) => {
    setSelectedIssueForCombine(issue);
    setCombineDialogOpen(true);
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
                        <Select
                          value={issue.priority || '3'}
                          onValueChange={(value) => updateIssuePriorityMutation.mutate({ issueId: issue.id, priority: value })}
                          disabled={updateIssuePriorityMutation.isPending}
                        >
                          <SelectTrigger 
                            className={`w-[110px] h-8 text-xs font-medium ${getPriorityBadgeStyle(issue.priority || '3')}`}
                            data-testid={`select-issue-priority-${issue.id}`}
                          >
                            <SelectValue>{getPriorityLabel(issue.priority || '3')}</SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {ISSUE_PRIORITY_OPTIONS.map((option) => (
                              <SelectItem key={option.value} value={option.value}>
                                <div className="flex items-center gap-2">
                                  <div className={`w-2 h-2 rounded-full ${option.color.split(' ')[0]}`} />
                                  {option.label}
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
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
                      <div className="flex items-center gap-2">
                        <Select
                          value={issue.issueType || 'short_term'}
                          onValueChange={(value) => updateIssueTypeMutation.mutate({ issueId: issue.id, issueType: value })}
                          disabled={updateIssueTypeMutation.isPending}
                        >
                          <SelectTrigger 
                            className="w-[110px] h-7 text-xs"
                            data-testid={`select-issue-type-${issue.id}`}
                          >
                            <SelectValue>
                              {issue.issueType === "long_term" ? "Long Term" : "Short Term"}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="short_term">Short Term</SelectItem>
                            <SelectItem value="long_term">Long Term</SelectItem>
                          </SelectContent>
                        </Select>
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-xs h-7 px-2"
                          onClick={() => handleCombineClick(issue)}
                          data-testid={`button-combine-issue-meeting-${issue.id}`}
                        >
                          <Merge className="h-3 w-3 mr-1" />
                          Combine
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      {/* Combine Issues Dialog */}
      <CombineIssuesDialog
        open={combineDialogOpen}
        onOpenChange={(open) => {
          setCombineDialogOpen(open);
          if (!open) setSelectedIssueForCombine(null);
        }}
        sourceIssue={selectedIssueForCombine}
        issues={issues}
        teamId={teamId}
      />
    </div>
  );
}

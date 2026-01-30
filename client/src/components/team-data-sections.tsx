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
  Merge,
  MoreHorizontal,
  Eye,
  Trash2,
  Archive,
  Building2,
  Filter,
  X
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CombineIssuesDialog } from "@/components/combine-issues-dialog";
import { useLocation, Link } from "wouter";
import { cn } from "@/lib/utils";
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
  
  // Debug logging for issues section
  if (section === "issues") {
    console.log("🔍 IssuesSection Debug:", {
      teamDataLoading,
      hasTeamData: !!teamData,
      issuesCount: teamData?.issues?.length || 0,
      issues: teamData?.issues
    });
  }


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
      return <HeadlinesSection headlines={teamData.headlines} teamId={meeting.teamId} />;
    case "todos":
      return <TodosSection todos={teamData.todos} stats={teamData.stats} teamId={meeting.teamId} />;
    case "issues":
      return <IssuesSection issues={teamData.issues} goals={teamData.goals} stats={teamData.stats} teamId={meeting.teamId} />;
    default:
      return <div>Section not found</div>;
  }
}

// Goal Status Options - matching goals page design
const GOAL_STATUS_OPTIONS = [
  { value: 'on_track', label: 'On Track', color: 'bg-cyan-500', bgClass: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400' },
  { value: 'off_track', label: 'Off Track', color: 'bg-amber-500', bgClass: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' },
  { value: 'completed', label: 'Completed', color: 'bg-emerald-500', bgClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' },
  { value: 'failed', label: 'Failed', color: 'bg-rose-500', bgClass: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400' },
  { value: 'cancelled', label: 'Cancelled', color: 'bg-slate-500', bgClass: 'bg-slate-100 text-slate-700 dark:bg-slate-900/30 dark:text-slate-400' },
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

// Horizontal Milestone Timeline Component - matching goals page design with toggle functionality
function HorizontalMilestoneTimeline({ 
  milestones, 
  teamMembers = [],
  getUserInitials,
  onToggleMilestone,
  goalId
}: { 
  milestones: GoalMilestone[]; 
  teamMembers?: UserType[];
  getUserInitials: (name: string | null | undefined) => string;
  onToggleMilestone?: (milestoneId: string, completed: boolean) => void;
  goalId?: string;
}) {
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

  const getOwner = (assigneeId: string | null | undefined) => {
    if (!assigneeId) return null;
    return teamMembers.find(m => m.id === assigneeId);
  };

  return (
    <div className="mt-2 mb-4 mx-4 p-4 bg-muted/30 rounded-lg border">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-emerald-500" />
          <span className="text-sm font-semibold">Milestones Progress</span>
        </div>
      </div>
      
      {/* Progress Summary */}
      <div className="flex items-center justify-between mb-5 text-sm">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
            {completedCount} of {milestones.length} Complete
          </span>
          <span className="text-muted-foreground">
            ({Math.round((completedCount / milestones.length) * 100)}% progress)
          </span>
        </div>
        <span className="text-muted-foreground">
          {milestones.length - completedCount} remaining
        </span>
      </div>
      
      {/* Horizontal Timeline */}
      <div 
        className="overflow-x-auto pb-2"
        style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-x' }}
      >
        <div className="flex items-start gap-1 min-w-max">
          {sortedMilestones.map((milestone, index, arr) => {
            const owner = getOwner(milestone.assigneeId);
            
            return (
              <div key={milestone.id} className="flex items-start" data-testid={`milestone-row-${milestone.id}`}>
                {/* Milestone Column */}
                <div className="flex flex-col items-center w-28">
                  {/* Circle Button - Clickable to toggle completion */}
                  <button
                    onClick={() => onToggleMilestone?.(milestone.id, !milestone.completed)}
                    className="group relative z-10 transition-transform hover:scale-110"
                    data-testid={`milestone-toggle-${milestone.id}`}
                  >
                    <div className={`
                      w-12 h-12 rounded-full border-3 flex items-center justify-center transition-all duration-300
                      ${milestone.completed 
                        ? 'bg-emerald-500 border-emerald-500 text-white shadow-lg' 
                        : 'bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-500 text-gray-400 group-hover:border-emerald-400 group-hover:text-emerald-400'
                      }
                    `}>
                      {milestone.completed ? (
                        <CheckCircle2 className="h-6 w-6" />
                      ) : (
                        <Circle className="h-5 w-5" />
                      )}
                    </div>
                  </button>
                  
                  {/* Milestone Title */}
                  <div className="mt-3 text-center w-full px-1">
                    <div className={`text-xs font-medium leading-tight line-clamp-2 ${
                      milestone.completed 
                        ? 'text-emerald-700 dark:text-emerald-300' 
                        : 'text-foreground'
                    }`} title={milestone.title}>
                      {milestone.title}
                    </div>
                  </div>
                  
                  {/* Due Date */}
                  <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                    <Calendar className="h-3 w-3" />
                    <span className={milestone.dueDate && new Date(milestone.dueDate) < new Date() && !milestone.completed ? 'text-orange-500 font-medium' : ''}>
                      {milestone.dueDate ? format(new Date(milestone.dueDate), 'MMM d') : 'Add due date'}
                    </span>
                  </div>
                  
                  {/* Assignee */}
                  <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                    {owner ? (
                      <>
                        <Avatar className="h-4 w-4">
                          <AvatarImage src={`/api/avatar/${milestone.assigneeId}`} alt="" />
                          <AvatarFallback className="text-[8px]">
                            {getUserInitials(owner.name)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="truncate max-w-16">{owner.name?.split(' ')[0]}</span>
                      </>
                    ) : (
                      <>
                        <div className="h-4 w-4 rounded-full bg-muted flex items-center justify-center">
                          <span className="text-[8px]">?</span>
                        </div>
                        <span>Unassigned</span>
                      </>
                    )}
                  </div>
                </div>
                
                {/* Connector Line */}
                {index < arr.length - 1 && (
                  <div className="flex items-center h-12 -mx-1">
                    <div className="w-6 h-1 relative">
                      <div className="absolute inset-0 bg-gray-200 dark:bg-gray-600 rounded-full"></div>
                      <div 
                        className={`absolute inset-0 rounded-full transition-all duration-500 ${
                          milestone.completed 
                            ? 'bg-gradient-to-r from-emerald-400 to-teal-400' 
                            : ''
                        }`}
                        style={{ width: milestone.completed ? '100%' : '0%' }}
                      ></div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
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
  const [selectedGoal, setSelectedGoal] = useState<GoalWithMilestones | null>(null);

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

  // Mutation for toggling milestone completion
  const toggleMilestoneMutation = useMutation({
    mutationFn: async ({ milestoneId, completed }: { milestoneId: string; completed: boolean }) => {
      const res = await apiRequest('PATCH', `/api/milestones/${milestoneId}`, { 
        completed,
        status: completed ? 'completed' : 'not_started'
      });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/teams/${teamId}/meeting-data`] });
      toast({ title: "Milestone updated" });
    },
    onError: (error: any) => {
      toast({ 
        title: "Failed to update milestone", 
        description: error.message || "Please try again",
        variant: "destructive" 
      });
    },
  });

  // Handler for milestone toggle
  const handleToggleMilestone = (milestoneId: string, completed: boolean) => {
    toggleMilestoneMutation.mutate({ milestoneId, completed });
  };

  const getStatusBadgeStyle = (status: string) => {
    const option = GOAL_STATUS_OPTIONS.find(o => o.value === status);
    return option?.bgClass || 'bg-gray-100 text-gray-800';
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
    <div className="flex gap-4">
      {/* Main Content Area */}
      <div className={`space-y-6 transition-all duration-300 ${selectedGoal ? 'flex-1' : 'w-full'}`}>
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

      {/* Goals by Team Member - Matching goals page design */}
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
                      <div key={member.id} className="border rounded-lg overflow-hidden" data-testid={`owner-section-${member.id}`}>
                        {/* Owner Header */}
                        <div className="flex items-center gap-3 py-3 px-4 bg-muted/30 border-b">
                          <Avatar className="h-8 w-8 border-2 border-muted">
                            <AvatarImage src={`/api/avatar/${member.id}`} alt={member.name || ''} />
                            <AvatarFallback className="text-xs bg-primary/10 text-primary font-semibold">
                              {getUserInitials(member.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold">{member.name || 'Unknown'}</span>
                            <span className="text-muted-foreground font-medium">{memberGoals.length}</span>
                          </div>
                        </div>
                        
                        {/* Table Header - Hidden on mobile */}
                        <div className="hidden md:grid grid-cols-12 gap-2 py-2 px-4 text-xs font-medium text-muted-foreground border-b bg-muted/10">
                          <div className="col-span-1"></div>
                          <div className="col-span-4">Title</div>
                          <div className="col-span-2">Status</div>
                          <div className="col-span-3">Milestones</div>
                          <div className="col-span-2 text-right">Due by</div>
                        </div>
                        
                        {/* Goals rows */}
                        <div className="divide-y">
                          {memberGoals.map((goal) => {
                            const hasMilestones = (goal.milestones || []).length > 0;
                            const isMilestoneExpanded = expandedMilestones.has(goal.id);
                            const completedMilestones = (goal.milestones || []).filter(m => m.completed).length;
                            const totalMilestones = (goal.milestones || []).length;
                            const milestoneProgress = totalMilestones > 0 ? (completedMilestones / totalMilestones) * 100 : 0;
                            
                            return (
                              <div key={goal.id} data-testid={`goal-${goal.id}`}>
                                {/* Goal Row - Desktop Table Layout */}
                                <div className="hidden md:grid grid-cols-12 gap-2 py-3 px-4 items-center hover:bg-muted/20 transition-colors">
                                  {/* Expand toggle */}
                                  <div className="col-span-1 flex items-center justify-center">
                                    {hasMilestones && (
                                      <button
                                        onClick={() => toggleMilestoneExpanded(goal.id)}
                                        className="p-0.5 hover:bg-muted rounded"
                                        data-testid={`expand-goal-${goal.id}`}
                                      >
                                        {isMilestoneExpanded ? (
                                          <ChevronDown className="h-4 w-4 text-muted-foreground" />
                                        ) : (
                                          <ChevronRight className="h-4 w-4 text-muted-foreground" />
                                        )}
                                      </button>
                                    )}
                                  </div>
                                  
                                  {/* Title - Clickable */}
                                  <div className="col-span-4">
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedGoal(goal);
                                      }}
                                      className={`text-sm text-left hover:text-primary hover:underline transition-colors cursor-pointer ${goal.status === 'completed' ? 'line-through text-muted-foreground' : ''}`}
                                    >
                                      {goal.title}
                                    </button>
                                  </div>
                                  
                                  {/* Inline Status Selector */}
                                  <div className="col-span-2">
                                    <Select
                                      value={goal.status || 'on_track'}
                                      onValueChange={(value) => updateGoalStatusMutation.mutate({ goalId: goal.id, status: value })}
                                      disabled={updateGoalStatusMutation.isPending}
                                    >
                                      <SelectTrigger 
                                        className={`h-7 w-full text-xs font-medium border-0 ${getStatusBadgeStyle(goal.status || 'on_track')}`}
                                        data-testid={`select-goal-status-${goal.id}`}
                                      >
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {GOAL_STATUS_OPTIONS.filter(s => s.value !== 'cancelled').map((option) => (
                                          <SelectItem key={option.value} value={option.value}>
                                            <div className="flex items-center gap-2">
                                              <div className={`w-2 h-2 rounded-full ${option.color}`} />
                                              <span>{option.label}</span>
                                            </div>
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                  
                                  {/* Milestone Progress */}
                                  <div className="col-span-3 flex items-center gap-2">
                                    {totalMilestones > 0 ? (
                                      <>
                                        <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden max-w-20">
                                          <div 
                                            className="h-full bg-orange-500 transition-all duration-300"
                                            style={{ width: `${milestoneProgress}%` }}
                                          />
                                        </div>
                                        <span className="text-xs text-muted-foreground whitespace-nowrap">
                                          {completedMilestones}/{totalMilestones}
                                        </span>
                                      </>
                                    ) : (
                                      <span className="text-xs text-muted-foreground">-</span>
                                    )}
                                  </div>
                                  
                                  {/* Due date */}
                                  <div className="col-span-2 text-right">
                                    <span className={`text-sm ${
                                      goal.dueDate && new Date(goal.dueDate) < new Date() 
                                        ? 'text-orange-500 font-medium' 
                                        : 'text-muted-foreground'
                                    }`}>
                                      {goal.dueDate ? format(new Date(goal.dueDate), 'MMM d') : '-'}
                                    </span>
                                  </div>
                                </div>
                                
                                {/* Goal Row - Mobile Card Layout */}
                                <div className="md:hidden p-3 hover:bg-muted/20 transition-colors">
                                  <div className="flex items-start justify-between gap-2 mb-2">
                                    <div className="flex items-start gap-2 flex-1 min-w-0">
                                      {hasMilestones && (
                                        <button
                                          onClick={() => toggleMilestoneExpanded(goal.id)}
                                          className="p-0.5 hover:bg-muted rounded mt-0.5 shrink-0"
                                          data-testid={`expand-goal-mobile-${goal.id}`}
                                        >
                                          {isMilestoneExpanded ? (
                                            <ChevronDown className="h-4 w-4 text-muted-foreground" />
                                          ) : (
                                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                                          )}
                                        </button>
                                      )}
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setSelectedGoal(goal);
                                        }}
                                        className={`text-sm text-left hover:text-primary hover:underline transition-colors cursor-pointer ${goal.status === 'completed' ? 'line-through text-muted-foreground' : ''}`}
                                      >
                                        {goal.title}
                                      </button>
                                    </div>
                                    <Select
                                      value={goal.status || 'on_track'}
                                      onValueChange={(value) => updateGoalStatusMutation.mutate({ goalId: goal.id, status: value })}
                                      disabled={updateGoalStatusMutation.isPending}
                                    >
                                      <SelectTrigger 
                                        className={`h-6 w-auto text-xs font-medium border-0 px-2 ${getStatusBadgeStyle(goal.status || 'on_track')}`}
                                        data-testid={`select-goal-status-mobile-${goal.id}`}
                                      >
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {GOAL_STATUS_OPTIONS.filter(s => s.value !== 'cancelled').map((option) => (
                                          <SelectItem key={option.value} value={option.value}>
                                            <div className="flex items-center gap-2">
                                              <div className={`w-2 h-2 rounded-full ${option.color}`} />
                                              <span>{option.label}</span>
                                            </div>
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                                    {totalMilestones > 0 && (
                                      <div className="flex items-center gap-1.5">
                                        <div className="w-12 h-1.5 bg-muted rounded-full overflow-hidden">
                                          <div 
                                            className="h-full bg-orange-500"
                                            style={{ width: `${milestoneProgress}%` }}
                                          />
                                        </div>
                                        <span>{completedMilestones}/{totalMilestones}</span>
                                      </div>
                                    )}
                                    {goal.dueDate && (
                                      <span className={goal.dueDate && new Date(goal.dueDate) < new Date() ? 'text-orange-500' : ''}>
                                        Due {format(new Date(goal.dueDate), 'MMM d')}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                
                                {/* Expanded Milestones - Horizontal Timeline */}
                                {isMilestoneExpanded && hasMilestones && (
                                  <HorizontalMilestoneTimeline 
                                    milestones={goal.milestones || []} 
                                    teamMembers={teamMembers}
                                    getUserInitials={getUserInitials}
                                    onToggleMilestone={handleToggleMilestone}
                                    goalId={goal.id}
                                  />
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
                    <div className="border rounded-lg overflow-hidden" data-testid="owner-section-unassigned">
                      {/* Unassigned Header */}
                      <div className="flex items-center gap-3 py-3 px-4 bg-muted/30 border-b">
                        <Avatar className="h-8 w-8 border-2 border-muted">
                          <AvatarFallback className="text-xs bg-gray-200 dark:bg-gray-700 text-gray-500 font-semibold">
                            ?
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-muted-foreground">Unassigned</span>
                          <span className="text-muted-foreground font-medium">{goalsByMember['unassigned'].length}</span>
                        </div>
                      </div>
                      
                      {/* Table Header - Hidden on mobile */}
                      <div className="hidden md:grid grid-cols-12 gap-2 py-2 px-4 text-xs font-medium text-muted-foreground border-b bg-muted/10">
                        <div className="col-span-1"></div>
                        <div className="col-span-4">Title</div>
                        <div className="col-span-2">Status</div>
                        <div className="col-span-3">Milestones</div>
                        <div className="col-span-2 text-right">Due by</div>
                      </div>
                      
                      {/* Goals rows */}
                      <div className="divide-y">
                        {goalsByMember['unassigned'].map((goal) => {
                          const hasMilestones = (goal.milestones || []).length > 0;
                          const isMilestoneExpanded = expandedMilestones.has(goal.id);
                          const completedMilestones = (goal.milestones || []).filter(m => m.completed).length;
                          const totalMilestones = (goal.milestones || []).length;
                          const milestoneProgress = totalMilestones > 0 ? (completedMilestones / totalMilestones) * 100 : 0;
                          
                          return (
                            <div key={goal.id} data-testid={`goal-${goal.id}`}>
                              {/* Goal Row - Desktop */}
                              <div className="hidden md:grid grid-cols-12 gap-2 py-3 px-4 items-center hover:bg-muted/20 transition-colors">
                                {/* Expand toggle */}
                                <div className="col-span-1 flex items-center justify-center">
                                  {hasMilestones && (
                                    <button
                                      onClick={() => toggleMilestoneExpanded(goal.id)}
                                      className="p-0.5 hover:bg-muted rounded"
                                      data-testid={`expand-goal-${goal.id}`}
                                    >
                                      {isMilestoneExpanded ? (
                                        <ChevronDown className="h-4 w-4 text-muted-foreground" />
                                      ) : (
                                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                                      )}
                                    </button>
                                  )}
                                </div>
                                
                                {/* Title */}
                                <div className="col-span-4">
                                  <span className={`text-sm ${goal.status === 'completed' ? 'line-through text-muted-foreground' : ''}`}>
                                    {goal.title}
                                  </span>
                                </div>
                                
                                {/* Inline Status Selector */}
                                <div className="col-span-2">
                                  <Select
                                    value={goal.status || 'on_track'}
                                    onValueChange={(value) => updateGoalStatusMutation.mutate({ goalId: goal.id, status: value })}
                                    disabled={updateGoalStatusMutation.isPending}
                                  >
                                    <SelectTrigger 
                                      className={`h-7 w-full text-xs font-medium border-0 ${getStatusBadgeStyle(goal.status || 'on_track')}`}
                                      data-testid={`select-goal-status-${goal.id}`}
                                    >
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {GOAL_STATUS_OPTIONS.filter(s => s.value !== 'cancelled').map((option) => (
                                        <SelectItem key={option.value} value={option.value}>
                                          <div className="flex items-center gap-2">
                                            <div className={`w-2 h-2 rounded-full ${option.color}`} />
                                            <span>{option.label}</span>
                                          </div>
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                
                                {/* Milestone Progress */}
                                <div className="col-span-3 flex items-center gap-2">
                                  {totalMilestones > 0 ? (
                                    <>
                                      <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden max-w-20">
                                        <div 
                                          className="h-full bg-orange-500 transition-all duration-300"
                                          style={{ width: `${milestoneProgress}%` }}
                                        />
                                      </div>
                                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                                        {completedMilestones}/{totalMilestones}
                                      </span>
                                    </>
                                  ) : (
                                    <span className="text-xs text-muted-foreground">-</span>
                                  )}
                                </div>
                                
                                {/* Due date */}
                                <div className="col-span-2 text-right">
                                  <span className={`text-sm ${
                                    goal.dueDate && new Date(goal.dueDate) < new Date() 
                                      ? 'text-orange-500 font-medium' 
                                      : 'text-muted-foreground'
                                  }`}>
                                    {goal.dueDate ? format(new Date(goal.dueDate), 'MMM d') : '-'}
                                  </span>
                                </div>
                              </div>
                              
                              {/* Goal Row - Mobile */}
                              <div className="md:hidden p-3 hover:bg-muted/20 transition-colors">
                                <div className="flex items-start justify-between gap-2 mb-2">
                                  <div className="flex items-start gap-2 flex-1 min-w-0">
                                    {hasMilestones && (
                                      <button
                                        onClick={() => toggleMilestoneExpanded(goal.id)}
                                        className="p-0.5 hover:bg-muted rounded mt-0.5 shrink-0"
                                      >
                                        {isMilestoneExpanded ? (
                                          <ChevronDown className="h-4 w-4 text-muted-foreground" />
                                        ) : (
                                          <ChevronRight className="h-4 w-4 text-muted-foreground" />
                                        )}
                                      </button>
                                    )}
                                    <span className={`text-sm ${goal.status === 'completed' ? 'line-through text-muted-foreground' : ''}`}>
                                      {goal.title}
                                    </span>
                                  </div>
                                  <Select
                                    value={goal.status || 'on_track'}
                                    onValueChange={(value) => updateGoalStatusMutation.mutate({ goalId: goal.id, status: value })}
                                    disabled={updateGoalStatusMutation.isPending}
                                  >
                                    <SelectTrigger className={`h-6 w-auto text-xs font-medium border-0 px-2 ${getStatusBadgeStyle(goal.status || 'on_track')}`}>
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {GOAL_STATUS_OPTIONS.filter(s => s.value !== 'cancelled').map((option) => (
                                        <SelectItem key={option.value} value={option.value}>
                                          <div className="flex items-center gap-2">
                                            <div className={`w-2 h-2 rounded-full ${option.color}`} />
                                            <span>{option.label}</span>
                                          </div>
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                                  {totalMilestones > 0 && (
                                    <div className="flex items-center gap-1.5">
                                      <div className="w-12 h-1.5 bg-muted rounded-full overflow-hidden">
                                        <div className="h-full bg-orange-500" style={{ width: `${milestoneProgress}%` }} />
                                      </div>
                                      <span>{completedMilestones}/{totalMilestones}</span>
                                    </div>
                                  )}
                                  {goal.dueDate && (
                                    <span className={goal.dueDate && new Date(goal.dueDate) < new Date() ? 'text-orange-500' : ''}>
                                      Due {format(new Date(goal.dueDate), 'MMM d')}
                                    </span>
                                  )}
                                </div>
                              </div>
                              
                              {/* Expanded Milestones - Horizontal Timeline */}
                              {isMilestoneExpanded && hasMilestones && (
                                <HorizontalMilestoneTimeline 
                                  milestones={goal.milestones || []} 
                                  teamMembers={teamMembers}
                                  getUserInitials={getUserInitials}
                                  onToggleMilestone={handleToggleMilestone}
                                  goalId={goal.id}
                                />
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

      {/* Goal Detail Side Panel - Inline */}
      {selectedGoal && (
        <div className="w-[420px] shrink-0 border-l border-border bg-background overflow-y-auto max-h-[calc(100vh-120px)] sticky top-0">
          <div className="p-5">
            {/* Header with close button */}
            <div className="flex items-center justify-between pb-4 border-b mb-4">
              <div className="flex items-center gap-2">
                <Target className="h-5 w-5 text-orange-500" />
                <span className="font-semibold">Goal Details</span>
              </div>
              <button
                onClick={() => setSelectedGoal(null)}
                className="p-1.5 hover:bg-muted rounded-md transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Goal Title */}
            <h3 className="text-xl font-bold mb-4">{selectedGoal.title}</h3>
            
            {/* Quick Stats Row - Priority, Status, Progress */}
            <div className="flex flex-wrap items-center gap-3 mb-5 pb-4 border-b">
              {/* Priority */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground">Priority:</span>
                <Badge variant="outline" className="text-xs capitalize">
                  {selectedGoal.priority || 'Personal'}
                </Badge>
              </div>
              
              {/* Status */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground">Status:</span>
                <Badge className={getStatusBadgeStyle(selectedGoal.status || 'on_track')}>
                  {getStatusLabel(selectedGoal.status || 'on_track')}
                </Badge>
              </div>
              
              {/* Progress */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground">Progress:</span>
                <span className="text-xs font-medium">{selectedGoal.progress || 0}%</span>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="mb-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">Overall Progress</span>
                <span className="text-sm font-bold text-orange-500">{selectedGoal.progress || 0}%</span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5">
                <div 
                  className="bg-orange-500 h-2.5 rounded-full transition-all duration-300" 
                  style={{ width: `${selectedGoal.progress || 0}%` }}
                />
              </div>
            </div>

            {/* Key Info Grid */}
            <div className="grid grid-cols-2 gap-4 mb-5 pb-4 border-b">
              {/* Due Date */}
              <div>
                <span className="text-xs text-muted-foreground block mb-1">Due Date</span>
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className={`text-sm font-medium ${
                    selectedGoal.dueDate && new Date(selectedGoal.dueDate) < new Date() 
                      ? 'text-orange-500' : ''
                  }`}>
                    {selectedGoal.dueDate 
                      ? format(new Date(selectedGoal.dueDate), 'MMM d, yyyy')
                      : 'Not set'}
                  </span>
                </div>
              </div>
              
              {/* Owner */}
              <div>
                <span className="text-xs text-muted-foreground block mb-1">Owner</span>
                {(() => {
                  const assignee = teamMembers.find(m => m.id === selectedGoal.assigneeId);
                  return assignee ? (
                    <div className="flex items-center gap-1.5">
                      <Avatar className="h-5 w-5">
                        <AvatarImage src={`/api/avatar/${assignee.id}`} alt={assignee.name || ''} />
                        <AvatarFallback className="text-[10px]">{getUserInitials(assignee.name)}</AvatarFallback>
                      </Avatar>
                      <span className="text-sm font-medium truncate">{assignee.name}</span>
                    </div>
                  ) : (
                    <span className="text-sm text-muted-foreground">Unassigned</span>
                  );
                })()}
              </div>
            </div>

            {/* Outcome Goal / Description */}
            <div className="mb-5 pb-4 border-b">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-2 h-2 rounded-full bg-orange-500" />
                <h4 className="text-sm font-semibold">Outcome Goal</h4>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {selectedGoal.description || 'No description provided for this goal.'}
              </p>
            </div>

            {/* Strategies Section */}
            <div className="mb-5 pb-4 border-b">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-2 h-2 rounded-full bg-blue-500" />
                <h4 className="text-sm font-semibold">Strategies</h4>
              </div>
              {selectedGoal.strategies && selectedGoal.strategies.length > 0 ? (
                <div className="space-y-2">
                  {selectedGoal.strategies.map((strategy, index) => (
                    <div key={index} className="flex items-start gap-2 p-2 bg-muted/30 rounded-md">
                      <span className="text-xs text-muted-foreground mt-0.5">{index + 1}.</span>
                      <p className="text-sm">{strategy}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-4 text-muted-foreground">
                  <p className="text-sm">No strategies defined yet.</p>
                  <p className="text-xs">Add strategies to outline how you'll achieve your goal.</p>
                </div>
              )}
            </div>

            {/* Milestones Progress */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-green-500" />
                  <h4 className="text-sm font-semibold">
                    Milestones Progress
                  </h4>
                </div>
                {selectedGoal.milestones && selectedGoal.milestones.length > 0 && (
                  <span className="text-xs text-muted-foreground">
                    {selectedGoal.milestones.filter(m => m.completed).length}/{selectedGoal.milestones.length} completed
                  </span>
                )}
              </div>
              
              {/* Milestone Progress Bar */}
              {selectedGoal.milestones && selectedGoal.milestones.length > 0 && (
                <div className="mb-3">
                  <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-1.5">
                    <div 
                      className="bg-green-500 h-1.5 rounded-full transition-all duration-300" 
                      style={{ 
                        width: `${(selectedGoal.milestones.filter(m => m.completed).length / selectedGoal.milestones.length) * 100}%` 
                      }}
                    />
                  </div>
                </div>
              )}
              
              {selectedGoal.milestones && selectedGoal.milestones.length > 0 ? (
                <div className="space-y-2">
                  {selectedGoal.milestones.map((milestone) => {
                    const owner = teamMembers.find(m => m.id === milestone.assigneeId);
                    return (
                      <div 
                        key={milestone.id} 
                        className={`p-3 rounded-lg border ${
                          milestone.completed 
                            ? 'bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800' 
                            : 'bg-muted/30 border-muted'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${
                            milestone.completed ? 'bg-green-500 text-white' : 'bg-gray-200 dark:bg-gray-700'
                          }`}>
                            {milestone.completed && <CheckCircle2 className="h-3 w-3" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className={`text-sm font-medium ${milestone.completed ? 'line-through text-muted-foreground' : ''}`}>
                              {milestone.title}
                            </p>
                            <div className="flex items-center justify-between mt-1.5">
                              <div className="flex items-center gap-2">
                                {owner && (
                                  <div className="flex items-center gap-1">
                                    <Avatar className="h-4 w-4">
                                      <AvatarImage src={`/api/avatar/${owner.id}`} alt={owner.name || ''} />
                                      <AvatarFallback className="text-[8px]">{getUserInitials(owner.name)}</AvatarFallback>
                                    </Avatar>
                                    <span className="text-xs text-muted-foreground">{owner.name}</span>
                                  </div>
                                )}
                              </div>
                              {milestone.dueDate && (
                                <span className={`text-xs ${
                                  !milestone.completed && new Date(milestone.dueDate) < new Date()
                                    ? 'text-orange-500 font-medium'
                                    : 'text-muted-foreground'
                                }`}>
                                  {format(new Date(milestone.dueDate), 'MMM d, yyyy')}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-4 text-muted-foreground border rounded-lg">
                  <p className="text-sm">No milestones yet.</p>
                  <p className="text-xs">Break down your goal into achievable milestones.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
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

  // Fetch team's scorecards to get assignments
  const { data: teamScorecards = [], isLoading: scorecardsLoading } = useQuery<any[]>({
    queryKey: [`/api/teams/${teamId}/scorecards`],
    enabled: !!teamId
  });
  
  // Fetch assignments for each scorecard - this links scorecards to metrics
  const scorecardIds = teamScorecards.map((s: any) => s.id);
  const { data: assignments = {}, isLoading: assignmentsLoading } = useQuery<Record<string, any[]>>({
    queryKey: [`/api/scorecard-assignments`, scorecardIds],
    queryFn: async () => {
      if (!scorecardIds.length) return {};
      
      const assignmentPromises = scorecardIds.map(async (scorecardId: string) => {
        try {
          const response = await fetch(`/api/scorecards/${scorecardId}/assignments`);
          if (response.ok) {
            const data = await response.json();
            return { [scorecardId]: data };
          }
          return { [scorecardId]: [] };
        } catch {
          return { [scorecardId]: [] };
        }
      });
      
      const results = await Promise.all(assignmentPromises);
      return Object.assign({}, ...results);
    },
    enabled: scorecardIds.length > 0
  });
  
  // Extract unique line items from all assignments
  const lineItems = Object.values(assignments).flat().reduce((acc: any[], assignment: any) => {
    if (assignment?.lineItem && !acc.find(item => item.id === assignment.lineItem.id)) {
      acc.push(assignment.lineItem);
    }
    return acc;
  }, []);
  
  const lineItemsLoading = scorecardsLoading || assignmentsLoading;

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

  // Helper to get UTC date key (yyyy-MM-dd) from a UTC Date
  const getUTCDateKey = (date: Date): string => {
    return date.toISOString().slice(0, 10);
  };
  
  // Helper to convert UTC date to a local-friendly date for display formatting
  // This ensures format() shows the same date as the UTC key, not shifted by timezone
  const toLocalDisplayDate = (utcDate: Date): Date => {
    return new Date(utcDate.getTime() + utcDate.getTimezoneOffset() * 60000);
  };

  // Helper functions - generate date periods using UTC for consistency with database
  const generateDatePeriods = (period: string, count: number = 6, offset: number = 0) => {
    // Get current date in UTC
    const now = new Date();
    const todayUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    
    switch (period) {
      case 'daily':
        return Array.from({ length: count }, (_, i) => {
          const date = new Date(Date.UTC(todayUTC.getUTCFullYear(), todayUTC.getUTCMonth(), todayUTC.getUTCDate() - i - offset));
          const displayDate = toLocalDisplayDate(date);
          return {
            date,
            dateKey: getUTCDateKey(date),
            displayDate: format(displayDate, 'MMM d')
          };
        });
      
      case 'weekly':
        return Array.from({ length: count }, (_, i) => {
          const targetDate = new Date(Date.UTC(todayUTC.getUTCFullYear(), todayUTC.getUTCMonth(), todayUTC.getUTCDate() - ((i + offset) * 7)));
          const displayTargetDate = toLocalDisplayDate(targetDate);
          const weekStart = startOfWeek(displayTargetDate, { weekStartsOn: 1 });
          const weekEnd = endOfWeek(displayTargetDate, { weekStartsOn: 1 });
          const weekStartUTC = new Date(Date.UTC(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate()));
          return {
            date: weekStartUTC,
            dateKey: getUTCDateKey(weekStartUTC),
            displayDate: format(weekStart, 'MMM d') + ' - ' + format(weekEnd, 'd')
          };
        });
      
      case 'monthly':
        return Array.from({ length: count }, (_, i) => {
          const targetDate = new Date(Date.UTC(todayUTC.getUTCFullYear(), todayUTC.getUTCMonth() - i - offset, 1));
          const displayDate = toLocalDisplayDate(targetDate);
          return {
            date: targetDate,
            dateKey: getUTCDateKey(targetDate),
            displayDate: format(displayDate, 'MMM yyyy')
          };
        });
      
      default:
        return Array.from({ length: count }, (_, i) => {
          const date = new Date(Date.UTC(todayUTC.getUTCFullYear(), todayUTC.getUTCMonth(), todayUTC.getUTCDate() - i - offset));
          const displayDate = toLocalDisplayDate(date);
          return {
            date,
            dateKey: getUTCDateKey(date),
            displayDate: format(displayDate, 'MMM d')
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
      // Use ISO string slice to avoid timezone conversion issues
      const entryDateKey = typeof e.periodStart === 'string' 
        ? e.periodStart.slice(0, 10)
        : new Date(e.periodStart).toISOString().slice(0, 10);
      return entryDateKey === dateKey;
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
function HeadlinesSection({ headlines, teamId }: { headlines: Headline[]; teamId: string }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [newHeadlineTitle, setNewHeadlineTitle] = useState("");
  const [newHeadlineDescription, setNewHeadlineDescription] = useState("");
  const [isAddingHeadline, setIsAddingHeadline] = useState(false);

  const toggleHeadlineStatusMutation = useMutation({
    mutationFn: async ({ id, currentStatus }: { id: string; currentStatus: string }) => {
      const newStatus = currentStatus === 'done' ? 'active' : 'done';
      const res = await apiRequest("PATCH", `/api/headlines/${id}/status`, { status: newStatus });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/teams/${teamId}/meeting-data`] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update headline status",
        variant: "destructive",
      });
    },
  });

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

  // Mutation for creating a new headline
  const createHeadlineMutation = useMutation({
    mutationFn: async (data: { title: string; description?: string }) => {
      const res = await apiRequest("POST", "/api/headlines", {
        title: data.title,
        description: data.description || "",
        teamIds: [teamId], // Backend expects teamIds as an array
      });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/teams/${teamId}/meeting-data`] });
      setNewHeadlineTitle("");
      setNewHeadlineDescription("");
      setIsAddingHeadline(false);
      toast({
        title: "Success",
        description: "Headline created successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create headline",
        variant: "destructive",
      });
    },
  });

  const handleCreateHeadline = () => {
    if (!newHeadlineTitle.trim()) return;
    createHeadlineMutation.mutate({
      title: newHeadlineTitle.trim(),
      description: newHeadlineDescription.trim(),
    });
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Newspaper className="h-5 w-5" />
              Team Headlines
            </div>
            {!isAddingHeadline && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsAddingHeadline(true)}
                data-testid="button-add-headline"
              >
                <Circle className="h-4 w-4 mr-1" />
                Add Headline
              </Button>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {/* Add Headline Form */}
          {isAddingHeadline && (
            <div className="mb-4 p-4 border rounded-lg bg-muted/30">
              <div className="space-y-3">
                <div>
                  <input
                    type="text"
                    placeholder="Headline title..."
                    value={newHeadlineTitle}
                    onChange={(e) => setNewHeadlineTitle(e.target.value)}
                    className="w-full px-3 py-2 border rounded-md bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                    data-testid="input-headline-title"
                    autoFocus
                  />
                </div>
                <div>
                  <textarea
                    placeholder="Description (optional)..."
                    value={newHeadlineDescription}
                    onChange={(e) => setNewHeadlineDescription(e.target.value)}
                    className="w-full px-3 py-2 border rounded-md bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary resize-none"
                    rows={2}
                    data-testid="input-headline-description"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    onClick={handleCreateHeadline}
                    disabled={!newHeadlineTitle.trim() || createHeadlineMutation.isPending}
                    size="sm"
                    data-testid="button-save-headline"
                  >
                    {createHeadlineMutation.isPending ? "Saving..." : "Save Headline"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setIsAddingHeadline(false);
                      setNewHeadlineTitle("");
                      setNewHeadlineDescription("");
                    }}
                    data-testid="button-cancel-headline"
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            </div>
          )}

          {headlines.length === 0 && !isAddingHeadline ? (
            <div className="text-center py-8 text-muted-foreground">
              No headlines for this team. Click "Add Headline" to create one.
            </div>
          ) : (
            <ScrollArea className="h-[400px]">
              <div className="space-y-4">
                {headlines.map((headline) => {
                  const isDone = headline.status === 'done';
                  return (
                    <div 
                      key={headline.id} 
                      className={cn(
                        "border rounded-lg p-4 transition-opacity",
                        isDone && "opacity-60 bg-muted/30"
                      )} 
                      data-testid={`headline-${headline.id}`}
                    >
                      <div className="flex items-start gap-3">
                        <Checkbox
                          checked={isDone}
                          onCheckedChange={() => toggleHeadlineStatusMutation.mutate({ 
                            id: headline.id, 
                            currentStatus: headline.status || 'active' 
                          })}
                          disabled={toggleHeadlineStatusMutation.isPending}
                          className="mt-1"
                        />
                        <div className="flex-1">
                          <div className="flex items-start justify-between mb-1">
                            <h4 className={cn(
                              "font-medium text-foreground",
                              isDone && "line-through text-muted-foreground"
                            )}>
                              {headline.title}
                            </h4>
                            <Badge variant="outline" className="text-xs ml-2">
                              {isDone ? 'Done' : 'News'}
                            </Badge>
                          </div>
                          {headline.description && (
                            <p className={cn(
                              "text-sm text-muted-foreground mb-2",
                              isDone && "line-through"
                            )}>
                              {headline.description}
                            </p>
                          )}
                          <div className="text-xs text-muted-foreground">
                            {headline.createdAt ? formatDistanceToNow(new Date(headline.createdAt)) : 'unknown'} ago
                          </div>
                        </div>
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

// Todos Section
function TodosSection({ todos, stats, teamId }: { todos: Todo[]; stats: TeamMeetingData['stats']; teamId: string }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  // DEFENSIVE: Add error boundaries and debugging
  console.log("TodosSection rendered with:", { todos: todos?.length, stats, teamId });
  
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

  // Get team members using the teamId prop
  const { data: teamMembers = [] } = useQuery<any[]>({
    queryKey: [`/api/teams/${teamId}/members`],
    enabled: !!teamId,
  });

  // Show all non-archived todos (active and recently completed) to allow strikethrough visibility
  const displayTodos = todos.filter(todo => todo.status !== 'archived' && !(todo as any).archived);
  const completedTodos = displayTodos.filter(todo => todo.status === 'completed');
  const activeTodos = todos.filter(todo => todo.status === 'not_started' || todo.status === 'in_progress');
  const overdueTodos = todos.filter(todo => 
    (todo.status === 'not_started' || todo.status === 'in_progress') && todo.dueDate && new Date(todo.dueDate) < new Date()
  );

  // Map numeric priority to display text and badge variant (same as todos-page)
  const getPriorityDisplay = (priority: string) => {
    switch (priority) {
      case "1": return { text: "Critical", variant: "destructive" as const };
      case "2": return { text: "High", variant: "default" as const };
      case "3": return { text: "Medium", variant: "secondary" as const };
      case "4": return { text: "Low", variant: "outline" as const };
      case "5": return { text: "Lowest", variant: "outline" as const };
      default: return { text: "Medium", variant: "secondary" as const };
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

  // Delete todo mutation
  const deleteTodoMutation = useMutation({
    mutationFn: async (todoId: string) => {
      return await apiRequest("DELETE", `/api/todos/${todoId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/teams/${teamId}/meeting-data`] });
      toast({
        title: "Success",
        description: "Todo deleted successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete todo",
        variant: "destructive",
      });
    },
  });

  // Bulk archive completed todos mutation
  const archiveCompletedMutation = useMutation({
    mutationFn: async () => {
      if (!teamId) throw new Error("No team selected");
      const res = await apiRequest("POST", `/api/teams/${teamId}/todos/archive-completed`);
      return await res.json();
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: [`/api/teams/${teamId}/meeting-data`] });
      toast({
        title: "Success",
        description: `Archived ${result.count} completed todo${result.count !== 1 ? 's' : ''}`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to archive completed todos",
        variant: "destructive",
      });
    },
  });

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
          <CardTitle className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckSquare className="h-5 w-5" />
              Active Action Items
            </div>
            {completedTodos.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => archiveCompletedMutation.mutate()}
                disabled={archiveCompletedMutation.isPending}
                data-testid="button-archive-completed"
              >
                <Archive className="h-4 w-4 mr-1" />
                {archiveCompletedMutation.isPending ? "Archiving..." : "Archive Completed"}
              </Button>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[400px]">
            {displayTodos.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                No todos for this team
              </div>
            ) : (
              <div className="space-y-1">
                {displayTodos.map((todo) => {
                  const assignee = teamMembers.find((m: any) => m.id === todo.assigneeId);
                  const isCompleted = todo.status === 'completed';
                  const isOverdue = todo.dueDate && new Date(todo.dueDate) < new Date() && !isCompleted;
                  
                  return (
                    <div 
                      key={todo.id} 
                      className={cn(
                        "flex items-center gap-4 px-4 py-3 rounded-lg hover:bg-muted/50 transition-colors border-b border-border/50",
                        isCompleted && "opacity-60"
                      )}
                      data-testid={`todo-${todo.id}`}
                    >
                      {/* Completion circle icon */}
                      <div 
                        onClick={() => handleToggleComplete(todo)}
                        className="cursor-pointer flex-shrink-0"
                        data-testid={`checkbox-todo-${todo.id}`}
                      >
                        {isCompleted ? (
                          <CheckCircle className="h-5 w-5 text-green-500" />
                        ) : (
                          <Circle className="h-5 w-5 text-muted-foreground hover:text-primary" />
                        )}
                      </div>

                      {/* Todo title - clickable to navigate */}
                      <div 
                        className="flex-1 min-w-0 cursor-pointer"
                        onClick={() => setLocation(`/todos/${todo.id}`)}
                      >
                        <div className="flex items-center gap-2">
                          <span className={cn(
                            "font-medium truncate",
                            isCompleted && "line-through text-muted-foreground"
                          )}>
                            {todo.title}
                          </span>
                          {todo.priority && (
                            <Badge variant={getPriorityDisplay(todo.priority).variant} className="text-xs flex-shrink-0">
                              {getPriorityDisplay(todo.priority).text}
                            </Badge>
                          )}
                        </div>
                      </div>

                      {/* Due Date - Clickable with popover */}
                      <Popover>
                        <PopoverTrigger asChild>
                          <button
                            onClick={(e) => e.stopPropagation()}
                            className={cn(
                              "flex items-center gap-1 text-sm px-2 py-1 rounded hover:bg-muted transition-colors min-w-[80px] justify-center",
                              isOverdue ? "text-red-500" : "text-muted-foreground"
                            )}
                            data-testid={`button-due-date-${todo.id}`}
                          >
                            {isOverdue && <AlertCircle className="h-3 w-3" />}
                            {todo.dueDate ? format(new Date(todo.dueDate), "MMM d") : "No date"}
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="center" onClick={(e) => e.stopPropagation()}>
                          <CalendarComponent
                            mode="single"
                            selected={todo.dueDate ? new Date(todo.dueDate) : undefined}
                            onSelect={(date) => {
                              handleDueDateChange(todo.id, date);
                            }}
                            initialFocus
                          />
                          {todo.dueDate && (
                            <div className="p-2 border-t">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="w-full text-muted-foreground"
                                onClick={() => handleDueDateChange(todo.id, undefined)}
                              >
                                Clear date
                              </Button>
                            </div>
                          )}
                        </PopoverContent>
                      </Popover>

                      {/* Owner avatar */}
                      <div className="flex-shrink-0 w-8">
                        {assignee ? (
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={(assignee as any).profilePhotoPath || undefined} />
                            <AvatarFallback className="text-xs">
                              {((assignee as any).name || (assignee as any).firstName || '?')?.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)}
                            </AvatarFallback>
                          </Avatar>
                        ) : (
                          <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center">
                            <User className="h-4 w-4 text-muted-foreground" />
                          </div>
                        )}
                      </div>

                      {/* Actions dropdown */}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                          <Button variant="ghost" size="sm" className="h-8 w-8 p-0 flex-shrink-0">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={(e) => {
                            e.stopPropagation();
                            setLocation(`/todos/${todo.id}`);
                          }}>
                            <Eye className="h-4 w-4 mr-2" />
                            View Details
                          </DropdownMenuItem>
                          <DropdownMenuItem 
                            onClick={(e) => {
                              e.stopPropagation();
                              updateTodoMutation.mutate({
                                id: todo.id,
                                updates: { archived: !(todo as any).archived }
                              });
                            }}
                          >
                            <Archive className="h-4 w-4 mr-2" />
                            {(todo as any).archived ? "Unarchive" : "Archive"}
                          </DropdownMenuItem>
                          <DropdownMenuItem 
                            onClick={(e) => {
                              e.stopPropagation();
                              if (confirm("Are you sure you want to delete this todo?")) {
                                deleteTodoMutation.mutate(todo.id);
                              }
                            }}
                            className="text-red-600"
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  );
                })}
              </div>
            )}
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );
}

// Issue Priority Options - Level 5 is highest (Critical), Level 1 is lowest (Info)
const ISSUE_PRIORITY_OPTIONS = [
  { value: '5', label: '5', fullLabel: 'Priority 5 (Highest)', color: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300' },
  { value: '4', label: '4', fullLabel: 'Priority 4', color: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300' },
  { value: '3', label: '3', fullLabel: 'Priority 3', color: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300' },
  { value: '2', label: '2', fullLabel: 'Priority 2', color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' },
  { value: '1', label: '1', fullLabel: 'Priority 1 (Lowest)', color: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300' },
];

// Issues Section
function IssuesSection({ issues, goals, stats, teamId }: { issues: Issue[]; goals: GoalWithMilestones[]; stats: TeamMeetingData["stats"]; teamId: string }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [combineDialogOpen, setCombineDialogOpen] = useState(false);
  const [selectedIssueForCombine, setSelectedIssueForCombine] = useState<Issue | null>(null);
  
  // Filter state - similar to issues listing page
  const [statusFilter, setStatusFilter] = useState<string>("active");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [issueTypeFilter, setIssueTypeFilter] = useState<string>("all");
  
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

  // Helper to check if an issue is linked to a company-level goal
  const isCompanyGoalIssue = (issue: Issue): boolean => {
    if (!issue.goalId || !goals) return false;
    const goal = goals.find(g => g.id === issue.goalId);
    return goal?.priority === "company";
  };

  // Get goal title for display
  const getGoalTitle = (goalId: string | null): string => {
    if (!goalId || !goals) return "";
    const goal = goals.find(g => g.id === goalId);
    return goal?.title || "";
  };

  const openIssues = issues.filter(issue => issue.status === "open" || issue.status === "in_progress");
  const criticalIssues = issues.filter(issue => 
    (issue.status === "open" || issue.status === "in_progress") && issue.priority === "5"
  );
  const companyGoalIssues = openIssues.filter(issue => isCompanyGoalIssue(issue));

  // Filter issues based on selected filters
  const filteredIssues = issues.filter(issue => {
    // Status filter
    const matchesStatus = statusFilter === "all" || 
                         (statusFilter === "active" && (issue.status === "open" || issue.status === "in_progress")) ||
                         issue.status === statusFilter;
    // Priority filter
    const matchesPriority = priorityFilter === "all" || issue.priority === priorityFilter;
    // Issue type filter - normalize missing/undefined to "short_term" (matching issues listing page)
    const normalizedIssueType = issue.issueType || "short_term";
    const matchesType = issueTypeFilter === "all" || normalizedIssueType === issueTypeFilter;
    
    return matchesStatus && matchesPriority && matchesType;
  });

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "5": return "text-red-600 dark:text-red-400";
      case "4": return "text-orange-600 dark:text-orange-400";
      case "3": return "text-yellow-600 dark:text-yellow-400";
      case "2": return "text-blue-600 dark:text-blue-400";
      case "1": return "text-green-600 dark:text-green-400";
      default: return "text-muted-foreground";
    }
  };

  const getPriorityLabel = (priority: string) => {
    return priority || "3";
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
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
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
                <div className="text-sm text-muted-foreground">Critical (Lvl 5)</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className={companyGoalIssues.length > 0 ? "border-purple-300 dark:border-purple-600" : ""}>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-purple-100 dark:bg-purple-900 rounded-lg">
                <Building2 className="h-5 w-5 text-purple-600 dark:text-purple-400" />
              </div>
              <div>
                <div className="text-2xl font-bold">{companyGoalIssues.length}</div>
                <div className="text-sm text-muted-foreground">Company Goal</div>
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
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5" />
              Team Issues
              <Badge variant="secondary" className="ml-2">{filteredIssues.length}</Badge>
            </CardTitle>
            
            {/* Filter Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              
              {/* Status Filter */}
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[110px] h-8 text-xs">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="open">Open</SelectItem>
                  <SelectItem value="in_progress">In Progress</SelectItem>
                  <SelectItem value="resolved">Resolved</SelectItem>
                </SelectContent>
              </Select>
              
              {/* Priority Filter */}
              <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                <SelectTrigger className="w-[100px] h-8 text-xs">
                  <SelectValue placeholder="Priority" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Levels</SelectItem>
                  <SelectItem value="5">Level 5</SelectItem>
                  <SelectItem value="4">Level 4</SelectItem>
                  <SelectItem value="3">Level 3</SelectItem>
                  <SelectItem value="2">Level 2</SelectItem>
                  <SelectItem value="1">Level 1</SelectItem>
                </SelectContent>
              </Select>
              
              {/* Type Filter */}
              <Select value={issueTypeFilter} onValueChange={setIssueTypeFilter}>
                <SelectTrigger className="w-[110px] h-8 text-xs">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="short_term">Short Term</SelectItem>
                  <SelectItem value="long_term">Long Term</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filteredIssues.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              {statusFilter !== "all" || priorityFilter !== "all" || issueTypeFilter !== "all"
                ? "No issues match your current filters"
                : "No open issues for this team"}
            </div>
          ) : (
            <ScrollArea className="h-[400px]">
              <div className="space-y-4">
                {filteredIssues.map((issue) => (
                  <div 
                    key={issue.id} 
                    className={cn(
                      "border rounded-lg p-4",
                      isCompanyGoalIssue(issue) && "border-l-4 border-l-purple-500 bg-purple-50/30 dark:bg-purple-900/10"
                    )} 
                    data-testid={`issue-${issue.id}`}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <Link href={`/issues/${issue.id}`} className="flex-1 cursor-pointer hover:opacity-80 transition-opacity">
                        {isCompanyGoalIssue(issue) && (
                          <div className="mb-2">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300" title={`Linked to company goal: ${getGoalTitle(issue.goalId || null)}`}>
                              <Building2 className="h-3 w-3" />
                              Company Goal Issue
                            </span>
                          </div>
                        )}
                        <h4 className="font-medium text-foreground hover:underline">{issue.title}</h4>
                        {issue.description && (
                          <p className="text-sm text-muted-foreground line-clamp-2 mt-1">
                            {issue.description}
                          </p>
                        )}
                      </Link>
                      <div className="flex items-center gap-2">
                        <Select
                          value={issue.priority || '3'}
                          onValueChange={(value) => updateIssuePriorityMutation.mutate({ issueId: issue.id, priority: value })}
                          disabled={updateIssuePriorityMutation.isPending}
                        >
                          <SelectTrigger 
                            className={`w-[60px] h-8 text-sm font-bold ${getPriorityBadgeStyle(issue.priority || '3')}`}
                            data-testid={`select-issue-priority-${issue.id}`}
                          >
                            <SelectValue>{getPriorityLabel(issue.priority || '3')}</SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {ISSUE_PRIORITY_OPTIONS.map((option) => (
                              <SelectItem key={option.value} value={option.value}>
                                <div className="flex items-center gap-2">
                                  <div className={`w-2 h-2 rounded-full ${option.color.split(' ')[0]}`} />
                                  {option.fullLabel}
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

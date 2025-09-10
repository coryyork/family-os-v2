import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Goal, User, Team, GoalMilestone } from "../../../shared/schema";

// Extended goal interface to include milestones
interface GoalWithMilestones extends Goal {
  milestones?: GoalMilestone[];
}
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Target, Search, Plus, Calendar, User as UserIcon, CheckCircle2, Circle, Trash2, Eye } from "lucide-react";
import { format } from "date-fns";

const statusOptions = [
  { value: "on_track", label: "On Track", color: "bg-cyan-500", textColor: "text-cyan-700" },
  { value: "off_track", label: "Off Track", color: "bg-amber-500", textColor: "text-amber-700" },
  { value: "completed", label: "Completed", color: "bg-emerald-500", textColor: "text-emerald-700" },
  { value: "failed", label: "Failed", color: "bg-rose-500", textColor: "text-rose-700" },
  { value: "archived", label: "Archived", color: "bg-slate-500", textColor: "text-slate-700" }
];

const priorityOptions = [
  { value: "personal", label: "Personal", color: "bg-cyan-500", textColor: "text-cyan-700" },
  { value: "team", label: "Team", color: "bg-blue-500", textColor: "text-blue-700" },
  { value: "company", label: "Company", color: "bg-indigo-500", textColor: "text-indigo-700" }
];

export default function GoalsPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  
  
  // Quick goal creation states
  const [quickGoalTitle, setQuickGoalTitle] = useState<string>("");
  const [quickGoalAssignee, setQuickGoalAssignee] = useState<string>("unassigned");
  const [quickGoalPriority, setQuickGoalPriority] = useState<string>("personal");
  const [quickGoalTargetDate, setQuickGoalTargetDate] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [showArchived, setShowArchived] = useState<boolean>(false);


  // Get team members for current team
  const { data: teamMembers } = useQuery<User[]>({
    queryKey: ["/api/teams", selectedTeamId, "members"],
    enabled: !!selectedTeamId
  });

  // Get goals for current team
  const { data: goals, isLoading } = useQuery<GoalWithMilestones[]>({
    queryKey: ["/api/teams", selectedTeamId, "goals"],
    enabled: !!selectedTeamId
  });



  // Set default assignee to current user
  if (user?.id && quickGoalAssignee === "unassigned") {
    setQuickGoalAssignee(user.id);
  }

  // Create goal mutation
  const createGoalMutation = useMutation({
    mutationFn: async (goalData: any) => {
      const res = await apiRequest("POST", "/api/goals", goalData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
      setQuickGoalTitle("");
      setQuickGoalAssignee(user?.id || "unassigned");
      setQuickGoalPriority("personal");
      setQuickGoalTargetDate("");
      toast({
        title: "Success",
        description: "Goal created successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to create goal",
        variant: "destructive",
      });
    },
  });

  // Update goal status mutation
  const updateGoalStatusMutation = useMutation({
    mutationFn: async ({ goalId, status }: { goalId: string; status: string }) => {
      const res = await apiRequest("PATCH", `/api/goals/${goalId}`, { status });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
      toast({
        title: "Success",
        description: "Goal status updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to update goal status",
        variant: "destructive",
      });
    },
  });

  // Update goal assignee mutation
  const updateGoalAssigneeMutation = useMutation({
    mutationFn: async ({ goalId, assigneeId }: { goalId: string; assigneeId: string | null }) => {
      const res = await apiRequest("PATCH", `/api/goals/${goalId}`, { assigneeId });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
      toast({
        title: "Success",
        description: "Goal assignee updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to update goal assignee",
        variant: "destructive",
      });
    },
  });

  // Update goal target date mutation
  const updateGoalTargetDateMutation = useMutation({
    mutationFn: async ({ goalId, dueDate }: { goalId: string; dueDate: string | null }) => {
      const res = await apiRequest("PATCH", `/api/goals/${goalId}`, { dueDate });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
      toast({
        title: "Success",
        description: "Goal target date updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to update goal target date",
        variant: "destructive",
      });
    },
  });

  // Update goal priority mutation
  const updateGoalPriorityMutation = useMutation({
    mutationFn: async ({ goalId, priority }: { goalId: string; priority: string }) => {
      const res = await apiRequest("PATCH", `/api/goals/${goalId}`, { priority });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
      toast({
        title: "Success",
        description: "Goal priority updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to update goal priority",
        variant: "destructive",
      });
    },
  });

  // Delete goal mutation
  const deleteGoalMutation = useMutation({
    mutationFn: async (goalId: string) => {
      const res = await apiRequest("DELETE", `/api/goals/${goalId}`);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
      toast({
        title: "Success",
        description: "Goal deleted successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to delete goal",
        variant: "destructive",
      });
    },
  });

  const archiveCompletedGoalsMutation = useMutation({
    mutationFn: async () => {
      const completedGoals = goals?.filter(goal => goal.status === 'completed' && !(goal as any).archived) || [];
      const archivePromises = completedGoals.map(goal =>
        apiRequest("PATCH", `/api/goals/${goal.id}`, { archived: true })
      );
      await Promise.all(archivePromises);
      return completedGoals.length;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
      toast({
        title: "Success",
        description: `Archived ${count} completed goal${count !== 1 ? 's' : ''}`,
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to archive completed goals",
        variant: "destructive",
      });
    },
  });

  // Handle goal creation
  const handleCreateGoal = () => {
    if (!quickGoalTitle.trim()) {
      toast({
        title: "Error",
        description: "Goal title is required",
        variant: "destructive",
      });
      return;
    }

    const assigneeId = quickGoalAssignee === "unassigned" ? null : quickGoalAssignee;
    const dueDate = quickGoalTargetDate ? quickGoalTargetDate : null;

    createGoalMutation.mutate({
      title: quickGoalTitle,
      description: "",
      status: "on_track",
      assigneeId,
      dueDate,
      priority: quickGoalPriority,
      teamId: selectedTeamId
    });
  };

  // Filter goals based on search and filters
  const filteredGoals = goals?.filter(goal => {
    const matchesSearch = goal.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (goal.description || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || goal.status === statusFilter;
    const matchesPriority = priorityFilter === "all" || (goal as any).priority === priorityFilter;
    
    // Filter based on archive view mode
    const matchesArchiveView = showArchived 
      ? ((goal as any).archived === true) // Show only archived goals
      : ((goal as any).archived !== true); // Show only non-archived goals
    
    return matchesSearch && matchesStatus && matchesPriority && matchesArchiveView;
  }) || [];

  // Count completed goals that are not archived
  const completedGoalsCount = goals?.filter(goal => goal.status === 'completed' && !(goal as any).archived).length || 0;

  const getStatusOption = (status: string) => statusOptions.find(opt => opt.value === status) || statusOptions[0];
  const getPriorityOption = (priority: string) => priorityOptions.find(opt => opt.value === priority) || priorityOptions[0];

  const getAssigneeName = (assigneeId: string | null) => {
    if (!assigneeId) return "Unassigned";
    const assignee = teamMembers?.find(member => member.id === assigneeId);
    return assignee ? assignee.name : "Unknown User";
  };

  // Set default target date to today if not set
  const defaultTargetDate = quickGoalTargetDate || format(new Date(), 'yyyy-MM-dd');

  // Set default assignee to current user
  const defaultAssignee = quickGoalAssignee === "unassigned" ? (user?.id || "unassigned") : quickGoalAssignee;

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar 
        user={user} 
        teams={teams || []} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={handleTeamChange}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          onNewItem={() => {}} 
          teams={teams || []}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
        />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="w-full space-y-4 sm:space-y-6">
            {selectedTeamId ? (
              <div className="space-y-6">
                {/* Title at the very top */}
                <div className="border-b border-border pb-4">
                  <h1 className="text-3xl sm:text-4xl font-bold text-foreground flex items-center gap-3">
                    <Target className="h-8 w-8 text-cyan-500" />
                    Goals
                  </h1>
                  <div className="flex items-center justify-between mt-3">
                    <p className="text-muted-foreground text-base">
                      Track team objectives and progress
                    </p>
                    <div className="flex items-center space-x-4">
                      <div className="flex items-center space-x-2 text-muted-foreground">
                        <Target className="h-5 w-5" />
                        <span className="text-sm font-medium">
                          {showArchived ? 'Archived: ' : ''}{filteredGoals.length} goal{filteredGoals.length !== 1 ? 's' : ''}
                        </span>
                      </div>
                      
                      <div className="flex items-center space-x-3">
                        {!showArchived && completedGoalsCount > 0 && (
                          <Button
                            onClick={() => archiveCompletedGoalsMutation.mutate()}
                            disabled={archiveCompletedGoalsMutation.isPending}
                            variant="outline"
                            size="sm"
                            className="text-xs"
                            data-testid="button-archive-completed-goals"
                          >
                            {archiveCompletedGoalsMutation.isPending ? 'Archiving...' : `Archive ${completedGoalsCount} Completed`}
                          </Button>
                        )}
                        
                        <div className="flex items-center space-x-2">
                          <label htmlFor="goal-archive-toggle" className="text-sm text-muted-foreground cursor-pointer">
                            Show Archived
                          </label>
                          <input
                            id="goal-archive-toggle"
                            type="checkbox"
                            checked={showArchived}
                            onChange={(e) => setShowArchived(e.target.checked)}
                            className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 focus:ring-2 cursor-pointer"
                            data-testid="toggle-show-archived-goals"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

        {/* Search and Filters */}
        <div className="flex flex-col sm:flex-row gap-4 bg-card p-4 rounded-lg border">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
            <Input
              placeholder="Search goals..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
              data-testid="input-search-goals"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full sm:w-48" data-testid="select-status-filter">
              <SelectValue placeholder="All Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              {statusOptions.map(option => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger className="w-full sm:w-48" data-testid="select-priority-filter">
              <SelectValue placeholder="All Level" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Level</SelectItem>
              {priorityOptions.map(option => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Quick Goal Creation */}
        {!showArchived && (
          <Card className="border-dashed border-2 border-muted-foreground/20 bg-muted/10 hover:bg-muted/20 transition-colors">
            <CardContent className="p-6">
              <div className="flex flex-col gap-4">
                <div className="flex items-center space-x-2 text-muted-foreground">
                  <Plus className="h-4 w-4" />
                  <span className="text-sm font-medium">Quick Goal</span>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                  <div className="lg:col-span-2">
                    <Input
                      placeholder="Goal title..."
                      value={quickGoalTitle}
                      onChange={(e) => setQuickGoalTitle(e.target.value)}
                      data-testid="input-quick-goal-title"
                      onKeyPress={(e) => {
                        if (e.key === 'Enter') {
                          handleCreateGoal();
                        }
                      }}
                    />
                  </div>
                  
                  <Select value={defaultAssignee} onValueChange={setQuickGoalAssignee}>
                    <SelectTrigger data-testid="select-quick-goal-assignee">
                      <SelectValue placeholder="Assignee" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unassigned">Unassigned</SelectItem>
                      {teamMembers?.map(member => (
                        <SelectItem key={member.id} value={member.id}>
                          {member.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  
                  <Select value={quickGoalPriority} onValueChange={setQuickGoalPriority}>
                    <SelectTrigger data-testid="select-quick-goal-priority">
                      <SelectValue placeholder="Priority" />
                    </SelectTrigger>
                    <SelectContent>
                      {priorityOptions.map(option => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <div className="flex items-center space-x-2">
                    <Input
                      type="date"
                      value={quickGoalTargetDate}
                      onChange={(e) => setQuickGoalTargetDate(e.target.value)}
                      data-testid="input-quick-goal-target-date"
                      className="flex-1"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button 
                    onClick={handleCreateGoal}
                    disabled={createGoalMutation.isPending}
                    data-testid="button-create-goal"
                    className="min-w-24"
                  >
                    {createGoalMutation.isPending ? "Creating..." : "Create Goal"}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Goals List */}
        <div className="space-y-4">
          {filteredGoals.length === 0 ? (
            <div className="text-center py-12">
              <Target className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-muted-foreground">
                {showArchived ? 'No archived goals' : 'No goals yet'}
              </h3>
              <p className="text-sm text-muted-foreground">
                {showArchived 
                  ? 'Completed goals will appear here after being archived.' 
                  : 'Create your first goal to start tracking team objectives.'
                }
              </p>
            </div>
          ) : (
            filteredGoals.map((goal) => {
              const statusOption = getStatusOption(goal.status || "on_track");
              const priorityOption = getPriorityOption((goal as any).priority || "personal");
              
              return (
                <Card key={goal.id} className={`hover:shadow-lg transition-all duration-200 border-l-4 ${
                  goal.status === 'off_track' 
                    ? 'border-l-red-500 border-2 border-red-500 shadow-red-500/50 shadow-xl animate-pulse ring-2 ring-red-500/30 ring-offset-2 ring-offset-background' 
                    : goal.status === 'completed'
                    ? 'border-l-green-500/50 hover:border-l-green-500'
                    : goal.status === 'failed'
                    ? 'border-l-red-500/50 hover:border-l-red-500'
                    : 'border-l-cyan-500/30 hover:border-l-cyan-500'
                }`} data-testid={`card-goal-${goal.id}`}>
                  <CardHeader className="pb-4">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <h3 className="font-semibold text-xl text-foreground" data-testid={`text-goal-title-${goal.id}`}>
                                {goal.title}
                              </h3>
                              {selectedTeamId === "ALL" && (
                                <Badge 
                                  variant="outline" 
                                  className="text-xs px-2 py-0.5 font-medium border-primary/30 text-primary bg-primary/5"
                                  data-testid={`badge-goal-team-${goal.id}`}
                                >
                                  {teams?.find(team => team.id === goal.teamId)?.name || 'Unknown Team'}
                                </Badge>
                              )}
                            </div>
                          </div>
                          <Badge 
                            className={`${statusOption.color} ${statusOption.textColor} text-xs px-3 py-1.5 font-medium border border-opacity-20 rounded-full`}
                            data-testid={`badge-goal-status-${goal.id}`}
                          >
                            {statusOption.label}
                          </Badge>
                        </div>
                        {goal.description && (
                          <p className="text-muted-foreground text-base leading-relaxed mb-4" data-testid={`text-goal-description-${goal.id}`}>
                            {goal.description}
                          </p>
                        )}
                      </div>
                      
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setLocation(`/goals/${goal.id}`)}
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-cyan-500"
                          data-testid={`button-view-goal-${goal.id}`}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {!showArchived && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => deleteGoalMutation.mutate(goal.id)}
                            className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                            data-testid={`button-delete-goal-${goal.id}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0 border-t bg-muted/5">
                    <div className="flex flex-wrap items-center gap-6 text-sm py-3">
                      {/* Status - Prominent Display */}
                      <div className={`flex items-center space-x-3 px-4 py-3 rounded-lg border-2 ${statusOption.value === 'off_track' 
                        ? 'bg-gradient-to-r from-red-50 to-orange-50 dark:from-red-950/30 dark:to-orange-950/30 border-red-300 dark:border-red-700 shadow-lg' 
                        : statusOption.value === 'completed'
                        ? 'bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-950/30 dark:to-emerald-950/30 border-green-300 dark:border-green-700'
                        : statusOption.value === 'failed'
                        ? 'bg-gradient-to-r from-red-50 to-rose-50 dark:from-red-950/30 dark:to-rose-950/30 border-red-300 dark:border-red-700'
                        : 'bg-gradient-to-r from-cyan-50 to-blue-50 dark:from-cyan-950/30 dark:to-blue-950/30 border-cyan-300 dark:border-cyan-700'
                      }`}>
                        <div className={`p-2 rounded-full ${statusOption.value === 'off_track' 
                          ? 'bg-red-100 dark:bg-red-900' 
                          : statusOption.value === 'completed'
                          ? 'bg-green-100 dark:bg-green-900'
                          : statusOption.value === 'failed'
                          ? 'bg-red-100 dark:bg-red-900'
                          : 'bg-cyan-100 dark:bg-cyan-900'
                        }`}>
                          {statusOption.value === 'off_track' && (
                            <Circle className="h-6 w-6 text-red-600 dark:text-red-400 animate-pulse" />
                          )}
                          {statusOption.value === 'completed' && (
                            <CheckCircle2 className="h-6 w-6 text-green-600 dark:text-green-400" />
                          )}
                          {statusOption.value === 'failed' && (
                            <Circle className="h-6 w-6 text-red-600 dark:text-red-400" />
                          )}
                          {(statusOption.value === 'on_track' || statusOption.value === 'archived') && (
                            <Circle className="h-6 w-6 text-cyan-600 dark:text-cyan-400" />
                          )}
                        </div>
                        <div className="flex-1">
                          <div className={`text-sm font-bold mb-1 ${statusOption.value === 'off_track' 
                            ? 'text-red-900 dark:text-red-100' 
                            : statusOption.value === 'completed'
                            ? 'text-green-900 dark:text-green-100'
                            : statusOption.value === 'failed'
                            ? 'text-red-900 dark:text-red-100'
                            : 'text-cyan-900 dark:text-cyan-100'
                          }`}>
                            Goal Status
                          </div>
                          {!showArchived ? (
                            <Select 
                              value={goal.status || "on_track"}
                              onValueChange={(value) => updateGoalStatusMutation.mutate({ goalId: goal.id, status: value })}
                            >
                              <SelectTrigger className={`h-auto min-h-0 p-0 border-none shadow-none bg-transparent font-bold text-lg ${statusOption.value === 'off_track' 
                                ? 'text-red-700 dark:text-red-300 hover:bg-red-100/50 dark:hover:bg-red-900/50' 
                                : statusOption.value === 'completed'
                                ? 'text-green-700 dark:text-green-300 hover:bg-green-100/50 dark:hover:bg-green-900/50'
                                : statusOption.value === 'failed'
                                ? 'text-red-700 dark:text-red-300 hover:bg-red-100/50 dark:hover:bg-red-900/50'
                                : 'text-cyan-700 dark:text-cyan-300 hover:bg-cyan-100/50 dark:hover:bg-cyan-900/50'
                              }`} data-testid={`select-goal-status-${goal.id}`}>
                                <div className="text-left">
                                  <div className={`font-bold text-lg ${statusOption.value === 'off_track' ? 'animate-pulse' : ''}`}>
                                    {statusOption.label}
                                    {statusOption.value === 'off_track' && <span className="ml-2 text-red-600">⚠️</span>}
                                  </div>
                                </div>
                              </SelectTrigger>
                              <SelectContent>
                                {statusOptions.map(option => (
                                  <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <div className={`font-bold text-lg ${statusOption.value === 'off_track' 
                              ? 'text-red-700 dark:text-red-300' 
                              : statusOption.value === 'completed'
                              ? 'text-green-700 dark:text-green-300'
                              : statusOption.value === 'failed'
                              ? 'text-red-700 dark:text-red-300'
                              : 'text-cyan-700 dark:text-cyan-300'
                            }`}>
                              {statusOption.label}
                              {statusOption.value === 'off_track' && <span className="ml-2 text-red-600">⚠️</span>}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Priority Inline Edit */}
                      <div className="flex items-center space-x-2">
                        {!showArchived ? (
                          <Select 
                            value={(goal as any).priority || "personal"}
                            onValueChange={(value) => updateGoalPriorityMutation.mutate({ goalId: goal.id, priority: value })}
                          >
                            <SelectTrigger className="w-auto h-auto p-0 border-0 bg-transparent hover:bg-muted/50 focus:ring-0">
                              <Badge 
                                className={`${priorityOption.color} ${priorityOption.textColor} text-xs cursor-pointer hover:opacity-80 transition-opacity font-medium border border-opacity-20 rounded-full`}
                                data-testid={`badge-goal-priority-${goal.id}`}
                              >
                                {priorityOption.label}
                              </Badge>
                            </SelectTrigger>
                            <SelectContent>
                              {priorityOptions.map(option => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge 
                            className={`${priorityOption.color} ${priorityOption.textColor} text-xs font-medium border border-opacity-20 rounded-full`}
                            data-testid={`badge-goal-priority-${goal.id}`}
                          >
                            {priorityOption.label}
                          </Badge>
                        )}
                      </div>

                      {/* Goal Owner - Prominent Display */}
                      <div className="flex items-center space-x-3 bg-gradient-to-r from-blue-50 to-cyan-50 dark:from-blue-950/30 dark:to-cyan-950/30 px-4 py-3 rounded-lg border border-blue-200/50 dark:border-blue-800/50">
                        <div className="flex items-center space-x-3">
                          {goal.assigneeId ? (
                            <>
                              <Avatar className="h-10 w-10 ring-2 ring-blue-200 dark:ring-blue-800">
                                <AvatarImage 
                                  src={`/api/avatar/${goal.assigneeId}`} 
                                  alt={getAssigneeName(goal.assigneeId)} 
                                  data-testid={`img-avatar-${goal.assigneeId}`}
                                />
                                <AvatarFallback className="bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 font-semibold">
                                  {getAssigneeName(goal.assigneeId)?.substring(0, 2).toUpperCase() || 'UN'}
                                </AvatarFallback>
                              </Avatar>
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-semibold text-blue-900 dark:text-blue-100" data-testid={`text-goal-owner-${goal.id}`}>
                                  Goal Owner
                                </div>
                                {!showArchived ? (
                                  <Select 
                                    value={goal.assigneeId || "unassigned"}
                                    onValueChange={(value) => updateGoalAssigneeMutation.mutate({ 
                                      goalId: goal.id, 
                                      assigneeId: value === "unassigned" ? null : value 
                                    })}
                                  >
                                    <SelectTrigger className="h-auto min-h-0 p-0 border-none shadow-none bg-transparent hover:bg-blue-100/50 dark:hover:bg-blue-900/50 font-medium text-blue-800 dark:text-blue-200" data-testid={`select-goal-assignee-${goal.id}`}>
                                      <div className="text-left min-w-0">
                                        <div className="font-medium truncate">{getAssigneeName(goal.assigneeId)}</div>
                                      </div>
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="unassigned">Unassigned</SelectItem>
                                      {teamMembers?.map(member => (
                                        <SelectItem key={member.id} value={member.id}>
                                          {member.name}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                ) : (
                                  <div className="font-medium text-blue-800 dark:text-blue-200">
                                    {getAssigneeName(goal.assigneeId)}
                                  </div>
                                )}
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="h-10 w-10 rounded-full bg-gray-200 dark:bg-gray-700 flex items-center justify-center" data-testid="img-avatar-unassigned">
                                <UserIcon className="h-5 w-5 text-gray-400" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-semibold text-gray-700 dark:text-gray-300" data-testid={`text-goal-owner-${goal.id}`}>
                                  Goal Owner
                                </div>
                                {!showArchived ? (
                                  <Select 
                                    value="unassigned"
                                    onValueChange={(value) => updateGoalAssigneeMutation.mutate({ 
                                      goalId: goal.id, 
                                      assigneeId: value === "unassigned" ? null : value 
                                    })}
                                  >
                                    <SelectTrigger className="h-auto min-h-0 p-0 border-none shadow-none bg-transparent hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400" data-testid={`select-goal-assignee-${goal.id}`}>
                                      <div className="text-left italic">
                                        Unassigned
                                      </div>
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="unassigned">Unassigned</SelectItem>
                                      {teamMembers?.map(member => (
                                        <SelectItem key={member.id} value={member.id}>
                                          {member.name}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                ) : (
                                  <div className="text-gray-600 dark:text-gray-400 italic">
                                    Unassigned
                                  </div>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Target Date Inline Edit */}
                      <div className="flex items-center space-x-2">
                        <Calendar className="h-4 w-4 text-muted-foreground" />
                        {!showArchived ? (
                          <input
                            type="date"
                            value={goal.dueDate ? format(new Date(goal.dueDate), 'yyyy-MM-dd') : ""}
                            onChange={(e) => updateGoalTargetDateMutation.mutate({ 
                              goalId: goal.id, 
                              dueDate: e.target.value || null 
                            })}
                            className="h-7 text-xs border-none shadow-none p-1 hover:bg-muted rounded bg-transparent"
                            data-testid={`input-goal-target-date-${goal.id}`}
                          />
                        ) : (
                          <span className="text-muted-foreground">
                            {goal.dueDate ? format(new Date(goal.dueDate), 'MMM dd, yyyy') : 'No target date'}
                          </span>
                        )}
                      </div>

                      {/* Milestone Progress */}
                      {goal.milestones && goal.milestones.length > 0 && (
                        <div className="border-t pt-4 mt-4">
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                              <Target className="h-4 w-4 text-purple-500" />
                              <span className="text-sm font-medium text-purple-700 dark:text-purple-300">
                                {goal.milestones.filter(m => m.completed).length} of {goal.milestones.length} Complete
                              </span>
                              <span className="text-xs text-muted-foreground">
                                ({Math.round((goal.milestones.filter(m => m.completed).length / goal.milestones.length) * 100)}% progress)
                              </span>
                            </div>
                            <span className="text-xs text-muted-foreground">
                              {goal.milestones.length - goal.milestones.filter(m => m.completed).length} remaining
                            </span>
                          </div>

                          {/* Horizontal Milestone Timeline */}
                          <div className="relative overflow-x-auto">
                            {(() => {
                              // Sort milestones by due date (earliest to latest)
                              const sortedMilestones = goal.milestones.slice().sort((a, b) => {
                                // Sort by due date, putting milestones without due dates last
                                if (!a.dueDate && !b.dueDate) return 0;
                                if (!a.dueDate) return 1;
                                if (!b.dueDate) return -1;
                                return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
                              });

                              return (
                                <div className="flex items-center gap-3 min-w-max pb-2" style={{ minWidth: `${Math.max(300, sortedMilestones.length * 120)}px` }}>
                                  {sortedMilestones.map((milestone, index) => (
                                    <div key={milestone.id} className="flex items-center">
                                      {/* Milestone Node */}
                                      <div className="flex flex-col items-center relative">
                                        <div className={`
                                          w-8 h-8 rounded-full border-2 flex items-center justify-center transition-all duration-300
                                          ${milestone.completed 
                                            ? 'bg-green-500 border-green-500 text-white shadow-md' 
                                            : 'bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-400'
                                          }
                                        `}>
                                          {milestone.completed ? (
                                            <CheckCircle2 className="h-4 w-4" />
                                          ) : (
                                            <Circle className="h-3 w-3" />
                                          )}
                                        </div>

                                        {/* Milestone Info */}
                                        <div className="mt-2 text-center max-w-[100px]">
                                          <div className={`text-xs font-medium truncate ${
                                            milestone.completed 
                                              ? 'text-green-700 dark:text-green-300' 
                                              : 'text-gray-900 dark:text-gray-100'
                                          }`} title={milestone.title}>
                                            {milestone.title}
                                          </div>
                                          {milestone.dueDate && (
                                            <div className="text-xs text-muted-foreground mt-0.5">
                                              {format(new Date(milestone.dueDate), 'MMM d')}
                                            </div>
                                          )}
                                        </div>
                                      </div>

                                      {/* Connection Line */}
                                      {index < sortedMilestones.length - 1 && (
                                        <div className="w-16 h-0.5 mx-2 relative">
                                          <div className="absolute inset-0 bg-gray-200 dark:bg-gray-700 rounded-full"></div>
                                          <div 
                                            className={`absolute inset-0 rounded-full transition-all duration-500 ${
                                              milestone.completed 
                                                ? 'bg-gradient-to-r from-green-400 to-purple-400' 
                                                : 'bg-gray-200 dark:bg-gray-700'
                                            }`}
                                            style={{ 
                                              width: milestone.completed ? '100%' : '0%'
                                            }}
                                          ></div>
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <Target className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
                  <h2 className="text-xl font-semibold text-card-foreground mb-2">Select a Team</h2>
                  <p className="text-muted-foreground">Choose a team from the sidebar to manage goals</p>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
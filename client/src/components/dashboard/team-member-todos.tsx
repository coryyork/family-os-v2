import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Settings, User, Calendar, CheckCircle2, Circle, Target, FolderOpen, AlertTriangle, TrendingUp } from "lucide-react";
import { format } from "date-fns";
import { apiRequest } from "@/lib/queryClient";
import type { Todo, User as UserType, TeamMember, DashboardPreferences } from "@shared/schema";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";

type TeammateWithStats = UserType & {
  stats: {
    pendingTodos: number;
    openProjects: number;
    openIssues: number;
    completedTodos: number;
  }
};
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loader2 } from "lucide-react";

interface TeamMemberTodosProps {
  teamId: string;
}

export default function TeamMemberTodos({ teamId }: TeamMemberTodosProps) {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const queryClient = useQueryClient();

  // Get dashboard preferences
  const { data: preferences } = useQuery<DashboardPreferences>({
    queryKey: ["/api/dashboard/preferences"],
  });

  // Get all teammates (users who share any team with current user)
  const { data: teamMembers } = useQuery<TeammateWithStats[]>({
    queryKey: ["/api/dashboard/teammates"],
  });

  // Get todos for selected team members
  const selectedMemberIds = preferences?.selectedTeamMemberIds || [];
  const { data: todos, isLoading: todosLoading } = useQuery<Todo[]>({
    queryKey: ["/api/dashboard/team-todos", selectedMemberIds],
    enabled: selectedMemberIds.length > 0,
  });

  // Update preferences mutation
  const updatePreferencesMutation = useMutation({
    mutationFn: async (preferences: { selectedTeamMemberIds: string[] }) => {
      const response = await fetch("/api/dashboard/preferences", {
        method: "PUT",
        body: JSON.stringify(preferences),
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        throw new Error('Failed to update preferences');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/preferences"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/team-todos"] });
      setIsSettingsOpen(false);
    },
  });

  const handleMemberToggle = (memberId: string, checked: boolean) => {
    const currentSelected = preferences?.selectedTeamMemberIds || [];
    const newSelected = checked
      ? [...currentSelected, memberId]
      : currentSelected.filter(id => id !== memberId);
    
    updatePreferencesMutation.mutate({ selectedTeamMemberIds: newSelected });
  };

  // Group todos by assignee
  const todosByMember = todos?.reduce((acc, todo) => {
    const assigneeId = todo.assigneeId;
    if (!assigneeId) return acc;
    
    if (!acc[assigneeId]) {
      acc[assigneeId] = [];
    }
    acc[assigneeId].push(todo);
    return acc;
  }, {} as Record<string, Todo[]>) || {};

  const selectedMembers = teamMembers?.filter(member => 
    selectedMemberIds.includes(member.id)
  ) || [];

  return (
    <Card className="h-fit" data-testid="card-team-member-todos">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-lg font-medium flex items-center gap-2">
          <User className="h-5 w-5" />
          Team Member Todos
        </CardTitle>
        <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" data-testid="button-settings">
              <Settings className="h-4 w-4" />
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Select Team Members</DialogTitle>
            </DialogHeader>
            <ScrollArea className="max-h-96">
              <div className="space-y-4" data-testid="list-team-members">
                {teamMembers?.map((member) => (
                  <div key={member.id} className="flex items-center space-x-2">
                    <Checkbox
                      id={member.id}
                      checked={selectedMemberIds.includes(member.id)}
                      onCheckedChange={(checked) =>
                        handleMemberToggle(member.id, checked as boolean)
                      }
                      data-testid={`checkbox-member-${member.id}`}
                    />
                    <label
                      htmlFor={member.id}
                      className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                    >
                      {member.username}
                    </label>
                    <Badge variant="secondary" className="text-xs">
                      Member
                    </Badge>
                  </div>
                ))}
              </div>
            </ScrollArea>
            {updatePreferencesMutation.isPending && (
              <div className="flex items-center justify-center py-4">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
            )}
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {selectedMembers.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground" data-testid="text-no-members">
            <User className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>No team members selected</p>
            <p className="text-sm">Click the settings button to select team members</p>
          </div>
        ) : todosLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="list-member-todos">
            {selectedMembers.map((member) => {
              const memberTodos = todosByMember[member.id] || [];
              const stats = member.stats || {
                pendingTodos: 0,
                openProjects: 0,
                openIssues: 0,
                completedTodos: 0
              };
              const totalTasks = stats.pendingTodos + stats.completedTodos;
              const completionRate = totalTasks > 0 ? (stats.completedTodos / totalTasks) * 100 : 0;
              
              return (
                <Card key={member.id} className="p-4 hover:shadow-lg transition-shadow" data-testid={`player-card-${member.id}`}>
                  {/* Profile Header */}
                  <div className="flex items-center gap-3 mb-4">
                    <Avatar className="h-12 w-12">
                      <AvatarImage src={`/api/avatar/${member.id}`} alt={member.name} />
                      <AvatarFallback className="bg-primary/10 text-primary font-medium">
                        {member.name.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-sm truncate" data-testid={`text-member-name-${member.id}`}>
                        {member.name}
                      </h3>
                      <p className="text-xs text-muted-foreground truncate">
                        {member.username}
                      </p>
                    </div>
                  </div>

                  {/* Progress Overview */}
                  <div className="mb-4">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-muted-foreground">Task Completion</span>
                      <span className="font-medium">{Math.round(completionRate)}%</span>
                    </div>
                    <Progress value={completionRate} className="h-2" />
                  </div>

                  {/* Stats Grid */}
                  <div className="grid grid-cols-2 gap-2 mb-4">
                    <div className="flex items-center gap-2 p-2 bg-blue-50 dark:bg-blue-950/20 rounded-lg">
                      <Target className="h-4 w-4 text-blue-600" />
                      <div>
                        <p className="text-xs font-medium text-blue-700 dark:text-blue-400">{stats.pendingTodos}</p>
                        <p className="text-xs text-blue-600 dark:text-blue-500">Todos</p>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-2 p-2 bg-purple-50 dark:bg-purple-950/20 rounded-lg">
                      <FolderOpen className="h-4 w-4 text-purple-600" />
                      <div>
                        <p className="text-xs font-medium text-purple-700 dark:text-purple-400">{stats.openProjects}</p>
                        <p className="text-xs text-purple-600 dark:text-purple-500">Projects</p>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-2 p-2 bg-orange-50 dark:bg-orange-950/20 rounded-lg">
                      <AlertTriangle className="h-4 w-4 text-orange-600" />
                      <div>
                        <p className="text-xs font-medium text-orange-700 dark:text-orange-400">{stats.openIssues}</p>
                        <p className="text-xs text-orange-600 dark:text-orange-500">Issues</p>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-2 p-2 bg-green-50 dark:bg-green-950/20 rounded-lg">
                      <TrendingUp className="h-4 w-4 text-green-600" />
                      <div>
                        <p className="text-xs font-medium text-green-700 dark:text-green-400">{stats.completedTodos}</p>
                        <p className="text-xs text-green-600 dark:text-green-500">Done</p>
                      </div>
                    </div>
                  </div>

                  {/* Recent Todos */}
                  <div>
                    <h4 className="text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wide">
                      Recent Tasks
                    </h4>
                    {memberTodos.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic" data-testid={`text-no-todos-${member.id}`}>
                        All caught up! ✨
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {memberTodos.slice(0, 2).map((todo) => (
                          <div key={todo.id} className="flex items-start gap-2 p-2 bg-muted/30 rounded" data-testid={`todo-item-${todo.id}`}>
                            {todo.completed ? (
                              <CheckCircle2 className="h-3 w-3 text-green-500 mt-0.5 flex-shrink-0" />
                            ) : (
                              <Circle className="h-3 w-3 text-muted-foreground mt-0.5 flex-shrink-0" />
                            )}
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-medium leading-tight line-clamp-1">
                                {todo.title}
                              </p>
                              {todo.dueDate && (
                                <p className="text-xs text-muted-foreground mt-0.5">
                                  Due {format(new Date(todo.dueDate), "MMM d")}
                                </p>
                              )}
                            </div>
                          </div>
                        ))}
                        {memberTodos.length > 2 && (
                          <p className="text-xs text-muted-foreground text-center py-1" data-testid={`text-more-todos-${member.id}`}>
                            +{memberTodos.length - 2} more tasks
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
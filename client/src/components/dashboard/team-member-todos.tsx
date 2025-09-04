import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Settings, User, Calendar, CheckCircle2, Circle } from "lucide-react";
import { format } from "date-fns";
import { apiRequest } from "@/lib/queryClient";
import type { Todo, User as UserType, TeamMember, DashboardPreferences } from "@shared/schema";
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

  // Get team members
  const { data: teamMembers } = useQuery<(TeamMember & { user: UserType })[]>({
    queryKey: ["/api/teams", teamId, "members"],
    enabled: !!teamId,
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
    selectedMemberIds.includes(member.user.id)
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
                      id={member.user.id}
                      checked={selectedMemberIds.includes(member.user.id)}
                      onCheckedChange={(checked) =>
                        handleMemberToggle(member.user.id, checked as boolean)
                      }
                      data-testid={`checkbox-member-${member.user.id}`}
                    />
                    <label
                      htmlFor={member.user.id}
                      className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                    >
                      {member.user.username}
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
          <div className="space-y-6" data-testid="list-member-todos">
            {selectedMembers.map((member) => {
              const memberTodos = todosByMember[member.user.id] || [];
              return (
                <div key={member.user.id} className="space-y-2">
                  <div className="flex items-center gap-2 pb-2 border-b">
                    <User className="h-4 w-4" />
                    <h4 className="font-medium" data-testid={`text-member-name-${member.user.id}`}>
                      {member.user.username}
                    </h4>
                    <Badge variant="outline" className="text-xs">
                      {memberTodos.length} todos
                    </Badge>
                  </div>
                  {memberTodos.length === 0 ? (
                    <p className="text-sm text-muted-foreground pl-6" data-testid={`text-no-todos-${member.user.id}`}>
                      No pending todos
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {memberTodos.slice(0, 3).map((todo) => (
                        <div key={todo.id} className="flex items-start gap-3 pl-6" data-testid={`todo-item-${todo.id}`}>
                          {todo.completed ? (
                            <CheckCircle2 className="h-4 w-4 text-green-500 mt-0.5" />
                          ) : (
                            <Circle className="h-4 w-4 text-muted-foreground mt-0.5" />
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium leading-tight">
                              {todo.title}
                            </p>
                            {todo.description && (
                              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                                {todo.description}
                              </p>
                            )}
                            {todo.dueDate && (
                              <div className="flex items-center gap-1 mt-1">
                                <Calendar className="h-3 w-3 text-muted-foreground" />
                                <span className="text-xs text-muted-foreground">
                                  {format(new Date(todo.dueDate), "MMM d")}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                      {memberTodos.length > 3 && (
                        <p className="text-xs text-muted-foreground pl-6" data-testid={`text-more-todos-${member.user.id}`}>
                          +{memberTodos.length - 3} more todos
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
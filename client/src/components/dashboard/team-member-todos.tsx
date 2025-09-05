import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Settings, User, Calendar, CheckCircle2, Circle, Target, FolderOpen, AlertTriangle, TrendingUp, Zap, Cpu, Activity, CheckCheck, Plus, Send, Clock, AlertCircle, Users } from "lucide-react";
import { format, isToday, isYesterday, formatDistanceToNow } from "date-fns";
import { apiRequest } from "@/lib/queryClient";
import type { Todo, User as UserType, TeamMember, DashboardPreferences } from "@shared/schema";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";

type TeammateWithStats = UserType & {
  stats: {
    pendingTodos: number;
    openProjects: number;
    openIssues: number;
    completedTodos: number;
    goalsOnTrack: number;
    goalsOffTrack: number;
    goalsCompleted: number;
    goalCompletionRate: number;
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
  const [quickTodoForm, setQuickTodoForm] = useState<{ memberId: string | null; isOpen: boolean }>({ memberId: null, isOpen: false });
  const [todoTitle, setTodoTitle] = useState("");
  const [todoDescription, setTodoDescription] = useState("");
  const [todoDueDate, setTodoDueDate] = useState("");
  const [quickAddTodo, setQuickAddTodo] = useState("");
  const [quickAddDueDate, setQuickAddDueDate] = useState("");
  const [showQuickAddForMember, setShowQuickAddForMember] = useState<string | null>(null);
  const [todosToShow, setTodosToShow] = useState<Record<string, number>>({});
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null);
  const [editingDueDate, setEditingDueDate] = useState("");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [selectedTime, setSelectedTime] = useState("");
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const queryClient = useQueryClient();

  // Get dashboard preferences
  const { data: preferences } = useQuery<DashboardPreferences>({
    queryKey: ["/api/dashboard/preferences"],
  });

  // Get all teammates (users who share any team with current user)
  const { data: teamMembers } = useQuery<TeammateWithStats[]>({
    queryKey: ["/api/dashboard/teammates"],
  });

  // Get current user's teams for smart defaults
  const { data: userTeams } = useQuery({
    queryKey: ["/api/teams"],
  });

  // Get todos for selected team members
  const selectedMemberIds = preferences?.selectedTeamMemberIds || [];
  const { data: todos, isLoading: todosLoading } = useQuery<Todo[]>({
    queryKey: ["/api/dashboard/team-todos", selectedMemberIds],
    queryFn: async () => {
      if (selectedMemberIds.length === 0) return [];
      const params = new URLSearchParams();
      selectedMemberIds.forEach(id => params.append('userIds[]', id));
      const response = await fetch(`/api/dashboard/team-todos?${params}`);
      if (!response.ok) throw new Error('Failed to fetch todos');
      return response.json();
    },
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

  const createTodoMutation = useMutation({
    mutationFn: async (todoData: { title: string; description?: string; assigneeId: string; teamId: string; dueDate?: string }) => {
      const response = await fetch("/api/todos", {
        method: "POST",
        body: JSON.stringify(todoData),
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        throw new Error('Failed to create todo');
      }
      return response.json();
    },
    onSuccess: () => {
      // Force refetch teammates to get updated stats
      queryClient.removeQueries({ queryKey: ["/api/dashboard/teammates"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/team-todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
      setQuickTodoForm({ memberId: null, isOpen: false });
      setTodoTitle("");
      setTodoDescription("");
      setTodoDueDate("");
    },
  });

  const handleMemberToggle = (memberId: string, checked: boolean) => {
    const currentSelected = preferences?.selectedTeamMemberIds || [];
    const newSelected = checked
      ? [...currentSelected, memberId]
      : currentSelected.filter(id => id !== memberId);
    
    updatePreferencesMutation.mutate({ selectedTeamMemberIds: newSelected });
  };

  const handleQuickTodo = (memberId: string) => {
    setQuickTodoForm({ memberId, isOpen: true });
  };

  const handleSubmitQuickTodo = () => {
    if (!todoTitle.trim() || !quickTodoForm.memberId) return;
    
    createTodoMutation.mutate({
      title: todoTitle.trim(),
      description: todoDescription.trim() || undefined,
      assigneeId: quickTodoForm.memberId,
      teamId: teamId,
      dueDate: todoDueDate ? new Date(todoDueDate).toISOString() : undefined,
    });
  };

  const handleQuickAddTodo = (memberId: string) => {
    if (!quickAddTodo.trim()) return;
    
    createTodoMutation.mutate({
      title: quickAddTodo.trim(),
      assigneeId: memberId, // Use the specific member ID
      teamId: teamId,
      dueDate: quickAddDueDate ? new Date(quickAddDueDate).toISOString() : undefined,
    });
    
    setQuickAddTodo("");
    setQuickAddDueDate("");
    setShowQuickAddForMember(null);
  };

  const handleShowMoreTodos = (memberId: string) => {
    const currentShowing = todosToShow[memberId] || 2;
    setTodosToShow(prev => ({
      ...prev,
      [memberId]: currentShowing + 5
    }));
  };


  const updateTodoMutation = useMutation({
    mutationFn: async ({ todoId, updates }: { todoId: string; updates: { dueDate?: string | null } }) => {
      const response = await fetch(`/api/todos/${todoId}`, {
        method: "PATCH",
        body: JSON.stringify(updates),
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        throw new Error('Failed to update todo');
      }
      return response.json();
    },
    onSuccess: (updatedTodo) => {
      // Update the specific todo in cache without full refresh
      queryClient.setQueryData(["/api/dashboard/team-todos"], (oldData: any) => {
        if (!oldData) return oldData;
        return oldData.map((todo: any) => 
          todo.id === updatedTodo.id ? updatedTodo : todo
        );
      });
      
      queryClient.setQueryData(["/api/dashboard/teammates"], (oldData: any) => {
        if (!oldData) return oldData;
        return oldData.map((member: any) => ({
          ...member,
          todos: member.todos?.map((todo: any) => 
            todo.id === updatedTodo.id ? updatedTodo : todo
          ) || []
        }));
      });
      
      setEditingTodoId(null);
      setEditingDueDate("");
    },
  });

  const toggleTodoMutation = useMutation({
    mutationFn: async ({ todoId, completed }: { todoId: string; completed: boolean }) => {
      const response = await fetch(`/api/todos/${todoId}`, {
        method: "PATCH",
        body: JSON.stringify({ completed }),
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        throw new Error('Failed to toggle todo');
      }
      return response.json();
    },
    onSuccess: (updatedTodo) => {
      // Update the specific todo in cache without full refresh
      queryClient.setQueryData(["/api/dashboard/team-todos"], (oldData: any) => {
        if (!oldData) return oldData;
        return oldData.map((todo: any) => 
          todo.id === updatedTodo.id ? updatedTodo : todo
        );
      });
      
      queryClient.setQueryData(["/api/dashboard/teammates"], (oldData: any) => {
        if (!oldData) return oldData;
        return oldData.map((member: any) => ({
          ...member,
          todos: member.todos?.map((todo: any) => 
            todo.id === updatedTodo.id ? updatedTodo : todo
          ) || []
        }));
      });
    },
  });

  const handleStartEditDate = (todoId: string, currentDueDate: string | null) => {
    setEditingTodoId(todoId);
    if (currentDueDate) {
      const date = new Date(currentDueDate);
      setSelectedDate(date);
      setSelectedTime(format(date, "HH:mm"));
    } else {
      setSelectedDate(new Date());
      setSelectedTime("09:00");
    }
    setIsDatePickerOpen(true);
  };

  const handleSaveDueDate = () => {
    if (!editingTodoId) return;
    
    const updates: { dueDate?: string | null } = {};
    if (selectedDate && selectedTime) {
      const [hours, minutes] = selectedTime.split(':');
      const finalDate = new Date(selectedDate);
      finalDate.setHours(parseInt(hours), parseInt(minutes));
      updates.dueDate = finalDate.toISOString();
    } else {
      updates.dueDate = null; // Remove due date if empty
    }
    
    updateTodoMutation.mutate({
      todoId: editingTodoId,
      updates,
    });
    
    setIsDatePickerOpen(false);
  };

  const handleCancelEdit = () => {
    setEditingTodoId(null);
    setEditingDueDate("");
    setSelectedDate(undefined);
    setSelectedTime("");
    setIsDatePickerOpen(false);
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
          Team Members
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
              
              // Calculate todo-specific stats
              const now = new Date();
              const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
              const tomorrow = new Date(today);
              tomorrow.setDate(tomorrow.getDate() + 1);
              
              const openTodos = memberTodos.filter(todo => !todo.completed).length;
              const overdueTodos = memberTodos.filter(todo => 
                !todo.completed && todo.dueDate && new Date(todo.dueDate) < today
              ).length;
              const dueTodayTodos = memberTodos.filter(todo => 
                !todo.completed && todo.dueDate && 
                new Date(todo.dueDate) >= today && new Date(todo.dueDate) < tomorrow
              ).length;
              const completedTodos = memberTodos.filter(todo => todo.completed).length;
              
              const totalTasks = openTodos + completedTodos;
              const completionRate = totalTasks > 0 ? (completedTodos / totalTasks) * 100 : 0;
              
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

                  {/* Stats Grid - Redesigned */}
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    {/* Todos: Open & Overdue */}
                    <div className="group relative overflow-hidden bg-gradient-to-br from-blue-500/15 to-cyan-600/15 border border-blue-500/30 rounded-xl p-4 hover:from-blue-500/25 hover:to-cyan-600/25 transition-all duration-300 shadow-sm">
                      <div className="absolute inset-0 bg-gradient-to-br from-blue-400/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                      <div className="relative z-10">
                        <div className="flex items-center gap-2 mb-3">
                          <div className="relative">
                            <CheckCircle2 className="h-4 w-4 text-blue-400 drop-shadow-[0_0_6px_rgba(59,130,246,0.6)]" />
                            <div className="absolute inset-0 bg-blue-400/20 rounded-full blur-sm" />
                          </div>
                          <p className="text-xs font-bold text-blue-300 tracking-wide">TODOS</p>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-center">
                          <div>
                            <p className="text-lg font-bold text-blue-200 mb-0.5">{member.stats?.pendingTodos || 0}</p>
                            <p className="text-[10px] text-blue-400/80 font-medium">OPEN</p>
                          </div>
                          <div>
                            <p className="text-lg font-bold text-red-300 mb-0.5">{overdueTodos}</p>
                            <p className="text-[10px] text-red-400/80 font-medium">OVERDUE</p>
                          </div>
                        </div>
                      </div>
                    </div>
                    
                    {/* Goals: Active Count */}
                    <div className="group relative overflow-hidden bg-gradient-to-br from-violet-500/15 to-purple-600/15 border border-violet-500/30 rounded-xl p-4 hover:from-violet-500/25 hover:to-purple-600/25 transition-all duration-300 shadow-sm">
                      <div className="absolute inset-0 bg-gradient-to-br from-violet-400/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                      <div className="relative z-10">
                        <div className="flex items-center gap-2 mb-3">
                          <div className="relative">
                            <Target className="h-4 w-4 text-violet-400 drop-shadow-[0_0_6px_rgba(139,92,246,0.6)]" />
                            <div className="absolute inset-0 bg-violet-400/20 rounded-full blur-sm" />
                          </div>
                          <p className="text-xs font-bold text-violet-300 tracking-wide">GOALS</p>
                        </div>
                        <div className="text-center">
                          <p className="text-xl font-bold text-violet-200 mb-1">{((member.stats?.goalsOnTrack || 0) + (member.stats?.goalsOffTrack || 0))}</p>
                          <p className="text-[10px] text-violet-400/80 font-medium">ACTIVE GOALS</p>
                        </div>
                      </div>
                    </div>
                    
                    {/* Goals Off Track - Critical Alert */}
                    <div className="group relative overflow-hidden bg-gradient-to-br from-red-500/25 to-orange-600/25 border-2 border-red-500/50 rounded-xl p-4 hover:from-red-500/35 hover:to-orange-600/35 transition-all duration-300 shadow-lg shadow-red-500/20">
                      <div className="absolute inset-0 bg-gradient-to-br from-red-400/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                      <div className="relative z-10">
                        <div className="flex items-center gap-2 mb-3">
                          <div className="relative">
                            <AlertTriangle className="h-4 w-4 text-red-300 drop-shadow-[0_0_8px_rgba(239,68,68,0.8)] animate-pulse" />
                            <div className="absolute inset-0 bg-red-400/30 rounded-full blur-sm animate-pulse" />
                          </div>
                          <p className="text-xs font-bold text-red-200 tracking-wide">OFF TRACK</p>
                        </div>
                        <div className="text-center">
                          <p className="text-xl font-bold text-red-100 mb-1">{member.stats?.goalsOffTrack || 0}</p>
                          <p className="text-[10px] text-red-300/90 font-medium">NEED ATTENTION</p>
                        </div>
                      </div>
                      {(member.stats?.goalsOffTrack || 0) > 0 && (
                        <div className="absolute -top-1 -right-1 w-3 h-3 bg-red-400 rounded-full animate-ping" />
                      )}
                    </div>
                    
                    {/* Issues Owned */}
                    <div className="group relative overflow-hidden bg-gradient-to-br from-orange-500/15 to-amber-600/15 border border-orange-500/30 rounded-xl p-4 hover:from-orange-500/25 hover:to-amber-600/25 transition-all duration-300 shadow-sm">
                      <div className="absolute inset-0 bg-gradient-to-br from-orange-400/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                      <div className="relative z-10">
                        <div className="flex items-center gap-2 mb-3">
                          <div className="relative">
                            <AlertCircle className="h-4 w-4 text-orange-400 drop-shadow-[0_0_6px_rgba(249,115,22,0.6)]" />
                            <div className="absolute inset-0 bg-orange-400/20 rounded-full blur-sm" />
                          </div>
                          <p className="text-xs font-bold text-orange-300 tracking-wide">ISSUES</p>
                        </div>
                        <div className="text-center">
                          <p className="text-xl font-bold text-orange-200 mb-1">{member.stats?.openIssues || 0}</p>
                          <p className="text-[10px] text-orange-400/80 font-medium">OWNED</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Recent Todos */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        Recent Tasks
                      </h4>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowQuickAddForMember(showQuickAddForMember === member.id ? null : member.id)}
                        className="h-6 px-2 text-xs hover:bg-primary/10"
                        data-testid={`button-quick-add-${member.id}`}
                      >
                        <Plus className="h-3 w-3 mr-1" />
                        Add
                      </Button>
                    </div>
                    
                    {/* Quick Add Todo Interface - only show for this specific member */}
                    {showQuickAddForMember === member.id && (
                      <div className="space-y-2 mb-3 p-2 bg-gradient-to-r from-blue-500/10 to-cyan-500/10 border border-blue-500/20 rounded-lg">
                        <Input
                          placeholder="Type new task..."
                          value={quickAddTodo}
                          onChange={(e) => setQuickAddTodo(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && quickAddTodo.trim()) {
                              handleQuickAddTodo(member.id);
                            }
                            if (e.key === 'Escape') {
                              setShowQuickAddForMember(null);
                              setQuickAddTodo("");
                            }
                          }}
                          className="text-xs h-8"
                          data-testid={`input-quick-add-todo-${member.id}`}
                          autoFocus
                        />
                        <div className="flex gap-2">
                          <Input
                            type="date"
                            value={quickAddDueDate}
                            onChange={(e) => setQuickAddDueDate(e.target.value)}
                            className="text-xs h-7 flex-1"
                            data-testid={`input-quick-add-due-date-${member.id}`}
                          />
                          <div className="text-xs h-7 flex-1 px-2 py-1 bg-blue-500/20 border border-blue-500/30 rounded text-center flex items-center justify-center">
                            <Users className="h-3 w-3 mr-1" />
                            {member.name}
                          </div>
                          <Button
                            size="sm"
                            onClick={() => handleQuickAddTodo(member.id)}
                            disabled={!quickAddTodo.trim() || createTodoMutation.isPending}
                            className="h-7 px-2 text-xs bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600"
                            data-testid={`button-quick-add-submit-${member.id}`}
                          >
                            <Send className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    )}
                    
                    {memberTodos.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic" data-testid={`text-no-todos-${member.id}`}>
                        All caught up! ✨
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {memberTodos
                          .sort((a, b) => {
                            // Sort by due date: todos with due dates first (oldest first), then todos without due dates
                            if (!a.dueDate && !b.dueDate) return 0;
                            if (!a.dueDate) return 1; // a goes after b
                            if (!b.dueDate) return -1; // a goes before b
                            return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
                          })
                          .slice(0, todosToShow[member.id] || 2)
                          .map((todo) => {
                          const isOverdue = todo.dueDate && !todo.completed && new Date(todo.dueDate) < new Date();
                          const dueDate = todo.dueDate ? new Date(todo.dueDate) : null;
                          
                          return (
                            <div 
                              key={todo.id} 
                              className={`flex items-start gap-2 p-2 rounded transition-all duration-300 ${
                                isOverdue 
                                  ? 'bg-gradient-to-r from-red-500/20 to-orange-500/20 border border-red-500/30 shadow-lg shadow-red-500/20 animate-pulse' 
                                  : 'bg-muted/30 hover:bg-muted/50'
                              }`} 
                              data-testid={`todo-item-${todo.id}`}
                            >
                              <button
                                onClick={() => toggleTodoMutation.mutate({ todoId: todo.id, completed: !todo.completed })}
                                className={`relative group transition-all duration-300 transform hover:scale-110 active:scale-95 rounded-full p-1 ${
                                  todo.completed 
                                    ? 'hover:bg-green-500/20 animate-pulse' 
                                    : 'hover:bg-blue-500/20 hover:shadow-lg hover:shadow-blue-500/30'
                                } ${
                                  toggleTodoMutation.isPending ? 'animate-spin' : ''
                                }`}
                                disabled={toggleTodoMutation.isPending}
                                data-testid={`button-toggle-todo-${todo.id}`}
                              >
                                {todo.completed ? (
                                  <CheckCircle2 className="h-5 w-5 text-green-500 drop-shadow-[0_0_6px_rgba(34,197,94,0.8)] transition-all duration-300 group-hover:text-green-400 group-hover:drop-shadow-[0_0_12px_rgba(34,197,94,1)]" />
                                ) : isOverdue ? (
                                  <AlertCircle className="h-5 w-5 text-red-400 animate-pulse drop-shadow-[0_0_6px_rgba(248,113,113,0.8)] transition-all duration-300 group-hover:text-red-300 group-hover:drop-shadow-[0_0_12px_rgba(248,113,113,1)]" />
                                ) : (
                                  <Circle className="h-5 w-5 text-muted-foreground transition-all duration-300 group-hover:text-blue-400 group-hover:drop-shadow-[0_0_8px_rgba(59,130,246,0.6)]" />
                                )}
                                
                                {/* Ripple effect on click */}
                                <div className={`absolute inset-0 rounded-full bg-gradient-to-r ${
                                  todo.completed 
                                    ? 'from-green-400/30 to-emerald-400/30' 
                                    : 'from-blue-400/30 to-cyan-400/30'
                                } opacity-0 group-active:opacity-100 group-active:animate-ping`} />
                              </button>
                              <div className="flex-1 min-w-0">
                                <p className={`text-xs font-medium leading-tight line-clamp-1 ${
                                  isOverdue ? 'text-red-300 drop-shadow-[0_0_2px_rgba(248,113,113,0.6)]' : ''
                                }`}>
                                  {todo.title}
                                </p>
                                {/* Due Date Display or Add Due Date */}
                                <div className={`flex items-center gap-2 mt-0.5 ${
                                  dueDate && isOverdue 
                                    ? 'text-red-400 drop-shadow-[0_0_2px_rgba(248,113,113,0.6)]' 
                                    : 'text-muted-foreground'
                                }`}>
                                  <div className="flex items-center gap-1">
                                    <Clock className={`h-2 w-2 ${
                                      dueDate && isOverdue ? 'text-red-400 animate-pulse' : 'text-muted-foreground/60'
                                    }`} />
                                    
                                    {editingTodoId === todo.id && isDatePickerOpen ? (
                                      <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                                        <PopoverTrigger asChild>
                                          <div className="flex items-center gap-1">
                                            <p className="text-[10px] font-medium text-blue-400">
                                              Editing...
                                            </p>
                                            {updateTodoMutation.isPending && (
                                              <Loader2 className="h-2 w-2 animate-spin" />
                                            )}
                                          </div>
                                        </PopoverTrigger>
                                        <PopoverContent 
                                          className="w-auto p-4 bg-gradient-to-br from-slate-900/95 to-slate-800/95 backdrop-blur-sm border border-blue-500/30 shadow-2xl shadow-blue-500/20"
                                          align="start"
                                        >
                                          <div className="space-y-4">
                                            <div className="text-center">
                                              <h3 className="text-sm font-semibold text-white mb-1">Set Due Date & Time</h3>
                                              <p className="text-xs text-muted-foreground">for "{todo.title}"</p>
                                            </div>
                                            
                                            <CalendarComponent
                                              mode="single"
                                              selected={selectedDate}
                                              onSelect={setSelectedDate}
                                              className="rounded-md border-blue-500/20 bg-slate-800/30"
                                              classNames={{
                                                months: "text-white",
                                                month: "text-white",
                                                caption: "text-white",
                                                caption_label: "text-white font-medium",
                                                nav: "text-white",
                                                nav_button: "text-white hover:bg-blue-500/20 border-blue-500/30",
                                                nav_button_previous: "text-white hover:bg-blue-500/20",
                                                nav_button_next: "text-white hover:bg-blue-500/20",
                                                table: "text-white",
                                                head_row: "text-white",
                                                head_cell: "text-blue-300 font-medium",
                                                row: "text-white",
                                                cell: "text-white",
                                                day: "text-white hover:bg-blue-500/20 aria-selected:bg-blue-500 aria-selected:text-white",
                                                day_selected: "bg-blue-500 text-white hover:bg-blue-600 font-bold",
                                                day_today: "bg-blue-500/30 text-blue-200 font-bold border border-blue-400",
                                                day_outside: "text-slate-500",
                                                day_disabled: "text-slate-600",
                                                day_range_middle: "aria-selected:bg-blue-500/20 aria-selected:text-white",
                                                day_hidden: "invisible",
                                              }}
                                            />
                                            
                                            <div className="space-y-2">
                                              <label className="text-xs font-medium text-white">Time</label>
                                              <Input
                                                type="time"
                                                value={selectedTime}
                                                onChange={(e) => setSelectedTime(e.target.value)}
                                                className="h-8 bg-slate-800/50 border-blue-500/20 text-white focus:border-blue-500"
                                              />
                                            </div>
                                            
                                            <div className="flex gap-2 justify-end">
                                              <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={handleCancelEdit}
                                                className="h-7 px-3 text-xs border-slate-600 hover:bg-slate-700"
                                              >
                                                Cancel
                                              </Button>
                                              <Button
                                                size="sm"
                                                onClick={handleSaveDueDate}
                                                disabled={!selectedDate || updateTodoMutation.isPending}
                                                className="h-7 px-3 text-xs bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600"
                                              >
                                                {updateTodoMutation.isPending ? (
                                                  <Loader2 className="h-3 w-3 animate-spin" />
                                                ) : (
                                                  "Save"
                                                )}
                                              </Button>
                                            </div>
                                          </div>
                                        </PopoverContent>
                                      </Popover>
                                    ) : (
                                      <div 
                                        onClick={() => handleStartEditDate(todo.id, todo.dueDate ? todo.dueDate.toISOString() : null)}
                                        className="cursor-pointer hover:bg-white/10 rounded px-1 py-0.5 transition-colors"
                                        data-testid={`button-edit-due-date-${todo.id}`}
                                      >
                                        {dueDate ? (
                                          <p className={`text-[10px] font-medium ${
                                            isOverdue ? 'text-red-300' : 'text-muted-foreground'
                                          }`}>
                                            {format(dueDate, "MMM d, h:mm a")}
                                            {isOverdue && (
                                              <span className="ml-1 text-red-400 font-bold animate-pulse">⚠</span>
                                            )}
                                          </p>
                                        ) : (
                                          <p className="text-[10px] font-medium text-muted-foreground/70 hover:text-blue-400 transition-colors">
                                            Add due date
                                          </p>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                        {memberTodos.length > (todosToShow[member.id] || 2) && (
                          <button 
                            onClick={() => handleShowMoreTodos(member.id)}
                            className="text-xs text-muted-foreground hover:text-primary text-center py-1 w-full transition-colors cursor-pointer" 
                            data-testid={`button-more-todos-${member.id}`}
                          >
                            +{memberTodos.length - (todosToShow[member.id] || 2)} more tasks
                          </button>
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
      
      {/* Quick Todo Creation Dialog */}
      <Dialog open={quickTodoForm.isOpen} onOpenChange={(open) => !open && setQuickTodoForm({ memberId: null, isOpen: false })}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Quick Todo for {teamMembers?.find(m => m.id === quickTodoForm.memberId)?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium" htmlFor="quick-todo-title">
                Task Title
              </label>
              <Input
                id="quick-todo-title"
                placeholder="What needs to be done?"
                value={todoTitle}
                onChange={(e) => setTodoTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && todoTitle.trim()) {
                    handleSubmitQuickTodo();
                  }
                }}
                data-testid="input-quick-todo-title"
              />
            </div>
            <div>
              <label className="text-sm font-medium" htmlFor="quick-todo-description">
                Description (optional)
              </label>
              <Textarea
                id="quick-todo-description"
                placeholder="Add more details..."
                value={todoDescription}
                onChange={(e) => setTodoDescription(e.target.value)}
                rows={2}
                data-testid="textarea-quick-todo-description"
              />
            </div>
            <div>
              <label className="text-sm font-medium" htmlFor="quick-todo-due-date">
                Due Date (optional)
              </label>
              <Input
                id="quick-todo-due-date"
                type="date"
                value={todoDueDate}
                onChange={(e) => setTodoDueDate(e.target.value)}
                data-testid="input-quick-todo-due-date"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setQuickTodoForm({ memberId: null, isOpen: false })}
                data-testid="button-cancel-quick-todo"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleSubmitQuickTodo}
                disabled={!todoTitle.trim() || createTodoMutation.isPending}
                className="bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600"
                data-testid="button-submit-quick-todo"
              >
                {createTodoMutation.isPending ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <>
                    <Send className="h-3 w-3 mr-1" />
                    Create
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
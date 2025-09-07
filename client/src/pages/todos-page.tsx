import React, { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format } from "date-fns";
import { useLocation } from "wouter";
import { 
  Calendar, 
  Plus, 
  Search, 
  CheckCircle, 
  Circle, 
  AlertCircle,
  Clock,
  User as UserIcon,
  MoreVertical,
  Pencil,
  Trash2,
  Repeat
} from "lucide-react";

import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { useTeam } from "@/contexts/team-context";
import { queryClient } from "@/lib/queryClient";
import { apiRequest } from "@/lib/queryClient";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

import type { Todo, Team, User, Goal } from "@shared/schema";

// Simple schema for quick todo creation
const quickTodoSchema = z.object({
  title: z.string().min(1, "Title is required"),
});

type QuickTodoFormData = z.infer<typeof quickTodoSchema>;

export default function TodosPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [selectedTeamId, setSelectedTeamId] = useState<string>(() => {
    return localStorage.getItem('selectedTeamId') || "";
  });
  
  const [quickTodoTitle, setQuickTodoTitle] = useState("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [showArchived, setShowArchived] = useState<boolean>(false);
  
  // Inline editing state
  const [editingField, setEditingField] = useState<{ todoId: string; field: string } | null>(null);
  
  // Fetch user's teams for sidebar
  const { data: teams, isLoading: teamsLoading } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  // Fetch todos for selected team
  const { data: todos, isLoading: todosLoading } = useQuery<Todo[]>({
    queryKey: ["/api/teams", selectedTeamId, "todos"],
    enabled: !!selectedTeamId,
  });

  // Fetch team members for assignee selection
  const { data: teamMembers } = useQuery<User[]>({
    queryKey: ["/api/teams", selectedTeamId, "members"],
    enabled: !!selectedTeamId,
  });

  // Get unique assignee IDs that aren't in team members
  const missingAssigneeIds = React.useMemo(() => {
    if (!todos || !teamMembers) return [];
    return todos.reduce((acc: string[], todo) => {
      if (todo.assigneeId && !teamMembers.find(m => m.id === todo.assigneeId)) {
        if (!acc.includes(todo.assigneeId)) {
          acc.push(todo.assigneeId);
        }
      }
      return acc;
    }, []);
  }, [todos, teamMembers]);

  // Fetch all missing users in a single query
  const { data: missingUsers = [] } = useQuery<User[]>({
    queryKey: ["/api/users/batch", missingAssigneeIds],
    queryFn: async () => {
      if (!missingAssigneeIds.length) return [];
      
      const promises = missingAssigneeIds.map(async (id) => {
        try {
          const res = await apiRequest("GET", `/api/users/${id}`);
          return await res.json();
        } catch {
          return null;
        }
      });
      
      const results = await Promise.all(promises);
      return results.filter(Boolean) as User[];
    },
    enabled: missingAssigneeIds.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  // Combine team members with fetched users
  const allUsers = React.useMemo(() => [
    ...(teamMembers || []),
    ...missingUsers
  ], [teamMembers, missingUsers]);

  // Quick todo creation mutation
  const quickCreateTodoMutation = useMutation({
    mutationFn: async (title: string) => {
      if (!selectedTeamId) {
        throw new Error("No team selected");
      }
      
      const todoData = {
        title,
        description: "",
        priority: "3",
        teamId: selectedTeamId,
        assigneeId: user?.id,
        goalId: null,
        dueDate: new Date().toISOString(),
      };
      
      const res = await apiRequest("POST", "/api/todos", todoData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "todos"] });
      setQuickTodoTitle("");
      toast({
        title: "Success",
        description: "Todo created successfully",
      });
    },
  });

  const updateTodoMutation = useMutation({
    mutationFn: async ({ todoId, updates }: { todoId: string; updates: any }) => {
      const res = await apiRequest("PATCH", `/api/todos/${todoId}`, updates);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "todos"] });
      setEditingField(null);
      toast({
        title: "Success",
        description: "Todo updated successfully",
      });
    },
  });

  const deleteTodoMutation = useMutation({
    mutationFn: async (todoId: string) => {
      const res = await apiRequest("DELETE", `/api/todos/${todoId}`);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "todos"] });
      toast({
        title: "Success",
        description: "Todo deleted successfully",
      });
    },
  });

  const filteredTodos = todos?.filter(todo => {
    const matchesSearch = todo.title.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || 
                         (statusFilter === "completed" && todo.status === "completed") ||
                         (statusFilter === "pending" && todo.status !== "completed");
    const matchesPriority = priorityFilter === "all" || todo.priority === priorityFilter;
    const matchesArchiveView = showArchived 
      ? ((todo as any).archived === true)
      : ((todo as any).archived !== true);
    
    return matchesSearch && matchesStatus && matchesPriority && matchesArchiveView;
  }) || [];

  // Map numeric priority to display text and badge variant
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

  const getAssigneeName = (assigneeId: string | null) => {
    if (!assigneeId) return "Unassigned";
    
    // Try to find in all available users (team + fetched)
    const assignee = allUsers?.find(user => user.id === assigneeId);
    if (assignee) return assignee.name;
    
    // If not found and still loading team members, show loading
    if (!teamMembers || teamMembers.length === 0) return "Loading...";
    
    // If we're still fetching missing users, show loading
    if (missingAssigneeIds.length > 0 && !missingUsers.length) return "Loading...";
    
    return "Unknown User";
  };

  const getAssignee = (assigneeId: string | null) => {
    if (!assigneeId) return null;
    return allUsers?.find(user => user.id === assigneeId) || null;
  };

  const getUserInitials = (name: string) => {
    return name
      .split(' ')
      .map(word => word.charAt(0))
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  // Helper functions for inline editing
  const startEditing = (todoId: string, field: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingField({ todoId, field });
  };

  const cancelEditing = () => {
    setEditingField(null);
  };

  const handleInlineUpdate = (todoId: string, field: string, value: any) => {
    const updates = { [field]: value };
    updateTodoMutation.mutate({ todoId, updates });
  };

  const isEditing = (todoId: string, field: string) => {
    return editingField?.todoId === todoId && editingField?.field === field;
  };

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar 
        user={user} 
        teams={teams || []} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={setSelectedTeamId}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          onNewItem={() => {}} 
          teams={teams || []}
          selectedTeamId={selectedTeamId}
          onTeamChange={setSelectedTeamId}
          user={user || undefined}
        />
        
        <main className="flex-1 overflow-y-auto p-3 sm:p-6">
          <div className="w-full space-y-3 sm:space-y-6">
            {/* Title */}
            <div className="border-b border-border pb-3">
              <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Todos</h1>
              <p className="text-muted-foreground text-sm">
                {filteredTodos.length} todo{filteredTodos.length !== 1 ? 's' : ''}
              </p>
            </div>

            {selectedTeamId ? (
              <div className="space-y-4">
                {/* Quick Todo Creation */}
                <div className="flex gap-2">
                  <Input
                    placeholder="Add a quick todo..."
                    value={quickTodoTitle}
                    onChange={(e) => setQuickTodoTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && quickTodoTitle.trim()) {
                        quickCreateTodoMutation.mutate(quickTodoTitle.trim());
                      }
                    }}
                    className="flex-1"
                  />
                  <Button 
                    onClick={() => quickTodoTitle.trim() && quickCreateTodoMutation.mutate(quickTodoTitle.trim())}
                    disabled={!quickTodoTitle.trim() || quickCreateTodoMutation.isPending}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>

                {/* Search */}
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search todos..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>

                {/* Compact Todos List */}
                {todosLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="text-muted-foreground">Loading todos...</div>
                  </div>
                ) : filteredTodos.length > 0 ? (
                  <div className="space-y-1">
                    {filteredTodos.map((todo) => (
                      <div 
                        key={todo.id}
                        className="flex items-center gap-3 p-2 rounded border bg-card hover:bg-muted/20 transition-colors cursor-pointer"
                        onClick={() => setLocation(`/todos/${todo.id}`)}
                        data-testid={`todo-item-${todo.id}`}
                      >
                        {/* Completion Toggle */}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="p-1 h-auto min-w-[24px] hover:bg-muted/80"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateTodoMutation.mutate({ 
                              todoId: todo.id, 
                              updates: { status: todo.status === "completed" ? "in_progress" : "completed" }
                            });
                          }}
                        >
                          {todo.status === "completed" ? (
                            <CheckCircle className="h-4 w-4 text-green-600" />
                          ) : (
                            <Circle className="h-4 w-4 text-muted-foreground" />
                          )}
                        </Button>
                        
                        {/* Main Content */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <div className="flex-1 min-w-0">
                              <h3 className={`font-medium text-sm leading-tight truncate ${todo.status === 'completed' ? 'line-through text-muted-foreground' : 'text-card-foreground'}`}>
                                {todo.title}
                              </h3>
                              
                              {/* Compact metadata - Inline Editable */}
                              <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                                {/* Assignee with Avatar - Click to edit */}
                                <div className="flex items-center gap-1">
                                  {isEditing(todo.id, "assigneeId") ? (
                                    <div className="flex items-center gap-1">
                                      <UserIcon className="h-3 w-3" />
                                      <Select
                                        value={todo.assigneeId || "unassigned"}
                                        onValueChange={(value) => {
                                          const assigneeId = value === "unassigned" ? null : value;
                                          handleInlineUpdate(todo.id, "assigneeId", assigneeId);
                                        }}
                                        onOpenChange={(open) => !open && cancelEditing()}
                                      >
                                        <SelectTrigger className="h-6 w-24 text-xs border-0 bg-transparent p-0">
                                          <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="unassigned">Unassigned</SelectItem>
                                          {teamMembers?.map((member) => (
                                            <SelectItem key={member.id} value={member.id}>
                                              {member.name}
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    </div>
                                  ) : (
                                    <button
                                      onClick={(e) => startEditing(todo.id, "assigneeId", e)}
                                      className="flex items-center gap-1 hover:text-foreground hover:underline transition-colors"
                                      data-testid={`assignee-${todo.id}`}
                                    >
                                      {todo.assigneeId && getAssignee(todo.assigneeId) ? (
                                        <Avatar className="h-4 w-4 flex-shrink-0">
                                          <AvatarImage 
                                            src={`/api/avatar/${todo.assigneeId}`} 
                                            alt={getAssigneeName(todo.assigneeId)} 
                                          />
                                          <AvatarFallback className="text-[8px] font-medium bg-muted">
                                            {getAssigneeName(todo.assigneeId) === "Unknown User" ? "?" : 
                                             getAssigneeName(todo.assigneeId) === "Loading..." ? "..." :
                                             getUserInitials(getAssigneeName(todo.assigneeId))}
                                          </AvatarFallback>
                                        </Avatar>
                                      ) : (
                                        <UserIcon className="h-3 w-3" />
                                      )}
                                      <span>{getAssigneeName(todo.assigneeId)}</span>
                                    </button>
                                  )}
                                </div>
                                
                                {/* Due Date - Click to edit */}
                                <div className="flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {isEditing(todo.id, "dueDate") ? (
                                    <Popover onOpenChange={(open) => !open && cancelEditing()}>
                                      <PopoverTrigger asChild>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="h-6 w-auto px-1 text-xs font-normal"
                                        >
                                          {todo.dueDate ? format(new Date(todo.dueDate), "MMM d") : "No date"}
                                        </Button>
                                      </PopoverTrigger>
                                      <PopoverContent className="w-auto p-0" align="start">
                                        <CalendarComponent
                                          mode="single"
                                          selected={todo.dueDate ? new Date(todo.dueDate) : undefined}
                                          onSelect={(date) => {
                                            handleInlineUpdate(todo.id, "dueDate", date?.toISOString() || null);
                                          }}
                                          initialFocus
                                        />
                                      </PopoverContent>
                                    </Popover>
                                  ) : (
                                    <button
                                      onClick={(e) => startEditing(todo.id, "dueDate", e)}
                                      className="hover:text-foreground hover:underline transition-colors"
                                    >
                                      {todo.dueDate ? format(new Date(todo.dueDate), "MMM d") : "Add date"}
                                    </button>
                                  )}
                                </div>

                                {/* Status - Click to edit */}
                                <div className="flex items-center gap-1">
                                  {isEditing(todo.id, "status") ? (
                                    <Select
                                      value={todo.status || "not_started"}
                                      onValueChange={(value) => handleInlineUpdate(todo.id, "status", value)}
                                      onOpenChange={(open) => !open && cancelEditing()}
                                    >
                                      <SelectTrigger className="h-6 w-20 text-xs border-0 bg-transparent p-0">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="not_started">To Do</SelectItem>
                                        <SelectItem value="in_progress">In Progress</SelectItem>
                                        <SelectItem value="completed">Completed</SelectItem>
                                        <SelectItem value="on_hold">On Hold</SelectItem>
                                        <SelectItem value="blocked">Blocked</SelectItem>
                                      </SelectContent>
                                    </Select>
                                  ) : (
                                    <button
                                      onClick={(e) => startEditing(todo.id, "status", e)}
                                      className="hover:text-foreground hover:underline transition-colors text-xs"
                                    >
                                      {todo.status === "not_started" ? "To Do" : 
                                       todo.status === "in_progress" ? "In Progress" :
                                       todo.status === "completed" ? "Completed" :
                                       todo.status === "on_hold" ? "On Hold" :
                                       todo.status === "blocked" ? "Blocked" : "To Do"}
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                            
                            {/* Priority and Actions */}
                            <div className="flex items-center gap-2">
                              {isEditing(todo.id, "priority") ? (
                                <Select
                                  value={todo.priority || "3"}
                                  onValueChange={(value) => handleInlineUpdate(todo.id, "priority", value)}
                                  onOpenChange={(open) => !open && cancelEditing()}
                                >
                                  <SelectTrigger className="h-6 w-16 text-xs border-0 bg-transparent p-0">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="1">Critical</SelectItem>
                                    <SelectItem value="2">High</SelectItem>
                                    <SelectItem value="3">Medium</SelectItem>
                                    <SelectItem value="4">Low</SelectItem>
                                    <SelectItem value="5">Lowest</SelectItem>
                                  </SelectContent>
                                </Select>
                              ) : (
                                <Badge 
                                  variant={getPriorityDisplay(todo.priority || "3").variant}
                                  className="text-xs px-1 py-0 cursor-pointer hover:opacity-80"
                                  onClick={(e) => startEditing(todo.id, "priority", e)}
                                >
                                  {getPriorityDisplay(todo.priority || "3").text.charAt(0)}
                                </Badge>
                              )}
                              
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button 
                                    variant="ghost" 
                                    size="sm" 
                                    className="p-1 h-auto min-w-[20px]"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <MoreVertical className="h-3 w-3" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem 
                                    className="text-destructive"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      deleteTodoMutation.mutate(todo.id);
                                    }}
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <CheckCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <h3 className="text-lg font-medium mb-2">No todos found</h3>
                    <p className="text-muted-foreground">
                      Get started by creating your first todo above
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <CheckCircle className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
                  <h2 className="text-xl font-semibold mb-2">Select a Team</h2>
                  <p className="text-muted-foreground">Choose a team from the sidebar to manage todos</p>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
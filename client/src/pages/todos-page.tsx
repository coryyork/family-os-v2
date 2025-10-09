import { useState, useEffect, useMemo } from "react";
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
  Repeat,
  Archive,
  ArrowUpDown,
  ArrowUp,
  ArrowDown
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
import ManageRecurringDialog from "@/components/manage-recurring-dialog";
import UniversalNewItemDialog from "@/components/forms/universal-new-item-dialog";

// Enhanced schema for comprehensive todo creation
const enhancedTodoSchema = z.object({
  title: z.string().min(1, "Title is required"),
  assigneeId: z.string().optional(),
  teamId: z.string().min(1, "Team is required"),
  dueDate: z.string().optional(),
  priority: z.string().optional(),
});

type EnhancedTodoFormData = z.infer<typeof enhancedTodoSchema>;

export default function TodosPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [location, setLocation] = useLocation();
  const [selectedTeamId, setSelectedTeamId] = useState<string>(() => {
    return localStorage.getItem('selectedTeamId') || "";
  });
  
  // Parse query parameters
  const urlParams = new URLSearchParams(location.split('?')[1] || '');
  const shouldShowNewTodo = urlParams.get('new') === '1';
  const sourceIssueId = urlParams.get('issueId');
  
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [showArchived, setShowArchived] = useState<boolean>(false);
  
  // Sorting state
  const [sortBy, setSortBy] = useState<string>("dueDate");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  
  // Dialog state for creating todo from issue
  const [showCreateTodoDialog, setShowCreateTodoDialog] = useState(shouldShowNewTodo);
  
  // Inline editing state
  const [editingField, setEditingField] = useState<{ todoId: string; field: string } | null>(null);
  
  // Manage recurring dialog state
  const [showManageRecurringDialog, setShowManageRecurringDialog] = useState(false);

  // Fetch source issue if issueId is provided - moved up to avoid reference errors
  const { data: sourceIssue } = useQuery<any>({
    queryKey: ["/api/issues", sourceIssueId],
    enabled: !!sourceIssueId,
  });

  // Handle closing create todo dialog and clearing URL params
  const handleCloseCreateDialog = () => {
    setShowCreateTodoDialog(false);
    // Clear URL parameters by navigating to clean /todos URL
    if (shouldShowNewTodo || sourceIssueId) {
      setLocation('/todos');
    }
  };

  // Handle successful todo creation from dialog
  const handleTodoCreated = (type: string, todo: any) => {
    queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "todos"] });
    toast({
      title: "Success",
      description: `Todo created successfully${sourceIssue ? ` from issue "${sourceIssue.title}"` : ''}`,
    });
    handleCloseCreateDialog();
  };
  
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

  // Set team from source issue when available
  useEffect(() => {
    if (sourceIssue?.teamId && !selectedTeamId) {
      setSelectedTeamId(sourceIssue.teamId);
      localStorage.setItem('selectedTeamId', sourceIssue.teamId);
    }
  }, [sourceIssue, selectedTeamId]);

  // Get unique assignee IDs that aren't in team members
  const missingAssigneeIds = useMemo(() => {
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
  const allUsers = useMemo(() => [
    ...(teamMembers || []),
    ...missingUsers
  ], [teamMembers, missingUsers]);

  // Enhanced todo creation form
  const enhancedTodoForm = useForm<EnhancedTodoFormData>({
    resolver: zodResolver(enhancedTodoSchema),
    defaultValues: {
      title: "",
      assigneeId: user?.id || "",
      teamId: selectedTeamId || "",
      priority: "3",
    },
  });

  // Update form defaults when selectedTeamId changes
  useEffect(() => {
    if (selectedTeamId) {
      enhancedTodoForm.setValue("teamId", selectedTeamId);
    }
  }, [selectedTeamId, enhancedTodoForm]);

  // Auto-update assigneeId when user becomes available (for async user loading)
  useEffect(() => {
    if (user?.id) {
      const currentAssigneeId = enhancedTodoForm.getValues("assigneeId");
      // Only update if assigneeId is empty to avoid overriding user's manual selection
      if (!currentAssigneeId) {
        enhancedTodoForm.setValue("assigneeId", user.id);
      }
    }
  }, [user?.id, enhancedTodoForm]);

  // Enhanced todo creation mutation
  const enhancedCreateTodoMutation = useMutation({
    mutationFn: async (data: EnhancedTodoFormData) => {
      const todoData = {
        title: data.title,
        description: "",
        priority: data.priority || "3",
        teamId: data.teamId,
        assigneeId: data.assigneeId || user?.id || null,
        goalId: null,
        dueDate: data.dueDate ? new Date(data.dueDate).toISOString() : null,
        createdBy: user?.id || "",
      };
      
      const res = await apiRequest("POST", "/api/todos", todoData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "todos"] });
      enhancedTodoForm.reset({
        title: "",
        assigneeId: user?.id || "",
        teamId: selectedTeamId || "",
        priority: "3",
      });
      toast({
        title: "Success",
        description: "Todo created successfully",
      });
    },
  });

  const handleEnhancedTodoSubmit = (data: EnhancedTodoFormData) => {
    enhancedCreateTodoMutation.mutate(data);
  };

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

  // Bulk archive completed todos mutation
  const archiveCompletedTodosMutation = useMutation({
    mutationFn: async () => {
      if (!selectedTeamId) {
        throw new Error("No team selected");
      }
      
      const res = await apiRequest("POST", `/api/teams/${selectedTeamId}/todos/archive-completed`);
      return await res.json();
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "todos"] });
      toast({
        title: "Success",
        description: `Archived ${result.count} completed todo${result.count !== 1 ? 's' : ''}`,
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to archive completed todos",
        variant: "destructive",
      });
    },
  });

  // Sorting functions
  const sortTodos = (todos: Todo[]) => {
    return [...todos].sort((a, b) => {
      let comparison = 0;
      
      switch (sortBy) {
        case "dueDate":
          // Handle null values - put todos without due dates at the end
          if (!a.dueDate && !b.dueDate) comparison = 0;
          else if (!a.dueDate) comparison = 1;
          else if (!b.dueDate) comparison = -1;
          else comparison = new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
          break;
          
        case "owner":
          const aOwner = getAssigneeName(a.assigneeId);
          const bOwner = getAssigneeName(b.assigneeId);
          // Put "Unassigned" at the end
          if (aOwner === "Unassigned" && bOwner !== "Unassigned") comparison = 1;
          else if (bOwner === "Unassigned" && aOwner !== "Unassigned") comparison = -1;
          else comparison = aOwner.localeCompare(bOwner);
          break;
          
        case "priority":
          // Lower number = higher priority (1=Critical, 5=Lowest)
          const aPriority = parseInt(a.priority || "3");
          const bPriority = parseInt(b.priority || "3");
          comparison = aPriority - bPriority;
          break;
          
        default:
          comparison = 0;
      }
      
      return sortDirection === "asc" ? comparison : -comparison;
    });
  };

  const filteredAndSortedTodos = sortTodos(
    todos?.filter(todo => {
      const matchesSearch = todo.title.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus = statusFilter === "all" || 
                           (statusFilter === "completed" && todo.status === "completed") ||
                           (statusFilter === "pending" && todo.status !== "completed");
      const matchesPriority = priorityFilter === "all" || todo.priority === priorityFilter;
      const matchesArchiveView = showArchived 
        ? ((todo as any).archived === true)
        : ((todo as any).archived !== true);
      
      return matchesSearch && matchesStatus && matchesPriority && matchesArchiveView;
    }) || []
  );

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
          onNewItem={() => setShowCreateTodoDialog(true)} 
          teams={teams || []}
          selectedTeamId={selectedTeamId}
          onTeamChange={setSelectedTeamId}
          user={user || undefined}
        />
        
        <main className="flex-1 overflow-y-auto p-3 sm:p-6">
          <div className="w-full space-y-3 sm:space-y-6">
            {/* Title and Actions */}
            <div className="border-b border-border pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Todos</h1>
                  <p className="text-muted-foreground text-sm">
                    {filteredAndSortedTodos.length} todo{filteredAndSortedTodos.length !== 1 ? 's' : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowManageRecurringDialog(true)}
                    data-testid="button-manage-recurring"
                    className="flex items-center gap-2"
                  >
                    <Repeat className="h-4 w-4" />
                    <span className="hidden sm:inline">Manage Recurring</span>
                  </Button>
                </div>
              </div>
            </div>

            {selectedTeamId ? (
              <div className="space-y-4">
                {/* Enhanced Todo Creation Form */}
                <Card className="bg-muted/30 border-2 border-dashed border-primary/20">
                  <CardContent className="p-4">
                    <Form {...enhancedTodoForm}>
                      <form onSubmit={enhancedTodoForm.handleSubmit(handleEnhancedTodoSubmit)} className="space-y-4">
                        {/* Title Input - Primary field */}
                        <FormField
                          control={enhancedTodoForm.control}
                          name="title"
                          render={({ field }) => (
                            <FormItem>
                              <FormControl>
                                <Input
                                  {...field}
                                  placeholder="What needs to be done?"
                                  className="text-lg font-medium h-12"
                                  data-testid="input-todo-title"
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        
                        {/* Secondary Fields Row */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          {/* Assignee Selection */}
                          <FormField
                            control={enhancedTodoForm.control}
                            name="assigneeId"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-sm font-medium text-muted-foreground">Assigned to</FormLabel>
                                <FormControl>
                                  <Select
                                    value={field.value || ""}
                                    onValueChange={field.onChange}
                                    data-testid="select-assignee"
                                  >
                                    <SelectTrigger className="h-10">
                                      <SelectValue placeholder="Select assignee">
                                        {field.value && teamMembers ? (
                                          <div className="flex items-center gap-2">
                                            {(() => {
                                              const assignee = teamMembers.find(m => m.id === field.value);
                                              return assignee ? (
                                                <>
                                                  {assignee.profilePhotoPath ? (
                                                    <img 
                                                      src={assignee.profilePhotoPath} 
                                                      alt={assignee.name}
                                                      className="w-5 h-5 rounded-full object-cover"
                                                    />
                                                  ) : (
                                                    <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center text-xs font-semibold">
                                                      {getUserInitials(assignee.name)}
                                                    </div>
                                                  )}
                                                  <span className="truncate">{assignee.name}</span>
                                                </>
                                              ) : (
                                                <span>Select assignee</span>
                                              );
                                            })()}
                                          </div>
                                        ) : (
                                          <span>Select assignee</span>
                                        )}
                                      </SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="unassigned">Unassigned</SelectItem>
                                      {teamMembers?.map((member) => (
                                        <SelectItem key={member.id} value={member.id}>
                                          <div className="flex items-center gap-2">
                                            {member.profilePhotoPath ? (
                                              <img 
                                                src={member.profilePhotoPath} 
                                                alt={member.name}
                                                className="w-5 h-5 rounded-full object-cover"
                                              />
                                            ) : (
                                              <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center text-xs font-semibold">
                                                {getUserInitials(member.name)}
                                              </div>
                                            )}
                                            <span>{member.name}</span>
                                          </div>
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          
                          {/* Due Date with Time */}
                          <FormField
                            control={enhancedTodoForm.control}
                            name="dueDate"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-sm font-medium text-muted-foreground">Due date</FormLabel>
                                <FormControl>
                                  <Popover>
                                    <PopoverTrigger asChild>
                                      <Button
                                        variant="outline"
                                        className={cn(
                                          "h-10 justify-start text-left font-normal",
                                          !field.value && "text-muted-foreground"
                                        )}
                                        data-testid="button-due-date"
                                      >
                                        <Calendar className="mr-2 h-4 w-4" />
                                        {field.value 
                                          ? format(new Date(field.value), "MMM d, yyyy 'at' h:mm a")
                                          : "Pick a date"
                                        }
                                      </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0" align="start">
                                      <div className="p-3 space-y-3">
                                        <CalendarComponent
                                          mode="single"
                                          selected={field.value ? new Date(field.value) : undefined}
                                          onSelect={(date) => {
                                            if (date) {
                                              const currentTime = field.value ? new Date(field.value) : new Date();
                                              const newDate = new Date(date);
                                              newDate.setHours(currentTime.getHours(), currentTime.getMinutes());
                                              field.onChange(newDate.toISOString());
                                            } else {
                                              field.onChange("");
                                            }
                                          }}
                                          initialFocus
                                        />
                                        <div className="flex items-center gap-2 px-3">
                                          <Clock className="h-4 w-4 text-muted-foreground" />
                                          <Input
                                            type="time"
                                            value={field.value ? format(new Date(field.value), "HH:mm") : ""}
                                            onChange={(e) => {
                                              if (e.target.value && field.value) {
                                                const date = new Date(field.value);
                                                const [hours, minutes] = e.target.value.split(":").map(Number);
                                                date.setHours(hours, minutes);
                                                field.onChange(date.toISOString());
                                              } else if (e.target.value) {
                                                const today = new Date();
                                                const [hours, minutes] = e.target.value.split(":").map(Number);
                                                today.setHours(hours, minutes);
                                                field.onChange(today.toISOString());
                                              }
                                            }}
                                            className="flex-1 h-8"
                                            data-testid="input-due-time"
                                          />
                                        </div>
                                        {field.value && (
                                          <div className="px-3">
                                            <Button
                                              variant="ghost"
                                              size="sm"
                                              onClick={() => field.onChange("")}
                                              className="h-6 text-xs text-muted-foreground hover:text-foreground"
                                            >
                                              Clear date
                                            </Button>
                                          </div>
                                        )}
                                      </div>
                                    </PopoverContent>
                                  </Popover>
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          
                          {/* Team Selection */}
                          <FormField
                            control={enhancedTodoForm.control}
                            name="teamId"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-sm font-medium text-muted-foreground">Team</FormLabel>
                                <FormControl>
                                  <Select
                                    value={field.value}
                                    onValueChange={(value) => {
                                      field.onChange(value);
                                      setSelectedTeamId(value);
                                      localStorage.setItem('selectedTeamId', value);
                                    }}
                                    data-testid="select-team"
                                  >
                                    <SelectTrigger className="h-10">
                                      <SelectValue placeholder="Select team">
                                        {field.value && teams ? (
                                          teams.find(t => t.id === field.value)?.name || "Select team"
                                        ) : (
                                          "Select team"
                                        )}
                                      </SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                      {teams?.map((team) => (
                                        <SelectItem key={team.id} value={team.id}>
                                          {team.name}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          
                          {/* Priority Selection */}
                          <FormField
                            control={enhancedTodoForm.control}
                            name="priority"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-sm font-medium text-muted-foreground">Priority</FormLabel>
                                <FormControl>
                                  <Select
                                    value={field.value || "3"}
                                    onValueChange={field.onChange}
                                    data-testid="select-priority"
                                  >
                                    <SelectTrigger className="h-10">
                                      <SelectValue>
                                        {(() => {
                                          const { text, variant } = getPriorityDisplay(field.value || "3");
                                          return (
                                            <div className="flex items-center gap-2">
                                              <div className={cn(
                                                "w-2 h-2 rounded-full",
                                                variant === "destructive" ? "bg-red-500" :
                                                variant === "default" ? "bg-orange-500" :
                                                variant === "secondary" ? "bg-blue-500" :
                                                "bg-gray-400"
                                              )} />
                                              <span>{text}</span>
                                            </div>
                                          );
                                        })()}
                                      </SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="1">
                                        <div className="flex items-center gap-2">
                                          <div className="w-2 h-2 rounded-full bg-red-500" />
                                          <span>Critical</span>
                                        </div>
                                      </SelectItem>
                                      <SelectItem value="2">
                                        <div className="flex items-center gap-2">
                                          <div className="w-2 h-2 rounded-full bg-orange-500" />
                                          <span>High</span>
                                        </div>
                                      </SelectItem>
                                      <SelectItem value="3">
                                        <div className="flex items-center gap-2">
                                          <div className="w-2 h-2 rounded-full bg-blue-500" />
                                          <span>Medium</span>
                                        </div>
                                      </SelectItem>
                                      <SelectItem value="4">
                                        <div className="flex items-center gap-2">
                                          <div className="w-2 h-2 rounded-full bg-gray-400" />
                                          <span>Low</span>
                                        </div>
                                      </SelectItem>
                                      <SelectItem value="5">
                                        <div className="flex items-center gap-2">
                                          <div className="w-2 h-2 rounded-full bg-gray-300" />
                                          <span>Lowest</span>
                                        </div>
                                      </SelectItem>
                                    </SelectContent>
                                  </Select>
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                        
                        {/* Submit Button */}
                        <div className="flex justify-end">
                          <Button
                            type="submit"
                            disabled={enhancedCreateTodoMutation.isPending}
                            data-testid="button-create-todo"
                            className="flex items-center gap-2"
                          >
                            {enhancedCreateTodoMutation.isPending ? (
                              <>
                                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                                Creating...
                              </>
                            ) : (
                              <>
                                <Plus className="h-4 w-4" />
                                Create Todo
                              </>
                            )}
                          </Button>
                        </div>
                      </form>
                    </Form>
                  </CardContent>
                </Card>

                {/* Search, Sorting, and Archive Actions */}
                <div className="space-y-3">
                  {/* Search */}
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search todos..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10"
                      data-testid="input-search-todos"
                    />
                  </div>

                  {/* Sorting Controls */}
                  <div className="bg-muted/20 rounded-lg p-3 border border-border/50">
                    <div className="flex items-center gap-2 mb-2">
                      <ArrowUpDown className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm font-medium text-foreground">Sort by</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {/* Sort By Selection */}
                      <Select value={sortBy} onValueChange={setSortBy} data-testid="select-sort-by">
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Sort by">
                            {sortBy === "dueDate" ? "Due Date" :
                             sortBy === "owner" ? "Owner" :
                             sortBy === "priority" ? "Priority" : "Sort by"}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="dueDate">
                            <div className="flex items-center gap-2">
                              <Clock className="h-4 w-4" />
                              <span>Due Date</span>
                            </div>
                          </SelectItem>
                          <SelectItem value="owner">
                            <div className="flex items-center gap-2">
                              <UserIcon className="h-4 w-4" />
                              <span>Owner</span>
                            </div>
                          </SelectItem>
                          <SelectItem value="priority">
                            <div className="flex items-center gap-2">
                              <AlertCircle className="h-4 w-4" />
                              <span>Priority</span>
                            </div>
                          </SelectItem>
                        </SelectContent>
                      </Select>

                      {/* Sort Direction Toggle */}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSortDirection(sortDirection === "asc" ? "desc" : "asc")}
                        className="h-9 px-3 flex items-center gap-2"
                        data-testid="button-sort-direction"
                      >
                        {sortDirection === "asc" ? (
                          <>
                            <ArrowUp className="h-4 w-4" />
                            <span className="text-xs">Asc</span>
                          </>
                        ) : (
                          <>
                            <ArrowDown className="h-4 w-4" />
                            <span className="text-xs">Desc</span>
                          </>
                        )}
                      </Button>
                    </div>

                    {/* Sort Description */}
                    <div className="mt-2 text-xs text-muted-foreground">
                      {sortBy === "dueDate" && sortDirection === "asc" && "Earliest due dates first"}
                      {sortBy === "dueDate" && sortDirection === "desc" && "Latest due dates first"}
                      {sortBy === "owner" && sortDirection === "asc" && "A to Z by owner name"}
                      {sortBy === "owner" && sortDirection === "desc" && "Z to A by owner name"}
                      {sortBy === "priority" && sortDirection === "asc" && "High to low priority"}
                      {sortBy === "priority" && sortDirection === "desc" && "Low to high priority"}
                    </div>
                  </div>

                  {/* Archive Completed Todos Button */}
                  {!showArchived && filteredAndSortedTodos.some(todo => todo.status === 'completed') && (
                    <div className="flex justify-end">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => archiveCompletedTodosMutation.mutate()}
                        disabled={archiveCompletedTodosMutation.isPending}
                        className="text-orange-600 hover:text-orange-700 border-orange-200 hover:border-orange-300"
                        data-testid="button-archive-completed-todos"
                      >
                        <Archive className="h-4 w-4 mr-2" />
                        {archiveCompletedTodosMutation.isPending ? "Archiving..." : "Archive Completed"}
                      </Button>
                    </div>
                  )}
                </div>

                {/* Compact Todos List */}
                {todosLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="text-muted-foreground">Loading todos...</div>
                  </div>
) : filteredAndSortedTodos.length > 0 ? (
                  <div className="space-y-3">
                    {filteredAndSortedTodos.map((todo) => (
                      <div 
                        key={todo.id}
                        className="flex items-center gap-4 p-4 rounded-lg border bg-card hover:bg-muted/10 hover:shadow-md transition-all cursor-pointer"
                        onClick={() => setLocation(`/todos/${todo.id}`)}
                        data-testid={`todo-item-${todo.id}`}
                      >
                        {/* Prominent Profile Picture */}
                        <div className="flex-shrink-0">
                          {isEditing(todo.id, "assigneeId") ? (
                            <Select
                              value={todo.assigneeId || "unassigned"}
                              onValueChange={(value) => {
                                const assigneeId = value === "unassigned" ? null : value;
                                handleInlineUpdate(todo.id, "assigneeId", assigneeId);
                              }}
                              onOpenChange={(open) => !open && cancelEditing()}
                            >
                              <SelectTrigger className="h-12 w-12 rounded-full border-2 p-0">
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
                          ) : (
                            <button
                              onClick={(e) => startEditing(todo.id, "assigneeId", e)}
                              className="relative group"
                              data-testid={`assignee-${todo.id}`}
                            >
                              {todo.assigneeId && getAssignee(todo.assigneeId) ? (
                                <div className="relative h-12 w-12 rounded-full border-2 border-primary/20 group-hover:border-primary/40 transition-colors overflow-hidden bg-gradient-to-br from-primary/20 to-primary/10">
                                  {getAssignee(todo.assigneeId)?.profilePhotoPath ? (
                                    <img 
                                      src={getAssignee(todo.assigneeId)?.profilePhotoPath || undefined} 
                                      alt={getAssigneeName(todo.assigneeId)}
                                      className="w-full h-full object-cover rounded-full"
                                      onError={(e) => {
                                        // Hide the image and show fallback
                                        e.currentTarget.style.display = 'none';
                                        const fallback = e.currentTarget.nextElementSibling as HTMLElement;
                                        if (fallback) fallback.style.display = 'flex';
                                      }}
                                      onLoad={(e) => {
                                        // Show the image and hide fallback
                                        e.currentTarget.style.display = 'block';
                                        const fallback = e.currentTarget.nextElementSibling as HTMLElement;
                                        if (fallback) fallback.style.display = 'none';
                                      }}
                                    />
                                  ) : null}
                                  <div className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-foreground" style={{ display: getAssignee(todo.assigneeId)?.profilePhotoPath ? 'none' : 'flex' }}>
                                    {getAssigneeName(todo.assigneeId) === "Unknown User" ? "?" : 
                                     getAssigneeName(todo.assigneeId) === "Loading..." ? "..." :
                                     getUserInitials(getAssigneeName(todo.assigneeId))}
                                  </div>
                                </div>
                              ) : (
                                <div className="h-12 w-12 rounded-full border-2 border-dashed border-muted-foreground/50 flex items-center justify-center bg-muted/30 group-hover:border-primary/40 transition-colors">
                                  <UserIcon className="h-6 w-6 text-muted-foreground" />
                                </div>
                              )}
                              <div className="absolute inset-0 rounded-full bg-black/0 group-hover:bg-black/5 transition-colors" />
                            </button>
                          )}
                        </div>
                        
                        {/* Completion Toggle */}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="p-1 h-auto min-w-[28px] hover:bg-muted/80"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateTodoMutation.mutate({ 
                              todoId: todo.id, 
                              updates: { status: todo.status === "completed" ? "in_progress" : "completed" }
                            });
                          }}
                        >
                          {todo.status === "completed" ? (
                            <CheckCircle className="h-5 w-5 text-green-600" />
                          ) : (
                            <Circle className="h-5 w-5 text-muted-foreground hover:text-primary" />
                          )}
                        </Button>
                        
                        {/* Main Content */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-2">
                                <h3 className={`font-semibold text-base leading-tight ${todo.status === 'completed' ? 'line-through text-muted-foreground' : 'text-card-foreground'}`}>
                                  {todo.title}
                                </h3>
                              </div>
                              
                              {/* More prominent metadata */}
                              <div className="flex items-center gap-4">
                                
                                {/* Due Date - Prominent and click-inviting */}
                                <div className="flex items-center">
                                  {isEditing(todo.id, "dueDate") ? (
                                    <Popover onOpenChange={(open) => !open && cancelEditing()}>
                                      <PopoverTrigger asChild>
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          className="h-8 px-3 text-sm font-medium"
                                        >
                                          <Clock className="h-4 w-4 mr-1.5" />
                                          {todo.dueDate ? format(new Date(todo.dueDate), "MMM d, yyyy") : "Set date"}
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
                                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium text-sm transition-all ${
                                        todo.dueDate 
                                          ? new Date(todo.dueDate) < new Date() && todo.status !== "completed"
                                            ? "bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-900/30 dark:text-red-400 dark:hover:bg-red-900/50"
                                            : "bg-blue-100 text-blue-700 hover:bg-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:hover:bg-blue-900/50"
                                          : "bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground"
                                      }`}
                                    >
                                      <Clock className="h-4 w-4" />
                                      {todo.dueDate ? format(new Date(todo.dueDate), "MMM d, yyyy") : "Add date"}
                                    </button>
                                  )}
                                </div>

                                {/* Status - Prominent Badge */}
                                <div className="flex items-center">
                                  {isEditing(todo.id, "status") ? (
                                    <Select
                                      value={todo.status || "not_started"}
                                      onValueChange={(value) => handleInlineUpdate(todo.id, "status", value)}
                                      onOpenChange={(open) => !open && cancelEditing()}
                                    >
                                      <SelectTrigger className="h-8 w-32">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="not_started">Waiting</SelectItem>
                                        <SelectItem value="in_progress">In Progress</SelectItem>
                                        <SelectItem value="completed">Completed</SelectItem>
                                        <SelectItem value="on_hold">On Hold</SelectItem>
                                        <SelectItem value="blocked">Blocked</SelectItem>
                                      </SelectContent>
                                    </Select>
                                  ) : (
                                    <Badge
                                      onClick={(e) => startEditing(todo.id, "status", e)}
                                      className={`px-3 py-1 text-sm font-medium cursor-pointer transition-all hover:scale-105 ${
                                        todo.status === "completed" ? "bg-green-100 text-green-800 hover:bg-green-200 dark:bg-green-900/30 dark:text-green-400" :
                                        todo.status === "in_progress" ? "bg-blue-100 text-blue-800 hover:bg-blue-200 dark:bg-blue-900/30 dark:text-blue-400" :
                                        todo.status === "blocked" ? "bg-red-100 text-red-800 hover:bg-red-200 dark:bg-red-900/30 dark:text-red-400" :
                                        todo.status === "on_hold" ? "bg-yellow-100 text-yellow-800 hover:bg-yellow-200 dark:bg-yellow-900/30 dark:text-yellow-400" :
                                        "bg-gray-100 text-gray-800 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300"
                                      }`}
                                      variant="secondary"
                                    >
                                      {todo.status === "not_started" ? "📋 Waiting" : 
                                       todo.status === "in_progress" ? "🚀 In Progress" :
                                       todo.status === "completed" ? "✅ Completed" :
                                       todo.status === "on_hold" ? "⏸️ On Hold" :
                                       todo.status === "blocked" ? "🚫 Blocked" : "Waiting"}
                                    </Badge>
                                  )}
                                </div>
                                
                                {/* Owner Name - visible below avatar */}
                                <div className="text-sm text-muted-foreground">
                                  {getAssigneeName(todo.assigneeId)}
                                </div>
                              </div>
                            </div>
                            
                            {/* Priority and Actions */}
                            <div className="flex items-center gap-3">
                              {isEditing(todo.id, "priority") ? (
                                <Select
                                  value={todo.priority || "3"}
                                  onValueChange={(value) => handleInlineUpdate(todo.id, "priority", value)}
                                  onOpenChange={(open) => !open && cancelEditing()}
                                >
                                  <SelectTrigger className="h-8 w-24">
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
                                  className="px-3 py-1 text-sm font-medium cursor-pointer hover:scale-105 transition-all"
                                  onClick={(e) => startEditing(todo.id, "priority", e)}
                                >
                                  {getPriorityDisplay(todo.priority || "3").text}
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
      
      {/* Manage Recurring Dialog */}
      <ManageRecurringDialog
        isOpen={showManageRecurringDialog}
        onClose={() => setShowManageRecurringDialog(false)}
      />
      
      {/* Create Todo from Issue Dialog */}
      <UniversalNewItemDialog
        isOpen={showCreateTodoDialog}
        onClose={handleCloseCreateDialog}
        onSuccess={handleTodoCreated}
        defaultType="todo"
        selectedTeamId={sourceIssue?.teamId || selectedTeamId}
      />
    </div>
  );
}
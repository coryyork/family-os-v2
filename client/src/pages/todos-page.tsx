import { useState, useEffect } from "react";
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

import type { Todo, Team, User, Goal } from "@shared/schema";

// Simple schema for quick todo creation
const quickTodoSchema = z.object({
  title: z.string().min(1, "Title is required"),
});

// Full form schema for detailed todos (kept for future use)
const createTodoSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  priority: z.enum(["critical", "high", "medium", "low"]),
  teamId: z.string().min(1, "Team selection is required"),
  assigneeId: z.string(),
  goalId: z.string(),
  dueDate: z.string().optional(),
});

type CreateTodoFormData = z.infer<typeof createTodoSchema>;
type QuickTodoFormData = z.infer<typeof quickTodoSchema>;

export default function TodosPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [selectedTeamId, setSelectedTeamId] = useState<string>(() => {
    // Initialize from localStorage if available
    const storedTeamId = localStorage.getItem('selectedTeamId') || "";
    console.log("Todos page INIT - Reading from localStorage:", storedTeamId);
    return storedTeamId;
  });
  
  // Sync with localStorage changes from other pages
  useEffect(() => {
    const handleStorageChange = () => {
      const newTeamId = localStorage.getItem('selectedTeamId') || "";
      console.log("Todos page - Storage event detected, new team:", newTeamId);
      if (newTeamId !== selectedTeamId) {
        setSelectedTeamId(newTeamId);
      }
    };
    
    // Check localStorage on mount in case it changed
    const currentStored = localStorage.getItem('selectedTeamId') || "";
    if (currentStored !== selectedTeamId) {
      console.log("Todos page - Syncing with localStorage on mount:", currentStored);
      setSelectedTeamId(currentStored);
    }
    
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [selectedTeamId]);
  const [quickTodoTitle, setQuickTodoTitle] = useState("");
  const [quickTodoDueDate, setQuickTodoDueDate] = useState("");
  const [quickTodoAssignee, setQuickTodoAssignee] = useState("unassigned");
  const [quickTodoRecurrenceType, setQuickTodoRecurrenceType] = useState("none");
  const [quickTodoRecurrenceInterval, setQuickTodoRecurrenceInterval] = useState("1");
  const [quickTodoRecurrenceEndDate, setQuickTodoRecurrenceEndDate] = useState("");
  const [showRecurrenceOptions, setShowRecurrenceOptions] = useState(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [formTeamId, setFormTeamId] = useState<string>("");
  const [showArchived, setShowArchived] = useState<boolean>(false);
  const [highlightedTodoId, setHighlightedTodoId] = useState<string | null>(null);
  
  const [location] = useLocation();

  // Fetch user's teams for sidebar
  const { data: teams, isLoading: teamsLoading } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  // Fetch todos for selected team
  const { data: todos, isLoading: todosLoading } = useQuery<Todo[]>({
    queryKey: ["/api/teams", selectedTeamId, "todos"],
    enabled: !!selectedTeamId,
  });

  // Fetch team members for assignee selection (for current team view)
  const { data: teamMembers } = useQuery<User[]>({
    queryKey: ["/api/teams", selectedTeamId, "members"],
    enabled: !!selectedTeamId,
  });

  // Fetch team goals for goal selection (for current team view)
  const { data: teamGoals } = useQuery<Goal[]>({
    queryKey: ["/api/teams", selectedTeamId, "goals"],
    enabled: !!selectedTeamId,
  });

  // Fetch team members for the form's selected team
  const { data: formTeamMembers } = useQuery<User[]>({
    queryKey: ["/api/teams", formTeamId, "members"],
    enabled: !!formTeamId,
  });

  // Fetch team goals for the form's selected team
  const { data: formTeamGoals } = useQuery<Goal[]>({
    queryKey: ["/api/teams", formTeamId, "goals"],
    enabled: !!formTeamId,
  });

  // Handle team selection with persistence
  const handleTeamChange = (teamId: string) => {
    console.log("Todos page - Team changed to:", teamId, "Team name:", teams?.find(t => t.id === teamId)?.name);
    
    // Save to localStorage FIRST (synchronously)
    try {
      localStorage.setItem('selectedTeamId', teamId);
      console.log("Todos page - Saved to localStorage:", localStorage.getItem('selectedTeamId'));
    } catch (e) {
      console.error("Failed to save team selection:", e);
    }
    
    // Then update state
    setSelectedTeamId(teamId);
    
    // Force refresh all team-dependent queries
    queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "todos"] });
    queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "members"] });
    queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "goals"] });
  };

  // Validate stored team on app load (but don't auto-select)
  useEffect(() => {
    console.log("Todos page validation - Teams:", teams?.length, "Loading:", teamsLoading, "Selected:", selectedTeamId);
    // Only validate if teams are fully loaded and we have a selected team
    if (!teamsLoading && teams?.length && selectedTeamId) {
      // Check if stored team still exists in user's teams
      const teamExists = teams.some(team => team.id === selectedTeamId);
      console.log("Todos page - Team exists check:", teamExists, "for team:", selectedTeamId);
      if (!teamExists) {
        console.log("Todos page - Clearing invalid team selection:", selectedTeamId, "Available teams:", teams.map(t => ({id: t.id, name: t.name})));
        // Clear invalid selection but don't auto-select
        setSelectedTeamId("");
        localStorage.removeItem('selectedTeamId');
      }
    }
  }, [teams?.length, teamsLoading]); // Add teamsLoading to prevent validation during loading

  // Handle highlighting specific todo from URL
  useEffect(() => {
    const urlParams = new URLSearchParams(location.split('?')[1] || '');
    const highlightId = urlParams.get('highlight');
    
    if (highlightId && todos?.length) {
      const todoExists = todos.some(todo => todo.id === highlightId);
      if (todoExists) {
        setHighlightedTodoId(highlightId);
        
        // Scroll to highlighted todo after a short delay to ensure it's rendered
        setTimeout(() => {
          const element = document.getElementById(`todo-${highlightId}`);
          if (element) {
            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 500);
        
        // Clear highlight after 10 seconds
        setTimeout(() => {
          setHighlightedTodoId(null);
        }, 10000);
      }
    }
  }, [location, todos]);

  // Set default assignee to current user and due date to today
  if (user?.id && quickTodoAssignee === "unassigned") {
    setQuickTodoAssignee(user.id);
  }
  if (!quickTodoDueDate) {
    const today = new Date();
    const todayString = today.toISOString().slice(0, 16); // Format: YYYY-MM-DDTHH:mm
    setQuickTodoDueDate(todayString);
  }

  const createTodoForm = useForm<CreateTodoFormData>({
    resolver: zodResolver(createTodoSchema),
    defaultValues: {
      title: "",
      description: "",
      priority: "medium",
      teamId: "",
      assigneeId: "unassigned",
      goalId: "",
      dueDate: "",
    },
  });

  // Quick todo creation mutation
  const quickCreateTodoMutation = useMutation({
    mutationFn: async (title: string) => {
      if (!selectedTeamId) {
        throw new Error("No team selected");
      }
      
      const todoData: any = {
        title,
        description: "",
        priority: "3",
        teamId: selectedTeamId,
        assigneeId: quickTodoAssignee === "unassigned" ? undefined : quickTodoAssignee,
        goalId: null,
        dueDate: quickTodoDueDate ? new Date(quickTodoDueDate).toISOString() : undefined,
      };
      
      // Add recurrence fields if enabled
      if (quickTodoRecurrenceType !== "none") {
        todoData.recurrenceType = quickTodoRecurrenceType;
        todoData.recurrenceInterval = parseInt(quickTodoRecurrenceInterval);
        todoData.recurrenceStartDate = quickTodoDueDate ? new Date(quickTodoDueDate).toISOString() : new Date().toISOString();
        if (quickTodoRecurrenceEndDate) {
          todoData.recurrenceEndDate = new Date(quickTodoRecurrenceEndDate).toISOString();
        }
      }
      
      const res = await apiRequest("POST", "/api/todos", todoData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
      setQuickTodoTitle("");
      setQuickTodoDueDate("");
      setQuickTodoAssignee("unassigned");
      setQuickTodoRecurrenceType("none");
      setQuickTodoRecurrenceInterval("1");
      setQuickTodoRecurrenceEndDate("");
      setShowRecurrenceOptions(false);
      toast({
        title: "Success",
        description: quickTodoRecurrenceType !== "none" ? "Recurring todo created successfully" : "Todo created successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create todo",
        variant: "destructive",
      });
    },
  });

  const createTodoMutation = useMutation({
    mutationFn: async (data: CreateTodoFormData) => {
      const todoData = {
        ...data,
        assigneeId: data.assigneeId === "unassigned" ? undefined : data.assigneeId,
        goalId: data.goalId === "no-goal" ? undefined : data.goalId,
        dueDate: data.dueDate ? new Date(data.dueDate).toISOString() : undefined,
      };
      const res = await apiRequest("POST", "/api/todos", todoData);
      return { ...await res.json(), teamId: data.teamId };
    },
    onSuccess: (createdTodo) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", createdTodo.teamId, "todos"] });
      createTodoForm.reset();
      setFormTeamId("");
      toast({
        title: "Success",
        description: "Todo created successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to create todo",
        variant: "destructive",
      });
    },
  });

  const toggleTodoMutation = useMutation({
    mutationFn: async ({ todoId, completed }: { todoId: string; completed: boolean }) => {
      const res = await apiRequest("PATCH", `/api/todos/${todoId}`, { completed });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "todos"] });
    },
  });

  const updateTodoMutation = useMutation({
    mutationFn: async ({ todoId, updates }: { todoId: string; updates: any }) => {
      const res = await apiRequest("PATCH", `/api/todos/${todoId}`, updates);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "todos"] });
      toast({
        title: "Success",
        description: "Todo updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to update todo",
        variant: "destructive",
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

  const archiveCompletedTodosMutation = useMutation({
    mutationFn: async () => {
      const completedTodos = todos?.filter(todo => todo.completed && !((todo as any).archived)) || [];
      const archivePromises = completedTodos.map(todo =>
        apiRequest("PATCH", `/api/todos/${todo.id}`, { archived: true })
      );
      await Promise.all(archivePromises);
      return completedTodos.length;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "todos"] });
      toast({
        title: "Success",
        description: `Archived ${count} completed todo${count !== 1 ? 's' : ''}`,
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

  const filteredTodos = todos?.filter(todo => {
    const matchesSearch = todo.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (todo.description || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || 
                         (statusFilter === "completed" && todo.completed) ||
                         (statusFilter === "pending" && !todo.completed);
    const matchesPriority = priorityFilter === "all" || todo.priority === priorityFilter;
    
    // Filter based on archive view mode
    const matchesArchiveView = showArchived 
      ? ((todo as any).archived === true) // Show only archived todos
      : ((todo as any).archived !== true); // Show only non-archived todos
    
    return matchesSearch && matchesStatus && matchesPriority && matchesArchiveView;
  }) || [];

  // Count completed todos that are not archived
  const completedTodosCount = todos?.filter(todo => todo.completed && !((todo as any).archived)).length || 0;

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "critical": return "bg-red-500 text-white";
      case "high": return "bg-orange-500 text-white";
      case "medium": return "bg-blue-500 text-white";
      case "low": return "bg-green-500 text-white";
      default: return "bg-gray-500 text-white";
    }
  };

  const getPriorityBadgeVariant = (priority: string) => {
    switch (priority) {
      case "critical":
        return "destructive" as const;
      case "high":
        return "default" as const;
      case "medium":
        return "secondary" as const;
      default:
        return "outline" as const;
    }
  };

  const getAssigneeName = (assigneeId: string | null) => {
    if (!assigneeId) return "Unassigned";
    const assignee = teamMembers?.find(member => member.id === assigneeId);
    return assignee?.name || "Unknown";
  };

  const getGoalTitle = (goalId: string | null) => {
    if (!goalId) return "No Goal";
    const goal = teamGoals?.find(g => g.id === goalId);
    return goal?.title || "Unknown Goal";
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
          onTeamChange={handleTeamChange}
        />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="w-full space-y-4 sm:space-y-6">
            {/* Title at the very top */}
            <div className="border-b border-border pb-4">
              <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Todos</h1>
              <div className="flex items-center justify-between mt-2">
                <p className="text-muted-foreground text-sm sm:text-base">
                  Track and manage team todos
                </p>
                <div className="flex items-center space-x-4">
                  <div className="flex items-center space-x-2 text-muted-foreground">
                    <CheckCircle className="h-5 w-5" />
                    <span className="text-sm font-medium">
                      {showArchived ? 'Archived: ' : ''}{filteredTodos.length} todo{filteredTodos.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  
                  <div className="flex items-center space-x-3">
                    {!showArchived && completedTodosCount > 0 && (
                      <Button
                        onClick={() => archiveCompletedTodosMutation.mutate()}
                        disabled={archiveCompletedTodosMutation.isPending}
                        variant="outline"
                        size="sm"
                        className="text-xs"
                        data-testid="button-archive-completed"
                      >
                        {archiveCompletedTodosMutation.isPending ? 'Archiving...' : `Archive ${completedTodosCount} Completed`}
                      </Button>
                    )}
                    
                    <div className="flex items-center space-x-2">
                      <label htmlFor="archive-toggle" className="text-sm text-muted-foreground cursor-pointer">
                        Show Archived
                      </label>
                      <input
                        id="archive-toggle"
                        type="checkbox"
                        checked={showArchived}
                        onChange={(e) => setShowArchived(e.target.checked)}
                        className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 focus:ring-2 cursor-pointer"
                        data-testid="toggle-show-archived"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {selectedTeamId ? (
              <div className="space-y-6">
                {/* Search and Filters */}
                <div className="flex flex-col sm:flex-row gap-4 mb-6">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search todos..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10"
                      data-testid="input-search-todos"
                    />
                  </div>
                  <div className="flex gap-2">
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger className="w-32" data-testid="select-status-filter">
                        <SelectValue placeholder="Status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Status</SelectItem>
                        <SelectItem value="pending">Pending</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                      </SelectContent>
                    </Select>
                    <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                      <SelectTrigger className="w-32" data-testid="select-priority-filter">
                        <SelectValue placeholder="Priority" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Priority</SelectItem>
                        <SelectItem value="critical">Critical</SelectItem>
                        <SelectItem value="high">High</SelectItem>
                        <SelectItem value="medium">Medium</SelectItem>
                        <SelectItem value="low">Low</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Always Visible Quick Todo Creation */}
                <Card className="hover:shadow-md transition-shadow">
                  <CardContent className="p-4 sm:p-6">
                    <div className="flex flex-col gap-4">
                      {/* Main Quick Todo Row */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                        {/* Todo Title Input - Takes up most space */}
                        <div className="flex-1">
                          <Input
                            placeholder="Enter todo title and press Enter..."
                            value={quickTodoTitle}
                            onChange={(e) => setQuickTodoTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && quickTodoTitle.trim()) {
                                quickCreateTodoMutation.mutate(quickTodoTitle.trim());
                              }
                            }}
                            disabled={quickCreateTodoMutation.isPending}
                            className="text-base"
                            data-testid="input-quick-todo"
                          />
                        </div>

                        {/* Assignee Selection */}
                        <div className="w-full sm:w-48">
                          <Select value={quickTodoAssignee} onValueChange={setQuickTodoAssignee}>
                            <SelectTrigger data-testid="select-quick-todo-assignee">
                              <SelectValue placeholder="Assignee" />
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

                        {/* Due Date and Time */}
                        <div className="w-full sm:w-48">
                          <Input
                            type="datetime-local"
                            value={quickTodoDueDate}
                            onChange={(e) => setQuickTodoDueDate(e.target.value)}
                            className="text-sm"
                            data-testid="input-quick-todo-due-date"
                          />
                        </div>

                        {/* Recurrence Toggle */}
                        <Button
                          type="button"
                          variant={showRecurrenceOptions ? "default" : "outline"}
                          size="icon"
                          onClick={() => setShowRecurrenceOptions(!showRecurrenceOptions)}
                          className="h-10 w-10"
                          title="Set recurrence"
                          data-testid="button-toggle-recurrence"
                        >
                          <Repeat className={`h-4 w-4 ${showRecurrenceOptions ? 'text-white' : ''}`} />
                        </Button>

                        {/* Action Button */}
                        <Button
                          onClick={() => quickCreateTodoMutation.mutate(quickTodoTitle.trim())}
                          disabled={!quickTodoTitle.trim() || quickCreateTodoMutation.isPending}
                          className="bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600"
                          data-testid="button-save-quick-todo"
                        >
                          {quickCreateTodoMutation.isPending ? "Adding..." : <Plus className="h-4 w-4" />}
                        </Button>
                      </div>
                      
                      {/* Recurrence Options */}
                      {showRecurrenceOptions && (
                        <div className="border-t pt-4 mt-2">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                            <div className="flex items-center space-x-2">
                              <Label className="text-sm text-muted-foreground">Repeat:</Label>
                              <Select value={quickTodoRecurrenceType} onValueChange={setQuickTodoRecurrenceType}>
                                <SelectTrigger className="w-32" data-testid="select-recurrence-type">
                                  <SelectValue placeholder="Recurrence" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="none">None</SelectItem>
                                  <SelectItem value="daily">Daily</SelectItem>
                                  <SelectItem value="weekly">Weekly</SelectItem>
                                  <SelectItem value="monthly">Monthly</SelectItem>
                                  <SelectItem value="yearly">Yearly</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            
                            {quickTodoRecurrenceType !== "none" && (
                              <>
                                <div className="flex items-center space-x-2">
                                  <Label className="text-sm text-muted-foreground">Every:</Label>
                                  <Input
                                    type="number"
                                    min="1"
                                    value={quickTodoRecurrenceInterval}
                                    onChange={(e) => setQuickTodoRecurrenceInterval(e.target.value)}
                                    className="w-16"
                                    data-testid="input-recurrence-interval"
                                  />
                                  <span className="text-sm text-muted-foreground">
                                    {quickTodoRecurrenceType === "daily" ? "day(s)" : 
                                     quickTodoRecurrenceType === "weekly" ? "week(s)" : 
                                     quickTodoRecurrenceType === "monthly" ? "month(s)" : "year(s)"}
                                  </span>
                                </div>
                                
                                <div className="flex items-center space-x-2">
                                  <Label className="text-sm text-muted-foreground">Until:</Label>
                                  <Input
                                    type="date"
                                    value={quickTodoRecurrenceEndDate}
                                    onChange={(e) => setQuickTodoRecurrenceEndDate(e.target.value)}
                                    className="w-40"
                                    data-testid="input-recurrence-end-date"
                                  />
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>

                {/* Todos List */}
                {todosLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <div className="text-muted-foreground">Loading todos...</div>
                  </div>
                ) : filteredTodos.length > 0 ? (
                  <div className="space-y-4">
                    {filteredTodos.map((todo) => (
                      <Card 
                        key={todo.id} 
                        id={`todo-${todo.id}`}
                        className={`hover:shadow-md transition-all duration-500 ${
                          highlightedTodoId === todo.id 
                            ? 'ring-2 ring-blue-500 bg-blue-50 dark:bg-blue-950/20 shadow-lg' 
                            : ''
                        }`} 
                        data-testid={`card-todo-${todo.id}`}
                      >
                        <CardContent className="p-3 sm:p-6">
                          <div className="flex items-start gap-3">
                            {/* Completion Toggle - Larger touch target for mobile */}
                            <Button
                              variant="ghost"
                              size="sm"
                              className="p-2 h-auto min-w-[40px] hover:bg-muted/80"
                              onClick={() => toggleTodoMutation.mutate({ 
                                todoId: todo.id, 
                                completed: !todo.completed 
                              })}
                              data-testid={`button-toggle-todo-${todo.id}`}
                            >
                              {todo.completed ? (
                                <CheckCircle className="h-5 w-5 text-green-600" />
                              ) : (
                                <Circle className="h-5 w-5 text-muted-foreground" />
                              )}
                            </Button>
                            
                            {/* Main Content */}
                            <div className="flex-1 min-w-0">
                              {/* Title and Priority Row */}
                              <div className="flex items-start justify-between gap-2 mb-2">
                                <div className="flex-1 min-w-0">
                                  <h3 className={`font-medium text-base leading-tight ${todo.completed ? 'line-through text-muted-foreground' : 'text-card-foreground'}`} data-testid={`text-todo-title-${todo.id}`}>
                                    {todo.title}
                                  </h3>
                                  
                                  {/* Mobile: Show indicators below title */}
                                  <div className="flex items-center gap-2 mt-1 sm:hidden">
                                    {/* Priority Badge */}
                                    <Select 
                                      value={todo.priority || "medium"} 
                                      onValueChange={(priority) => 
                                        updateTodoMutation.mutate({ todoId: todo.id, updates: { priority } })
                                      }
                                    >
                                      <SelectTrigger className="w-auto h-auto p-0 border-0 bg-transparent hover:bg-muted/50 focus:ring-0">
                                        <Badge 
                                          variant={getPriorityBadgeVariant(todo.priority || "medium")}
                                          className="cursor-pointer hover:bg-opacity-80 transition-colors text-xs"
                                        >
                                          {todo.priority || "medium"}
                                        </Badge>
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="low">Low</SelectItem>
                                        <SelectItem value="medium">Medium</SelectItem>
                                        <SelectItem value="high">High</SelectItem>
                                        <SelectItem value="critical">Critical</SelectItem>
                                      </SelectContent>
                                    </Select>
                                    
                                    {/* Recurrence indicators */}
                                    {(todo.recurrenceType && todo.recurrenceType !== 'none') && (
                                      <div className="flex items-center" title={`Recurring ${todo.recurrenceType}`}>
                                        <Repeat className="h-4 w-4 text-blue-500" />
                                      </div>
                                    )}
                                    {todo.isRecurringInstance && (
                                      <Badge variant="outline" className="text-xs py-0 px-2">
                                        <Repeat className="h-3 w-3 mr-1" />
                                        Instance
                                      </Badge>
                                    )}
                                  </div>
                                </div>
                                
                                {/* Desktop: Priority and indicators on the right */}
                                <div className="hidden sm:flex items-center gap-2">
                                  <Select 
                                    value={todo.priority || "medium"} 
                                    onValueChange={(priority) => 
                                      updateTodoMutation.mutate({ todoId: todo.id, updates: { priority } })
                                    }
                                  >
                                    <SelectTrigger className="w-auto h-auto p-0 border-0 bg-transparent hover:bg-muted/50 focus:ring-0">
                                      <Badge 
                                        variant={getPriorityBadgeVariant(todo.priority || "medium")}
                                        className="cursor-pointer hover:bg-opacity-80 transition-colors"
                                      >
                                        {todo.priority || "medium"}
                                      </Badge>
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="low">Low</SelectItem>
                                      <SelectItem value="medium">Medium</SelectItem>
                                      <SelectItem value="high">High</SelectItem>
                                      <SelectItem value="critical">Critical</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  
                                  {(todo.recurrenceType && todo.recurrenceType !== 'none') && (
                                    <div className="flex items-center" title={`Recurring ${todo.recurrenceType}`}>
                                      <Repeat className="h-4 w-4 text-blue-500" />
                                    </div>
                                  )}
                                  {todo.isRecurringInstance && (
                                    <Badge variant="outline" className="text-xs py-0 px-1">
                                      <Repeat className="h-3 w-3 mr-1" />
                                      Instance
                                    </Badge>
                                  )}
                                </div>
                              </div>
                              
                              {/* Description */}
                              {todo.description && (
                                <p className={`text-sm mb-3 leading-relaxed ${todo.completed ? 'line-through text-muted-foreground' : 'text-muted-foreground'}`}>
                                  {todo.description}
                                </p>
                              )}
                              
                              {/* Metadata - Optimized for mobile */}
                              <div className="space-y-2 sm:space-y-0 sm:flex sm:flex-wrap sm:items-center sm:gap-4 text-sm text-muted-foreground">
                                {/* Assignee - Full row on mobile */}
                                <div className="flex items-center gap-2 py-1">
                                  <UserIcon className="h-4 w-4 flex-shrink-0" />
                                  <Select 
                                    value={todo.assigneeId || "unassigned"} 
                                    onValueChange={(assigneeId) => 
                                      updateTodoMutation.mutate({ 
                                        todoId: todo.id, 
                                        updates: { assigneeId: assigneeId === "unassigned" ? null : assigneeId } 
                                      })
                                    }
                                  >
                                    <SelectTrigger className="w-auto h-auto p-1 border-0 bg-transparent hover:bg-muted/50 focus:ring-0 rounded">
                                      <span className="cursor-pointer hover:text-foreground transition-colors font-medium">
                                        {getAssigneeName(todo.assigneeId)}
                                      </span>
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
                                
                                {/* Goal - Full row on mobile if exists */}
                                {todo.goalId && (
                                  <div className="flex items-center gap-2 py-1">
                                    <span>🎯</span>
                                    <span className="font-medium">{getGoalTitle(todo.goalId)}</span>
                                  </div>
                                )}
                                
                                {/* Due Date - Full row on mobile */}
                                <div className="flex items-center gap-2 py-1">
                                  <Clock className="h-4 w-4 flex-shrink-0" />
                                  <input
                                    type="datetime-local"
                                    value={todo.dueDate ? new Date(todo.dueDate).toISOString().slice(0, 16) : ""}
                                    onChange={(e) => {
                                      if (e.target.value) {
                                        updateTodoMutation.mutate({ 
                                          todoId: todo.id, 
                                          updates: { dueDate: new Date(e.target.value).toISOString() } 
                                        });
                                      }
                                    }}
                                    className="bg-transparent border-0 p-1 text-sm text-muted-foreground hover:text-foreground cursor-pointer focus:outline-none focus:ring-1 focus:ring-blue-500 rounded min-w-0 flex-1 sm:w-auto sm:flex-none"
                                    placeholder="Set due date"
                                  />
                                </div>
                                
                                {/* Created Date - Smaller text, less prominent */}
                                <div className="flex items-center gap-2 py-1 text-xs sm:text-sm opacity-70">
                                  <Calendar className="h-3 w-3 flex-shrink-0" />
                                  <span>
                                    {(() => {
                                      const createdDate = new Date(todo.createdAt!);
                                      const daysSince = Math.floor((Date.now() - createdDate.getTime()) / (1000 * 60 * 60 * 24));
                                      return daysSince === 0 ? 'Today' : 
                                             daysSince === 1 ? '1 day ago' : 
                                             `${daysSince} days ago`;
                                    })()}
                                  </span>
                                </div>
                              </div>
                            </div>
                            
                            {/* Actions Menu - Better positioned for mobile */}
                            <div className="flex-shrink-0">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="sm" className="p-2 h-auto min-w-[40px] hover:bg-muted/80" data-testid={`button-todo-menu-${todo.id}`}>
                                    <MoreVertical className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem>
                                    <Pencil className="mr-2 h-4 w-4" />
                                    Edit
                                  </DropdownMenuItem>
                                  <DropdownMenuItem 
                                    className="text-destructive"
                                    onClick={() => deleteTodoMutation.mutate(todo.id)}
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                ))}
              </div>
            ) : (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                  <CheckCircle className="h-12 w-12 text-muted-foreground mb-4" />
                  <h3 className="text-lg font-medium text-card-foreground mb-2">No todos found</h3>
                  <p className="text-muted-foreground mb-4">
                    {searchQuery || statusFilter !== "all" || priorityFilter !== "all"
                      ? "No todos match your current filters."
                      : "Get started by creating your first todo."
                    }
                  </p>
                  {(!searchQuery && statusFilter === "all" && priorityFilter === "all") && (
                    <Button onClick={() => {}} data-testid="button-create-first-todo">
                      <Plus className="mr-2 h-4 w-4" />
                      Create First Todo
                    </Button>
                  )}
                </CardContent>
              </Card>
            )}
            </div>
            ) : (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <CheckCircle className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
                  <h2 className="text-xl font-semibold text-card-foreground mb-2">Select a Team</h2>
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
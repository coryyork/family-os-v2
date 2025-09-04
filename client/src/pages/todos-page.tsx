import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format } from "date-fns";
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
  Trash2
} from "lucide-react";

import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { apiRequest } from "@/lib/queryClient";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { Checkbox } from "@/components/ui/checkbox";

import type { Todo, Team, User, Project } from "@shared/schema";

// Form schema for creating todos
const createTodoSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  priority: z.enum(["critical", "high", "medium", "low"]),
  teamId: z.string().min(1, "Team selection is required"),
  assigneeId: z.string(),
  projectId: z.string(),
  dueDate: z.string().optional(),
});

type CreateTodoFormData = z.infer<typeof createTodoSchema>;

export default function TodosPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [selectedTeamId, setSelectedTeamId] = useState<string>("");
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [formTeamId, setFormTeamId] = useState<string>("");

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

  // Fetch team projects for project selection (for current team view)
  const { data: teamProjects } = useQuery<Project[]>({
    queryKey: ["/api/teams", selectedTeamId, "projects"],
    enabled: !!selectedTeamId,
  });

  // Fetch team members for the form's selected team
  const { data: formTeamMembers } = useQuery<User[]>({
    queryKey: ["/api/teams", formTeamId, "members"],
    enabled: !!formTeamId,
  });

  // Fetch team projects for the form's selected team
  const { data: formTeamProjects } = useQuery<Project[]>({
    queryKey: ["/api/teams", formTeamId, "projects"],
    enabled: !!formTeamId,
  });

  // Auto-select first team if available
  if (teams?.length && !selectedTeamId) {
    setSelectedTeamId(teams[0].id);
  }

  const createTodoForm = useForm<CreateTodoFormData>({
    resolver: zodResolver(createTodoSchema),
    defaultValues: {
      title: "",
      description: "",
      priority: "medium",
      teamId: "",
      assigneeId: "unassigned",
      projectId: "no-project",
      dueDate: "",
    },
  });

  const createTodoMutation = useMutation({
    mutationFn: async (data: CreateTodoFormData) => {
      const todoData = {
        ...data,
        assigneeId: data.assigneeId === "unassigned" ? undefined : data.assigneeId,
        projectId: data.projectId === "no-project" ? undefined : data.projectId,
        dueDate: data.dueDate ? new Date(data.dueDate).toISOString() : undefined,
      };
      const res = await apiRequest("POST", "/api/todos", todoData);
      return { ...await res.json(), teamId: data.teamId };
    },
    onSuccess: (createdTodo) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", createdTodo.teamId, "todos"] });
      setShowCreateDialog(false);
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
    const matchesSearch = todo.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (todo.description || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || 
                         (statusFilter === "completed" && todo.completed) ||
                         (statusFilter === "pending" && !todo.completed);
    const matchesPriority = priorityFilter === "all" || todo.priority === priorityFilter;
    
    return matchesSearch && matchesStatus && matchesPriority;
  }) || [];

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "critical": return "bg-red-500 text-white";
      case "high": return "bg-orange-500 text-white";
      case "medium": return "bg-blue-500 text-white";
      case "low": return "bg-green-500 text-white";
      default: return "bg-gray-500 text-white";
    }
  };

  const getAssigneeName = (assigneeId: string | null) => {
    if (!assigneeId) return "Unassigned";
    const assignee = teamMembers?.find(member => member.id === assigneeId);
    return assignee?.name || "Unknown";
  };

  const getProjectName = (projectId: string | null) => {
    if (!projectId) return "No Project";
    const project = teamProjects?.find(proj => proj.id === projectId);
    return project?.name || "Unknown Project";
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
        <Header onNewItem={() => setShowCreateDialog(true)} />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-6xl mx-auto space-y-4 sm:space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Todos</h1>
                <p className="text-muted-foreground mt-1 text-sm sm:text-base">
                  Track and manage team todos
                </p>
              </div>
              
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4">
                <div className="flex items-center space-x-2 text-muted-foreground">
                  <CheckCircle className="h-5 w-5" />
                  <span className="text-sm font-medium">
                    {filteredTodos.length} todo{filteredTodos.length !== 1 ? 's' : ''}
                  </span>
                </div>
                
                <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
                  <DialogTrigger asChild>
                    <Button data-testid="button-create-todo">
                      <Plus className="h-4 w-4 mr-2" />
                      New Todo
                    </Button>
                  </DialogTrigger>
                <DialogContent className="sm:max-w-[425px]" data-testid="dialog-create-todo">
                  <DialogHeader>
                    <DialogTitle>Create New Todo</DialogTitle>
                  </DialogHeader>
                  <Form {...createTodoForm}>
                    <form onSubmit={createTodoForm.handleSubmit((data) => createTodoMutation.mutate(data))} className="space-y-4">
                      <FormField
                        control={createTodoForm.control}
                        name="title"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Title</FormLabel>
                            <FormControl>
                              <Input placeholder="Todo title..." {...field} data-testid="input-todo-title" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      
                      <FormField
                        control={createTodoForm.control}
                        name="description"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Description</FormLabel>
                            <FormControl>
                              <Textarea placeholder="Describe the todo..." {...field} data-testid="textarea-todo-description" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={createTodoForm.control}
                        name="teamId"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Team *</FormLabel>
                            <Select 
                              onValueChange={(value) => {
                                field.onChange(value);
                                setFormTeamId(value);
                                // Reset assignee and project when team changes
                                createTodoForm.setValue("assigneeId", "unassigned");
                                createTodoForm.setValue("projectId", "no-project");
                              }} 
                              value={field.value}
                            >
                              <FormControl>
                                <SelectTrigger data-testid="select-todo-team">
                                  <SelectValue placeholder="Select team" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {teams?.map((team) => (
                                  <SelectItem key={team.id} value={team.id}>
                                    {team.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={createTodoForm.control}
                        name="priority"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Priority</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                              <FormControl>
                                <SelectTrigger data-testid="select-todo-priority">
                                  <SelectValue placeholder="Select priority" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="critical">Critical</SelectItem>
                                <SelectItem value="high">High</SelectItem>
                                <SelectItem value="medium">Medium</SelectItem>
                                <SelectItem value="low">Low</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={createTodoForm.control}
                        name="assigneeId"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Assignee</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                              <FormControl>
                                <SelectTrigger data-testid="select-todo-assignee">
                                  <SelectValue placeholder="Select assignee" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="unassigned">Unassigned</SelectItem>
                                {formTeamMembers?.map((member) => (
                                  <SelectItem key={member.id} value={member.id}>
                                    {member.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={createTodoForm.control}
                        name="projectId"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Project</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                              <FormControl>
                                <SelectTrigger data-testid="select-todo-project">
                                  <SelectValue placeholder="Select project" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="no-project">No Project</SelectItem>
                                {formTeamProjects?.map((project) => (
                                  <SelectItem key={project.id} value={project.id}>
                                    {project.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={createTodoForm.control}
                        name="dueDate"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Due Date (Optional)</FormLabel>
                            <FormControl>
                              <Input type="date" {...field} data-testid="input-todo-due-date" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <div className="flex justify-end space-x-2 pt-4">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setShowCreateDialog(false)}
                          data-testid="button-cancel-create-todo"
                        >
                          Cancel
                        </Button>
                        <Button 
                          type="submit" 
                          disabled={createTodoMutation.isPending}
                          data-testid="button-submit-create-todo"
                        >
                          {createTodoMutation.isPending ? "Creating..." : "Create Todo"}
                        </Button>
                      </div>
                    </form>
                  </Form>
                </DialogContent>
              </Dialog>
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

            {/* Todos List */}
            {todosLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="text-muted-foreground">Loading todos...</div>
              </div>
            ) : filteredTodos.length > 0 ? (
              <div className="space-y-4">
                {filteredTodos.map((todo) => (
                  <Card key={todo.id} className="hover:shadow-md transition-shadow" data-testid={`card-todo-${todo.id}`}>
                    <CardContent className="p-4 sm:p-6">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="flex items-start space-x-3 flex-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="p-1 h-auto"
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
                          
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-2">
                              <h3 className={`font-medium ${todo.completed ? 'line-through text-muted-foreground' : 'text-card-foreground'}`}>
                                {todo.title}
                              </h3>
                              <Badge className={getPriorityColor(todo.priority || "medium")}>
                                {todo.priority || "medium"}
                              </Badge>
                            </div>
                            
                            {todo.description && (
                              <p className={`text-sm mb-3 ${todo.completed ? 'line-through text-muted-foreground' : 'text-muted-foreground'}`}>
                                {todo.description}
                              </p>
                            )}
                            
                            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                              <div className="flex items-center space-x-1">
                                <UserIcon className="h-3 w-3" />
                                <span>{getAssigneeName(todo.assigneeId)}</span>
                              </div>
                              
                              {todo.projectId && (
                                <div className="flex items-center space-x-1">
                                  <span>📁</span>
                                  <span>{getProjectName(todo.projectId)}</span>
                                </div>
                              )}
                              
                              {todo.dueDate && (
                                <div className="flex items-center space-x-1">
                                  <Clock className="h-3 w-3" />
                                  <span>Due {format(new Date(todo.dueDate), "MMM d, yyyy")}</span>
                                </div>
                              )}
                              
                              <div className="flex items-center space-x-1">
                                <Calendar className="h-3 w-3" />
                                <span>Created {format(new Date(todo.createdAt!), "MMM d, yyyy")}</span>
                              </div>
                            </div>
                          </div>
                        </div>
                        
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" className="p-1" data-testid={`button-todo-menu-${todo.id}`}>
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
                    <Button onClick={() => setShowCreateDialog(true)} data-testid="button-create-first-todo">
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
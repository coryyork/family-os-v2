import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format } from "date-fns";
import { useLocation } from "wouter";
// @ts-ignore - canvas-confetti types not installed
import confetti from "canvas-confetti";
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

import type { Todo, Team, User, Goal } from "@shared/schema";

// Simple schema for quick todo creation
const quickTodoSchema = z.object({
  title: z.string().min(1, "Title is required"),
});

type QuickTodoFormData = z.infer<typeof quickTodoSchema>;

export default function TodosPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [selectedTeamId, setSelectedTeamId] = useState<string>(() => {
    return localStorage.getItem('selectedTeamId') || "";
  });
  
  const [quickTodoTitle, setQuickTodoTitle] = useState("");
  const [quickTodoPriority, setQuickTodoPriority] = useState<string>("3");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [showArchived, setShowArchived] = useState<boolean>(false);
  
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

  // Quick todo creation mutation
  const quickCreateTodoMutation = useMutation({
    mutationFn: async (title: string) => {
      if (!selectedTeamId) {
        throw new Error("No team selected");
      }
      
      const todoData = {
        title,
        description: "",
        priority: quickTodoPriority,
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

  const toggleTodoMutation = useMutation({
    mutationFn: async ({ todoId, completed }: { todoId: string; completed: boolean }) => {
      const res = await apiRequest("PATCH", `/api/todos/${todoId}`, { completed });
      return await res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "todos"] });
      
      // Trigger celebration effect when completing a todo (not uncompleting)
      if (variables.completed) {
        triggerCelebration();
        toast({
          title: "🎉 Great job!",
          description: "Todo completed successfully!",
        });
      }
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
                         (statusFilter === "completed" && todo.completed) ||
                         (statusFilter === "pending" && !todo.completed);
    const matchesPriority = priorityFilter === "all" || todo.priority === priorityFilter;
    const matchesArchiveView = showArchived 
      ? ((todo as any).archived === true)
      : ((todo as any).archived !== true);
    
    return matchesSearch && matchesStatus && matchesPriority && matchesArchiveView;
  }).sort((a, b) => {
    // Sort by priority (5 = highest, 1 = lowest), then by completion status
    const priorityA = parseInt(a.priority || "3");
    const priorityB = parseInt(b.priority || "3");
    
    // Completed todos go to bottom
    if (a.completed && !b.completed) return 1;
    if (!a.completed && b.completed) return -1;
    
    // Higher priority numbers come first
    return priorityB - priorityA;
  }) || [];

  // Eisenhower Priority Matrix utilities
  const getPriorityConfig = (priority: string) => {
    switch (priority) {
      case "5":
        return {
          label: "5 - DO FIRST",
          shortLabel: "5",
          description: "Urgent & Important",
          color: "bg-red-500 text-white",
          badgeVariant: "destructive" as const,
          bgClass: "bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-800"
        };
      case "4":
        return {
          label: "4 - SCHEDULE", 
          shortLabel: "4",
          description: "Important, Not Urgent",
          color: "bg-orange-500 text-white",
          badgeVariant: "default" as const,
          bgClass: "bg-orange-50 dark:bg-orange-950/20 border-orange-200 dark:border-orange-800"
        };
      case "3":
        return {
          label: "3 - DELEGATE",
          shortLabel: "3", 
          description: "Urgent, Not Important",
          color: "bg-yellow-500 text-black",
          badgeVariant: "secondary" as const,
          bgClass: "bg-yellow-50 dark:bg-yellow-950/20 border-yellow-200 dark:border-yellow-800"
        };
      case "2":
        return {
          label: "2 - ELIMINATE",
          shortLabel: "2",
          description: "Not Urgent, Not Important", 
          color: "bg-blue-500 text-white",
          badgeVariant: "outline" as const,
          bgClass: "bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800"
        };
      case "1":
      default:
        return {
          label: "1 - SOMEDAY",
          shortLabel: "1",
          description: "Backlog/Ideas",
          color: "bg-gray-500 text-white",
          badgeVariant: "outline" as const,
          bgClass: "bg-gray-50 dark:bg-gray-950/20 border-gray-200 dark:border-gray-800"
        };
    }
  };

  const getPriorityBadgeVariant = (priority: string) => {
    return getPriorityConfig(priority).badgeVariant;
  };

  // Celebration effect for completed todos
  const triggerCelebration = () => {
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 },
      colors: ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6']
    });
  };

  const getAssigneeName = (assigneeId: string | null) => {
    if (!assigneeId) return "Unassigned";
    const assignee = teamMembers?.find(member => member.id === assigneeId);
    return assignee?.name || "Unknown";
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
                  <Select value={quickTodoPriority} onValueChange={setQuickTodoPriority}>
                    <SelectTrigger className="w-16 h-10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="5" title="Urgent & Important">5</SelectItem>
                      <SelectItem value="4" title="Important, Not Urgent">4</SelectItem>
                      <SelectItem value="3" title="Urgent, Not Important">3</SelectItem>
                      <SelectItem value="2" title="Not Urgent, Not Important">2</SelectItem>
                      <SelectItem value="1" title="Backlog/Ideas">1</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button 
                    onClick={() => quickTodoTitle.trim() && quickCreateTodoMutation.mutate(quickTodoTitle.trim())}
                    disabled={!quickTodoTitle.trim() || quickCreateTodoMutation.isPending}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>

                {/* Search and Filters */}
                <div className="space-y-3">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search todos..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                  
                  {/* Filters */}
                  <div className="flex gap-3 flex-wrap">
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger className="w-32 h-8 text-xs">
                        <SelectValue placeholder="Status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Status</SelectItem>
                        <SelectItem value="pending">Pending</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                      </SelectContent>
                    </Select>
                    
                    <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                      <SelectTrigger className="w-36 h-8 text-xs">
                        <SelectValue placeholder="Priority" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Priorities</SelectItem>
                        <SelectItem value="5">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                            5 - DO FIRST
                          </div>
                        </SelectItem>
                        <SelectItem value="4">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-orange-500 rounded-full"></div>
                            4 - SCHEDULE
                          </div>
                        </SelectItem>
                        <SelectItem value="3">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-yellow-500 rounded-full"></div>
                            3 - DELEGATE
                          </div>
                        </SelectItem>
                        <SelectItem value="2">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                            2 - ELIMINATE
                          </div>
                        </SelectItem>
                        <SelectItem value="1">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-gray-500 rounded-full"></div>
                            1 - SOMEDAY
                          </div>
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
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
                        className="flex items-center gap-3 p-2 rounded border bg-card hover:bg-muted/20 transition-colors"
                      >
                        {/* Completion Toggle */}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="p-1 h-auto min-w-[24px] hover:bg-muted/80"
                          onClick={() => toggleTodoMutation.mutate({ 
                            todoId: todo.id, 
                            completed: !todo.completed 
                          })}
                        >
                          {todo.completed ? (
                            <CheckCircle className="h-4 w-4 text-green-600" />
                          ) : (
                            <Circle className="h-4 w-4 text-muted-foreground" />
                          )}
                        </Button>
                        
                        {/* Main Content */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <div className="flex-1 min-w-0">
                              <h3 className={`font-medium text-sm leading-tight truncate ${todo.completed ? 'line-through text-muted-foreground' : 'text-card-foreground'}`}>
                                {todo.title}
                              </h3>
                              
                              {/* Compact metadata */}
                              <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <UserIcon className="h-3 w-3" />
                                  {getAssigneeName(todo.assigneeId)}
                                </span>
                                
                                {todo.dueDate && (
                                  <span className="flex items-center gap-1">
                                    <Clock className="h-3 w-3" />
                                    {format(new Date(todo.dueDate), "MMM d")}
                                  </span>
                                )}
                              </div>
                            </div>
                            
                            {/* Priority and Actions */}
                            <div className="flex items-center gap-2">
                              <Badge 
                                variant={getPriorityBadgeVariant(todo.priority || "3")}
                                className="text-xs px-1 py-0"
                                title={getPriorityConfig(todo.priority || "3").description}
                              >
                                {getPriorityConfig(todo.priority || "3").shortLabel}
                              </Badge>
                              
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="sm" className="p-1 h-auto min-w-[20px]">
                                    <MoreVertical className="h-3 w-3" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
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
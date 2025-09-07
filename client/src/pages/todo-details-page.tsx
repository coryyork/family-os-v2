import { useParams, useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { ArrowLeft, Calendar, User, Target, CheckCircle, Circle, Edit, Trash2, Save, X } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { apiRequest } from "@/lib/queryClient";
import type { Todo, Team, User as UserType } from "@shared/schema";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { useAuth } from "@/hooks/use-auth";
import TodoActivityFeed from "@/components/todo-activity-feed";

export default function TodoDetailsPage() {
  const params = useParams();
  const [location] = useLocation();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  
  // Manual extraction since useParams() might not be working consistently
  const todoId = params.id || location.split('/').pop() || '';
  
  // Description editing state
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [editedDescription, setEditedDescription] = useState("");
  
  // Date editing state
  const [isEditingDates, setIsEditingDates] = useState(false);
  const [selectedStartDate, setSelectedStartDate] = useState<Date | undefined>();
  const [selectedDueDate, setSelectedDueDate] = useState<Date | undefined>();


  // Early return if no todoId
  if (!todoId) {
    return (
      <div className="min-h-screen bg-background">
        <div className="flex">
          <Sidebar 
            user={user!}
            teams={[]}
            selectedTeamId=""
            onTeamChange={() => {}}
          />
          <div className="flex-1 flex flex-col">
            <Header 
              onNewItem={() => {}}
              teams={[]}
              selectedTeamId=""
              onTeamChange={() => {}}
            />
            <main className="flex-1 p-6">
              <div className="container mx-auto max-w-4xl">
                <div className="text-center py-12">
                  <h2 className="text-2xl font-bold text-muted-foreground mb-2">Invalid Todo URL</h2>
                  <p className="text-muted-foreground mb-4">No todo ID provided in the URL.</p>
                  <Button onClick={() => setLocation("/todos")} variant="outline">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Todos
                  </Button>
                </div>
              </div>
            </main>
          </div>
        </div>
      </div>
    );
  }

  // Fetch user's teams for sidebar
  const { data: teams = [] } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  // Fetch todo details
  const { data: todo, isLoading, error } = useQuery<Todo>({
    queryKey: ["/api/todos", todoId],
    queryFn: () => fetch(`/api/todos/${todoId}`).then(res => res.json()),
    enabled: !!todoId,
  });

  // Fetch all users in the company for assignee selection
  const { data: allUsers = [] } = useQuery<UserType[]>({
    queryKey: ["/api/companies", user?.companyId, "users"],
    enabled: !!user?.companyId,
  });

  // Update todo mutation (including status changes)  
  const updateTodoMutation = useMutation({
    mutationFn: async (data: { status?: string, [key: string]: any }) => {
      const res = await apiRequest("PATCH", `/api/todos/${todoId}`, data);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/todos", todoId] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
    },
  });

  // Update description mutation
  const updateDescriptionMutation = useMutation({
    mutationFn: async (description: string) => {
      const res = await apiRequest("PATCH", `/api/todos/${todoId}`, { description });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/todos`, todoId] });
      setIsEditingDescription(false);
    },
  });

  // Delete todo mutation
  const deleteTodoMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("DELETE", `/api/todos/${todoId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
      setLocation("/todos");
    },
  });

  // Update assignee mutation
  const updateAssigneeMutation = useMutation({
    mutationFn: async (assigneeId: string | null) => {
      if (!todoId) throw new Error("No todo ID available");
      console.log('Updating assignee for todo:', todoId, 'to:', assigneeId);
      const res = await apiRequest("PATCH", `/api/todos/${todoId}`, { assigneeId });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/todos", todoId] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
    },
  });

  const getAssigneeName = (assigneeId: string | null) => {
    if (!assigneeId) return "Unassigned";
    const assignee = allUsers.find(user => user.id === assigneeId);
    return assignee ? assignee.name : "Unknown User";
  };

  const getCreatorName = (createdBy: string) => {
    const creator = allUsers.find(user => user.id === createdBy);
    return creator ? creator.name : "Unknown User";
  };

  const handleStartEditDescription = () => {
    setEditedDescription(todo?.description || "");
    setIsEditingDescription(true);
  };

  const handleSaveDescription = () => {
    updateDescriptionMutation.mutate(editedDescription);
  };

  const handleCancelEditDescription = () => {
    setIsEditingDescription(false);
    setEditedDescription("");
  };

  // Date editing handlers
  const handleStartEditDates = () => {
    setSelectedStartDate(todo?.startDate ? new Date(todo.startDate) : undefined);
    setSelectedDueDate(todo?.dueDate ? new Date(todo.dueDate) : undefined);
    setIsEditingDates(true);
  };

  const handleSaveDates = () => {
    const dateUpdates: any = {};
    
    // Only include fields that have actually changed
    if (selectedStartDate !== undefined) {
      dateUpdates.startDate = selectedStartDate ? selectedStartDate.toISOString() : null;
    }
    if (selectedDueDate !== undefined) {
      dateUpdates.dueDate = selectedDueDate ? selectedDueDate.toISOString() : null;
    }
    
    console.log('Date updates being sent:', dateUpdates);
    updateTodoMutation.mutate(dateUpdates);
    setIsEditingDates(false);
  };

  const handleCancelEditDates = () => {
    setIsEditingDates(false);
    setSelectedStartDate(undefined);
    setSelectedDueDate(undefined);
  };

  const getPriorityDisplay = (priority: string) => {
    switch (priority) {
      case "1": return { text: "Urgent", variant: "destructive" as const };
      case "2": return { text: "High", variant: "secondary" as const };
      case "3": return { text: "Medium", variant: "outline" as const };
      case "4": return { text: "Low", variant: "outline" as const };
      default: return { text: "Medium", variant: "outline" as const };
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="flex">
          <Sidebar 
            user={user!}
            teams={teams}
            selectedTeamId=""
            onTeamChange={() => {}}
          />
          <div className="flex-1 flex flex-col">
            <Header 
              onNewItem={() => {}}
              teams={teams}
              selectedTeamId=""
              onTeamChange={() => {}}
            />
            <main className="flex-1 p-6">
              <div className="container mx-auto max-w-4xl">
                <div className="animate-pulse space-y-4">
                  <div className="h-8 bg-muted rounded w-1/4"></div>
                  <div className="h-64 bg-muted rounded"></div>
                </div>
              </div>
            </main>
          </div>
        </div>
      </div>
    );
  }

  if (error || !todo) {
    return (
      <div className="min-h-screen bg-background">
        <div className="flex">
          <Sidebar 
            user={user!}
            teams={teams}
            selectedTeamId=""
            onTeamChange={() => {}}
          />
          <div className="flex-1 flex flex-col">
            <Header 
              onNewItem={() => {}}
              teams={teams}
              selectedTeamId=""
              onTeamChange={() => {}}
            />
            <main className="flex-1 p-6">
              <div className="container mx-auto max-w-4xl">
                <div className="text-center py-12">
                  <h2 className="text-2xl font-bold text-muted-foreground mb-2">Todo Not Found</h2>
                  <p className="text-muted-foreground mb-4">The todo you're looking for doesn't exist or has been deleted.</p>
                  <Button onClick={() => setLocation("/todos")} variant="outline">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Todos
                  </Button>
                </div>
              </div>
            </main>
          </div>
        </div>
      </div>
    );
  }

  const priorityDisplay = getPriorityDisplay(todo.priority || "3");

  return (
    <div className="min-h-screen bg-background">
      <div className="flex">
        <Sidebar 
          user={user!}
          teams={teams}
          selectedTeamId={todo.teamId}
          onTeamChange={() => {}}
        />
        <div className="flex-1 flex flex-col">
          <Header 
            onNewItem={() => {}}
            teams={teams}
            selectedTeamId={todo.teamId}
            onTeamChange={() => {}}
          />
          <main className="flex-1 p-6">
            <div className="container mx-auto max-w-4xl">
              {/* Header */}
              <div className="flex items-center gap-4 mb-6">
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => setLocation("/todos")}
                  data-testid="button-back-to-todos"
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back to Todos
                </Button>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => updateTodoMutation.mutate({ status: todo.status === "completed" ? "in_progress" : "completed" })}
                    disabled={updateTodoMutation.isPending}
                    data-testid="button-toggle-completion"
                  >
                    {todo.status === "completed" ? (
                      <CheckCircle className="h-5 w-5 text-green-600" />
                    ) : (
                      <Circle className="h-5 w-5 text-muted-foreground" />
                    )}
                  </Button>
                  <h1 className={`text-2xl font-bold ${todo.status === "completed" ? 'line-through text-muted-foreground' : ''}`}>
                    {todo.title}
                  </h1>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Main Content */}
                <div className="lg:col-span-2 space-y-6">
                  {/* Description */}
                  <Card data-testid="card-todo-description">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle>Description</CardTitle>
                      {!isEditingDescription && (
                        <Button variant="ghost" size="sm" onClick={handleStartEditDescription}>
                          <Edit className="h-4 w-4" />
                        </Button>
                      )}
                    </CardHeader>
                    <CardContent>
                      {isEditingDescription ? (
                        <div className="space-y-3">
                          <Textarea
                            value={editedDescription}
                            onChange={(e) => setEditedDescription(e.target.value)}
                            placeholder="Add a description..."
                            className="min-h-[100px]"
                            data-testid="textarea-edit-description"
                          />
                          <div className="flex justify-end space-x-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={handleCancelEditDescription}
                              disabled={updateDescriptionMutation.isPending}
                            >
                              <X className="h-4 w-4 mr-1" />
                              Cancel
                            </Button>
                            <Button
                              size="sm"
                              onClick={handleSaveDescription}
                              disabled={updateDescriptionMutation.isPending}
                              data-testid="button-save-description"
                            >
                              <Save className="h-4 w-4 mr-1" />
                              Save
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div
                          onClick={handleStartEditDescription}
                          className="cursor-pointer hover:bg-muted/50 p-3 rounded-md min-h-[80px] flex items-start border-2 border-transparent hover:border-border transition-all"
                          data-testid="description-click-to-edit"
                        >
                          {todo.description ? (
                            <p className="text-muted-foreground whitespace-pre-wrap">{todo.description}</p>
                          ) : (
                            <p className="text-muted-foreground italic">Click to add a description...</p>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                  
                  {/* Activity Feed */}
                  <div className="h-[600px]">
                    <TodoActivityFeed todoId={todoId} />
                  </div>
                </div>

                {/* Sidebar */}
                <div className="space-y-6">
                  {/* Details */}
                  <Card data-testid="card-todo-details">
                    <CardHeader>
                      <CardTitle>Details</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {/* Status */}
                      <div className="space-y-2">
                        <span className="text-sm font-medium">Status</span>
                        <Select
                          value={todo.status || "not_started"}
                          onValueChange={(value) => {
                            updateTodoMutation.mutate({ status: value as any });
                          }}
                          disabled={updateTodoMutation.isPending}
                        >
                          <SelectTrigger className="w-full" data-testid="select-status">
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="not_started">Not Started</SelectItem>
                            <SelectItem value="in_progress">In Progress</SelectItem>
                            <SelectItem value="completed">Completed</SelectItem>
                            <SelectItem value="on_hold">On Hold</SelectItem>
                            <SelectItem value="blocked">Blocked</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <Separator />

                      {/* Priority */}
                      <div className="space-y-2">
                        <span className="text-sm font-medium">Priority</span>
                        <Select
                          value={todo.priority || "3"}
                          onValueChange={(value) => {
                            updateTodoMutation.mutate({ priority: value });
                          }}
                          disabled={updateTodoMutation.isPending}
                        >
                          <SelectTrigger className="w-full" data-testid="select-priority">
                            <SelectValue placeholder="Select priority" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1">🔥 Critical</SelectItem>
                            <SelectItem value="2">⚠️ High</SelectItem>
                            <SelectItem value="3">📋 Medium</SelectItem>
                            <SelectItem value="4">📝 Low</SelectItem>
                            <SelectItem value="5">⬇️ Lowest</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <Separator />

                      {/* Assignee */}
                      <div className="space-y-2">
                        <span className="text-sm font-medium flex items-center gap-2">
                          <User className="h-4 w-4" />
                          Assignee
                        </span>
                        <Select
                          value={todo.assigneeId || "unassigned"}
                          onValueChange={(value) => {
                            const assigneeId = value === "unassigned" ? null : value;
                            updateAssigneeMutation.mutate(assigneeId);
                          }}
                          disabled={updateAssigneeMutation.isPending}
                        >
                          <SelectTrigger className="w-full" data-testid="select-assignee">
                            <SelectValue placeholder="Select assignee" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="unassigned">Unassigned</SelectItem>
                            {allUsers.map((user) => (
                              <SelectItem key={user.id} value={user.id}>
                                {user.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <Separator />

                      {/* Created by */}
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium flex items-center gap-2">
                          <User className="h-4 w-4" />
                          Created by
                        </span>
                        <span className="text-sm text-muted-foreground" data-testid="text-created-by">
                          {getCreatorName(todo.createdBy)}
                        </span>
                      </div>

                      {/* Dates */}
                      <Separator />
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium flex items-center gap-2">
                            <Calendar className="h-4 w-4" />
                            Dates
                          </span>
                          {!isEditingDates && (
                            <Button variant="ghost" size="sm" onClick={handleStartEditDates}>
                              <Edit className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                        
                        {isEditingDates ? (
                          <div className="space-y-3">
                            <div className="grid grid-cols-2 gap-2">
                              <div className="space-y-2">
                                <label className="text-xs text-muted-foreground">Start</label>
                                <div className="flex gap-1">
                                  <Popover>
                                    <PopoverTrigger asChild>
                                      <Button
                                        variant="outline"
                                        className={cn(
                                          "flex-1 justify-start text-left font-normal",
                                          !selectedStartDate && "text-muted-foreground"
                                        )}
                                      >
                                        <Calendar className="mr-2 h-4 w-4" />
                                        {selectedStartDate ? format(selectedStartDate, "MMM dd") : "Start"}
                                      </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0" align="start">
                                      <CalendarComponent
                                        mode="single"
                                        selected={selectedStartDate}
                                        onSelect={setSelectedStartDate}
                                        initialFocus
                                      />
                                    </PopoverContent>
                                  </Popover>
                                  {selectedStartDate && (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="px-2"
                                      onClick={() => setSelectedStartDate(undefined)}
                                      data-testid="button-clear-start-date"
                                    >
                                      <X className="h-4 w-4" />
                                    </Button>
                                  )}
                                </div>
                              </div>
                              
                              <div className="space-y-2">
                                <label className="text-xs text-muted-foreground">Due</label>
                                <div className="flex gap-1">
                                  <Popover>
                                    <PopoverTrigger asChild>
                                      <Button
                                        variant="outline"
                                        className={cn(
                                          "flex-1 justify-start text-left font-normal",
                                          !selectedDueDate && "text-muted-foreground"
                                        )}
                                      >
                                        <Calendar className="mr-2 h-4 w-4" />
                                        {selectedDueDate ? format(selectedDueDate, "MMM dd") : "Due"}
                                      </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0" align="start">
                                      <CalendarComponent
                                        mode="single"
                                        selected={selectedDueDate}
                                        onSelect={setSelectedDueDate}
                                        initialFocus
                                      />
                                    </PopoverContent>
                                  </Popover>
                                  {selectedDueDate && (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="px-2"
                                      onClick={() => setSelectedDueDate(undefined)}
                                      data-testid="button-clear-due-date"
                                    >
                                      <X className="h-4 w-4" />
                                    </Button>
                                  )}
                                </div>
                              </div>
                            </div>
                            
                            <div className="flex justify-end space-x-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={handleCancelEditDates}
                                disabled={updateTodoMutation.isPending}
                              >
                                <X className="h-4 w-4 mr-1" />
                                Cancel
                              </Button>
                              <Button
                                size="sm"
                                onClick={handleSaveDates}
                                disabled={updateTodoMutation.isPending}
                                data-testid="button-save-dates"
                              >
                                <Save className="h-4 w-4 mr-1" />
                                Save
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1 cursor-pointer" onClick={handleStartEditDates}>
                            {todo.startDate && (
                              <div className="text-xs text-muted-foreground">
                                Start: {format(new Date(todo.startDate), "PPP")}
                              </div>
                            )}
                            {todo.dueDate ? (
                              <div className="text-xs text-muted-foreground">
                                Due: {format(new Date(todo.dueDate), "PPP")}
                              </div>
                            ) : (
                              <div className="text-xs text-muted-foreground italic">
                                Click to set dates...
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Goal */}
                      {todo.goalId && (
                        <>
                          <Separator />
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium flex items-center gap-2">
                              <Target className="h-4 w-4" />
                              Goal
                            </span>
                            <Button variant="link" size="sm" className="p-0 h-auto">
                              View Goal
                            </Button>
                          </div>
                        </>
                      )}
                    </CardContent>
                  </Card>

                  {/* Actions */}
                  <Card data-testid="card-todo-actions">
                    <CardHeader>
                      <CardTitle>Actions</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <Button variant="outline" className="w-full" size="sm">
                        <Edit className="mr-2 h-4 w-4" />
                        Edit Todo
                      </Button>
                      <Button 
                        variant="destructive" 
                        className="w-full" 
                        size="sm"
                        onClick={() => deleteTodoMutation.mutate()}
                        disabled={deleteTodoMutation.isPending}
                        data-testid="button-delete-todo"
                      >
                        <Trash2 className="mr-2 h-4 w-4" />
                        Delete Todo
                      </Button>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
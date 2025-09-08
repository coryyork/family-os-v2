import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Skeleton } from "@/components/ui/skeleton";
import { CheckSquare, Plus, Calendar as CalendarIcon, Clock, ExternalLink, MoreHorizontal } from "lucide-react";
import { Todo } from "@shared/schema";
import { Link } from "wouter";
import { format, addDays, setHours, setMinutes, nextMonday } from "date-fns";
import { cn } from "@/lib/utils";
import { apiRequest } from "@/lib/queryClient";

interface MyTodosProps {
  teamId: string;
}

const getPriorityColor = (priority: string) => {
  switch (priority) {
    case "1": return "bg-red-500";
    case "2": return "bg-orange-500"; 
    case "3": return "bg-yellow-500";
    case "4": return "bg-green-500";
    case "5": return "bg-blue-500";
    default: return "bg-gray-500";
  }
};

const formatDueDate = (dueDate: string) => {
  const date = new Date(dueDate);
  const today = new Date();
  const tomorrow = addDays(today, 1);
  
  if (date.toDateString() === today.toDateString()) {
    return "Today";
  }
  if (date.toDateString() === tomorrow.toDateString()) {
    return "Tomorrow";
  }
  if (date < today) {
    return "Overdue";
  }
  return format(date, "MMM d");
};

export default function MyTodos({ teamId }: MyTodosProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTodoTitle, setNewTodoTitle] = useState("");
  const [selectedDate, setSelectedDate] = useState<Date>();
  const [showDatePicker, setShowDatePicker] = useState(false);

  const { data: userTodos, isLoading } = useQuery<Todo[]>({
    queryKey: [`/api/users/${user?.id}/todos`],
    enabled: !!user?.id,
  });

  const createTodoMutation = useMutation({
    mutationFn: (todoData: any) => apiRequest("/api/todos", "POST", todoData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/todos`] });
      setNewTodoTitle("");
      setSelectedDate(undefined);
      setShowCreateForm(false);
    },
  });

  const updateTodoMutation = useMutation({
    mutationFn: ({ todoId, updates }: { todoId: string; updates: any }) => 
      apiRequest(`/api/todos/${todoId}`, "PATCH", updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/todos`] });
    },
  });

  const handleCreateTodo = () => {
    if (!newTodoTitle.trim() || !user?.id || !teamId) return;

    const dueDate = selectedDate ? selectedDate.toISOString() : undefined;

    createTodoMutation.mutate({
      title: newTodoTitle,
      description: "",
      teamId: teamId,
      assigneeId: user.id,
      priority: "3",
      status: "todo",
      dueDate,
    });
  };

  const handleToggleComplete = (todo: Todo) => {
    updateTodoMutation.mutate({
      todoId: todo.id,
      updates: { status: todo.status === "completed" ? "not_started" : "completed" },
    });
  };

  const handleReschedule = (todo: Todo, newDate: Date) => {
    updateTodoMutation.mutate({
      todoId: todo.id,
      updates: { dueDate: newDate },
    });
  };

  const getQuickRescheduleDate = (type: 'today' | 'tomorrow' | 'nextMonday') => {
    const baseDate = new Date();
    switch (type) {
      case 'today':
        return setMinutes(setHours(baseDate, 17), 0); // Today 5 PM
      case 'tomorrow':
        return setMinutes(setHours(addDays(baseDate, 1), 17), 0); // Tomorrow 5 PM
      case 'nextMonday':
        return setMinutes(setHours(nextMonday(baseDate), 17), 0); // Next Monday 5 PM
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>My Todos</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="p-3 bg-muted rounded-lg">
                <Skeleton className="h-5 w-3/4 mb-2" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  // Sort todos by due date (upcoming first, then no due date, then overdue)
  const sortedTodos = userTodos?.filter(todo => todo.status !== "completed")
    .sort((a, b) => {
      if (!a.dueDate && !b.dueDate) return 0;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    }) || [];

  const dueTodayCount = sortedTodos.filter(todo => 
    todo.dueDate && 
    new Date(todo.dueDate).toDateString() === new Date().toDateString()
  ).length;

  return (
    <Card>
      <CardHeader className="border-b border-border">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg font-semibold text-card-foreground">My Todos</CardTitle>
          <div className="flex items-center space-x-2">
            {dueTodayCount > 0 && (
              <Badge className="bg-yellow-500 text-white" data-testid="badge-due-today-count">
                {dueTodayCount} Due Today
              </Badge>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowCreateForm(!showCreateForm)}
              data-testid="button-toggle-create-todo"
            >
              <Plus className="h-4 w-4 mr-1" />
              Add Todo
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-6">
        {/* Quick Create Form */}
        {showCreateForm && (
          <div className="mb-6 p-4 bg-muted rounded-lg border">
            <div className="space-y-3">
              <Input
                placeholder="What needs to be done?"
                value={newTodoTitle}
                onChange={(e) => setNewTodoTitle(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleCreateTodo()}
                data-testid="input-new-todo-title"
                autoFocus
              />
              <div className="flex items-center space-x-2">
                <Popover open={showDatePicker} onOpenChange={setShowDatePicker}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className={cn(
                        "justify-start text-left font-normal",
                        !selectedDate && "text-muted-foreground"
                      )}
                      data-testid="button-select-due-date"
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {selectedDate ? format(selectedDate, "PPP") : "Pick due date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={selectedDate}
                      onSelect={setSelectedDate}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
                <Button
                  size="sm"
                  onClick={handleCreateTodo}
                  disabled={!newTodoTitle.trim() || createTodoMutation.isPending}
                  data-testid="button-create-todo"
                >
                  {createTodoMutation.isPending ? "Creating..." : "Create"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setShowCreateForm(false);
                    setNewTodoTitle("");
                    setSelectedDate(undefined);
                  }}
                  data-testid="button-cancel-create-todo"
                >
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        )}

        {sortedTodos.length === 0 ? (
          <div className="text-center py-8">
            <CheckSquare className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">No todos yet</p>
            <p className="text-sm text-muted-foreground mt-1">Create your first todo to get started!</p>
          </div>
        ) : (
          <div className="space-y-3">
            {sortedTodos.slice(0, 10).map((todo, index) => {
              const isOverdue = todo.dueDate && new Date(todo.dueDate) < new Date();
              const isDueToday = todo.dueDate && 
                new Date(todo.dueDate).toDateString() === new Date().toDateString();

              return (
                <div key={todo.id} className="flex items-center space-x-3 p-3 bg-muted rounded-lg group" data-testid={`card-todo-${index}`}>
                  <Checkbox 
                    checked={todo.status === "completed"}
                    onCheckedChange={() => handleToggleComplete(todo)}
                    className="text-blue-500"
                    data-testid={`checkbox-todo-${index}`}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-2">
                      <p className="text-card-foreground font-medium truncate" data-testid={`text-todo-title-${index}`}>
                        {todo.title}
                      </p>
                      <Link href={`/todos/${todo.id}`}>
                        <Button variant="ghost" size="sm" className="opacity-0 group-hover:opacity-100 transition-opacity h-6 w-6 p-0" data-testid={`link-todo-details-${index}`}>
                          <ExternalLink className="h-3 w-3" />
                        </Button>
                      </Link>
                    </div>
                    <div className="flex items-center space-x-2 mt-1">
                      {todo.dueDate && (
                        <span className={cn(
                          "text-xs",
                          isOverdue ? "text-red-600" : isDueToday ? "text-yellow-600" : "text-muted-foreground"
                        )}>
                          {formatDueDate(todo.dueDate)}
                        </span>
                      )}
                      <Badge 
                        className={`text-white text-xs ${getPriorityColor(todo.priority || '3')}`}
                        variant="secondary"
                      >
                        {todo.priority === "1" ? "Critical" : todo.priority === "2" ? "High" : todo.priority === "3" ? "Medium" : todo.priority === "4" ? "Low" : "Lowest"}
                      </Badge>
                    </div>
                  </div>
                  
                  {/* Quick Reschedule Menu */}
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className="opacity-0 group-hover:opacity-100 transition-opacity h-8 w-8 p-0"
                        data-testid={`button-reschedule-menu-${index}`}
                      >
                        <Clock className="h-4 w-4" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-48 p-2">
                      <div className="space-y-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="w-full justify-start text-xs"
                          onClick={() => handleReschedule(todo, getQuickRescheduleDate('today'))}
                          data-testid={`button-reschedule-today-${index}`}
                        >
                          Today 5PM
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="w-full justify-start text-xs"
                          onClick={() => handleReschedule(todo, getQuickRescheduleDate('tomorrow'))}
                          data-testid={`button-reschedule-tomorrow-${index}`}
                        >
                          Tomorrow 5PM
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="w-full justify-start text-xs"
                          onClick={() => handleReschedule(todo, getQuickRescheduleDate('nextMonday'))}
                          data-testid={`button-reschedule-monday-${index}`}
                        >
                          Next Monday 5PM
                        </Button>
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>
              );
            })}
            {sortedTodos.length > 10 && (
              <div className="text-center pt-2">
                <Link href="/todos">
                  <Button variant="ghost" size="sm" data-testid="link-view-all-todos">
                    View all {sortedTodos.length} todos →
                  </Button>
                </Link>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
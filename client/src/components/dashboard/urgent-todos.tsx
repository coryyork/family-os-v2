import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { CheckSquare } from "lucide-react";
import { Todo } from "@shared/schema";
import { Skeleton } from "@/components/ui/skeleton";

interface UrgentTodosProps {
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

export default function UrgentTodos({ teamId }: UrgentTodosProps) {
  const { data: todos, isLoading } = useQuery<Todo[]>({
    queryKey: ["/api/teams", teamId, "todos"],
    enabled: !!teamId,
  });

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Urgent Todos</CardTitle>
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

  const urgentTodos = todos?.filter(todo => 
    !todo.completed && 
    (todo.priority === "1" || todo.priority === "2" || 
     (todo.dueDate && new Date(todo.dueDate) <= new Date(Date.now() + 24 * 60 * 60 * 1000)))
  ).slice(0, 5) || [];

  const dueTodayCount = todos?.filter(todo => 
    !todo.completed && 
    todo.dueDate && 
    new Date(todo.dueDate).toDateString() === new Date().toDateString()
  ).length || 0;

  return (
    <Card>
      <CardHeader className="border-b border-border">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg font-semibold text-card-foreground">Urgent Todos</CardTitle>
          {dueTodayCount > 0 && (
            <Badge className="bg-yellow-500 text-white" data-testid="badge-due-today-count">
              {dueTodayCount} Due Today
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="p-6">
        {urgentTodos.length === 0 ? (
          <div className="text-center py-8">
            <CheckSquare className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">No urgent todos</p>
            <p className="text-sm text-muted-foreground mt-1">You're all caught up!</p>
          </div>
        ) : (
          <div className="space-y-3">
            {urgentTodos.map((todo, index) => {
              const isUrgent = todo.dueDate && new Date(todo.dueDate) <= new Date();
              const isDueToday = todo.dueDate && 
                new Date(todo.dueDate).toDateString() === new Date().toDateString();

              return (
                <div key={todo.id} className="flex items-center space-x-3 p-3 bg-muted rounded-lg" data-testid={`card-todo-${index}`}>
                  <Checkbox 
                    checked={todo.completed ?? false} 
                    className="text-blue-500"
                    data-testid={`checkbox-todo-${index}`}
                  />
                  <div className="flex-1">
                    <p className="text-card-foreground font-medium" data-testid={`text-todo-title-${index}`}>
                      {todo.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {todo.assigneeId ? "Assigned" : "Unassigned"}
                    </p>
                  </div>
                  <Badge 
                    className={`text-white text-xs font-medium ${
                      isUrgent ? "bg-red-500" : isDueToday ? "bg-yellow-500" : "bg-orange-500"
                    }`}
                  >
                    {isUrgent ? "Overdue" : isDueToday ? "Due Today" : "Due Soon"}
                  </Badge>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

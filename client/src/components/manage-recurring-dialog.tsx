import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { 
  Calendar,
  Repeat,
  X,
  Trash2,
  Clock,
  User as UserIcon,
  Plus
} from "lucide-react";

import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Alert, AlertDescription } from "@/components/ui/alert";

import type { Todo } from "@shared/schema";

interface ManageRecurringDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateNew?: () => void;
}

export default function ManageRecurringDialog({
  isOpen,
  onClose,
  onCreateNew,
}: ManageRecurringDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch all recurring todos for current user
  const { data: recurringTodos, isLoading, error } = useQuery<Todo[]>({
    queryKey: ["/api/recurring-todos"],
    enabled: isOpen, // Only fetch when dialog is open
  });

  // Cancel recurrence mutation
  const cancelRecurrenceMutation = useMutation({
    mutationFn: async (todoId: string) => {
      const res = await apiRequest("DELETE", `/api/recurring-todos/${todoId}`);
      return await res.json();
    },
    onSuccess: (data, todoId) => {
      queryClient.invalidateQueries({ queryKey: ["/api/recurring-todos"] });
      // Also invalidate team todos since the recurrence status changed
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
      toast({
        title: "Success",
        description: "Recurring schedule cancelled successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to cancel recurring schedule",
        variant: "destructive",
      });
    },
  });

  // Format recurrence pattern for display
  const formatRecurrencePattern = (todo: Todo) => {
    if (!todo.recurrenceType || todo.recurrenceType === "none") {
      return "Not recurring";
    }

    const interval = todo.recurrenceInterval || 1;
    const type = todo.recurrenceType;
    
    let pattern = "";
    
    if (interval === 1) {
      pattern = type.charAt(0).toUpperCase() + type.slice(1);
    } else {
      pattern = `Every ${interval} ${type}s`;
    }

    // Add weekdays only note for daily recurrence
    if (type === "daily" && todo.recurrenceWeekdaysOnly) {
      pattern += " (weekdays only)";
    }

    // Add specific days for weekly recurrence
    if (type === "weekly" && todo.recurrenceDaysOfWeek && todo.recurrenceDaysOfWeek.length > 0) {
      const days = todo.recurrenceDaysOfWeek.map(day => 
        day.charAt(0).toUpperCase() + day.slice(1)
      ).join(", ");
      pattern += ` (${days})`;
    }

    return pattern;
  };

  // Get next due date
  const getNextDueDate = (todo: Todo) => {
    if (todo.nextRecurrenceDate) {
      return format(new Date(todo.nextRecurrenceDate), "MMM d, yyyy");
    }
    if (todo.dueDate) {
      return format(new Date(todo.dueDate), "MMM d, yyyy");
    }
    return "No due date";
  };

  // Get recurrence end date
  const getEndDate = (todo: Todo) => {
    if (todo.recurrenceEndDate) {
      return format(new Date(todo.recurrenceEndDate), "MMM d, yyyy");
    }
    return "No end date";
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[80vh]" data-testid="dialog-manage-recurring">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Repeat className="h-5 w-5" />
            Manage Recurring Todos
          </DialogTitle>
        </DialogHeader>

        <ScrollArea className="max-h-[60vh]">
          <div className="space-y-4">
            {isLoading && (
              <div className="flex items-center justify-center py-8">
                <div className="text-muted-foreground">Loading recurring todos...</div>
              </div>
            )}

            {error && (
              <Alert variant="destructive" data-testid="alert-error">
                <AlertDescription>
                  Failed to load recurring todos. Please try again.
                </AlertDescription>
              </Alert>
            )}

            {!isLoading && !error && (!recurringTodos || recurringTodos.length === 0) && (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Repeat className="h-12 w-12 text-muted-foreground mb-4" />
                <h3 className="text-lg font-medium text-muted-foreground mb-2">
                  No Recurring Todos
                </h3>
                <p className="text-sm text-muted-foreground">
                  You don't have any recurring todos set up yet.
                </p>
              </div>
            )}

            {recurringTodos && recurringTodos.length > 0 && (
              <div className="space-y-3">
                {recurringTodos.map((todo) => (
                  <Card key={todo.id} data-testid={`card-recurring-todo-${todo.id}`}>
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <CardTitle className="text-base font-medium text-foreground truncate" data-testid={`text-todo-title-${todo.id}`}>
                            {todo.title}
                          </CardTitle>
                          {todo.description && (
                            <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                              {todo.description}
                            </p>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => cancelRecurrenceMutation.mutate(todo.id)}
                          disabled={cancelRecurrenceMutation.isPending}
                          data-testid={`button-cancel-recurrence-${todo.id}`}
                          className="text-destructive hover:text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardHeader>
                    
                    <CardContent className="pt-0">
                      <div className="space-y-3">
                        <div className="flex items-center gap-2">
                          <Repeat className="h-4 w-4 text-muted-foreground" />
                          <Badge variant="secondary" data-testid={`badge-pattern-${todo.id}`}>
                            {formatRecurrencePattern(todo)}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                          <div className="flex items-center gap-2">
                            <Clock className="h-4 w-4 text-muted-foreground" />
                            <span className="text-muted-foreground">Next due:</span>
                            <span className="font-medium" data-testid={`text-next-due-${todo.id}`}>
                              {getNextDueDate(todo)}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-muted-foreground" />
                            <span className="text-muted-foreground">Ends:</span>
                            <span className="font-medium" data-testid={`text-end-date-${todo.id}`}>
                              {getEndDate(todo)}
                            </span>
                          </div>
                        </div>

                        {todo.recurrenceCreationStrategy && (
                          <div className="text-xs text-muted-foreground" data-testid={`text-strategy-${todo.id}`}>
                            Strategy: {todo.recurrenceCreationStrategy === "all_at_once" 
                              ? "All instances created at once" 
                              : "Spawn at due date"}
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </ScrollArea>

        <Separator />

        <div className="flex justify-between">
          {onCreateNew && (
            <Button 
              onClick={() => {
                onClose();
                onCreateNew();
              }} 
              className="gap-2"
              data-testid="button-create-new-recurring"
            >
              <Plus className="h-4 w-4" />
              Create New Recurring Todo
            </Button>
          )}
          <div className="flex-1" />
          <Button variant="outline" onClick={onClose} data-testid="button-close-dialog">
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { 
  DndContext, 
  DragEndEvent, 
  DragOverlay, 
  DragStartEvent,
  useDraggable,
  useDroppable,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors
} from "@dnd-kit/core";
import { format, startOfWeek, addDays, addWeeks, subWeeks, isSameDay, parseISO, setHours, setMinutes } from "date-fns";
import { ChevronLeft, ChevronRight, GripVertical, CheckCircle2, Circle, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import type { Todo } from "@shared/schema";

const HOURS = Array.from({ length: 18 }, (_, i) => i + 6);
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface DraggableTodoProps {
  todo: Todo;
  isDragging?: boolean;
}

function DraggableTodo({ todo, isDragging }: DraggableTodoProps) {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: `todo-${todo.id}`,
    data: { todo },
  });

  const style = transform ? {
    transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
  } : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={`p-3 bg-card border rounded-lg cursor-grab active:cursor-grabbing transition-all ${
        isDragging ? 'opacity-50' : 'hover:border-primary/50 hover:shadow-sm'
      }`}
      data-testid={`draggable-todo-${todo.id}`}
    >
      <div className="flex items-start gap-2">
        <GripVertical className="h-4 w-4 text-muted-foreground mt-0.5 flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            {todo.status === 'completed' ? (
              <CheckCircle2 className="h-4 w-4 text-green-500 flex-shrink-0" />
            ) : (
              <Circle className="h-4 w-4 text-muted-foreground flex-shrink-0" />
            )}
            <span className={`text-sm font-medium truncate ${todo.status === 'completed' ? 'line-through text-muted-foreground' : ''}`}>
              {todo.title}
            </span>
          </div>
          {todo.dueDate && (
            <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" />
              {format(new Date(todo.dueDate), "MMM d, h:mm a")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CalendarSlotTodo({ todo }: { todo: Todo }) {
  return (
    <div
      className="px-2 py-1 bg-primary/10 border border-primary/20 rounded text-xs truncate mb-1"
      data-testid={`calendar-todo-${todo.id}`}
    >
      <span className="font-medium">{todo.title}</span>
    </div>
  );
}

interface DroppableSlotProps {
  date: Date;
  hour: number;
  scheduledTodos: Todo[];
}

function DroppableSlot({ date, hour, scheduledTodos }: DroppableSlotProps) {
  const slotId = `slot-${format(date, 'yyyy-MM-dd')}-${hour}`;
  const { setNodeRef, isOver } = useDroppable({
    id: slotId,
    data: { date, hour },
  });

  return (
    <div
      ref={setNodeRef}
      className={`min-h-[48px] border-b border-r border-border/50 p-1 transition-colors ${
        isOver ? 'bg-primary/20 ring-2 ring-primary ring-inset' : 'hover:bg-muted/30'
      }`}
      data-testid={`droppable-slot-${slotId}`}
    >
      {scheduledTodos.map(todo => (
        <CalendarSlotTodo key={todo.id} todo={todo} />
      ))}
    </div>
  );
}

export default function WeeklyPlanningPage() {
  const { user } = useAuth();
  const { teams, selectedTeamId, handleTeamChange } = useTeam();
  const { toast } = useToast();
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 0 }));
  const [activeTodo, setActiveTodo] = useState<Todo | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  const { data: todos = [], isLoading: isTodosLoading } = useQuery<Todo[]>({
    queryKey: ["/api/users", user?.id, "todos"],
    queryFn: async () => {
      if (!user?.id) return [];
      const response = await fetch(`/api/users/${user.id}/todos`);
      if (!response.ok) throw new Error("Failed to fetch todos");
      return response.json();
    },
    enabled: !!user?.id,
  });

  const updateTodoMutation = useMutation({
    mutationFn: async ({ todoId, dueDate }: { todoId: number; dueDate: string }) => {
      return apiRequest("PATCH", `/api/todos/${todoId}`, { dueDate });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users", user?.id, "todos"] });
      toast({
        title: "Todo scheduled",
        description: "The todo has been scheduled to the selected time.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update todo due date.",
        variant: "destructive",
      });
    },
  });

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  }, [weekStart]);

  const unscheduledTodos = useMemo(() => {
    return todos.filter(todo => !todo.dueDate);
  }, [todos]);

  const scheduledTodosMap = useMemo(() => {
    const map = new Map<string, Todo[]>();
    todos.forEach(todo => {
      if (todo.dueDate) {
        const date = new Date(todo.dueDate);
        const hour = date.getHours();
        const key = `${format(date, 'yyyy-MM-dd')}-${hour}`;
        if (!map.has(key)) {
          map.set(key, []);
        }
        map.get(key)!.push(todo);
      }
    });
    return map;
  }, [todos]);

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const todoData = active.data.current?.todo as Todo | undefined;
    if (todoData) {
      setActiveTodo(todoData);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveTodo(null);

    if (!over) return;

    const todoData = active.data.current?.todo as Todo | undefined;
    const slotData = over.data.current as { date: Date; hour: number } | undefined;

    if (todoData && slotData) {
      const newDueDate = setMinutes(setHours(slotData.date, slotData.hour), 0);
      updateTodoMutation.mutate({
        todoId: todoData.id,
        dueDate: newDueDate.toISOString(),
      });
    }
  };

  const navigateWeek = (direction: 'prev' | 'next') => {
    setWeekStart(current => 
      direction === 'next' ? addWeeks(current, 1) : subWeeks(current, 1)
    );
  };

  const goToCurrentWeek = () => {
    setWeekStart(startOfWeek(new Date(), { weekStartsOn: 0 }));
  };

  return (
    <div className="flex h-screen bg-background">
      <Sidebar 
        user={user}
        teams={teams ?? []}
        selectedTeamId={selectedTeamId}
        onTeamChange={handleTeamChange}
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
        />
        <main className="flex-1 overflow-hidden p-4">
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <div className="flex h-full gap-4">
              <Card className="w-80 flex-shrink-0 flex flex-col">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2">
                    <span data-testid="text-ingredients-title">Ingredients</span>
                    <Badge variant="secondary" data-testid="badge-todo-count">
                      {unscheduledTodos.length}
                    </Badge>
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Drag todos to schedule them
                  </p>
                </CardHeader>
                <CardContent className="flex-1 overflow-hidden p-0">
                  <ScrollArea className="h-full px-4 pb-4">
                    <div className="space-y-2">
                      {isTodosLoading ? (
                        <div className="text-center text-muted-foreground py-4">
                          Loading todos...
                        </div>
                      ) : unscheduledTodos.length === 0 ? (
                        <div className="text-center text-muted-foreground py-4">
                          No unscheduled todos
                        </div>
                      ) : (
                        unscheduledTodos.map(todo => (
                          <DraggableTodo 
                            key={todo.id} 
                            todo={todo}
                            isDragging={activeTodo?.id === todo.id}
                          />
                        ))
                      )}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>

              <Card className="flex-1 flex flex-col overflow-hidden">
                <CardHeader className="pb-3 flex-shrink-0">
                  <div className="flex items-center justify-between">
                    <CardTitle data-testid="text-week-title">
                      Your Perfect Week
                    </CardTitle>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigateWeek('prev')}
                        data-testid="button-prev-week"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={goToCurrentWeek}
                        data-testid="button-today"
                      >
                        Today
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigateWeek('next')}
                        data-testid="button-next-week"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {format(weekStart, "MMMM d")} - {format(addDays(weekStart, 6), "MMMM d, yyyy")}
                  </p>
                </CardHeader>
                <CardContent className="flex-1 overflow-hidden p-0">
                  <div className="h-full overflow-auto">
                    <div className="min-w-[700px]">
                      <div className="grid grid-cols-8 sticky top-0 bg-background z-10 border-b">
                        <div className="p-2 text-center text-xs font-medium text-muted-foreground border-r">
                          Time
                        </div>
                        {weekDays.map((day, idx) => (
                          <div
                            key={idx}
                            className={`p-2 text-center border-r ${
                              isSameDay(day, new Date()) ? 'bg-primary/10' : ''
                            }`}
                            data-testid={`day-header-${idx}`}
                          >
                            <div className="text-xs font-medium text-muted-foreground">
                              {DAYS[idx]}
                            </div>
                            <div className={`text-lg font-semibold ${
                              isSameDay(day, new Date()) ? 'text-primary' : ''
                            }`}>
                              {format(day, "d")}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-8">
                        {HOURS.map(hour => (
                          <div key={hour} className="contents">
                            <div className="p-2 text-xs text-muted-foreground text-right border-r border-b sticky left-0 bg-background">
                              {hour === 12 ? '12pm' : hour > 12 ? `${hour - 12}pm` : `${hour}am`}
                            </div>
                            {weekDays.map((day, dayIdx) => {
                              const slotKey = `${format(day, 'yyyy-MM-dd')}-${hour}`;
                              const scheduledTodos = scheduledTodosMap.get(slotKey) || [];
                              return (
                                <DroppableSlot
                                  key={`${dayIdx}-${hour}`}
                                  date={day}
                                  hour={hour}
                                  scheduledTodos={scheduledTodos}
                                />
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <DragOverlay>
              {activeTodo ? (
                <div className="p-3 bg-card border rounded-lg shadow-lg opacity-90 w-64">
                  <div className="flex items-center gap-2">
                    <Circle className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium truncate">{activeTodo.title}</span>
                  </div>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        </main>
      </div>
    </div>
  );
}

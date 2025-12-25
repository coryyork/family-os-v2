import { useState, useMemo } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
} from "@dnd-kit/core";
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  format,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
  isToday,
  parseISO,
} from "date-fns";
import { ChevronLeft, ChevronRight, Target, GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { cn } from "@/lib/utils";
import type { Goal, User } from "@shared/schema";

interface GoalWithTeams extends Goal {
  teams?: { id: string; name: string }[];
}

interface GoalsCalendarViewProps {
  goals: GoalWithTeams[];
  teamMembers?: User[];
  selectedTeamId: string;
  onGoalClick: (goalId: string) => void;
}

const statusColors: Record<string, string> = {
  on_track: "bg-cyan-500",
  off_track: "bg-amber-500",
  completed: "bg-emerald-500",
  failed: "bg-rose-500",
  cancelled: "bg-slate-500",
};

const statusLabels: Record<string, string> = {
  on_track: "On Track",
  off_track: "Off Track",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
};

function DraggableGoal({
  goal,
  teamMembers,
  onGoalClick,
  isCompact = false,
}: {
  goal: GoalWithTeams;
  teamMembers?: User[];
  onGoalClick: (goalId: string) => void;
  isCompact?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: goal.id,
    data: { goal },
  });

  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
      }
    : undefined;

  const assignee = teamMembers?.find((m) => m.id === goal.assigneeId);
  const statusColor = statusColors[goal.status || "on_track"];

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            ref={setNodeRef}
            style={style}
            className={cn(
              "group flex items-center gap-1 px-2 py-1 rounded text-xs cursor-grab active:cursor-grabbing transition-all",
              "bg-white dark:bg-gray-800 border shadow-sm hover:shadow-md",
              isDragging && "opacity-50 shadow-lg ring-2 ring-cyan-500",
              isCompact ? "truncate max-w-full" : ""
            )}
            onClick={(e) => {
              e.stopPropagation();
              onGoalClick(goal.id);
            }}
            data-testid={`draggable-goal-${goal.id}`}
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
            <div className={cn("w-2 h-2 rounded-full flex-shrink-0", statusColor)} />
            <span className="truncate font-medium">{goal.title}</span>
          </div>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs">
          <div className="space-y-1">
            <p className="font-medium">{goal.title}</p>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="outline" className="text-xs">
                {statusLabels[goal.status || "on_track"]}
              </Badge>
              {assignee && <span>Owner: {assignee.name}</span>}
            </div>
            {goal.teams && goal.teams.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {goal.teams.map((team) => (
                  <Badge key={team.id} variant="secondary" className="text-xs">
                    {team.name}
                  </Badge>
                ))}
              </div>
            )}
            {goal.description && (
              <p className="text-xs text-muted-foreground line-clamp-2">
                {goal.description}
              </p>
            )}
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function DroppableDay({
  date,
  goals,
  teamMembers,
  onGoalClick,
  isCurrentMonth,
}: {
  date: Date;
  goals: GoalWithTeams[];
  teamMembers?: User[];
  onGoalClick: (goalId: string) => void;
  isCurrentMonth: boolean;
}) {
  const { isOver, setNodeRef } = useDroppable({
    id: format(date, "yyyy-MM-dd"),
    data: { date },
  });

  const maxVisible = 3;
  const visibleGoals = goals.slice(0, maxVisible);
  const hiddenCount = goals.length - maxVisible;

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "min-h-[100px] border-r border-b p-1 transition-colors",
        !isCurrentMonth && "bg-muted/30",
        isOver && "bg-cyan-50 dark:bg-cyan-950/30 ring-2 ring-inset ring-cyan-500",
        isToday(date) && "bg-cyan-50/50 dark:bg-cyan-950/20"
      )}
      data-testid={`calendar-day-${format(date, "yyyy-MM-dd")}`}
    >
      <div
        className={cn(
          "text-sm font-medium mb-1 flex items-center justify-center w-6 h-6 rounded-full",
          isToday(date) && "bg-cyan-500 text-white",
          !isCurrentMonth && "text-muted-foreground"
        )}
      >
        {format(date, "d")}
      </div>
      <div className="space-y-1">
        {visibleGoals.map((goal) => (
          <DraggableGoal
            key={goal.id}
            goal={goal}
            teamMembers={teamMembers}
            onGoalClick={onGoalClick}
            isCompact
          />
        ))}
        {hiddenCount > 0 && (
          <Popover>
            <PopoverTrigger asChild>
              <button
                className="text-xs text-cyan-600 hover:text-cyan-700 font-medium w-full text-left px-2"
                data-testid={`calendar-day-more-${format(date, "yyyy-MM-dd")}`}
              >
                +{hiddenCount} more
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-64 p-2" align="start">
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {goals.map((goal) => (
                  <DraggableGoal
                    key={goal.id}
                    goal={goal}
                    teamMembers={teamMembers}
                    onGoalClick={onGoalClick}
                  />
                ))}
              </div>
            </PopoverContent>
          </Popover>
        )}
      </div>
    </div>
  );
}

function DroppableNoDueDate({
  goals,
  teamMembers,
  onGoalClick,
}: {
  goals: GoalWithTeams[];
  teamMembers?: User[];
  onGoalClick: (goalId: string) => void;
}) {
  const { isOver, setNodeRef } = useDroppable({
    id: "no-due-date",
  });

  return (
    <Card
      ref={setNodeRef}
      className={cn(
        "p-4 transition-colors",
        isOver && "bg-amber-50 dark:bg-amber-950/30 ring-2 ring-amber-500"
      )}
      data-testid="droppable-no-due-date"
    >
      <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
        <Target className="h-4 w-4" />
        No Due Date {goals.length > 0 && `(${goals.length})`}
      </h3>
      {goals.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {goals.map((goal) => (
            <DraggableGoal
              key={goal.id}
              goal={goal}
              teamMembers={teamMembers}
              onGoalClick={onGoalClick}
            />
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Drag goals here to remove their due date
        </p>
      )}
      {goals.length > 0 && (
        <p className="text-xs text-muted-foreground mt-2">
          Drag goals to a date on the calendar to set their due date
        </p>
      )}
    </Card>
  );
}

export default function GoalsCalendarView({
  goals,
  teamMembers,
  selectedTeamId,
  onGoalClick,
}: GoalsCalendarViewProps) {
  const { toast } = useToast();
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [activeGoal, setActiveGoal] = useState<GoalWithTeams | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  // Update goal due date mutation
  const updateGoalDueDateMutation = useMutation({
    mutationFn: async ({ goalId, dueDate }: { goalId: string; dueDate: string | null }) => {
      const res = await apiRequest("PATCH", `/api/goals/${goalId}`, { dueDate });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
      toast({
        title: "Success",
        description: "Goal due date updated",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update goal due date",
        variant: "destructive",
      });
    },
  });

  // Generate calendar days
  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const calendarStart = startOfWeek(monthStart, { weekStartsOn: 0 });
    const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });

    return eachDayOfInterval({ start: calendarStart, end: calendarEnd });
  }, [currentMonth]);

  // Group goals by date
  const goalsByDate = useMemo(() => {
    const grouped: Record<string, GoalWithTeams[]> = {};
    goals.forEach((goal) => {
      if (goal.dueDate) {
        const dateKey = format(new Date(goal.dueDate), "yyyy-MM-dd");
        if (!grouped[dateKey]) {
          grouped[dateKey] = [];
        }
        grouped[dateKey].push(goal);
      }
    });
    return grouped;
  }, [goals]);

  // Goals without due dates
  const goalsWithoutDates = useMemo(() => {
    return goals.filter((goal) => !goal.dueDate);
  }, [goals]);

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const goal = goals.find((g) => g.id === active.id);
    setActiveGoal(goal || null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveGoal(null);

    if (!over) return;

    const goalId = active.id as string;
    const newDateStr = over.id as string;

    const goal = goals.find((g) => g.id === goalId);
    if (!goal) return;

    // Check if dropped on "no-due-date" zone to remove due date
    if (newDateStr === "no-due-date") {
      if (goal.dueDate) {
        updateGoalDueDateMutation.mutate({
          goalId,
          dueDate: null,
        });
      }
      return;
    }

    // Check if dropped on a valid date
    if (newDateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
      const currentDateStr = goal.dueDate
        ? format(new Date(goal.dueDate), "yyyy-MM-dd")
        : null;

      if (currentDateStr !== newDateStr) {
        updateGoalDueDateMutation.mutate({
          goalId,
          dueDate: new Date(newDateStr).toISOString(),
        });
      }
    }
  };

  const weekDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="space-y-4">
        {/* Calendar Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
              data-testid="calendar-prev-month"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <h2 className="text-xl font-semibold min-w-[180px] text-center">
              {format(currentMonth, "MMMM yyyy")}
            </h2>
            <Button
              variant="outline"
              size="icon"
              onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
              data-testid="calendar-next-month"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCurrentMonth(new Date())}
            data-testid="calendar-today"
          >
            Today
          </Button>
        </div>

        {/* Calendar Grid */}
        <Card className="overflow-hidden">
          {/* Week day headers */}
          <div className="grid grid-cols-7 border-b bg-muted/50">
            {weekDays.map((day) => (
              <div
                key={day}
                className="text-center py-2 text-sm font-medium text-muted-foreground border-r last:border-r-0"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Calendar days */}
          <div className="grid grid-cols-7">
            {calendarDays.map((date) => {
              const dateKey = format(date, "yyyy-MM-dd");
              const dayGoals = goalsByDate[dateKey] || [];

              return (
                <DroppableDay
                  key={dateKey}
                  date={date}
                  goals={dayGoals}
                  teamMembers={teamMembers}
                  onGoalClick={onGoalClick}
                  isCurrentMonth={isSameMonth(date, currentMonth)}
                />
              );
            })}
          </div>
        </Card>

        {/* Goals without due dates - Droppable zone */}
        <DroppableNoDueDate
          goals={goalsWithoutDates}
          teamMembers={teamMembers}
          onGoalClick={onGoalClick}
        />
      </div>

      {/* Drag Overlay */}
      <DragOverlay>
        {activeGoal && (
          <div className="px-2 py-1 rounded text-xs bg-white dark:bg-gray-800 border shadow-lg ring-2 ring-cyan-500">
            <div className="flex items-center gap-1">
              <div
                className={cn(
                  "w-2 h-2 rounded-full",
                  statusColors[activeGoal.status || "on_track"]
                )}
              />
              <span className="font-medium">{activeGoal.title}</span>
            </div>
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

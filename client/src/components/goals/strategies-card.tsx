import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Lightbulb, Sparkles, Plus, X, GripVertical } from "lucide-react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { GoalStrategy } from "@shared/schema";
import { cn } from "@/lib/utils";

interface Props {
  goalId: string;
  canEdit: boolean;
  onCountChange?: (count: number) => void;
}

interface StrategyItemProps {
  strategy: GoalStrategy;
  canEdit: boolean;
  editingId: string | null;
  editingText: string;
  setEditingId: (id: string | null) => void;
  setEditingText: (text: string) => void;
  onToggle: (id: string, completed: boolean) => void;
  onEditSave: (id: string, original: string) => void;
  onDelete: (id: string) => void;
}

function SortableStrategyItem({
  strategy: s,
  canEdit,
  editingId,
  editingText,
  setEditingId,
  setEditingText,
  onToggle,
  onEditSave,
  onDelete,
}: StrategyItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: s.id, disabled: !canEdit });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-start gap-2 p-2 rounded-md hover:bg-gray-50 dark:hover:bg-gray-800/50 group"
      data-testid={`strategy-item-${s.id}`}
    >
      {canEdit && (
        <button
          type="button"
          className="mt-0.5 cursor-grab touch-none text-muted-foreground opacity-40 hover:opacity-100 group-hover:opacity-100 focus:opacity-100"
          {...attributes}
          {...listeners}
          aria-label="Drag to reorder strategy"
          data-testid={`drag-handle-strategy-${s.id}`}
        >
          <GripVertical className="h-4 w-4" />
        </button>
      )}
      <Checkbox
        checked={s.completed}
        onCheckedChange={(v) => onToggle(s.id, Boolean(v))}
        disabled={!canEdit}
        className="mt-0.5"
        data-testid={`checkbox-strategy-${s.id}`}
      />
      {editingId === s.id ? (
        <Input
          autoFocus
          value={editingText}
          onChange={(e) => setEditingText(e.target.value)}
          onBlur={() => onEditSave(s.id, s.text)}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") setEditingId(null);
          }}
          className="h-7 text-sm flex-1"
          data-testid={`input-edit-strategy-${s.id}`}
        />
      ) : (
        <span
          className={cn(
            "text-sm flex-1",
            s.completed && "line-through text-muted-foreground",
            canEdit && "cursor-text"
          )}
          onClick={() => {
            if (canEdit) {
              setEditingId(s.id);
              setEditingText(s.text);
            }
          }}
          data-testid={`text-strategy-${s.id}`}
        >
          {s.text}
        </span>
      )}
      {canEdit && (
        <div className="flex items-center opacity-0 group-hover:opacity-100">
          <Button
            variant="ghost"
            size="sm"
            className="h-6 w-6 p-0"
            onClick={() => onDelete(s.id)}
            data-testid={`button-delete-strategy-${s.id}`}
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
      )}
    </div>
  );
}

export function StrategiesCard({ goalId, canEdit }: Props) {
  const { toast } = useToast();
  const [newText, setNewText] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");

  const queryKey = ["/api/goals", goalId, "strategies"];

  const { data: strategies = [], isLoading } = useQuery<GoalStrategy[]>({
    queryKey,
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey });
  };

  const addMutation = useMutation({
    mutationFn: async (text: string) => {
      const res = await apiRequest("POST", `/api/goals/${goalId}/strategies`, { text });
      return res.json();
    },
    onSuccess: () => {
      setNewText("");
      invalidate();
    },
    onError: (e: any) => toast({ title: "Failed to add strategy", description: e?.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<GoalStrategy> }) => {
      const res = await apiRequest("PATCH", `/api/goals/${goalId}/strategies/${id}`, data);
      return res.json();
    },
    onSuccess: invalidate,
  });

  const reorderMutation = useMutation({
    mutationFn: async (ordered: GoalStrategy[]) => {
      await Promise.all(
        ordered.map((s, idx) =>
          s.position === idx
            ? Promise.resolve()
            : apiRequest("PATCH", `/api/goals/${goalId}/strategies/${s.id}`, { position: idx })
        )
      );
    },
    onSuccess: invalidate,
    onError: (e: any) => {
      invalidate();
      toast({ title: "Failed to reorder strategies", description: e?.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/goals/${goalId}/strategies/${id}`);
    },
    onSuccess: invalidate,
  });

  const suggestMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/goals/${goalId}/suggest-strategies`, {});
      return res.json();
    },
    onSuccess: async (data: { strategies: string[] }) => {
      for (const text of data.strategies || []) {
        await apiRequest("POST", `/api/goals/${goalId}/strategies`, { text });
      }
      invalidate();
      toast({ title: `Added ${data.strategies?.length || 0} suggested strategies` });
    },
    onError: (e: any) => toast({ title: "Suggestion failed", description: e?.message, variant: "destructive" }),
  });

  const handleToggle = (id: string, completed: boolean) =>
    updateMutation.mutate({ id, data: { completed } });

  const handleEditSave = (id: string, original: string) => {
    const trimmed = editingText.trim();
    if (trimmed && trimmed !== original) {
      updateMutation.mutate({ id, data: { text: trimmed } });
    }
    setEditingId(null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = strategies.findIndex((s) => s.id === active.id);
    const newIndex = strategies.findIndex((s) => s.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const newOrder = arrayMove(strategies, oldIndex, newIndex);
    queryClient.setQueryData<GoalStrategy[]>(queryKey, newOrder);
    reorderMutation.mutate(newOrder);
  };

  return (
    <Card id="goal-card-strategies" data-testid="card-strategies">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <Lightbulb className="h-5 w-5 text-yellow-500" />
            Strategies ({strategies.length})
          </CardTitle>
          {canEdit && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => suggestMutation.mutate()}
              disabled={suggestMutation.isPending}
              data-testid="button-suggest-strategies"
            >
              <Sparkles className="h-4 w-4 mr-1" />
              {suggestMutation.isPending ? "Thinking..." : "Suggest"}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : strategies.length === 0 ? (
            <p className="text-sm text-muted-foreground italic">
              {canEdit ? "No strategies yet. Add one below or click Suggest." : "No strategies yet."}
            </p>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={strategies.map((s) => s.id)}
                strategy={verticalListSortingStrategy}
              >
                {strategies.map((s) => (
                  <SortableStrategyItem
                    key={s.id}
                    strategy={s}
                    canEdit={canEdit}
                    editingId={editingId}
                    editingText={editingText}
                    setEditingId={setEditingId}
                    setEditingText={setEditingText}
                    onToggle={handleToggle}
                    onEditSave={handleEditSave}
                    onDelete={(id) => deleteMutation.mutate(id)}
                  />
                ))}
              </SortableContext>
            </DndContext>
          )}
        </div>
        {canEdit && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newText.trim()) addMutation.mutate(newText.trim());
            }}
            className="flex gap-2 mt-3"
          >
            <Input
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder="Add a strategy..."
              data-testid="input-new-strategy"
            />
            <Button type="submit" size="sm" disabled={!newText.trim() || addMutation.isPending} data-testid="button-add-strategy">
              <Plus className="h-4 w-4" />
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

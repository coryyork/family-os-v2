import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus, Trash2, Clock, Settings2, Star, Edit2, Save, X } from "lucide-react";

interface MeetingAgendaSection {
  id: string;
  agendaId: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  sortOrder: number;
}

interface MeetingAgenda {
  id: string;
  teamId: string;
  name: string;
  description: string | null;
  isDefault: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  sections: MeetingAgendaSection[];
}

interface AgendaManagerProps {
  teamId: string;
  trigger?: React.ReactNode;
}

function SortableSectionItem({
  section,
  onUpdate,
  onDelete,
  isPending,
}: {
  section: MeetingAgendaSection;
  onUpdate: (id: string, updates: Partial<MeetingAgendaSection>) => void;
  onDelete: (id: string) => void;
  isPending: boolean;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(section.name);
  const [editDuration, setEditDuration] = useState(section.durationMinutes);
  const [editDescription, setEditDescription] = useState(section.description || "");

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: section.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const handleSave = () => {
    onUpdate(section.id, {
      name: editName,
      durationMinutes: editDuration,
      description: editDescription || null,
    });
    setIsEditing(false);
  };

  const handleCancel = () => {
    setEditName(section.name);
    setEditDuration(section.durationMinutes);
    setEditDescription(section.description || "");
    setIsEditing(false);
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-3 p-3 bg-card border border-border rounded-lg mb-2 ${
        isDragging ? "shadow-lg ring-2 ring-primary" : ""
      }`}
    >
      <button
        {...attributes}
        {...listeners}
        className="cursor-grab hover:text-primary touch-none"
        data-testid={`drag-handle-${section.id}`}
      >
        <GripVertical className="h-5 w-5 text-muted-foreground" />
      </button>

      {isEditing ? (
        <div className="flex-1 space-y-2">
          <div className="flex items-center gap-2">
            <Input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="flex-1"
              placeholder="Section name"
              data-testid={`input-section-name-${section.id}`}
            />
            <div className="flex items-center gap-1">
              <Input
                type="number"
                value={editDuration}
                onChange={(e) => setEditDuration(parseInt(e.target.value) || 0)}
                className="w-20"
                min={1}
                data-testid={`input-section-duration-${section.id}`}
              />
              <span className="text-sm text-muted-foreground">min</span>
            </div>
          </div>
          <Input
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
            placeholder="Optional description"
            className="text-sm"
            data-testid={`input-section-description-${section.id}`}
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={handleCancel}>
              <X className="h-4 w-4 mr-1" />
              Cancel
            </Button>
            <Button size="sm" onClick={handleSave} disabled={isPending}>
              <Save className="h-4 w-4 mr-1" />
              Save
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <span className="font-medium">{section.name}</span>
              <Badge variant="outline" className="text-xs">
                <Clock className="h-3 w-3 mr-1" />
                {section.durationMinutes} min
              </Badge>
            </div>
            {section.description && (
              <p className="text-sm text-muted-foreground mt-1">
                {section.description}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1">
            <Button
              size="icon"
              variant="ghost"
              onClick={() => setIsEditing(true)}
              data-testid={`button-edit-section-${section.id}`}
            >
              <Edit2 className="h-4 w-4" />
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  data-testid={`button-delete-section-${section.id}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete Section</AlertDialogTitle>
                  <AlertDialogDescription>
                    Are you sure you want to delete "{section.name}"? This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => onDelete(section.id)}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </>
      )}
    </div>
  );
}

export function AgendaManager({ teamId, trigger }: AgendaManagerProps) {
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isCreatingAgenda, setIsCreatingAgenda] = useState(false);
  const [newAgendaName, setNewAgendaName] = useState("");
  const [newAgendaDescription, setNewAgendaDescription] = useState("");
  const [selectedAgendaId, setSelectedAgendaId] = useState<string | null>(null);
  const [isAddingSectionTo, setIsAddingSectionTo] = useState<string | null>(null);
  const [newSectionName, setNewSectionName] = useState("");
  const [newSectionDuration, setNewSectionDuration] = useState(5);
  const [newSectionDescription, setNewSectionDescription] = useState("");

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Fetch agendas for the team
  const { data: agendas = [], isLoading } = useQuery<MeetingAgenda[]>({
    queryKey: ["/api/teams", teamId, "meeting-agendas"],
    enabled: !!teamId && isOpen,
  });

  // Create agenda mutation
  const createAgendaMutation = useMutation({
    mutationFn: async (data: { name: string; description?: string; isDefault?: boolean }) => {
      const response = await apiRequest("POST", `/api/teams/${teamId}/meeting-agendas`, data);
      if (!response.ok) throw new Error("Failed to create agenda");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "meeting-agendas"] });
      toast({ title: "Agenda created", description: "Your meeting agenda has been created." });
      setIsCreatingAgenda(false);
      setNewAgendaName("");
      setNewAgendaDescription("");
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to create agenda.", variant: "destructive" });
    },
  });

  // Update agenda mutation
  const updateAgendaMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: Partial<MeetingAgenda> }) => {
      const response = await apiRequest("PATCH", `/api/meeting-agendas/${id}`, updates);
      if (!response.ok) throw new Error("Failed to update agenda");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "meeting-agendas"] });
    },
  });

  // Delete agenda mutation
  const deleteAgendaMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiRequest("DELETE", `/api/meeting-agendas/${id}`);
      if (!response.ok) throw new Error("Failed to delete agenda");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "meeting-agendas"] });
      toast({ title: "Agenda deleted", description: "The agenda has been removed." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to delete agenda.", variant: "destructive" });
    },
  });

  // Set default agenda mutation
  const setDefaultMutation = useMutation({
    mutationFn: async (agendaId: string) => {
      const response = await apiRequest(
        "POST",
        `/api/teams/${teamId}/meeting-agendas/${agendaId}/set-default`
      );
      if (!response.ok) throw new Error("Failed to set default agenda");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "meeting-agendas"] });
      toast({ title: "Default updated", description: "This agenda is now the default." });
    },
  });

  // Create section mutation
  const createSectionMutation = useMutation({
    mutationFn: async (data: {
      agendaId: string;
      name: string;
      description?: string;
      durationMinutes: number;
      sortOrder: number;
    }) => {
      const response = await apiRequest(
        "POST",
        `/api/meeting-agendas/${data.agendaId}/sections`,
        data
      );
      if (!response.ok) throw new Error("Failed to create section");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "meeting-agendas"] });
      setIsAddingSectionTo(null);
      setNewSectionName("");
      setNewSectionDuration(5);
      setNewSectionDescription("");
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to create section.", variant: "destructive" });
    },
  });

  // Update section mutation
  const updateSectionMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: Partial<MeetingAgendaSection> }) => {
      const response = await apiRequest("PATCH", `/api/meeting-agenda-sections/${id}`, updates);
      if (!response.ok) throw new Error("Failed to update section");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "meeting-agendas"] });
    },
  });

  // Delete section mutation
  const deleteSectionMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiRequest("DELETE", `/api/meeting-agenda-sections/${id}`);
      if (!response.ok) throw new Error("Failed to delete section");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "meeting-agendas"] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to delete section.", variant: "destructive" });
    },
  });

  // Reorder sections mutation
  const reorderSectionsMutation = useMutation({
    mutationFn: async ({ agendaId, sectionIds }: { agendaId: string; sectionIds: string[] }) => {
      const response = await apiRequest(
        "POST",
        `/api/meeting-agendas/${agendaId}/sections/reorder`,
        { sectionIds }
      );
      if (!response.ok) throw new Error("Failed to reorder sections");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "meeting-agendas"] });
    },
  });

  const handleDragEnd = (agendaId: string, sections: MeetingAgendaSection[]) => (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = sections.findIndex((s) => s.id === active.id);
      const newIndex = sections.findIndex((s) => s.id === over.id);
      const newOrder = arrayMove(sections, oldIndex, newIndex);
      reorderSectionsMutation.mutate({
        agendaId,
        sectionIds: newOrder.map((s) => s.id),
      });
    }
  };

  const handleCreateAgenda = () => {
    if (!newAgendaName.trim()) return;
    createAgendaMutation.mutate({
      name: newAgendaName,
      description: newAgendaDescription || undefined,
      isDefault: agendas.length === 0,
    });
  };

  const handleAddSection = (agendaId: string, sections: MeetingAgendaSection[]) => {
    if (!newSectionName.trim()) return;
    createSectionMutation.mutate({
      agendaId,
      name: newSectionName,
      description: newSectionDescription || undefined,
      durationMinutes: newSectionDuration,
      sortOrder: sections.length,
    });
  };

  const getTotalDuration = (sections: MeetingAgendaSection[]) => {
    return sections.reduce((sum, s) => sum + s.durationMinutes, 0);
  };

  const defaultAgenda = agendas.find((a) => a.isDefault);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" data-testid="button-manage-agendas">
            <Settings2 className="h-4 w-4 mr-2" />
            Manage Agendas
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings2 className="h-5 w-5" />
            Meeting Agenda Manager
          </DialogTitle>
          <DialogDescription>
            Configure meeting agenda templates with timed sections. The default agenda will be used when starting new meetings.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Create New Agenda */}
          {isCreatingAgenda ? (
            <Card className="border-dashed border-2 border-primary/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">New Agenda Template</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label htmlFor="agenda-name">Name</Label>
                  <Input
                    id="agenda-name"
                    value={newAgendaName}
                    onChange={(e) => setNewAgendaName(e.target.value)}
                    placeholder="e.g., Weekly Team Pulse"
                    data-testid="input-new-agenda-name"
                  />
                </div>
                <div>
                  <Label htmlFor="agenda-description">Description (optional)</Label>
                  <Textarea
                    id="agenda-description"
                    value={newAgendaDescription}
                    onChange={(e) => setNewAgendaDescription(e.target.value)}
                    placeholder="Brief description of this agenda template"
                    rows={2}
                    data-testid="input-new-agenda-description"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setIsCreatingAgenda(false);
                      setNewAgendaName("");
                      setNewAgendaDescription("");
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleCreateAgenda}
                    disabled={!newAgendaName.trim() || createAgendaMutation.isPending}
                    data-testid="button-save-new-agenda"
                  >
                    Create Agenda
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Button
              variant="outline"
              className="w-full border-dashed"
              onClick={() => setIsCreatingAgenda(true)}
              data-testid="button-create-agenda"
            >
              <Plus className="h-4 w-4 mr-2" />
              Create New Agenda Template
            </Button>
          )}

          <Separator />

          {/* Loading State */}
          {isLoading ? (
            <div className="text-center py-8 text-muted-foreground">
              Loading agendas...
            </div>
          ) : agendas.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Settings2 className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p className="font-medium">No agenda templates yet</p>
              <p className="text-sm">Create your first agenda template to get started.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {agendas.map((agenda) => (
                <Card
                  key={agenda.id}
                  className={agenda.isDefault ? "ring-2 ring-primary/50" : ""}
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-base flex items-center gap-2">
                          {agenda.name}
                          {agenda.isDefault && (
                            <Badge className="text-xs">
                              <Star className="h-3 w-3 mr-1" />
                              Default
                            </Badge>
                          )}
                        </CardTitle>
                        {agenda.description && (
                          <CardDescription className="mt-1">
                            {agenda.description}
                          </CardDescription>
                        )}
                        <div className="flex items-center gap-3 mt-2 text-sm text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Clock className="h-4 w-4" />
                            {getTotalDuration(agenda.sections)} min total
                          </span>
                          <span>{agenda.sections.length} sections</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {!agenda.isDefault && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDefaultMutation.mutate(agenda.id)}
                            disabled={setDefaultMutation.isPending}
                            data-testid={`button-set-default-${agenda.id}`}
                          >
                            <Star className="h-4 w-4 mr-1" />
                            Set Default
                          </Button>
                        )}
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="text-destructive hover:text-destructive"
                              data-testid={`button-delete-agenda-${agenda.id}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete Agenda</AlertDialogTitle>
                              <AlertDialogDescription>
                                Are you sure you want to delete "{agenda.name}"? This will also delete all its sections.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => deleteAgendaMutation.mutate(agenda.id)}
                                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                              >
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {/* Sections List with Drag & Drop */}
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={handleDragEnd(agenda.id, agenda.sections)}
                    >
                      <SortableContext
                        items={agenda.sections.map((s) => s.id)}
                        strategy={verticalListSortingStrategy}
                      >
                        {agenda.sections.length === 0 ? (
                          <div className="text-center py-4 text-muted-foreground text-sm border border-dashed rounded-lg">
                            No sections yet. Add sections to define your meeting agenda.
                          </div>
                        ) : (
                          agenda.sections.map((section) => (
                            <SortableSectionItem
                              key={section.id}
                              section={section}
                              onUpdate={(id, updates) =>
                                updateSectionMutation.mutate({ id, updates })
                              }
                              onDelete={(id) => deleteSectionMutation.mutate(id)}
                              isPending={updateSectionMutation.isPending}
                            />
                          ))
                        )}
                      </SortableContext>
                    </DndContext>

                    {/* Add Section Form */}
                    {isAddingSectionTo === agenda.id ? (
                      <div className="p-3 bg-muted/50 border border-dashed rounded-lg space-y-2">
                        <div className="flex items-center gap-2">
                          <Input
                            value={newSectionName}
                            onChange={(e) => setNewSectionName(e.target.value)}
                            placeholder="Section name (e.g., WINS)"
                            className="flex-1"
                            data-testid="input-new-section-name"
                          />
                          <div className="flex items-center gap-1">
                            <Input
                              type="number"
                              value={newSectionDuration}
                              onChange={(e) => setNewSectionDuration(parseInt(e.target.value) || 5)}
                              className="w-20"
                              min={1}
                              data-testid="input-new-section-duration"
                            />
                            <span className="text-sm text-muted-foreground">min</span>
                          </div>
                        </div>
                        <Input
                          value={newSectionDescription}
                          onChange={(e) => setNewSectionDescription(e.target.value)}
                          placeholder="Optional description"
                          data-testid="input-new-section-description"
                        />
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setIsAddingSectionTo(null);
                              setNewSectionName("");
                              setNewSectionDuration(5);
                              setNewSectionDescription("");
                            }}
                          >
                            Cancel
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => handleAddSection(agenda.id, agenda.sections)}
                            disabled={!newSectionName.trim() || createSectionMutation.isPending}
                            data-testid="button-save-new-section"
                          >
                            Add Section
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full border border-dashed"
                        onClick={() => setIsAddingSectionTo(agenda.id)}
                        data-testid={`button-add-section-${agenda.id}`}
                      >
                        <Plus className="h-4 w-4 mr-2" />
                        Add Section
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setIsOpen(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default AgendaManager;

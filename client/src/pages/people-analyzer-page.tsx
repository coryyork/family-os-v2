import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Plus, Trash2, Users } from "lucide-react";
import type { PeopleAnalyzerEntryWithRatings } from "@shared/schema";

const VALUES = [
  { key: "high_performance", label: "High-Performance Mindset", shortLabel: "High-Performance" },
  { key: "positive_energy", label: "Positive Energy", shortLabel: "Positive Energy" },
  { key: "client_focus", label: "Client Focus", shortLabel: "Client Focus" },
  { key: "accountability", label: "Accountability", shortLabel: "Accountability" },
  { key: "alignment", label: "Alignment", shortLabel: "Alignment" },
  { key: "in_person", label: "In-Person Connections", shortLabel: "In-Person" },
  { key: "gets_it", label: "Gets It", shortLabel: "Gets It" },
  { key: "wants_it", label: "Wants It", shortLabel: "Wants It" },
  { key: "capacity", label: "Capacity", shortLabel: "Capacity" },
];

type RatingValue = "plus" | "plus_minus" | "minus" | null;

export default function PeopleAnalyzerPage() {
  const { toast } = useToast();
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [newPersonName, setNewPersonName] = useState("");
  const [newPersonPosition, setNewPersonPosition] = useState("");
  const [selectedPeople, setSelectedPeople] = useState<Set<string>>(new Set());

  const { data: entries = [], isLoading } = useQuery<PeopleAnalyzerEntryWithRatings[]>({
    queryKey: ["/api/people-analyzer"],
  });

  const addPersonMutation = useMutation({
    mutationFn: async (data: { name: string; position?: string }) => {
      return apiRequest("POST", "/api/people-analyzer", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/people-analyzer"] });
      setShowAddDialog(false);
      setNewPersonName("");
      setNewPersonPosition("");
      toast({ title: "Person added successfully" });
    },
    onError: () => {
      toast({ title: "Failed to add person", variant: "destructive" });
    },
  });

  const updateRatingMutation = useMutation({
    mutationFn: async (data: { entryId: string; valueKey: string; rating: RatingValue }) => {
      return apiRequest("PATCH", `/api/people-analyzer/${data.entryId}/rating`, {
        valueKey: data.valueKey,
        rating: data.rating,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/people-analyzer"] });
    },
  });

  const deletePersonMutation = useMutation({
    mutationFn: async (entryId: string) => {
      return apiRequest("DELETE", `/api/people-analyzer/${entryId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/people-analyzer"] });
      toast({ title: "Person removed" });
    },
  });

  const deleteSelectedMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      await Promise.all(ids.map(id => apiRequest("DELETE", `/api/people-analyzer/${id}`)));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/people-analyzer"] });
      setSelectedPeople(new Set());
      toast({ title: "Selected people removed" });
    },
  });

  const handleAddPerson = () => {
    if (!newPersonName.trim()) return;
    addPersonMutation.mutate({
      name: newPersonName.trim(),
      position: newPersonPosition.trim() || undefined,
    });
  };

  const getRating = (entry: PeopleAnalyzerEntryWithRatings, valueKey: string): RatingValue => {
    const rating = entry.ratings?.find(r => r.valueKey === valueKey);
    return rating?.rating as RatingValue || null;
  };

  const handleRatingChange = (entryId: string, valueKey: string, rating: string) => {
    const ratingValue = rating === "none" ? null : rating as RatingValue;
    updateRatingMutation.mutate({ entryId, valueKey, rating: ratingValue });
  };

  const toggleSelectPerson = (id: string) => {
    const newSelected = new Set(selectedPeople);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedPeople(newSelected);
  };

  const toggleSelectAll = () => {
    if (selectedPeople.size === entries.length) {
      setSelectedPeople(new Set());
    } else {
      setSelectedPeople(new Set(entries.map(e => e.id)));
    }
  };

  const getRatingDisplay = (rating: RatingValue) => {
    switch (rating) {
      case "plus": return { text: "+", color: "text-green-600 bg-green-50" };
      case "plus_minus": return { text: "+/-", color: "text-amber-600 bg-amber-50" };
      case "minus": return { text: "-", color: "text-red-600 bg-red-50" };
      default: return { text: "", color: "bg-gray-50" };
    }
  };

  if (isLoading) {
    return (
      <div className="p-6 flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 max-w-full overflow-x-auto">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-1 h-8 bg-orange-500 rounded-full"></div>
        <h1 className="text-2xl font-bold text-foreground">THE PEOPLE ANALYZER™</h1>
      </div>

      <div className="flex items-center gap-3 mb-4">
        <Button
          onClick={() => setShowAddDialog(true)}
          className="bg-orange-500 hover:bg-orange-600"
          data-testid="button-add-person"
        >
          <Plus className="w-4 h-4 mr-2" />
          Add Person
        </Button>
        {selectedPeople.size > 0 && (
          <Button
            variant="destructive"
            onClick={() => deleteSelectedMutation.mutate(Array.from(selectedPeople))}
            data-testid="button-delete-selected"
          >
            <Trash2 className="w-4 h-4 mr-2" />
            Delete Selected ({selectedPeople.size})
          </Button>
        )}
      </div>

      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[900px]">
              <thead>
                <tr className="border-b border-border">
                  <th className="w-10 p-2 border-r border-border bg-muted/30">
                    <Checkbox
                      checked={entries.length > 0 && selectedPeople.size === entries.length}
                      onCheckedChange={toggleSelectAll}
                      data-testid="checkbox-select-all"
                    />
                  </th>
                  <th className="text-left p-3 min-w-[180px] border-r border-border bg-muted/30">
                    <span className="text-orange-500 font-bold text-sm uppercase tracking-wide">NAME</span>
                  </th>
                  {VALUES.map((value, index) => (
                    <th
                      key={value.key}
                      className="relative w-14 h-32 border-r border-border bg-muted/30 overflow-visible"
                    >
                      <div
                        className="absolute bottom-2 left-1/2 origin-bottom-left whitespace-nowrap"
                        style={{
                          transform: "rotate(-55deg) translateX(-50%)",
                          transformOrigin: "bottom center",
                        }}
                      >
                        <span className="text-xs font-medium text-muted-foreground">
                          {value.shortLabel}
                        </span>
                      </div>
                    </th>
                  ))}
                  <th className="w-12 p-2 bg-muted/30"></th>
                </tr>
              </thead>
              <tbody>
                {entries.length === 0 ? (
                  <tr>
                    <td colSpan={VALUES.length + 3} className="text-center py-12 text-muted-foreground">
                      <Users className="w-12 h-12 mx-auto mb-3 opacity-30" />
                      <p>No people added yet.</p>
                      <p className="text-sm">Click "Add Person" to get started.</p>
                    </td>
                  </tr>
                ) : (
                  entries.map((entry, rowIndex) => (
                    <tr
                      key={entry.id}
                      className={`border-b border-border ${rowIndex % 2 === 1 ? "bg-muted/20" : ""} ${
                        selectedPeople.has(entry.id) ? "bg-orange-50 dark:bg-orange-950/20" : ""
                      }`}
                      data-testid={`row-person-${entry.id}`}
                    >
                      <td className="p-2 border-r border-border text-center">
                        <Checkbox
                          checked={selectedPeople.has(entry.id)}
                          onCheckedChange={() => toggleSelectPerson(entry.id)}
                          data-testid={`checkbox-person-${entry.id}`}
                        />
                      </td>
                      <td className="p-3 border-r border-border">
                        <div className="font-medium text-foreground">{entry.name}</div>
                        {entry.position && (
                          <div className="text-xs text-muted-foreground">{entry.position}</div>
                        )}
                      </td>
                      {VALUES.map((value) => {
                        const rating = getRating(entry, value.key);
                        const display = getRatingDisplay(rating);
                        return (
                          <td
                            key={value.key}
                            className="p-1 border-r border-border text-center"
                          >
                            <Select
                              value={rating || "none"}
                              onValueChange={(val) => handleRatingChange(entry.id, value.key, val)}
                            >
                              <SelectTrigger
                                className={`w-12 h-10 mx-auto text-center font-bold text-lg border-0 ${display.color}`}
                                data-testid={`rating-${entry.id}-${value.key}`}
                              >
                                <SelectValue>{display.text}</SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="none">
                                  <span className="text-muted-foreground">—</span>
                                </SelectItem>
                                <SelectItem value="plus">
                                  <span className="text-green-600 font-bold">+</span>
                                </SelectItem>
                                <SelectItem value="plus_minus">
                                  <span className="text-amber-600 font-bold">+/-</span>
                                </SelectItem>
                                <SelectItem value="minus">
                                  <span className="text-red-600 font-bold">-</span>
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </td>
                        );
                      })}
                      <td className="p-2 text-center">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => deletePersonMutation.mutate(entry.id)}
                          data-testid={`button-delete-${entry.id}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Person</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Name *</label>
              <Input
                value={newPersonName}
                onChange={(e) => setNewPersonName(e.target.value)}
                placeholder="Enter person's name"
                data-testid="input-person-name"
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-2 block">Position (optional)</label>
              <Input
                value={newPersonPosition}
                onChange={(e) => setNewPersonPosition(e.target.value)}
                placeholder="Enter role or position"
                data-testid="input-person-position"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleAddPerson}
              disabled={!newPersonName.trim() || addPersonMutation.isPending}
              className="bg-orange-500 hover:bg-orange-600"
              data-testid="button-confirm-add-person"
            >
              {addPersonMutation.isPending ? "Adding..." : "Add Person"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

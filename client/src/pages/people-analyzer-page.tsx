import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
  DialogDescription,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Plus, Trash2, Users, AlertCircle, Loader2 } from "lucide-react";
import { Link } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import type { PeopleAnalyzerEntryWithRatings, User } from "@shared/schema";

interface CoreValue {
  id: string;
  title: string;
  description: string;
}

interface MissionVisionValues {
  id: string;
  companyId: string;
  mission: string | null;
  vision: string | null;
  coreValues: CoreValue[];
}

const GWC_VALUES = [
  { key: "gets_it", label: "Gets It" },
  { key: "wants_it", label: "Wants It" },
  { key: "capacity", label: "Capacity" },
];

type RatingValue = "plus" | "plus_minus" | "minus" | null;
type ActionValue = "keep" | "coach" | "change" | null;

export default function PeopleAnalyzerPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [selectedPeople, setSelectedPeople] = useState<Set<string>>(new Set());

  const { data: mvv, isLoading: mvvLoading } = useQuery<MissionVisionValues>({
    queryKey: ["/api/mission-vision-values", { companyId: user?.companyId }],
    queryFn: async () => {
      const res = await fetch("/api/mission-vision-values", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch mission/vision/values");
      return res.json();
    },
    enabled: !!user?.companyId,
  });

  const { data: entries = [], isLoading: entriesLoading } = useQuery<PeopleAnalyzerEntryWithRatings[]>({
    queryKey: ["/api/people-analyzer"],
  });

  const { data: companyUsers = [] } = useQuery<User[]>({
    queryKey: ["/api/companies/users"],
  });

  const allValues = useMemo(() => {
    const coreValueColumns = (mvv?.coreValues || []).map(cv => ({
      key: cv.id,
      label: cv.title,
    }));
    return [...coreValueColumns, ...GWC_VALUES];
  }, [mvv?.coreValues]);

  const addPersonMutation = useMutation({
    mutationFn: async (data: { name: string; position?: string }) => {
      return apiRequest("POST", "/api/people-analyzer", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/people-analyzer"] });
      setShowAddDialog(false);
      setSelectedUserId("");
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

  const updateActionMutation = useMutation({
    mutationFn: async (data: { entryId: string; action: ActionValue }) => {
      return apiRequest("PATCH", `/api/people-analyzer/${data.entryId}/action`, {
        action: data.action,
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
    if (!selectedUserId) return;
    const selectedUser = companyUsers.find(u => u.id === selectedUserId);
    if (!selectedUser) return;
    
    addPersonMutation.mutate({
      name: selectedUser.name,
      position: undefined,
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

  const handleActionChange = (entryId: string, action: string) => {
    const actionValue = action === "none" ? null : action as ActionValue;
    updateActionMutation.mutate({ entryId, action: actionValue });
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
      case "plus": return { text: "+", color: "text-green-600 bg-green-50 dark:bg-green-950", score: 1 };
      case "plus_minus": return { text: "+/-", color: "text-amber-600 bg-amber-50 dark:bg-amber-950", score: 0.5 };
      case "minus": return { text: "-", color: "text-red-600 bg-red-50 dark:bg-red-950", score: 0 };
      default: return { text: "", color: "bg-muted", score: 0 };
    }
  };

  const getActionDisplay = (action: ActionValue) => {
    switch (action) {
      case "keep": return { text: "Keep", color: "text-green-700 bg-green-100 dark:bg-green-900 border-green-300" };
      case "coach": return { text: "Coach", color: "text-amber-700 bg-amber-100 dark:bg-amber-900 border-amber-300" };
      case "change": return { text: "Change", color: "text-red-700 bg-red-100 dark:bg-red-900 border-red-300" };
      default: return { text: "—", color: "bg-muted border-border" };
    }
  };

  const calculateScore = (entry: PeopleAnalyzerEntryWithRatings): { score: number; total: number; percentage: number } => {
    let score = 0;
    let ratedCount = 0;
    
    allValues.forEach(value => {
      const rating = getRating(entry, value.key);
      if (rating) {
        ratedCount++;
        const display = getRatingDisplay(rating);
        score += display.score;
      }
    });
    
    const percentage = ratedCount > 0 ? Math.round((score / ratedCount) * 100) : 0;
    return { score, total: ratedCount, percentage };
  };

  const getScoreColor = (percentage: number) => {
    if (percentage >= 80) return "text-green-600 bg-green-50 dark:bg-green-950";
    if (percentage >= 50) return "text-amber-600 bg-amber-50 dark:bg-amber-950";
    return "text-red-600 bg-red-50 dark:bg-red-950";
  };

  const existingNames = new Set(entries.map(e => e.name.toLowerCase()));
  const availableUsers = companyUsers.filter(u => !existingNames.has(u.name.toLowerCase()));

  const isLoading = mvvLoading || entriesLoading;

  if (teamsLoading) {
    return (
      <div className="flex h-screen bg-background">
        <Sidebar 
          user={user}
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
        />
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  const hasCoreValues = (mvv?.coreValues?.length ?? 0) > 0;

  return (
    <div className="flex h-screen bg-background">
      <Sidebar 
        user={user}
        teams={teams}
        selectedTeamId={selectedTeamId}
        onTeamChange={handleTeamChange}
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
        />
        <main className="flex-1 overflow-auto p-4 sm:p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-1.5 h-10 bg-orange-500 rounded-full"></div>
            <h1 className="text-2xl md:text-3xl font-bold text-foreground tracking-tight">THE PEOPLE ANALYZER™</h1>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : !hasCoreValues ? (
            <Card className="border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800">
              <CardContent className="p-6">
                <div className="flex items-start gap-4">
                  <AlertCircle className="w-6 h-6 text-amber-600 mt-0.5" />
                  <div>
                    <h3 className="font-semibold text-amber-900 dark:text-amber-100 mb-1">No Core Values Defined</h3>
                    <p className="text-amber-800 dark:text-amber-200 text-sm mb-4">
                      You need to define your organization's core values before using the People Analyzer. 
                      Core values are the foundation for evaluating team members.
                    </p>
                    <Link href="/mission-vision-values">
                      <Button className="bg-amber-600 hover:bg-amber-700 text-white" data-testid="button-setup-values">
                        Set Up Core Values
                      </Button>
                    </Link>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="flex items-center gap-3 mb-6">
                <Button
                  onClick={() => setShowAddDialog(true)}
                  className="bg-orange-500 hover:bg-orange-600 text-white"
                  data-testid="button-add-person"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Person
                </Button>
                {selectedPeople.size > 0 && (
                  <Button
                    variant="destructive"
                    onClick={() => deleteSelectedMutation.mutate(Array.from(selectedPeople))}
                    disabled={deleteSelectedMutation.isPending}
                    data-testid="button-delete-selected"
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete Selected ({selectedPeople.size})
                  </Button>
                )}
              </div>

              <Card className="overflow-hidden border-border">
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse" style={{ minWidth: `${Math.max(900, 180 + allValues.length * 60 + 160)}px` }}>
                      <thead>
                        <tr className="border-b-2 border-border">
                          <th className="w-12 p-3 border-r border-border bg-muted/50">
                            <Checkbox
                              checked={entries.length > 0 && selectedPeople.size === entries.length}
                              onCheckedChange={toggleSelectAll}
                              data-testid="checkbox-select-all"
                            />
                          </th>
                          <th className="text-left p-4 min-w-[180px] border-r border-border bg-muted/50">
                            <span className="text-orange-500 font-bold text-sm uppercase tracking-wider">NAME</span>
                          </th>
                          {allValues.map((value) => (
                            <th
                              key={value.key}
                              className="relative w-14 border-r border-border bg-muted/50"
                              style={{ height: "130px" }}
                            >
                              <div
                                className="absolute whitespace-nowrap text-xs font-semibold text-muted-foreground"
                                style={{
                                  bottom: "10px",
                                  left: "50%",
                                  transform: "rotate(-55deg)",
                                  transformOrigin: "left bottom",
                                  maxWidth: "110px",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                }}
                              >
                                {value.label}
                              </div>
                            </th>
                          ))}
                          <th className="w-16 p-2 border-r border-border bg-muted/50">
                            <span className="text-orange-500 font-bold text-xs uppercase">Score</span>
                          </th>
                          <th className="w-24 p-2 border-r border-border bg-muted/50">
                            <span className="text-orange-500 font-bold text-xs uppercase">Action</span>
                          </th>
                          <th className="w-12 p-3 bg-muted/50"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {entries.length === 0 ? (
                          <tr>
                            <td colSpan={allValues.length + 5} className="text-center py-16 text-muted-foreground">
                              <Users className="w-16 h-16 mx-auto mb-4 opacity-20" />
                              <p className="text-lg font-medium">No people added yet</p>
                              <p className="text-sm mt-1">Click "Add Person" to get started</p>
                            </td>
                          </tr>
                        ) : (
                          entries.map((entry, rowIndex) => {
                            const scoreData = calculateScore(entry);
                            const actionDisplay = getActionDisplay(entry.action as ActionValue);
                            
                            return (
                              <tr
                                key={entry.id}
                                className={`border-b border-border transition-colors ${
                                  rowIndex % 2 === 1 ? "bg-muted/30" : "bg-background"
                                } ${selectedPeople.has(entry.id) ? "!bg-orange-50 dark:!bg-orange-950/30" : ""}`}
                                data-testid={`row-person-${entry.id}`}
                              >
                                <td className="p-3 border-r border-border text-center">
                                  <Checkbox
                                    checked={selectedPeople.has(entry.id)}
                                    onCheckedChange={() => toggleSelectPerson(entry.id)}
                                    data-testid={`checkbox-person-${entry.id}`}
                                  />
                                </td>
                                <td className="p-3 border-r border-border">
                                  <div className="font-semibold text-foreground text-sm">{entry.name}</div>
                                  {entry.position && (
                                    <div className="text-xs text-muted-foreground mt-0.5">{entry.position}</div>
                                  )}
                                </td>
                                {allValues.map((value) => {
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
                                          className={`w-12 h-10 mx-auto text-center font-bold text-lg border-0 shadow-none ${display.color}`}
                                          data-testid={`rating-${entry.id}-${value.key}`}
                                        >
                                          <SelectValue>{display.text || "—"}</SelectValue>
                                        </SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="none">
                                            <span className="text-muted-foreground">—</span>
                                          </SelectItem>
                                          <SelectItem value="plus">
                                            <span className="text-green-600 font-bold text-lg">+</span>
                                          </SelectItem>
                                          <SelectItem value="plus_minus">
                                            <span className="text-amber-600 font-bold text-lg">+/-</span>
                                          </SelectItem>
                                          <SelectItem value="minus">
                                            <span className="text-red-600 font-bold text-lg">-</span>
                                          </SelectItem>
                                        </SelectContent>
                                      </Select>
                                    </td>
                                  );
                                })}
                                <td className="p-2 border-r border-border text-center">
                                  <div className={`inline-flex items-center justify-center w-12 h-10 rounded font-bold text-sm ${getScoreColor(scoreData.percentage)}`}>
                                    {scoreData.total > 0 ? `${scoreData.percentage}%` : "—"}
                                  </div>
                                </td>
                                <td className="p-2 border-r border-border text-center">
                                  <Select
                                    value={entry.action || "none"}
                                    onValueChange={(val) => handleActionChange(entry.id, val)}
                                  >
                                    <SelectTrigger
                                      className={`w-20 h-10 mx-auto text-center font-semibold text-sm border ${actionDisplay.color}`}
                                      data-testid={`action-${entry.id}`}
                                    >
                                      <SelectValue>{actionDisplay.text}</SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="none">
                                        <span className="text-muted-foreground">—</span>
                                      </SelectItem>
                                      <SelectItem value="keep">
                                        <span className="text-green-600 font-semibold">Keep</span>
                                      </SelectItem>
                                      <SelectItem value="coach">
                                        <span className="text-amber-600 font-semibold">Coach</span>
                                      </SelectItem>
                                      <SelectItem value="change">
                                        <span className="text-red-600 font-semibold">Change</span>
                                      </SelectItem>
                                    </SelectContent>
                                  </Select>
                                </td>
                                <td className="p-2 text-center">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                    onClick={() => deletePersonMutation.mutate(entry.id)}
                                    disabled={deletePersonMutation.isPending}
                                    data-testid={`button-delete-${entry.id}`}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </main>
      </div>

      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Person to Analyzer</DialogTitle>
            <DialogDescription>
              Select a team member to add to the People Analyzer
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <label className="text-sm font-medium mb-2 block">Select Team Member</label>
            <Select value={selectedUserId} onValueChange={setSelectedUserId}>
              <SelectTrigger data-testid="select-team-member">
                <SelectValue placeholder="Choose a person..." />
              </SelectTrigger>
              <SelectContent>
                {availableUsers.length === 0 ? (
                  <div className="p-3 text-center text-muted-foreground text-sm">
                    All team members have been added
                  </div>
                ) : (
                  availableUsers.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleAddPerson}
              disabled={!selectedUserId || addPersonMutation.isPending}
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

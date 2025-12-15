import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Edit, Save, X, Plus, Trash2, Loader2, Target, Eye, Heart, Sparkles } from "lucide-react";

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

export default function MissionVisionValuesPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const { toast } = useToast();
  
  const [isEditingMission, setIsEditingMission] = useState(false);
  const [isEditingVision, setIsEditingVision] = useState(false);
  const [editingValueId, setEditingValueId] = useState<string | null>(null);
  const [isAddingValue, setIsAddingValue] = useState(false);
  
  const [missionDraft, setMissionDraft] = useState("");
  const [visionDraft, setVisionDraft] = useState("");
  const [valueDraft, setValueDraft] = useState({ title: "", description: "" });
  const [newValueDraft, setNewValueDraft] = useState({ title: "", description: "" });

  const { data: mvv, isLoading } = useQuery<MissionVisionValues>({
    queryKey: ["/api/mission-vision-values", { companyId: user?.companyId }],
    queryFn: async () => {
      const res = await fetch("/api/mission-vision-values", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch mission/vision/values");
      return res.json();
    },
    enabled: !!user?.companyId,
  });

  const updateMutation = useMutation({
    mutationFn: async (data: Partial<MissionVisionValues>) => {
      const res = await apiRequest("PATCH", "/api/mission-vision-values", data);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/mission-vision-values"] });
      toast({ title: "Changes saved successfully" });
    },
    onError: () => {
      toast({ title: "Failed to save changes", variant: "destructive" });
    },
  });

  const handleSaveMission = () => {
    updateMutation.mutate({ mission: missionDraft });
    setIsEditingMission(false);
  };

  const handleSaveVision = () => {
    updateMutation.mutate({ vision: visionDraft });
    setIsEditingVision(false);
  };

  const handleAddValue = () => {
    if (!newValueDraft.title.trim()) return;
    const newValues = [...(mvv?.coreValues || []), {
      id: crypto.randomUUID(),
      title: newValueDraft.title,
      description: newValueDraft.description,
    }];
    updateMutation.mutate({ coreValues: newValues });
    setNewValueDraft({ title: "", description: "" });
    setIsAddingValue(false);
  };

  const handleUpdateValue = () => {
    if (!editingValueId || !valueDraft.title.trim()) return;
    const updatedValues = (mvv?.coreValues || []).map(v => 
      v.id === editingValueId ? { ...v, title: valueDraft.title, description: valueDraft.description } : v
    );
    updateMutation.mutate({ coreValues: updatedValues });
    setEditingValueId(null);
    setValueDraft({ title: "", description: "" });
  };

  const handleDeleteValue = (valueId: string) => {
    const filteredValues = (mvv?.coreValues || []).filter(v => v.id !== valueId);
    updateMutation.mutate({ coreValues: filteredValues });
  };

  const startEditValue = (value: CoreValue) => {
    setEditingValueId(value.id);
    setValueDraft({ title: value.title, description: value.description });
  };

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
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-foreground" data-testid="text-page-title">
                  Mission, Vision & Values
                </h1>
                <p className="text-muted-foreground mt-1">
                  Define your organization's purpose, direction, and guiding principles
                </p>
              </div>
            </div>

            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <div className="space-y-6">
                <Card className="border-border">
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-blue-500/10 flex items-center justify-center">
                        <Target className="h-5 w-5 text-blue-500" />
                      </div>
                      <div className="flex-1">
                        <CardTitle className="text-lg">Mission</CardTitle>
                        <p className="text-sm text-muted-foreground">Why does your organization exist?</p>
                      </div>
                      {!isEditingMission && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setMissionDraft(mvv?.mission || "");
                            setIsEditingMission(true);
                          }}
                          data-testid="button-edit-mission"
                        >
                          <Edit className="h-4 w-4 mr-1" />
                          Edit
                        </Button>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent>
                    {isEditingMission ? (
                      <div className="space-y-3">
                        <Textarea
                          value={missionDraft}
                          onChange={(e) => setMissionDraft(e.target.value)}
                          placeholder="Enter your organization's mission statement..."
                          className="min-h-[100px] resize-none"
                          data-testid="input-mission"
                        />
                        <div className="flex gap-2 justify-end">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setIsEditingMission(false)}
                            data-testid="button-cancel-mission"
                          >
                            <X className="h-4 w-4 mr-1" />
                            Cancel
                          </Button>
                          <Button
                            size="sm"
                            onClick={handleSaveMission}
                            disabled={updateMutation.isPending}
                            data-testid="button-save-mission"
                          >
                            {updateMutation.isPending ? (
                              <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                            ) : (
                              <Save className="h-4 w-4 mr-1" />
                            )}
                            Save
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-foreground whitespace-pre-wrap" data-testid="text-mission">
                        {mvv?.mission || (
                          <span className="text-muted-foreground italic">
                            No mission statement defined yet. Click Edit to add one.
                          </span>
                        )}
                      </p>
                    )}
                  </CardContent>
                </Card>

                <Card className="border-border">
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-purple-500/10 flex items-center justify-center">
                        <Eye className="h-5 w-5 text-purple-500" />
                      </div>
                      <div className="flex-1">
                        <CardTitle className="text-lg">Vision</CardTitle>
                        <p className="text-sm text-muted-foreground">Where is your organization headed?</p>
                      </div>
                      {!isEditingVision && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setVisionDraft(mvv?.vision || "");
                            setIsEditingVision(true);
                          }}
                          data-testid="button-edit-vision"
                        >
                          <Edit className="h-4 w-4 mr-1" />
                          Edit
                        </Button>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent>
                    {isEditingVision ? (
                      <div className="space-y-3">
                        <Textarea
                          value={visionDraft}
                          onChange={(e) => setVisionDraft(e.target.value)}
                          placeholder="Enter your organization's vision statement..."
                          className="min-h-[100px] resize-none"
                          data-testid="input-vision"
                        />
                        <div className="flex gap-2 justify-end">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setIsEditingVision(false)}
                            data-testid="button-cancel-vision"
                          >
                            <X className="h-4 w-4 mr-1" />
                            Cancel
                          </Button>
                          <Button
                            size="sm"
                            onClick={handleSaveVision}
                            disabled={updateMutation.isPending}
                            data-testid="button-save-vision"
                          >
                            {updateMutation.isPending ? (
                              <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                            ) : (
                              <Save className="h-4 w-4 mr-1" />
                            )}
                            Save
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-foreground whitespace-pre-wrap" data-testid="text-vision">
                        {mvv?.vision || (
                          <span className="text-muted-foreground italic">
                            No vision statement defined yet. Click Edit to add one.
                          </span>
                        )}
                      </p>
                    )}
                  </CardContent>
                </Card>

                <Card className="border-border">
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-rose-500/10 flex items-center justify-center">
                        <Heart className="h-5 w-5 text-rose-500" />
                      </div>
                      <div className="flex-1">
                        <CardTitle className="text-lg">Core Values</CardTitle>
                        <p className="text-sm text-muted-foreground">What principles guide your organization?</p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsAddingValue(true)}
                        data-testid="button-add-value"
                      >
                        <Plus className="h-4 w-4 mr-1" />
                        Add Value
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {isAddingValue && (
                        <div className="border border-border rounded-lg p-4 bg-muted/30">
                          <div className="space-y-3">
                            <Input
                              value={newValueDraft.title}
                              onChange={(e) => setNewValueDraft({ ...newValueDraft, title: e.target.value })}
                              placeholder="Value name (e.g., Integrity)"
                              data-testid="input-new-value-title"
                            />
                            <Textarea
                              value={newValueDraft.description}
                              onChange={(e) => setNewValueDraft({ ...newValueDraft, description: e.target.value })}
                              placeholder="Description of what this value means..."
                              className="min-h-[80px] resize-none"
                              data-testid="input-new-value-description"
                            />
                            <div className="flex gap-2 justify-end">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setIsAddingValue(false);
                                  setNewValueDraft({ title: "", description: "" });
                                }}
                                data-testid="button-cancel-new-value"
                              >
                                <X className="h-4 w-4 mr-1" />
                                Cancel
                              </Button>
                              <Button
                                size="sm"
                                onClick={handleAddValue}
                                disabled={!newValueDraft.title.trim() || updateMutation.isPending}
                                data-testid="button-save-new-value"
                              >
                                {updateMutation.isPending ? (
                                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                                ) : (
                                  <Save className="h-4 w-4 mr-1" />
                                )}
                                Add
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}

                      {(mvv?.coreValues || []).length === 0 && !isAddingValue ? (
                        <div className="text-center py-8">
                          <Sparkles className="h-12 w-12 mx-auto text-muted-foreground/50 mb-3" />
                          <p className="text-muted-foreground">
                            No core values defined yet. Click "Add Value" to get started.
                          </p>
                        </div>
                      ) : (
                        (mvv?.coreValues || []).map((value, index) => (
                          <div
                            key={value.id}
                            className="border border-border rounded-lg p-4 hover:bg-muted/20 transition-colors"
                            data-testid={`card-value-${value.id}`}
                          >
                            {editingValueId === value.id ? (
                              <div className="space-y-3">
                                <Input
                                  value={valueDraft.title}
                                  onChange={(e) => setValueDraft({ ...valueDraft, title: e.target.value })}
                                  placeholder="Value name"
                                  data-testid={`input-value-title-${value.id}`}
                                />
                                <Textarea
                                  value={valueDraft.description}
                                  onChange={(e) => setValueDraft({ ...valueDraft, description: e.target.value })}
                                  placeholder="Description..."
                                  className="min-h-[80px] resize-none"
                                  data-testid={`input-value-description-${value.id}`}
                                />
                                <div className="flex gap-2 justify-end">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      setEditingValueId(null);
                                      setValueDraft({ title: "", description: "" });
                                    }}
                                    data-testid={`button-cancel-value-${value.id}`}
                                  >
                                    <X className="h-4 w-4 mr-1" />
                                    Cancel
                                  </Button>
                                  <Button
                                    size="sm"
                                    onClick={handleUpdateValue}
                                    disabled={!valueDraft.title.trim() || updateMutation.isPending}
                                    data-testid={`button-save-value-${value.id}`}
                                  >
                                    {updateMutation.isPending ? (
                                      <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                                    ) : (
                                      <Save className="h-4 w-4 mr-1" />
                                    )}
                                    Save
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-start gap-4">
                                <div className="h-8 w-8 rounded-full bg-gradient-to-br from-rose-400 to-rose-600 flex items-center justify-center text-white font-semibold text-sm shrink-0">
                                  {index + 1}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <h4 className="font-medium text-foreground" data-testid={`text-value-title-${value.id}`}>
                                    {value.title}
                                  </h4>
                                  {value.description && (
                                    <p className="text-sm text-muted-foreground mt-1" data-testid={`text-value-description-${value.id}`}>
                                      {value.description}
                                    </p>
                                  )}
                                </div>
                                <div className="flex gap-1 shrink-0">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8"
                                    onClick={() => startEditValue(value)}
                                    data-testid={`button-edit-value-${value.id}`}
                                  >
                                    <Edit className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-destructive hover:text-destructive"
                                    onClick={() => handleDeleteValue(value.id)}
                                    data-testid={`button-delete-value-${value.id}`}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

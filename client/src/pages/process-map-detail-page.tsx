import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useParams, useLocation } from "wouter";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, ArrowLeft, User, ChevronLeft, ChevronRight, Edit, Check, Upload, Paperclip, Download, X, Loader2, FileIcon } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { ProcessStage, InsertProcessStage, OrgChartSeat, Team } from "@shared/schema";

interface StageAttachment {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  storagePath: string;
  uploadedAt: string;
}

interface ProcessMapWithStages {
  id: string;
  name: string;
  description: string | null;
  teamId: string;
  companyId: string;
  owningSeatId: string | null;
  createdAt: string;
  updatedAt: string;
  owningSeat: OrgChartSeat | null;
  teams: Team[];
  stages: Array<ProcessStage & {
    seat: OrgChartSeat | null;
    assignedUser: { id: string; name: string; email: string } | null;
    attachments?: StageAttachment[];
  }>;
}

export default function ProcessMapDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { selectedTeamId, teams, handleTeamChange } = useTeam();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [isAddStageDialogOpen, setIsAddStageDialogOpen] = useState(false);
  const [isEditTeamsDialogOpen, setIsEditTeamsDialogOpen] = useState(false);
  const [isEditOwnerDialogOpen, setIsEditOwnerDialogOpen] = useState(false);
  const [isEditNameDialogOpen, setIsEditNameDialogOpen] = useState(false);
  const [editingName, setEditingName] = useState("");
  const [editingStageId, setEditingStageId] = useState<string | null>(null);
  const [selectedOwningSeatId, setSelectedOwningSeatId] = useState<string>("");
  const [stageName, setStageName] = useState("");
  const [stageDescription, setStageDescription] = useState("");
  const [selectedSeatId, setSelectedSeatId] = useState<string>("");
  const [slaValue, setSlaValue] = useState<string>("");
  const [slaUnit, setSlaUnit] = useState<string>("hours");
  const [touchpoints, setTouchpoints] = useState<string>("");
  const [emotions, setEmotions] = useState<string>("");
  const [painPoints, setPainPoints] = useState<string>("");
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

  const { data: processMap, isLoading } = useQuery<ProcessMapWithStages>({
    queryKey: ["/api/process-maps", id],
    enabled: !!id,
  });

  const { data: orgChartSeats = [] } = useQuery<OrgChartSeat[]>({
    queryKey: ["/api/org-chart/seats"],
    enabled: !!user?.companyId,
  });

  // Track view when page loads
  const hasTrackedView = useRef(false);
  useEffect(() => {
    if (id && user && !hasTrackedView.current) {
      hasTrackedView.current = true;
      apiRequest("POST", `/api/process-maps/${id}/view`).catch(() => {
        // Silently ignore view tracking errors
      });
    }
  }, [id, user]);

  const createStageMutation = useMutation({
    mutationFn: async (data: InsertProcessStage) => {
      return apiRequest("POST", "/api/process-stages", data);
    },
    onSuccess: async (newStage: ProcessStage) => {
      // Upload any pending files to the newly created stage
      if (pendingFiles.length > 0) {
        for (const file of pendingFiles) {
          try {
            await uploadFileToStage(file, newStage.id);
          } catch (error) {
            console.error("Failed to upload file:", error);
          }
        }
      }
      
      queryClient.invalidateQueries({ queryKey: ["/api/process-maps", id] });
      setIsAddStageDialogOpen(false);
      resetStageForm();
      toast({
        title: "Success",
        description: pendingFiles.length > 0 
          ? `Stage added with ${pendingFiles.length} file(s)` 
          : "Stage added successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to add stage",
        variant: "destructive",
      });
    },
  });

  const updateStageMutation = useMutation({
    mutationFn: async ({ stageId, updates }: { stageId: string; updates: Partial<ProcessStage> }) => {
      return apiRequest("PATCH", `/api/process-stages/${stageId}`, updates);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/process-maps", id] });
      setEditingStageId(null);
      resetStageForm();
      toast({
        title: "Success",
        description: "Stage updated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update stage",
        variant: "destructive",
      });
    },
  });

  const deleteStageMutation = useMutation({
    mutationFn: async (stageId: string) => {
      return apiRequest("DELETE", `/api/process-stages/${stageId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/process-maps", id] });
      toast({
        title: "Success",
        description: "Stage deleted successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete stage",
        variant: "destructive",
      });
    },
  });

  const updateTeamsMutation = useMutation({
    mutationFn: async (teamIds: string[]) => {
      return apiRequest("PUT", `/api/process-maps/${id}/teams`, { teamIds });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/process-maps", id] });
      setIsEditTeamsDialogOpen(false);
      toast({
        title: "Success",
        description: "Teams updated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update teams",
        variant: "destructive",
      });
    },
  });

  const updateOwnerMutation = useMutation({
    mutationFn: async (owningSeatId: string | null) => {
      return apiRequest("PATCH", `/api/process-maps/${id}`, { owningSeatId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/process-maps", id] });
      setIsEditOwnerDialogOpen(false);
      toast({
        title: "Success",
        description: "Process owner updated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update process owner",
        variant: "destructive",
      });
    },
  });

  const updateNameMutation = useMutation({
    mutationFn: async (name: string) => {
      return apiRequest("PATCH", `/api/process-maps/${id}`, { name });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/process-maps", id] });
      setIsEditNameDialogOpen(false);
      toast({
        title: "Success",
        description: "Process name updated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update process name",
        variant: "destructive",
      });
    },
  });

  const toggleTeamSelection = (teamId: string) => {
    setSelectedTeamIds(prev => 
      prev.includes(teamId) 
        ? prev.filter(id => id !== teamId)
        : [...prev, teamId]
    );
  };

  const handleOpenEditName = () => {
    setEditingName(processMap?.name || "");
    setIsEditNameDialogOpen(true);
  };

  const handleSaveName = () => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      toast({
        title: "Error",
        description: "Process name cannot be empty",
        variant: "destructive",
      });
      return;
    }
    updateNameMutation.mutate(trimmed);
  };

  const handleOpenEditOwner = () => {
    setSelectedOwningSeatId(processMap?.owningSeatId || "none");
    setIsEditOwnerDialogOpen(true);
  };

  const handleSaveOwner = () => {
    const newOwnerId = selectedOwningSeatId === "none" ? null : selectedOwningSeatId;
    updateOwnerMutation.mutate(newOwnerId);
  };

  const handleOpenEditTeams = () => {
    if (processMap?.teams) {
      setSelectedTeamIds(processMap.teams.map(t => t.id));
    }
    setIsEditTeamsDialogOpen(true);
  };

  const handleSaveTeams = () => {
    if (selectedTeamIds.length === 0) {
      toast({
        title: "Error",
        description: "Please select at least one team",
        variant: "destructive",
      });
      return;
    }
    updateTeamsMutation.mutate(selectedTeamIds);
  };

  const resetStageForm = () => {
    setStageName("");
    setStageDescription("");
    setSelectedSeatId("");
    setSlaValue("");
    setSlaUnit("hours");
    setTouchpoints("");
    setEmotions("");
    setPainPoints("");
    setPendingFiles([]);
  };

  // Core upload function without UI state management
  const uploadFileToStage = async (file: File, stageId: string) => {
    const uploadUrlResponse = await apiRequest("POST", `/api/process-stages/${stageId}/attachments/upload-url`, {
      fileName: file.name,
      fileType: file.type,
      fileSize: file.size,
    });
    const { uploadURL, attachmentId } = uploadUrlResponse;

    await fetch(uploadURL, {
      method: "PUT",
      body: file,
      headers: { "Content-Type": file.type },
    });

    // Pass the full GCS URL so backend can normalize it to /objects/... path
    await apiRequest("POST", `/api/process-stages/${stageId}/attachments`, {
      attachmentId,
      fileName: file.name,
      fileType: file.type,
      fileSize: file.size,
      objectPath: uploadURL.split('?')[0], // Remove query params from signed URL
    });
  };

  const handleFileUpload = async (file: File, stageId: string) => {
    setIsUploading(true);
    try {
      await uploadFileToStage(file, stageId);
      queryClient.invalidateQueries({ queryKey: ["/api/process-maps", id] });
      toast({
        title: "Success",
        description: "File uploaded successfully",
      });
    } catch (error) {
      console.error("Upload failed:", error);
      toast({
        title: "Error",
        description: "Failed to upload file",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleAddPendingFile = (file: File) => {
    setPendingFiles(prev => [...prev, file]);
  };

  const handleRemovePendingFile = (index: number) => {
    setPendingFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleDeleteAttachment = async (stageId: string, attachmentId: string) => {
    try {
      await apiRequest("DELETE", `/api/process-stages/${stageId}/attachments/${attachmentId}`);
      queryClient.invalidateQueries({ queryKey: ["/api/process-maps", id] });
      toast({
        title: "Success",
        description: "Attachment deleted",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete attachment",
        variant: "destructive",
      });
    }
  };

  const handleDownloadAttachment = async (stageId: string, attachment: StageAttachment) => {
    try {
      const response = await apiRequest("GET", `/api/process-stages/${stageId}/attachments/${attachment.id}/download-url`);
      const { downloadURL, fileName } = response;
      
      const link = document.createElement('a');
      link.href = downloadURL;
      link.download = fileName;
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to download file",
        variant: "destructive",
      });
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const handleAddStage = () => {
    if (!stageName.trim()) {
      toast({
        title: "Error",
        description: "Please enter a stage name",
        variant: "destructive",
      });
      return;
    }

    if (!processMap) return;

    const maxOrder = processMap.stages.reduce((max, stage) => Math.max(max, stage.stageOrder), -1);

    createStageMutation.mutate({
      processMapId: processMap.id,
      name: stageName.trim(),
      description: stageDescription.trim() || null,
      seatId: selectedSeatId && selectedSeatId !== "none" ? selectedSeatId : null,
      stageOrder: maxOrder + 1,
      slaValue: slaValue ? parseInt(slaValue) : null,
      slaUnit: slaValue ? (slaUnit as "minutes" | "hours" | "days") : null,
      touchpoints: touchpoints.trim() ? touchpoints.split(",").map(t => t.trim()).filter(Boolean) : null,
      emotions: emotions.trim() ? emotions.split(",").map(e => e.trim()).filter(Boolean) : null,
      painPoints: painPoints.trim() ? painPoints.split(",").map(p => p.trim()).filter(Boolean) : null,
    });
  };

  const handleUpdateStage = (stageId: string) => {
    if (!stageName.trim()) {
      toast({
        title: "Error",
        description: "Please enter a stage name",
        variant: "destructive",
      });
      return;
    }

    updateStageMutation.mutate({
      stageId,
      updates: {
        name: stageName.trim(),
        description: stageDescription.trim() || null,
        seatId: selectedSeatId && selectedSeatId !== "none" ? selectedSeatId : null,
        slaValue: slaValue ? parseInt(slaValue) : null,
        slaUnit: slaValue ? (slaUnit as "minutes" | "hours" | "days") : null,
        touchpoints: touchpoints.trim() ? touchpoints.split(",").map(t => t.trim()).filter(Boolean) : null,
        emotions: emotions.trim() ? emotions.split(",").map(e => e.trim()).filter(Boolean) : null,
        painPoints: painPoints.trim() ? painPoints.split(",").map(p => p.trim()).filter(Boolean) : null,
      },
    });
  };

  const handleEditStage = (stage: ProcessStage) => {
    setEditingStageId(stage.id);
    setStageName(stage.name);
    setStageDescription(stage.description || "");
    setSelectedSeatId(stage.seatId || "");
    setSlaValue(stage.slaValue ? String(stage.slaValue) : "");
    setSlaUnit(stage.slaUnit || "hours");
    setTouchpoints(stage.touchpoints?.join(", ") || "");
    setEmotions(stage.emotions?.join(", ") || "");
    setPainPoints(stage.painPoints?.join(", ") || "");
    setIsAddStageDialogOpen(true);
  };

  const handleDeleteStage = (stageId: string) => {
    if (confirm("Are you sure you want to delete this stage?")) {
      deleteStageMutation.mutate(stageId);
    }
  };

  const handleMoveStage = async (stageId: string, direction: "left" | "right") => {
    if (!processMap) return;

    const currentIndex = processMap.stages.findIndex(s => s.id === stageId);
    if (currentIndex === -1) return;

    const targetIndex = direction === "left" ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= processMap.stages.length) return;

    const currentStage = processMap.stages[currentIndex];
    const targetStage = processMap.stages[targetIndex];

    try {
      // Swap stage orders
      await Promise.all([
        apiRequest("PATCH", `/api/process-stages/${currentStage.id}`, { stageOrder: targetStage.stageOrder }),
        apiRequest("PATCH", `/api/process-stages/${targetStage.id}`, { stageOrder: currentStage.stageOrder }),
      ]);

      queryClient.invalidateQueries({ queryKey: ["/api/process-maps", id] });
      toast({
        title: "Success",
        description: "Stage order updated",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to reorder stage",
        variant: "destructive",
      });
    }
  };

  const handleDialogClose = () => {
    setIsAddStageDialogOpen(false);
    setEditingStageId(null);
    resetStageForm();
  };

  if (isLoading) {
    return (
      <div className="flex h-screen overflow-hidden bg-background">
        <Sidebar 
          user={user} 
          teams={teams || []} 
          selectedTeamId={selectedTeamId} 
          onTeamChange={handleTeamChange}
        />
        
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header 
            teams={teams || []}
            selectedTeamId={selectedTeamId}
            onTeamChange={handleTeamChange}
            user={user || undefined}
          />
          
          <main className="flex-1 overflow-y-auto bg-white dark:bg-gray-950 p-8">
            <div className="h-64 bg-gray-100 dark:bg-gray-800 rounded-lg animate-pulse" />
          </main>
        </div>
      </div>
    );
  }

  if (!processMap) {
    return (
      <div className="flex h-screen overflow-hidden bg-background">
        <Sidebar 
          user={user} 
          teams={teams || []} 
          selectedTeamId={selectedTeamId} 
          onTeamChange={handleTeamChange}
        />
        
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header 
            teams={teams || []}
            selectedTeamId={selectedTeamId}
            onTeamChange={handleTeamChange}
            user={user || undefined}
          />
          
          <main className="flex-1 overflow-y-auto bg-white dark:bg-gray-950 p-8">
            <div className="max-w-6xl mx-auto text-center">
              <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-4">Process Not Found</h2>
              <Button onClick={() => setLocation("/process-maps")} data-testid="button-back-to-list">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Process Maps
              </Button>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar 
        user={user} 
        teams={teams || []} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={handleTeamChange}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          teams={teams || []}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
          user={user || undefined}
        />
        
        <main className="flex-1 overflow-y-auto bg-white dark:bg-gray-950">
          <div className="p-8">
            <div className="max-w-7xl mx-auto">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-4">
                  <Button
                    variant="outline"
                    onClick={() => setLocation("/process-maps")}
                    data-testid="button-back"
                  >
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Back
                  </Button>
                  <div>
                    <div className="flex items-center gap-2">
                      <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100" data-testid="text-process-name">
                        {processMap.name}
                      </h1>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleOpenEditName}
                        className="h-7 px-2 text-xs text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                        data-testid="button-edit-name"
                      >
                        <Edit className="h-3.5 w-3.5 mr-1" />
                        Edit
                      </Button>
                    </div>
                    {processMap.description && (
                      <p className="text-gray-600 dark:text-gray-400 mt-1" data-testid="text-process-description">
                        {processMap.description}
                      </p>
                    )}
                    <div className="flex items-center gap-2 mt-2" data-testid="container-owning-seat">
                      <span className="text-sm text-gray-500 dark:text-gray-400">Process Owner:</span>
                      {processMap.owningSeat ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200" data-testid="badge-owning-seat">
                          {processMap.owningSeat.title}
                        </span>
                      ) : (
                        <span className="text-sm text-gray-400 italic">Not assigned</span>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleOpenEditOwner}
                        className="h-6 px-2 text-xs"
                        data-testid="button-edit-owner"
                      >
                        <Edit className="h-3 w-3 mr-1" />
                        Edit
                      </Button>
                    </div>
                    <div className="flex items-center gap-2 mt-2" data-testid="container-teams">
                      <span className="text-sm text-gray-500 dark:text-gray-400">Teams:</span>
                      {processMap.teams && processMap.teams.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {processMap.teams.map((team) => (
                            <Badge 
                              key={team.id} 
                              variant="outline"
                              className="text-xs"
                              data-testid={`badge-team-${team.id}`}
                            >
                              {team.name}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <span className="text-sm text-gray-400 italic">No teams assigned</span>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleOpenEditTeams}
                        className="h-6 px-2 text-xs"
                        data-testid="button-edit-teams"
                      >
                        <Edit className="h-3 w-3 mr-1" />
                        Edit
                      </Button>
                    </div>
                  </div>
                </div>
                <Button 
                  onClick={() => setIsAddStageDialogOpen(true)}
                  data-testid="button-add-stage"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add Stage
                </Button>
              </div>

              {processMap.stages.length === 0 ? (
                <Card className="border-dashed" data-testid="card-empty-stages">
                  <CardContent className="flex flex-col items-center justify-center py-12">
                    <div className="rounded-full bg-gray-100 dark:bg-gray-800 p-4 mb-4">
                      <Plus className="h-8 w-8 text-gray-400" />
                    </div>
                    <h3 className="text-lg font-semibold mb-2 text-gray-900 dark:text-gray-100">No stages yet</h3>
                    <p className="text-gray-600 dark:text-gray-400 text-center mb-4 max-w-md">
                      Add stages to build your process flow. Each stage represents a step in your workflow.
                    </p>
                    <Button onClick={() => setIsAddStageDialogOpen(true)} data-testid="button-add-first-stage">
                      <Plus className="h-4 w-4 mr-2" />
                      Add First Stage
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <div className="bg-gray-50 dark:bg-gray-900 rounded-lg p-6 overflow-x-auto" data-testid="container-process-flow">
                  <div className="flex items-stretch gap-4 min-w-max pb-4">
                    {processMap.stages.map((stage, index) => (
                      <div key={stage.id} className="flex items-center gap-4">
                        <Card 
                          className="w-64 hover:shadow-lg transition-shadow group"
                          data-testid={`card-stage-${stage.id}`}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between mb-3">
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                  <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-400 flex items-center justify-center text-sm font-semibold">
                                    {index + 1}
                                  </div>
                                  <h3 
                                    className="font-semibold text-gray-900 dark:text-gray-100 cursor-pointer hover:text-blue-600 dark:hover:text-blue-400"
                                    onClick={() => handleEditStage(stage)}
                                    data-testid={`text-stage-name-${stage.id}`}
                                  >
                                    {stage.name}
                                  </h3>
                                </div>
                                {stage.description && (
                                  <p className="text-sm text-gray-600 dark:text-gray-400 ml-10" data-testid={`text-stage-description-${stage.id}`}>
                                    {stage.description}
                                  </p>
                                )}
                                {stage.slaValue && stage.slaUnit && (
                                  <div className="text-xs text-gray-500 dark:text-gray-400 ml-10 mt-1" data-testid={`text-sla-${stage.id}`}>
                                    ⏱️ SLA: {stage.slaValue} {stage.slaUnit}
                                  </div>
                                )}
                              </div>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleDeleteStage(stage.id)}
                                className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-400 hover:text-red-600 dark:hover:text-red-400"
                                data-testid={`button-delete-stage-${stage.id}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>

                            {processMap.stages.length > 1 && (
                              <div className="flex gap-1 mt-3">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleMoveStage(stage.id, "left")}
                                  disabled={index === 0}
                                  className="flex-1"
                                  data-testid={`button-move-left-${stage.id}`}
                                >
                                  <ChevronLeft className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleMoveStage(stage.id, "right")}
                                  disabled={index === processMap.stages.length - 1}
                                  className="flex-1"
                                  data-testid={`button-move-right-${stage.id}`}
                                >
                                  <ChevronRight className="h-4 w-4" />
                                </Button>
                              </div>
                            )}

                            {(stage.touchpoints || stage.emotions || stage.painPoints) && (
                              <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700 space-y-2">
                                {stage.touchpoints && stage.touchpoints.length > 0 && (
                                  <div className="text-xs" data-testid={`text-touchpoints-${stage.id}`}>
                                    <span className="font-medium text-gray-700 dark:text-gray-300">Touchpoints:</span>{" "}
                                    <span className="text-gray-500 dark:text-gray-400">{stage.touchpoints.join(", ")}</span>
                                  </div>
                                )}
                                {stage.emotions && stage.emotions.length > 0 && (
                                  <div className="text-xs" data-testid={`text-emotions-${stage.id}`}>
                                    <span className="font-medium text-gray-700 dark:text-gray-300">Emotions:</span>{" "}
                                    <span className="text-gray-500 dark:text-gray-400">{stage.emotions.join(", ")}</span>
                                  </div>
                                )}
                                {stage.painPoints && stage.painPoints.length > 0 && (
                                  <div className="text-xs" data-testid={`text-pain-points-${stage.id}`}>
                                    <span className="font-medium text-gray-700 dark:text-gray-300">Pain Points:</span>{" "}
                                    <span className="text-gray-500 dark:text-gray-400">{stage.painPoints.join(", ")}</span>
                                  </div>
                                )}
                              </div>
                            )}

                            {stage.seat ? (
                              <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
                                <div className="flex items-center gap-2 text-sm">
                                  <User className="h-4 w-4 text-gray-400" />
                                  <div>
                                    <div className="font-medium text-gray-700 dark:text-gray-300" data-testid={`text-seat-title-${stage.id}`}>
                                      {stage.seat.title}
                                    </div>
                                    {stage.assignedUser && (
                                      <div className="text-xs text-gray-500 dark:text-gray-400" data-testid={`text-assigned-user-${stage.id}`}>
                                        {stage.assignedUser.name}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
                                <button
                                  onClick={() => handleEditStage(stage)}
                                  className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
                                  data-testid={`button-assign-seat-${stage.id}`}
                                >
                                  Assign seat
                                </button>
                              </div>
                            )}

                            {/* Attachments Section */}
                            <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-xs font-medium text-gray-700 dark:text-gray-300 flex items-center gap-1">
                                  <Paperclip className="h-3 w-3" />
                                  Attachments
                                </span>
                                <label className="cursor-pointer">
                                  <input
                                    type="file"
                                    className="hidden"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) {
                                        handleFileUpload(file, stage.id);
                                        e.target.value = '';
                                      }
                                    }}
                                    disabled={isUploading}
                                  />
                                  <span className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1">
                                    {isUploading ? (
                                      <>
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                        Uploading...
                                      </>
                                    ) : (
                                      <>
                                        <Upload className="h-3 w-3" />
                                        Add file
                                      </>
                                    )}
                                  </span>
                                </label>
                              </div>
                              {(stage.attachments as StageAttachment[] || []).length > 0 ? (
                                <div className="space-y-1">
                                  {(stage.attachments as StageAttachment[] || []).map((attachment) => (
                                    <div 
                                      key={attachment.id} 
                                      className="flex items-center gap-2 text-xs bg-gray-100 dark:bg-gray-800 rounded p-2"
                                    >
                                      <FileIcon className="h-3 w-3 text-gray-500 flex-shrink-0" />
                                      <span className="flex-1 truncate text-gray-700 dark:text-gray-300" title={attachment.fileName}>
                                        {attachment.fileName}
                                      </span>
                                      <button
                                        onClick={() => handleDownloadAttachment(stage.id, attachment)}
                                        className="text-blue-600 dark:text-blue-400 hover:text-blue-800"
                                        title="Download"
                                      >
                                        <Download className="h-3 w-3" />
                                      </button>
                                      <button
                                        onClick={() => handleDeleteAttachment(stage.id, attachment.id)}
                                        className="text-gray-400 hover:text-red-600 dark:hover:text-red-400"
                                        title="Delete"
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-xs text-gray-400 italic">No attachments</p>
                              )}
                            </div>
                          </CardContent>
                        </Card>

                        {index < processMap.stages.length - 1 && (
                          <div className="flex items-center justify-center text-gray-400" data-testid={`arrow-${index}`}>
                            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                            </svg>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>

      <Dialog open={isAddStageDialogOpen} onOpenChange={handleDialogClose}>
        <DialogContent data-testid="dialog-stage-form" className="max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>{editingStageId ? "Edit Stage" : "Add New Stage"}</DialogTitle>
            <DialogDescription>
              {editingStageId ? "Update the stage details" : "Add a new stage to your process flow"}
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="flex-1 max-h-[60vh] pr-4">
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="stage-name">Stage Name</Label>
                <Input
                  id="stage-name"
                  placeholder="e.g., Lead Qualification, Proposal Review"
                  value={stageName}
                  onChange={(e) => setStageName(e.target.value)}
                  data-testid="input-stage-name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="stage-description">Description (Optional)</Label>
                <Textarea
                  id="stage-description"
                  placeholder="Describe what happens in this stage..."
                  value={stageDescription}
                  onChange={(e) => setStageDescription(e.target.value)}
                  rows={3}
                  data-testid="input-stage-description"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="seat-assignment">Assign to Seat (Optional)</Label>
                <Select value={selectedSeatId} onValueChange={setSelectedSeatId}>
                  <SelectTrigger id="seat-assignment" data-testid="select-seat">
                    <SelectValue placeholder="Select a seat..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none" data-testid="option-no-seat">No seat assigned</SelectItem>
                    {orgChartSeats.map((seat) => (
                      <SelectItem key={seat.id} value={seat.id} data-testid={`option-seat-${seat.id}`}>
                        {seat.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="sla">SLA (Optional)</Label>
                <div className="flex gap-2">
                  <Input
                    id="sla"
                    type="number"
                    placeholder="e.g., 2"
                    value={slaValue}
                    onChange={(e) => setSlaValue(e.target.value)}
                    className="flex-1"
                    data-testid="input-sla-value"
                  />
                  <Select value={slaUnit} onValueChange={setSlaUnit}>
                    <SelectTrigger className="w-32" data-testid="select-sla-unit">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="minutes" data-testid="option-minutes">Minutes</SelectItem>
                      <SelectItem value="hours" data-testid="option-hours">Hours</SelectItem>
                      <SelectItem value="days" data-testid="option-days">Days</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Attachments Section - Available for both new and edit modes */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="flex items-center gap-2">
                    <Paperclip className="h-4 w-4" />
                    Attachments
                  </Label>
                  <label className="cursor-pointer">
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          if (editingStageId) {
                            // For existing stages, upload immediately
                            handleFileUpload(file, editingStageId);
                          } else {
                            // For new stages, add to pending list
                            handleAddPendingFile(file);
                          }
                          e.target.value = '';
                        }
                      }}
                      disabled={isUploading}
                    />
                    <span className="text-sm text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer">
                      {isUploading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Uploading...
                        </>
                      ) : (
                        <>
                          <Upload className="h-4 w-4" />
                          Add File
                        </>
                      )}
                    </span>
                  </label>
                </div>

                {/* Show existing attachments for edit mode */}
                {editingStageId && (() => {
                  const currentStage = processMap?.stages.find(s => s.id === editingStageId);
                  const attachments = (currentStage?.attachments as StageAttachment[] || []);
                  return attachments.length > 0 ? (
                    <div className="space-y-2">
                      {attachments.map((attachment) => (
                        <div 
                          key={attachment.id} 
                          className="flex items-center gap-2 text-sm bg-gray-100 dark:bg-gray-800 rounded p-2"
                        >
                          <FileIcon className="h-4 w-4 text-gray-500 flex-shrink-0" />
                          <span className="flex-1 truncate text-gray-700 dark:text-gray-300" title={attachment.fileName}>
                            {attachment.fileName}
                          </span>
                          <span className="text-xs text-gray-400">
                            {formatFileSize(attachment.fileSize)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDownloadAttachment(editingStageId, attachment)}
                            className="text-blue-600 dark:text-blue-400 hover:text-blue-800 p-1"
                            title="Download"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAttachment(editingStageId, attachment.id)}
                            className="text-gray-400 hover:text-red-600 dark:hover:text-red-400 p-1"
                            title="Delete"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null;
                })()}

                {/* Show pending files for new stage creation */}
                {!editingStageId && pendingFiles.length > 0 && (
                  <div className="space-y-2">
                    {pendingFiles.map((file, index) => (
                      <div 
                        key={index} 
                        className="flex items-center gap-2 text-sm bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded p-2"
                      >
                        <FileIcon className="h-4 w-4 text-blue-500 flex-shrink-0" />
                        <span className="flex-1 truncate text-gray-700 dark:text-gray-300" title={file.name}>
                          {file.name}
                        </span>
                        <span className="text-xs text-gray-400">
                          {formatFileSize(file.size)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemovePendingFile(index)}
                          className="text-gray-400 hover:text-red-600 dark:hover:text-red-400 p-1"
                          title="Remove"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                    <p className="text-xs text-blue-600 dark:text-blue-400">
                      Files will be uploaded when the stage is created
                    </p>
                  </div>
                )}

                {/* Show empty state */}
                {((editingStageId && (processMap?.stages.find(s => s.id === editingStageId)?.attachments as StageAttachment[] || []).length === 0) || 
                  (!editingStageId && pendingFiles.length === 0)) && (
                  <p className="text-sm text-gray-400 italic">No files attached</p>
                )}
              </div>

              <div className="space-y-2 pt-4 border-t">
                <Label htmlFor="touchpoints">Touchpoints (Optional)</Label>
                <Input
                  id="touchpoints"
                  placeholder="e.g., Email, Phone Call, Meeting (comma-separated)"
                  value={touchpoints}
                  onChange={(e) => setTouchpoints(e.target.value)}
                  data-testid="input-touchpoints"
                />
                <p className="text-xs text-gray-500 dark:text-gray-400">Separate multiple touchpoints with commas</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="emotions">Emotions (Optional)</Label>
                <Input
                  id="emotions"
                  placeholder="e.g., Excited, Anxious, Hopeful (comma-separated)"
                  value={emotions}
                  onChange={(e) => setEmotions(e.target.value)}
                  data-testid="input-emotions"
                />
                <p className="text-xs text-gray-500 dark:text-gray-400">Separate multiple emotions with commas</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="pain-points">Pain Points (Optional)</Label>
                <Input
                  id="pain-points"
                  placeholder="e.g., Unclear pricing, Long wait time (comma-separated)"
                  value={painPoints}
                  onChange={(e) => setPainPoints(e.target.value)}
                  data-testid="input-pain-points"
                />
                <p className="text-xs text-gray-500 dark:text-gray-400">Separate multiple pain points with commas</p>
              </div>
            </div>
          </ScrollArea>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={handleDialogClose}
              data-testid="button-cancel-stage"
            >
              Cancel
            </Button>
            <Button
              onClick={() => editingStageId ? handleUpdateStage(editingStageId) : handleAddStage()}
              disabled={createStageMutation.isPending || updateStageMutation.isPending}
              data-testid="button-submit-stage"
            >
              {(createStageMutation.isPending || updateStageMutation.isPending) 
                ? "Saving..." 
                : editingStageId ? "Update Stage" : "Add Stage"
              }
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isEditTeamsDialogOpen} onOpenChange={setIsEditTeamsDialogOpen}>
        <DialogContent data-testid="dialog-edit-teams">
          <DialogHeader>
            <DialogTitle>Edit Process Teams</DialogTitle>
            <DialogDescription>
              Select the teams that this process should be mapped to
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <div className="space-y-2">
              <Label>Teams</Label>
              <div className="border rounded-md p-2 max-h-64 overflow-y-auto">
                {teams?.map((team) => (
                  <div
                    key={team.id}
                    className="flex items-center space-x-2 p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded cursor-pointer"
                    onClick={() => toggleTeamSelection(team.id)}
                    data-testid={`checkbox-team-${team.id}`}
                  >
                    <Checkbox
                      checked={selectedTeamIds.includes(team.id)}
                      onCheckedChange={() => toggleTeamSelection(team.id)}
                    />
                    <span className="flex-1 text-sm">{team.name}</span>
                    {selectedTeamIds.includes(team.id) && (
                      <Check className="h-4 w-4 text-blue-600" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsEditTeamsDialogOpen(false)}
              data-testid="button-cancel-edit-teams"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveTeams}
              disabled={updateTeamsMutation.isPending}
              data-testid="button-save-teams"
            >
              {updateTeamsMutation.isPending ? "Saving..." : "Save Teams"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isEditNameDialogOpen} onOpenChange={setIsEditNameDialogOpen}>
        <DialogContent data-testid="dialog-edit-name">
          <DialogHeader>
            <DialogTitle>Edit Process Name</DialogTitle>
            <DialogDescription>
              Update the name of this process
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <div className="space-y-2">
              <Label htmlFor="process-name">Process Name</Label>
              <Input
                id="process-name"
                value={editingName}
                onChange={(e) => setEditingName(e.target.value)}
                placeholder="Enter process name..."
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSaveName();
                }}
                data-testid="input-process-name"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsEditNameDialogOpen(false)}
              data-testid="button-cancel-edit-name"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveName}
              disabled={updateNameMutation.isPending}
              data-testid="button-save-name"
            >
              {updateNameMutation.isPending ? "Saving..." : "Save Name"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isEditOwnerDialogOpen} onOpenChange={setIsEditOwnerDialogOpen}>
        <DialogContent data-testid="dialog-edit-owner">
          <DialogHeader>
            <DialogTitle>Edit Process Owner</DialogTitle>
            <DialogDescription>
              Select the seat that owns this process
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <div className="space-y-2">
              <Label>Process Owner (Seat)</Label>
              <Select value={selectedOwningSeatId} onValueChange={setSelectedOwningSeatId}>
                <SelectTrigger data-testid="select-owning-seat">
                  <SelectValue placeholder="Select a seat..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none" data-testid="option-no-owner">No owner assigned</SelectItem>
                  {orgChartSeats.map((seat) => (
                    <SelectItem key={seat.id} value={seat.id} data-testid={`option-owner-seat-${seat.id}`}>
                      {seat.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsEditOwnerDialogOpen(false)}
              data-testid="button-cancel-edit-owner"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveOwner}
              disabled={updateOwnerMutation.isPending}
              data-testid="button-save-owner"
            >
              {updateOwnerMutation.isPending ? "Saving..." : "Save Owner"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

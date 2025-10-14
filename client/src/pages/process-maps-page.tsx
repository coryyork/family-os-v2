import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useLocation } from "wouter";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, ArrowRight } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { ProcessMap, InsertProcessMap } from "@shared/schema";

export default function ProcessMapsPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, handleTeamChange } = useTeam();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [newProcessName, setNewProcessName] = useState("");
  const [newProcessDescription, setNewProcessDescription] = useState("");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [processToDelete, setProcessToDelete] = useState<string | null>(null);

  const { data: processMaps = [], isLoading } = useQuery<ProcessMap[]>({
    queryKey: ["/api/teams", selectedTeamId, "process-maps"],
    enabled: !!selectedTeamId,
  });

  const createProcessMutation = useMutation({
    mutationFn: async (data: InsertProcessMap) => {
      return apiRequest("/api/process-maps", {
        method: "POST",
        body: JSON.stringify(data),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "process-maps"] });
      setIsCreateDialogOpen(false);
      setNewProcessName("");
      setNewProcessDescription("");
      toast({
        title: "Success",
        description: "Process map created successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create process map",
        variant: "destructive",
      });
    },
  });

  const deleteProcessMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest(`/api/process-maps/${id}`, {
        method: "DELETE",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "process-maps"] });
      setDeleteDialogOpen(false);
      setProcessToDelete(null);
      toast({
        title: "Success",
        description: "Process map deleted successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete process map",
        variant: "destructive",
      });
    },
  });

  const handleCreateProcess = () => {
    if (!newProcessName.trim()) {
      toast({
        title: "Error",
        description: "Please enter a name for the process",
        variant: "destructive",
      });
      return;
    }

    if (!selectedTeamId) {
      toast({
        title: "Error",
        description: "Please select a team first",
        variant: "destructive",
      });
      return;
    }

    createProcessMutation.mutate({
      name: newProcessName.trim(),
      description: newProcessDescription.trim() || null,
      teamId: selectedTeamId,
    });
  };

  const handleDeleteProcess = (id: string) => {
    setProcessToDelete(id);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = () => {
    if (processToDelete) {
      deleteProcessMutation.mutate(processToDelete);
    }
  };

  const handleOpenProcess = (id: string) => {
    setLocation(`/process-maps/${id}`);
  };

  if (!selectedTeamId) {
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
            onNewItem={() => {}} 
            teams={teams || []}
            selectedTeamId={selectedTeamId}
            onTeamChange={handleTeamChange}
            user={user || undefined}
          />
          
          <main className="flex-1 overflow-y-auto bg-white dark:bg-gray-950 p-8">
            <div className="max-w-4xl mx-auto text-center">
              <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-4">Select a Team</h2>
              <p className="text-gray-600 dark:text-gray-400">Please select a team from the sidebar to view and manage process maps.</p>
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
          onNewItem={() => setIsCreateDialogOpen(true)} 
          teams={teams || []}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
          user={user || undefined}
        />
        
        <main className="flex-1 overflow-y-auto bg-white dark:bg-gray-950 p-8">
          <div className="max-w-6xl mx-auto">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">Process Mapper</h1>
                <p className="text-gray-600 dark:text-gray-400 mt-1">
                  Map and optimize your team's processes with visual workflows
                </p>
              </div>
              <Button 
                onClick={() => setIsCreateDialogOpen(true)}
                data-testid="button-create-process"
              >
                <Plus className="h-4 w-4 mr-2" />
                New Process
              </Button>
            </div>

            {isLoading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-32 bg-gray-100 dark:bg-gray-800 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : processMaps.length === 0 ? (
              <Card className="border-dashed" data-testid="card-empty-state">
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <div className="rounded-full bg-gray-100 dark:bg-gray-800 p-4 mb-4">
                    <ArrowRight className="h-8 w-8 text-gray-400" />
                  </div>
                  <h3 className="text-lg font-semibold mb-2 text-gray-900 dark:text-gray-100">No processes yet</h3>
                  <p className="text-gray-600 dark:text-gray-400 text-center mb-4 max-w-md">
                    Create your first process map to visualize and optimize your team's workflows
                  </p>
                  <Button onClick={() => setIsCreateDialogOpen(true)} data-testid="button-create-first-process">
                    <Plus className="h-4 w-4 mr-2" />
                    Create Process Map
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4">
                {processMaps.map((process) => (
                  <Card 
                    key={process.id} 
                    className="hover:shadow-md transition-shadow cursor-pointer group"
                    data-testid={`card-process-${process.id}`}
                  >
                    <CardHeader className="pb-4">
                      <div className="flex items-start justify-between">
                        <div className="flex-1" onClick={() => handleOpenProcess(process.id)}>
                          <CardTitle className="text-xl mb-2 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors" data-testid={`text-process-name-${process.id}`}>
                            {process.name}
                          </CardTitle>
                          {process.description && (
                            <CardDescription data-testid={`text-process-description-${process.id}`}>
                              {process.description}
                            </CardDescription>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteProcess(process.id);
                          }}
                          className="text-gray-400 hover:text-red-600 dark:hover:text-red-400"
                          data-testid={`button-delete-process-${process.id}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-center justify-between">
                        <div className="text-sm text-gray-500 dark:text-gray-400">
                          Created {new Date(process.createdAt!).toLocaleDateString()}
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenProcess(process.id)}
                          data-testid={`button-open-process-${process.id}`}
                        >
                          Open Process
                          <ArrowRight className="h-4 w-4 ml-2" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>

      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogContent data-testid="dialog-create-process">
          <DialogHeader>
            <DialogTitle>Create New Process Map</DialogTitle>
            <DialogDescription>
              Define a new process for your team to map and optimize
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="process-name">Process Name</Label>
              <Input
                id="process-name"
                placeholder="e.g., Customer Onboarding, Product Launch"
                value={newProcessName}
                onChange={(e) => setNewProcessName(e.target.value)}
                data-testid="input-process-name"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="process-description">Description (Optional)</Label>
              <Textarea
                id="process-description"
                placeholder="Describe the purpose and scope of this process..."
                value={newProcessDescription}
                onChange={(e) => setNewProcessDescription(e.target.value)}
                rows={3}
                data-testid="input-process-description"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setIsCreateDialogOpen(false);
                setNewProcessName("");
                setNewProcessDescription("");
              }}
              data-testid="button-cancel-create"
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreateProcess}
              disabled={createProcessMutation.isPending}
              data-testid="button-submit-create"
            >
              {createProcessMutation.isPending ? "Creating..." : "Create Process"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent data-testid="dialog-delete-confirm">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Process Map</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this process map? This will also delete all associated stages. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-red-600 hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-800"
              data-testid="button-confirm-delete"
            >
              {deleteProcessMutation.isPending ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient as qc } from "@/lib/queryClient";
import { Plus, Trash2, GripVertical, Settings, ArrowLeft, Pencil, Check, X, Link2, RefreshCw, Loader2, Unlink } from "lucide-react";
import { Link } from "wouter";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

type AccountCustomStatus = {
  id: string;
  companyId: string;
  name: string;
  label: string;
  color: string;
  sortOrder: number;
  isDefault: boolean;
  createdAt: string;
};

type PipefyConnection = {
  connected: boolean;
  selectedPipeId?: string;
  selectedPipeName?: string;
  selectedTeamId?: string;
  lastSyncAt?: string;
};

type PipefyPipe = {
  id: string;
  name: string;
  cards_count?: number;
};

const colorOptions = [
  { value: "green", label: "Green", class: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300" },
  { value: "blue", label: "Blue", class: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300" },
  { value: "yellow", label: "Yellow", class: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300" },
  { value: "red", label: "Red", class: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300" },
  { value: "gray", label: "Gray", class: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300" },
  { value: "purple", label: "Purple", class: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300" },
  { value: "orange", label: "Orange", class: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-300" },
  { value: "pink", label: "Pink", class: "bg-pink-100 text-pink-800 dark:bg-pink-900 dark:text-pink-300" },
];

function getColorClass(color: string): string {
  const found = colorOptions.find(c => c.value === color);
  return found?.class || "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300";
}

export default function AccountsSettingsPage() {
  const { user } = useAuth();
  const { teams, selectedTeamId, setSelectedTeamId } = useTeam();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newColor, setNewColor] = useState("gray");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editColor, setEditColor] = useState("");
  
  // Pipefy state
  const [pipefyToken, setPipefyToken] = useState("");
  const [isConnectDialogOpen, setIsConnectDialogOpen] = useState(false);
  const [selectedPipeId, setSelectedPipeId] = useState<string>("");
  const [syncTeamId, setSyncTeamId] = useState<string>("");

  const { data: statuses = [], isLoading } = useQuery<AccountCustomStatus[]>({
    queryKey: ['/api/account-statuses'],
  });
  
  // Pipefy connection status
  const { data: pipefyConnection, isLoading: isPipefyLoading } = useQuery<PipefyConnection>({
    queryKey: ['/api/pipefy/connection'],
  });
  
  // Pipefy pipes list (only fetch when connected)
  const { data: pipefyPipes = [], isLoading: isPipesLoading } = useQuery<PipefyPipe[]>({
    queryKey: ['/api/pipefy/pipes'],
    enabled: !!pipefyConnection?.connected,
  });

  const createStatusMutation = useMutation({
    mutationFn: async (data: { label: string; color: string }) => {
      const res = await apiRequest('POST', '/api/account-statuses', {
        name: data.label,
        label: data.label,
        color: data.color,
        sortOrder: statuses.length,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/account-statuses'] });
      setIsAddDialogOpen(false);
      setNewLabel("");
      setNewColor("gray");
      toast({ title: "Status created" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to create status", description: error.message, variant: "destructive" });
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: Partial<AccountCustomStatus> }) => {
      const res = await apiRequest('PATCH', `/api/account-statuses/${id}`, updates);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/account-statuses'] });
      setEditingId(null);
      toast({ title: "Status updated" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to update status", description: error.message, variant: "destructive" });
    },
  });

  const deleteStatusMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest('DELETE', `/api/account-statuses/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/account-statuses'] });
      toast({ title: "Status deleted" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to delete status", description: error.message, variant: "destructive" });
    },
  });
  
  // Pipefy mutations
  const connectPipefyMutation = useMutation({
    mutationFn: async (apiToken: string) => {
      const res = await apiRequest('POST', '/api/pipefy/connect', { apiToken });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/pipefy/connection'] });
      queryClient.invalidateQueries({ queryKey: ['/api/pipefy/pipes'] });
      setIsConnectDialogOpen(false);
      setPipefyToken("");
      toast({ title: "Pipefy connected", description: `Connected as ${data.user?.email || 'unknown'}` });
    },
    onError: (error: any) => {
      toast({ title: "Failed to connect Pipefy", description: error.message, variant: "destructive" });
    },
  });
  
  const disconnectPipefyMutation = useMutation({
    mutationFn: async () => {
      await apiRequest('DELETE', '/api/pipefy/connection');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/pipefy/connection'] });
      toast({ title: "Pipefy disconnected" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to disconnect", description: error.message, variant: "destructive" });
    },
  });
  
  const selectPipeMutation = useMutation({
    mutationFn: async ({ pipeId, pipeName, teamId }: { pipeId: string; pipeName: string; teamId: string }) => {
      const res = await apiRequest('POST', '/api/pipefy/select-pipe', { pipeId, pipeName, teamId });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/pipefy/connection'] });
      toast({ title: "Pipe selected" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to select pipe", description: error.message, variant: "destructive" });
    },
  });
  
  const syncPipefyMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest('POST', '/api/pipefy/sync');
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/pipefy/connection'] });
      queryClient.invalidateQueries({ queryKey: ['/api/accounts'] });
      toast({ title: "Sync complete", description: data.message });
    },
    onError: (error: any) => {
      toast({ title: "Failed to sync", description: error.message, variant: "destructive" });
    },
  });

  const handleStartEdit = (status: AccountCustomStatus) => {
    setEditingId(status.id);
    setEditLabel(status.label);
    setEditColor(status.color);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditLabel("");
    setEditColor("");
  };

  const handleSaveEdit = (id: string) => {
    updateStatusMutation.mutate({
      id,
      updates: { label: editLabel, color: editColor },
    });
  };

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar 
        user={user} 
        teams={teams || []} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={setSelectedTeamId}
      />
      <div className="flex-1 flex flex-col min-h-0">
        <Header
          user={user ?? undefined}
          title="Account Settings"
          subtitle="Configure account statuses and other settings"
          teams={teams || []}
          selectedTeamId={selectedTeamId}
          onTeamChange={setSelectedTeamId}
        />
        
        <main className="flex-1 overflow-auto p-4 sm:p-6">
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="flex items-center gap-4">
              <Link href="/accounts">
                <Button variant="ghost" size="sm">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Accounts
                </Button>
              </Link>
            </div>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Settings className="h-5 w-5" />
                      Account Statuses
                    </CardTitle>
                    <CardDescription>
                      Define the statuses that accounts can be set to
                    </CardDescription>
                  </div>
                  <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                    <DialogTrigger asChild>
                      <Button size="sm">
                        <Plus className="h-4 w-4 mr-2" />
                        Add Status
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Add New Status</DialogTitle>
                        <DialogDescription>
                          Create a new status option for accounts
                        </DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4 py-4">
                        <div className="space-y-2">
                          <Label>Label</Label>
                          <Input
                            placeholder="e.g., At Risk"
                            value={newLabel}
                            onChange={(e) => setNewLabel(e.target.value)}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Color</Label>
                          <Select value={newColor} onValueChange={setNewColor}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {colorOptions.map((color) => (
                                <SelectItem key={color.value} value={color.value}>
                                  <div className="flex items-center gap-2">
                                    <Badge className={color.class}>{color.label}</Badge>
                                  </div>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="pt-2">
                          <Label>Preview</Label>
                          <div className="mt-2">
                            <Badge className={getColorClass(newColor)}>
                              {newLabel || "New Status"}
                            </Badge>
                          </div>
                        </div>
                      </div>
                      <DialogFooter>
                        <Button variant="outline" onClick={() => setIsAddDialogOpen(false)}>
                          Cancel
                        </Button>
                        <Button 
                          onClick={() => createStatusMutation.mutate({ label: newLabel, color: newColor })}
                          disabled={!newLabel.trim() || createStatusMutation.isPending}
                        >
                          Create Status
                        </Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="text-center py-8 text-muted-foreground">Loading...</div>
                ) : statuses.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    No statuses configured. Add one to get started.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {statuses.map((status) => (
                      <div
                        key={status.id}
                        className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50"
                      >
                        <div className="flex items-center gap-3">
                          <GripVertical className="h-4 w-4 text-muted-foreground cursor-grab" />
                          {editingId === status.id ? (
                            <div className="flex items-center gap-2">
                              <Input
                                value={editLabel}
                                onChange={(e) => setEditLabel(e.target.value)}
                                className="h-8 w-32"
                              />
                              <Select value={editColor} onValueChange={setEditColor}>
                                <SelectTrigger className="h-8 w-28">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {colorOptions.map((color) => (
                                    <SelectItem key={color.value} value={color.value}>
                                      {color.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          ) : (
                            <>
                              <Badge className={getColorClass(status.color)}>
                                {status.label}
                              </Badge>
                              <span className="text-sm text-muted-foreground">
                                ({status.name})
                              </span>
                              {status.isDefault && (
                                <Badge variant="outline" className="text-xs">
                                  Default
                                </Badge>
                              )}
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {editingId === status.id ? (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleSaveEdit(status.id)}
                                disabled={updateStatusMutation.isPending}
                              >
                                <Check className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={handleCancelEdit}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleStartEdit(status)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button variant="ghost" size="sm" className="text-destructive">
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Delete Status</AlertDialogTitle>
                                    <AlertDialogDescription>
                                      Are you sure you want to delete the "{status.label}" status? 
                                      Accounts using this status will need to be updated.
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                    <AlertDialogAction
                                      onClick={() => deleteStatusMutation.mutate(status.id)}
                                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                    >
                                      Delete
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
            
            {/* Pipefy Integration Section */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Link2 className="h-5 w-5" />
                      Pipefy Integration
                    </CardTitle>
                    <CardDescription>
                      Connect to Pipefy to sync pipe cards as accounts (read-only)
                    </CardDescription>
                  </div>
                  {pipefyConnection?.connected ? (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="outline" size="sm">
                          <Unlink className="h-4 w-4 mr-2" />
                          Disconnect
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Disconnect Pipefy</AlertDialogTitle>
                          <AlertDialogDescription>
                            Are you sure you want to disconnect Pipefy? Synced accounts will remain but won't be updated.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => disconnectPipefyMutation.mutate()}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          >
                            Disconnect
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  ) : (
                    <Dialog open={isConnectDialogOpen} onOpenChange={setIsConnectDialogOpen}>
                      <DialogTrigger asChild>
                        <Button size="sm">
                          <Link2 className="h-4 w-4 mr-2" />
                          Connect Pipefy
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Connect to Pipefy</DialogTitle>
                          <DialogDescription>
                            Enter your Pipefy Personal Access Token to connect. You can find this at{" "}
                            <a href="https://app.pipefy.com/tokens" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                              app.pipefy.com/tokens
                            </a>
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                          <div className="space-y-2">
                            <Label>API Token</Label>
                            <Input
                              type="password"
                              placeholder="Enter your Pipefy API token"
                              value={pipefyToken}
                              onChange={(e) => setPipefyToken(e.target.value)}
                            />
                          </div>
                        </div>
                        <DialogFooter>
                          <Button variant="outline" onClick={() => setIsConnectDialogOpen(false)}>
                            Cancel
                          </Button>
                          <Button 
                            onClick={() => connectPipefyMutation.mutate(pipefyToken)}
                            disabled={!pipefyToken.trim() || connectPipefyMutation.isPending}
                          >
                            {connectPipefyMutation.isPending ? (
                              <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Connecting...</>
                            ) : (
                              "Connect"
                            )}
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {isPipefyLoading ? (
                  <div className="text-center py-8 text-muted-foreground">Loading...</div>
                ) : !pipefyConnection?.connected ? (
                  <div className="text-center py-8 text-muted-foreground">
                    Connect your Pipefy account to sync pipe cards as accounts.
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300">
                        Connected
                      </Badge>
                      {pipefyConnection.lastSyncAt && (
                        <span className="text-sm text-muted-foreground">
                          Last synced: {new Date(pipefyConnection.lastSyncAt).toLocaleString()}
                        </span>
                      )}
                    </div>
                    
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label>Select Pipe</Label>
                        <Select 
                          value={selectedPipeId || pipefyConnection.selectedPipeId || ""} 
                          onValueChange={setSelectedPipeId}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder={isPipesLoading ? "Loading pipes..." : "Select a pipe"} />
                          </SelectTrigger>
                          <SelectContent>
                            {pipefyPipes.map((pipe) => (
                              <SelectItem key={pipe.id} value={pipe.id}>
                                {pipe.name}{pipe.cards_count !== undefined ? ` (${pipe.cards_count} cards)` : ''}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      
                      <div className="space-y-2">
                        <Label>Sync to Team</Label>
                        <Select 
                          value={syncTeamId || pipefyConnection.selectedTeamId || ""} 
                          onValueChange={setSyncTeamId}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select a team" />
                          </SelectTrigger>
                          <SelectContent>
                            {(teams || []).filter(t => t.id !== 'ALL').map((team) => (
                              <SelectItem key={team.id} value={team.id}>
                                {team.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        onClick={() => {
                          const pipeId = selectedPipeId || pipefyConnection.selectedPipeId;
                          const teamId = syncTeamId || pipefyConnection.selectedTeamId;
                          const pipe = pipefyPipes.find(p => p.id === pipeId);
                          if (pipeId && teamId) {
                            selectPipeMutation.mutate({ 
                              pipeId, 
                              pipeName: pipe?.name || pipeId,
                              teamId 
                            });
                          }
                        }}
                        disabled={selectPipeMutation.isPending || (!selectedPipeId && !pipefyConnection.selectedPipeId) || (!syncTeamId && !pipefyConnection.selectedTeamId)}
                      >
                        {selectPipeMutation.isPending ? (
                          <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Saving...</>
                        ) : (
                          "Save Settings"
                        )}
                      </Button>
                      
                      <Button
                        onClick={() => syncPipefyMutation.mutate()}
                        disabled={syncPipefyMutation.isPending || !pipefyConnection.selectedPipeId || !pipefyConnection.selectedTeamId}
                      >
                        {syncPipefyMutation.isPending ? (
                          <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Syncing...</>
                        ) : (
                          <><RefreshCw className="h-4 w-4 mr-2" /> Sync Now</>
                        )}
                      </Button>
                    </div>
                    
                    {pipefyConnection.selectedPipeName && (
                      <div className="text-sm text-muted-foreground">
                        Currently syncing from: <strong>{pipefyConnection.selectedPipeName}</strong>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    </div>
  );
}

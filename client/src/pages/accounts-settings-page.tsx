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
import { Plus, Trash2, GripVertical, Settings, ArrowLeft, Pencil, Check, X, Link2, RefreshCw, Loader2, Unlink, MapPin, Save, ChevronRight, ChevronDown } from "lucide-react";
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

type PipefyField = {
  id: string;
  label: string;
  type: string;
  phase?: string;
};

type FieldMapping = {
  id?: string;
  pipefyFieldId: string;
  pipefyFieldLabel: string;
  pipefyFieldType?: string;
  targetType: 'standard' | 'custom' | 'special' | 'none';
  standardFieldName?: string;
  customFieldDefinitionId?: string;
  specialMappingType?: 'accountManager';
};

type IntercomConnection = {
  connected: boolean;
  workspaceId?: string;
  workspaceName?: string;
  selectedTeamId?: string;
  matchFieldType?: string;
  matchFieldKey?: string;
  lastSyncAt?: string;
};

type IntercomField = {
  key: string;
  label: string;
  type: string;
};

type IntercomFieldMapping = {
  id?: string;
  intercomFieldKey: string;
  intercomFieldLabel: string;
  intercomFieldType?: string;
  targetType: 'standard' | 'custom' | 'special' | 'none';
  standardFieldName?: string;
  customFieldDefinitionId?: string;
  specialMappingType?: 'accountManager';
};

type AccountFieldDefinition = {
  id: string;
  companyId: string;
  fieldKey: string;
  label: string;
  dataType: string;
  enumOptions: string[];
  isRequired: boolean;
};

const STANDARD_CRM_FIELDS = [
  { name: 'name', label: 'Account Name', type: 'text' },
  { name: 'description', label: 'Description', type: 'text' },
  { name: 'website', label: 'Website', type: 'text' },
  { name: 'email', label: 'Email', type: 'text' },
  { name: 'industry', label: 'Industry', type: 'text' },
  { name: 'revenue', label: 'Revenue', type: 'number' },
  { name: 'annualValue', label: 'Annual Value', type: 'number' },
  { name: 'healthScore', label: 'Health Score', type: 'number' },
];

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
  const [showFieldMapper, setShowFieldMapper] = useState(false);
  const [fieldMappings, setFieldMappings] = useState<FieldMapping[]>([]);
  const [newCustomFieldLabel, setNewCustomFieldLabel] = useState("");
  const [creatingCustomFieldFor, setCreatingCustomFieldFor] = useState<string | null>(null);
  
  // Intercom state
  const [intercomToken, setIntercomToken] = useState("");
  const [isIntercomConnectDialogOpen, setIsIntercomConnectDialogOpen] = useState(false);
  const [intercomTeamId, setIntercomTeamId] = useState<string>("");
  const [intercomMatchFieldType, setIntercomMatchFieldType] = useState<string>("name");
  const [showIntercomFieldMapper, setShowIntercomFieldMapper] = useState(false);
  const [intercomFieldMappings, setIntercomFieldMappings] = useState<IntercomFieldMapping[]>([]);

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
  
  // Pipe fields for mapping (fetch when pipe is selected)
  const currentPipeId = selectedPipeId || pipefyConnection?.selectedPipeId;
  const { data: pipeFields = [], isLoading: isFieldsLoading } = useQuery<PipefyField[]>({
    queryKey: ['/api/pipefy/pipe-fields', currentPipeId],
    queryFn: async () => {
      const res = await fetch(`/api/pipefy/pipe-fields?pipeId=${currentPipeId}`);
      if (!res.ok) throw new Error('Failed to fetch pipe fields');
      return res.json();
    },
    enabled: !!pipefyConnection?.connected && !!currentPipeId,
  });
  
  // Existing field mappings
  const { data: savedMappings = [] } = useQuery<FieldMapping[]>({
    queryKey: ['/api/pipefy/field-mappings'],
    enabled: !!pipefyConnection?.connected,
  });
  
  // Custom field definitions
  const { data: customFieldDefinitions = [] } = useQuery<AccountFieldDefinition[]>({
    queryKey: ['/api/account-field-definitions'],
  });
  
  // Intercom connection status
  const { data: intercomConnection, isLoading: isIntercomLoading } = useQuery<IntercomConnection>({
    queryKey: ['/api/intercom/connection'],
  });
  
  // Intercom fields for mapping
  const { data: intercomFields = [], isLoading: isIntercomFieldsLoading } = useQuery<IntercomField[]>({
    queryKey: ['/api/intercom/fields'],
    enabled: !!intercomConnection?.connected,
  });
  
  // Existing Intercom field mappings
  const { data: savedIntercomMappings = [] } = useQuery<IntercomFieldMapping[]>({
    queryKey: ['/api/intercom/field-mappings'],
    enabled: !!intercomConnection?.connected,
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
  
  const resetPipefyMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest('POST', '/api/pipefy/reset');
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/pipefy/connection'] });
      queryClient.invalidateQueries({ queryKey: ['/api/pipefy/field-mappings'] });
      queryClient.invalidateQueries({ queryKey: ['/api/accounts'] });
      setShowFieldMapper(false);
      toast({ title: "Integration reset", description: data.message });
    },
    onError: (error: any) => {
      toast({ title: "Failed to reset", description: error.message, variant: "destructive" });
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
  
  const saveFieldMappingsMutation = useMutation({
    mutationFn: async (mappings: FieldMapping[]) => {
      const res = await apiRequest('POST', '/api/pipefy/field-mappings', { 
        mappings: mappings.filter(m => m.targetType !== 'none') 
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/pipefy/field-mappings'] });
      toast({ title: "Field mappings saved" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to save mappings", description: error.message, variant: "destructive" });
    },
  });
  
  const createCustomFieldMutation = useMutation({
    mutationFn: async ({ fieldKey, label }: { fieldKey: string; label: string }) => {
      const res = await apiRequest('POST', '/api/account-field-definitions', {
        fieldKey,
        label,
        dataType: 'text',
      });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/account-field-definitions'] });
      if (creatingCustomFieldFor) {
        setFieldMappings(prev => prev.map(m => 
          m.pipefyFieldId === creatingCustomFieldFor 
            ? { ...m, targetType: 'custom' as const, customFieldDefinitionId: data.id }
            : m
        ));
      }
      setCreatingCustomFieldFor(null);
      setNewCustomFieldLabel("");
      toast({ title: "Custom field created" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to create custom field", description: error.message, variant: "destructive" });
    },
  });
  
  // Intercom mutations
  const connectIntercomMutation = useMutation({
    mutationFn: async ({ accessToken, teamId, matchFieldType }: { accessToken: string; teamId: string; matchFieldType: string }) => {
      const res = await apiRequest('POST', '/api/intercom/connect', { accessToken, teamId, matchFieldType });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/intercom/connection'] });
      queryClient.invalidateQueries({ queryKey: ['/api/intercom/fields'] });
      setIsIntercomConnectDialogOpen(false);
      setIntercomToken("");
      toast({ title: "Intercom connected", description: `Connected to workspace: ${data.workspace?.name || 'unknown'}` });
    },
    onError: (error: any) => {
      toast({ title: "Failed to connect Intercom", description: error.message, variant: "destructive" });
    },
  });
  
  const disconnectIntercomMutation = useMutation({
    mutationFn: async () => {
      await apiRequest('DELETE', '/api/intercom/connection');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/intercom/connection'] });
      toast({ title: "Intercom disconnected" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to disconnect", description: error.message, variant: "destructive" });
    },
  });
  
  const updateIntercomSettingsMutation = useMutation({
    mutationFn: async ({ teamId, matchFieldType }: { teamId: string; matchFieldType: string }) => {
      const res = await apiRequest('PATCH', '/api/intercom/connection', { teamId, matchFieldType });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/intercom/connection'] });
      toast({ title: "Intercom settings saved" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to save settings", description: error.message, variant: "destructive" });
    },
  });
  
  const syncIntercomMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest('POST', '/api/intercom/sync', { limit: 100 });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/intercom/connection'] });
      queryClient.invalidateQueries({ queryKey: ['/api/accounts'] });
      toast({ title: "Sync complete", description: data.message });
    },
    onError: (error: any) => {
      toast({ title: "Failed to sync", description: error.message, variant: "destructive" });
    },
  });
  
  const saveIntercomFieldMappingsMutation = useMutation({
    mutationFn: async (mappings: IntercomFieldMapping[]) => {
      const res = await apiRequest('POST', '/api/intercom/field-mappings', { 
        mappings: mappings.filter(m => m.targetType !== 'none') 
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/intercom/field-mappings'] });
      toast({ title: "Field mappings saved" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to save mappings", description: error.message, variant: "destructive" });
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
  
  const handleOpenFieldMapper = () => {
    const initialMappings: FieldMapping[] = pipeFields.map(field => {
      const existing = savedMappings.find(m => m.pipefyFieldId === field.id);
      if (existing) {
        return existing;
      }
      return {
        pipefyFieldId: field.id,
        pipefyFieldLabel: field.label,
        pipefyFieldType: field.type,
        targetType: 'none' as const,
      };
    });
    setFieldMappings(initialMappings);
    setShowFieldMapper(true);
  };
  
  const handleMappingChange = (pipefyFieldId: string, value: string) => {
    setFieldMappings(prev => prev.map(m => {
      if (m.pipefyFieldId !== pipefyFieldId) return m;
      
      if (value === 'none') {
        return { ...m, targetType: 'none' as const, standardFieldName: undefined, customFieldDefinitionId: undefined, specialMappingType: undefined };
      } else if (value === 'new_custom') {
        setCreatingCustomFieldFor(pipefyFieldId);
        setNewCustomFieldLabel(m.pipefyFieldLabel);
        return m;
      } else if (value.startsWith('standard:')) {
        return { ...m, targetType: 'standard' as const, standardFieldName: value.replace('standard:', ''), customFieldDefinitionId: undefined, specialMappingType: undefined };
      } else if (value.startsWith('custom:')) {
        return { ...m, targetType: 'custom' as const, customFieldDefinitionId: value.replace('custom:', ''), standardFieldName: undefined, specialMappingType: undefined };
      } else if (value.startsWith('special:')) {
        const specialType = value.replace('special:', '') as 'accountManager';
        return { ...m, targetType: 'special' as const, specialMappingType: specialType, standardFieldName: undefined, customFieldDefinitionId: undefined };
      }
      return m;
    }));
  };
  
  const getMappingValue = (mapping: FieldMapping): string => {
    if (mapping.targetType === 'standard' && mapping.standardFieldName) {
      return `standard:${mapping.standardFieldName}`;
    } else if (mapping.targetType === 'custom' && mapping.customFieldDefinitionId) {
      return `custom:${mapping.customFieldDefinitionId}`;
    } else if (mapping.targetType === 'special' && mapping.specialMappingType) {
      return `special:${mapping.specialMappingType}`;
    }
    return 'none';
  };
  
  // Intercom helper functions
  const handleOpenIntercomFieldMapper = () => {
    const initialMappings: IntercomFieldMapping[] = intercomFields.map(field => {
      const existing = savedIntercomMappings.find(m => m.intercomFieldKey === field.key);
      if (existing) {
        return existing;
      }
      return {
        intercomFieldKey: field.key,
        intercomFieldLabel: field.label,
        intercomFieldType: field.type,
        targetType: 'none' as const,
      };
    });
    setIntercomFieldMappings(initialMappings);
    setShowIntercomFieldMapper(true);
  };
  
  const handleIntercomMappingChange = (intercomFieldKey: string, value: string) => {
    setIntercomFieldMappings(prev => prev.map(m => {
      if (m.intercomFieldKey !== intercomFieldKey) return m;
      
      if (value === 'none') {
        return { ...m, targetType: 'none' as const, standardFieldName: undefined, customFieldDefinitionId: undefined, specialMappingType: undefined };
      } else if (value.startsWith('standard:')) {
        return { ...m, targetType: 'standard' as const, standardFieldName: value.replace('standard:', ''), customFieldDefinitionId: undefined, specialMappingType: undefined };
      } else if (value.startsWith('custom:')) {
        return { ...m, targetType: 'custom' as const, customFieldDefinitionId: value.replace('custom:', ''), standardFieldName: undefined, specialMappingType: undefined };
      } else if (value.startsWith('special:')) {
        const specialType = value.replace('special:', '') as 'accountManager';
        return { ...m, targetType: 'special' as const, specialMappingType: specialType, standardFieldName: undefined, customFieldDefinitionId: undefined };
      }
      return m;
    }));
  };
  
  const getIntercomMappingValue = (mapping: IntercomFieldMapping): string => {
    if (mapping.targetType === 'standard' && mapping.standardFieldName) {
      return `standard:${mapping.standardFieldName}`;
    } else if (mapping.targetType === 'custom' && mapping.customFieldDefinitionId) {
      return `custom:${mapping.customFieldDefinitionId}`;
    } else if (mapping.targetType === 'special' && mapping.specialMappingType) {
      return `special:${mapping.specialMappingType}`;
    }
    return 'none';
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
                    <div className="flex gap-2">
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
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="destructive" size="sm">
                            <Trash2 className="h-4 w-4 mr-2" />
                            Reset All
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Reset Pipefy Integration</AlertDialogTitle>
                            <AlertDialogDescription>
                              This will delete all synced accounts from Pipefy, clear field mappings, and disconnect. This action cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => resetPipefyMutation.mutate()}
                              disabled={resetPipefyMutation.isPending}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              {resetPipefyMutation.isPending ? "Resetting..." : "Reset All"}
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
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
                    
                    {/* Field Mapper Section */}
                    {currentPipeId && (
                      <div className="border-t pt-4 mt-4">
                        <button
                          onClick={() => showFieldMapper ? setShowFieldMapper(false) : handleOpenFieldMapper()}
                          className="flex items-center gap-2 text-sm font-medium hover:text-primary transition-colors"
                        >
                          {showFieldMapper ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                          <MapPin className="h-4 w-4" />
                          Field Mapping
                          <Badge variant="outline" className="ml-2 text-xs">
                            {savedMappings.length} mapped
                          </Badge>
                        </button>
                        
                        {showFieldMapper && (
                          <div className="mt-4 space-y-4">
                            <p className="text-sm text-muted-foreground">
                              Map Pipefy fields to CRM account fields. Unmapped fields will be ignored during sync.
                            </p>
                            
                            {isFieldsLoading ? (
                              <div className="text-center py-4">
                                <Loader2 className="h-4 w-4 animate-spin mx-auto" />
                                <p className="text-sm text-muted-foreground mt-2">Loading fields...</p>
                              </div>
                            ) : fieldMappings.length === 0 ? (
                              <div className="text-center py-4 text-muted-foreground">
                                No fields found in this pipe.
                              </div>
                            ) : (
                              <>
                                <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
                                  {fieldMappings.map((mapping) => (
                                    <div key={mapping.pipefyFieldId} className="flex items-center gap-3 p-3 border rounded-lg bg-muted/30">
                                      <div className="flex-1 min-w-0">
                                        <div className="font-medium text-sm truncate">{mapping.pipefyFieldLabel}</div>
                                        <div className="text-xs text-muted-foreground">{mapping.pipefyFieldType}</div>
                                      </div>
                                      <div className="text-muted-foreground">→</div>
                                      <div className="flex-1">
                                        <Select 
                                          value={getMappingValue(mapping)}
                                          onValueChange={(val) => handleMappingChange(mapping.pipefyFieldId, val)}
                                        >
                                          <SelectTrigger className="h-9">
                                            <SelectValue placeholder="Select target field" />
                                          </SelectTrigger>
                                          <SelectContent>
                                            <SelectItem value="none">
                                              <span className="text-muted-foreground">— Don't map —</span>
                                            </SelectItem>
                                            <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
                                              Standard Fields
                                            </div>
                                            {STANDARD_CRM_FIELDS.map((field) => (
                                              <SelectItem key={field.name} value={`standard:${field.name}`}>
                                                {field.label}
                                              </SelectItem>
                                            ))}
                                            {customFieldDefinitions.length > 0 && (
                                              <>
                                                <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground border-t mt-1 pt-2">
                                                  Custom Fields
                                                </div>
                                                {customFieldDefinitions.map((def) => (
                                                  <SelectItem key={def.id} value={`custom:${def.id}`}>
                                                    {def.label}
                                                  </SelectItem>
                                                ))}
                                              </>
                                            )}
                                            <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground border-t mt-1 pt-2">
                                              Special Mappings
                                            </div>
                                            <SelectItem value="special:accountManager">
                                              Account Manager (User Match)
                                            </SelectItem>
                                            <div className="border-t mt-1 pt-1">
                                              <SelectItem value="new_custom">
                                                <span className="text-primary flex items-center gap-1">
                                                  <Plus className="h-3 w-3" /> Create custom field
                                                </span>
                                              </SelectItem>
                                            </div>
                                          </SelectContent>
                                        </Select>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                                
                                <div className="flex gap-2 pt-2">
                                  <Button
                                    onClick={() => saveFieldMappingsMutation.mutate(fieldMappings)}
                                    disabled={saveFieldMappingsMutation.isPending}
                                  >
                                    {saveFieldMappingsMutation.isPending ? (
                                      <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Saving...</>
                                    ) : (
                                      <><Save className="h-4 w-4 mr-2" /> Save Mappings</>
                                    )}
                                  </Button>
                                </div>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
            
            {/* Intercom Integration Section */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Link2 className="h-5 w-5" />
                      Intercom Integration
                    </CardTitle>
                    <CardDescription>
                      Sync Intercom companies as accounts. Matches by name to prevent duplicates.
                    </CardDescription>
                  </div>
                  {intercomConnection?.connected ? (
                    <div className="flex gap-2">
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="outline" size="sm">
                            <Unlink className="h-4 w-4 mr-2" />
                            Disconnect
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Disconnect Intercom</AlertDialogTitle>
                            <AlertDialogDescription>
                              Are you sure you want to disconnect Intercom? Synced accounts will remain but won't be updated.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => disconnectIntercomMutation.mutate()}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              Disconnect
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  ) : (
                    <Dialog open={isIntercomConnectDialogOpen} onOpenChange={setIsIntercomConnectDialogOpen}>
                      <DialogTrigger asChild>
                        <Button size="sm">
                          <Link2 className="h-4 w-4 mr-2" />
                          Connect Intercom
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Connect to Intercom</DialogTitle>
                          <DialogDescription>
                            Enter your Intercom Access Token and select which team to sync companies to.
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                          <div className="space-y-2">
                            <Label>Access Token</Label>
                            <Input
                              type="password"
                              placeholder="Enter your Intercom access token"
                              value={intercomToken}
                              onChange={(e) => setIntercomToken(e.target.value)}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Sync to Team</Label>
                            <Select value={intercomTeamId} onValueChange={setIntercomTeamId}>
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
                          <div className="space-y-2">
                            <Label>Match Companies By</Label>
                            <Select value={intercomMatchFieldType} onValueChange={setIntercomMatchFieldType}>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="name">Company Name</SelectItem>
                                <SelectItem value="email">Email</SelectItem>
                              </SelectContent>
                            </Select>
                            <p className="text-xs text-muted-foreground">
                              Existing accounts will be matched and updated instead of creating duplicates
                            </p>
                          </div>
                        </div>
                        <DialogFooter>
                          <Button variant="outline" onClick={() => setIsIntercomConnectDialogOpen(false)}>
                            Cancel
                          </Button>
                          <Button 
                            onClick={() => connectIntercomMutation.mutate({ 
                              accessToken: intercomToken, 
                              teamId: intercomTeamId,
                              matchFieldType: intercomMatchFieldType
                            })}
                            disabled={!intercomToken.trim() || !intercomTeamId || connectIntercomMutation.isPending}
                          >
                            {connectIntercomMutation.isPending ? (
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
                {isIntercomLoading ? (
                  <div className="text-center py-8 text-muted-foreground">Loading...</div>
                ) : !intercomConnection?.connected ? (
                  <div className="text-center py-8 text-muted-foreground">
                    Connect your Intercom account to sync companies as accounts.
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300">
                        Connected
                      </Badge>
                      {intercomConnection.workspaceName && (
                        <span className="text-sm text-muted-foreground">
                          Workspace: {intercomConnection.workspaceName}
                        </span>
                      )}
                      {intercomConnection.lastSyncAt && (
                        <span className="text-sm text-muted-foreground">
                          • Last synced: {new Date(intercomConnection.lastSyncAt).toLocaleString()}
                        </span>
                      )}
                    </div>
                    
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label>Sync to Team</Label>
                        <Select 
                          value={intercomTeamId || intercomConnection.selectedTeamId || ""} 
                          onValueChange={setIntercomTeamId}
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
                      
                      <div className="space-y-2">
                        <Label>Match Companies By</Label>
                        <Select 
                          value={intercomMatchFieldType || intercomConnection.matchFieldType || "name"} 
                          onValueChange={setIntercomMatchFieldType}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="name">Company Name</SelectItem>
                            <SelectItem value="email">Email</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        onClick={() => {
                          const teamId = intercomTeamId || intercomConnection.selectedTeamId;
                          const matchType = intercomMatchFieldType || intercomConnection.matchFieldType || 'name';
                          if (teamId) {
                            updateIntercomSettingsMutation.mutate({ teamId, matchFieldType: matchType });
                          }
                        }}
                        disabled={updateIntercomSettingsMutation.isPending || (!intercomTeamId && !intercomConnection.selectedTeamId)}
                      >
                        {updateIntercomSettingsMutation.isPending ? (
                          <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Saving...</>
                        ) : (
                          "Save Settings"
                        )}
                      </Button>
                      
                      <Button
                        onClick={() => syncIntercomMutation.mutate()}
                        disabled={syncIntercomMutation.isPending || !intercomConnection.selectedTeamId}
                      >
                        {syncIntercomMutation.isPending ? (
                          <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Syncing...</>
                        ) : (
                          <><RefreshCw className="h-4 w-4 mr-2" /> Sync Now</>
                        )}
                      </Button>
                    </div>
                    
                    {/* Field Mapper Section */}
                    <div className="border-t pt-4 mt-4">
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <h4 className="font-medium">Field Mapping</h4>
                          <p className="text-sm text-muted-foreground">
                            Map Intercom company fields to your account fields
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => showIntercomFieldMapper ? setShowIntercomFieldMapper(false) : handleOpenIntercomFieldMapper()}
                        >
                          {showIntercomFieldMapper ? (
                            <>
                              <ChevronDown className="h-4 w-4 mr-2" />
                              Hide Mapper
                            </>
                          ) : (
                            <>
                              <ChevronRight className="h-4 w-4 mr-2" />
                              Configure Mapping
                            </>
                          )}
                        </Button>
                      </div>
                      
                      {showIntercomFieldMapper && (
                        <div className="space-y-4">
                          {isIntercomFieldsLoading ? (
                            <div className="text-center py-4 text-muted-foreground">
                              <Loader2 className="h-4 w-4 mx-auto animate-spin mb-2" />
                              Loading fields...
                            </div>
                          ) : (
                            <>
                              <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
                                {intercomFieldMappings.map((mapping) => (
                                  <div key={mapping.intercomFieldKey} className="flex items-center gap-3 p-3 border rounded-lg bg-muted/30">
                                    <div className="flex-1 min-w-0">
                                      <div className="font-medium text-sm truncate">{mapping.intercomFieldLabel}</div>
                                      <div className="text-xs text-muted-foreground">{mapping.intercomFieldType}</div>
                                    </div>
                                    <div className="text-muted-foreground">→</div>
                                    <div className="flex-1">
                                      <Select 
                                        value={getIntercomMappingValue(mapping)}
                                        onValueChange={(val) => handleIntercomMappingChange(mapping.intercomFieldKey, val)}
                                      >
                                        <SelectTrigger className="h-9">
                                          <SelectValue placeholder="Select target field" />
                                        </SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="none">
                                            <span className="text-muted-foreground">— Don't map —</span>
                                          </SelectItem>
                                          <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
                                            Standard Fields
                                          </div>
                                          {STANDARD_CRM_FIELDS.map((field) => (
                                            <SelectItem key={field.name} value={`standard:${field.name}`}>
                                              {field.label}
                                            </SelectItem>
                                          ))}
                                          {customFieldDefinitions.length > 0 && (
                                            <>
                                              <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground border-t mt-1 pt-2">
                                                Custom Fields
                                              </div>
                                              {customFieldDefinitions.map((def) => (
                                                <SelectItem key={def.id} value={`custom:${def.id}`}>
                                                  {def.label}
                                                </SelectItem>
                                              ))}
                                            </>
                                          )}
                                        </SelectContent>
                                      </Select>
                                    </div>
                                  </div>
                                ))}
                              </div>
                              
                              <div className="flex gap-2 pt-2">
                                <Button
                                  onClick={() => saveIntercomFieldMappingsMutation.mutate(intercomFieldMappings)}
                                  disabled={saveIntercomFieldMappingsMutation.isPending}
                                >
                                  {saveIntercomFieldMappingsMutation.isPending ? (
                                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Saving...</>
                                  ) : (
                                    <><Save className="h-4 w-4 mr-2" /> Save Mappings</>
                                  )}
                                </Button>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
            
            {/* Custom Field Creation Dialog */}
            <Dialog open={!!creatingCustomFieldFor} onOpenChange={(open) => { if (!open) setCreatingCustomFieldFor(null); }}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create Custom Field</DialogTitle>
                  <DialogDescription>
                    Create a new custom field to store this Pipefy data.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label>Field Label</Label>
                    <Input
                      placeholder="e.g., Contract Value"
                      value={newCustomFieldLabel}
                      onChange={(e) => setNewCustomFieldLabel(e.target.value)}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setCreatingCustomFieldFor(null)}>
                    Cancel
                  </Button>
                  <Button 
                    onClick={() => {
                      const fieldKey = newCustomFieldLabel.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
                      createCustomFieldMutation.mutate({ fieldKey, label: newCustomFieldLabel });
                    }}
                    disabled={!newCustomFieldLabel.trim() || createCustomFieldMutation.isPending}
                  >
                    {createCustomFieldMutation.isPending ? (
                      <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Creating...</>
                    ) : (
                      "Create"
                    )}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </main>
      </div>
    </div>
  );
}

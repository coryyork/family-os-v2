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
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Building2, Plus, Search, ArrowUpDown, Users, DollarSign, TrendingUp, Edit2, Trash2, MessageSquare, Pin, MoreVertical, Settings } from "lucide-react";
import { Link } from "wouter";
import { format } from "date-fns";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

type Account = {
  id: string;
  companyId: string;
  teamId: string;
  name: string;
  status: 'active' | 'inactive' | 'churned' | 'prospect' | 'onboarding';
  tier: 'enterprise' | 'mid_market' | 'smb' | 'startup' | 'free';
  healthScore: number;
  capacityWeight: number;
  revenue: number;
  annualValue: number;
  pipelineAmount: number;
  website: string | null;
  email: string | null;
  industry: string | null;
  description: string | null;
  tags: string[];
  nextReviewDate: string | null;
  createdAt: string;
  updatedAt: string;
  owners: { id: string; name: string; profilePhotoPath: string | null }[];
};

type AccountNote = {
  id: string;
  accountId: string;
  authorId: string;
  content: string;
  visibility: 'private' | 'team' | 'company';
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
  author: { id: string; name: string; profilePhotoPath: string | null };
};

type OwnerSummary = {
  userId: string;
  userName: string;
  profilePhotoPath: string | null;
  accountCount: number;
  totalRevenue: number;
  totalAnnualValue: number;
};

type CapacitySummary = {
  userId: string;
  userName: string;
  profilePhotoPath: string | null;
  totalCapacity: number;
  accountCount: number;
};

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

type AccountFieldDefinition = {
  id: string;
  companyId: string;
  fieldKey: string;
  label: string;
  dataType: string;
  enumOptions: string[];
  isRequired: boolean;
};

type AccountFieldValue = {
  id: string;
  accountId: string;
  definitionId: string;
  value: string;
  createdAt: string;
  updatedAt: string;
};

const colorClasses: Record<string, string> = {
  green: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300",
  gray: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300",
  red: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300",
  blue: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300",
  yellow: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300",
  purple: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300",
  orange: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-300",
  pink: "bg-pink-100 text-pink-800 dark:bg-pink-900 dark:text-pink-300",
};

const statusColors: Record<string, string> = {
  active: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300",
  inactive: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300",
  churned: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300",
  prospect: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300",
  onboarding: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300",
};

const tierLabels: Record<string, string> = {
  enterprise: "Enterprise",
  mid_market: "Mid-Market",
  smb: "SMB",
  startup: "Startup",
  free: "Free",
};

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(value);
}

export default function AccountsPage() {
  const { user } = useAuth();
  const isCompanyAdmin = user?.role === "company_admin";
  const { teams, selectedTeamId, setSelectedTeamId } = useTeam();
  const selectedTeam = teams?.find(t => t.id === selectedTeamId);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<'name' | 'revenue' | 'healthScore' | 'createdAt'>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [newNote, setNewNote] = useState("");

  const [newAccount, setNewAccount] = useState({
    name: "",
    status: "active" as const,
    tier: "smb" as const,
    revenue: 0,
    annualValue: 0,
    website: "",
    email: "",
    industry: "",
    description: "",
  });

  const { data: accounts = [], isLoading: accountsLoading } = useQuery<Account[]>({
    queryKey: ['/api/accounts', selectedTeam?.id],
    queryFn: async () => {
      const url = selectedTeam?.id ? `/api/accounts?teamId=${selectedTeam.id}` : '/api/accounts';
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch accounts');
      return res.json();
    },
    enabled: !!selectedTeam,
  });

  const { data: ownerSummary = [] } = useQuery<OwnerSummary[]>({
    queryKey: ['/api/accounts/owner-summary', selectedTeam?.id],
    queryFn: async () => {
      const url = selectedTeam?.id ? `/api/accounts/owner-summary?teamId=${selectedTeam.id}` : '/api/accounts/owner-summary';
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch owner summary');
      return res.json();
    },
    enabled: !!selectedTeam,
  });

  const { data: capacitySummary = [] } = useQuery<CapacitySummary[]>({
    queryKey: ['/api/accounts/capacity', selectedTeam?.id],
    queryFn: async () => {
      const url = selectedTeam?.id ? `/api/accounts/capacity?teamId=${selectedTeam.id}` : '/api/accounts/capacity';
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch capacity summary');
      return res.json();
    },
    enabled: !!selectedTeam,
  });

  const { data: accountNotes = [], refetch: refetchNotes } = useQuery<AccountNote[]>({
    queryKey: ['/api/accounts', selectedAccount?.id, 'notes'],
    enabled: !!selectedAccount,
  });
  
  const { data: accountFieldValues = [] } = useQuery<AccountFieldValue[]>({
    queryKey: ['/api/accounts', selectedAccount?.id, 'field-values'],
    queryFn: async () => {
      if (!selectedAccount?.id) return [];
      const res = await fetch(`/api/accounts/${selectedAccount.id}/field-values`, { credentials: 'include' });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!selectedAccount,
  });
  
  const { data: fieldDefinitions = [] } = useQuery<AccountFieldDefinition[]>({
    queryKey: ['/api/account-field-definitions'],
  });

  // Get team members for owner assignment
  const { data: teamMembers = [] } = useQuery<{ id: string; name: string; profilePhotoPath: string | null }[]>({
    queryKey: ['/api/teams', selectedTeam?.id, 'members'],
    queryFn: async () => {
      if (!selectedTeam?.id) return [];
      const res = await fetch(`/api/teams/${selectedTeam.id}/members`, { credentials: 'include' });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!selectedTeam?.id,
  });

  // Get custom account statuses
  const { data: customStatuses = [] } = useQuery<AccountCustomStatus[]>({
    queryKey: ['/api/account-statuses'],
  });

  const getStatusLabel = (statusName: string) => {
    const custom = customStatuses.find(s => s.name === statusName);
    return custom?.label || statusName;
  };

  const getStatusColor = (statusName: string) => {
    const custom = customStatuses.find(s => s.name === statusName);
    if (custom) {
      return colorClasses[custom.color] || colorClasses.gray;
    }
    return statusColors[statusName] || colorClasses.gray;
  };

  const assignOwnerMutation = useMutation({
    mutationFn: async ({ accountId, userId }: { accountId: string; userId: string }) => {
      const res = await apiRequest('POST', `/api/accounts/${accountId}/assignments`, { 
        userId, 
        role: 'owner',
        isPrimary: true 
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/accounts', selectedTeam?.id] });
      queryClient.invalidateQueries({ queryKey: ['/api/accounts/owner-summary', selectedTeam?.id] });
      toast({ title: "Owner assigned successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to assign owner", description: error.message, variant: "destructive" });
    },
  });

  const createAccountMutation = useMutation({
    mutationFn: async (data: typeof newAccount) => {
      if (!selectedTeam?.id) {
        throw new Error('Please select a team first');
      }
      const res = await apiRequest('POST', '/api/accounts', { ...data, teamId: selectedTeam.id });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/accounts', selectedTeam?.id] });
      queryClient.invalidateQueries({ queryKey: ['/api/accounts/owner-summary', selectedTeam?.id] });
      queryClient.invalidateQueries({ queryKey: ['/api/accounts/capacity', selectedTeam?.id] });
      setShowCreateDialog(false);
      setNewAccount({ name: "", status: "active", tier: "smb", revenue: 0, annualValue: 0, website: "", email: "", industry: "", description: "" });
      toast({ title: "Account created successfully" });
    },
    onError: (error: Error) => {
      toast({ title: error.message || "Failed to create account", variant: "destructive" });
    },
  });

  const updateAccountMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: Partial<Account> }) => {
      const res = await apiRequest('PATCH', `/api/accounts/${id}`, updates);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/accounts', selectedTeam?.id] });
      queryClient.invalidateQueries({ queryKey: ['/api/accounts/owner-summary', selectedTeam?.id] });
      toast({ title: "Account updated" });
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest('DELETE', `/api/accounts/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/accounts', selectedTeam?.id] });
      queryClient.invalidateQueries({ queryKey: ['/api/accounts/owner-summary', selectedTeam?.id] });
      queryClient.invalidateQueries({ queryKey: ['/api/accounts/capacity', selectedTeam?.id] });
      setSelectedAccount(null);
      toast({ title: "Account deleted" });
    },
  });

  const createNoteMutation = useMutation({
    mutationFn: async ({ accountId, content }: { accountId: string; content: string }) => {
      const res = await apiRequest('POST', `/api/accounts/${accountId}/notes`, { content });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/accounts', selectedAccount?.id, 'notes'] });
      setNewNote("");
      toast({ title: "Note added" });
    },
  });

  const filteredAccounts = accounts
    .filter(account => 
      account.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      account.industry?.toLowerCase().includes(searchQuery.toLowerCase())
    )
    .sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case 'name':
          comparison = a.name.localeCompare(b.name);
          break;
        case 'revenue':
          comparison = (a.revenue || 0) - (b.revenue || 0);
          break;
        case 'healthScore':
          comparison = (a.healthScore || 0) - (b.healthScore || 0);
          break;
        case 'createdAt':
          comparison = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
          break;
      }
      return sortOrder === 'asc' ? comparison : -comparison;
    });

  const totalRevenue = accounts.reduce((sum, a) => sum + (a.revenue || 0), 0);
  const totalAnnualValue = accounts.reduce((sum, a) => sum + (a.annualValue || 0), 0);
  const avgHealthScore = accounts.length > 0 
    ? Math.round(accounts.reduce((sum, a) => sum + (a.healthScore || 0), 0) / accounts.length) 
    : 0;

  const maxCapacity = 10;

  if (!selectedTeam) {
    return (
      <div className="flex h-screen bg-background">
        <Sidebar 
          user={user} 
          teams={teams || []} 
          selectedTeamId={selectedTeamId} 
          onTeamChange={setSelectedTeamId}
        />
        <div className="flex-1 flex flex-col min-h-0">
          <Header 
            teams={teams || []}
            selectedTeamId={selectedTeamId}
            onTeamChange={setSelectedTeamId}
            user={user || undefined}
          />
          <main className="flex-1 overflow-y-auto p-6">
            <div className="flex items-center justify-center h-64">
              <div className="text-center text-muted-foreground">
                <Building2 className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>Please select a team to view accounts</p>
              </div>
            </div>
          </main>
        </div>
      </div>
    );
  }
  
  return (
    <div className="flex h-screen bg-background">
      <Sidebar 
        user={user} 
        teams={teams || []} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={setSelectedTeamId}
      />
      
      <div className="flex-1 flex flex-col min-h-0">
        <Header 
          teams={teams || []}
          selectedTeamId={selectedTeamId}
          onTeamChange={setSelectedTeamId}
          user={user || undefined}
        />
        
        <main className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-6">
          <div className="container mx-auto max-w-7xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold">Accounts</h1>
            <p className="text-sm sm:text-base text-muted-foreground">Manage your customer accounts and track performance</p>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            {isCompanyAdmin && (
              <Link href="/accounts/settings">
                <Button variant="outline" size="icon" title="Accounts Settings">
                  <Settings className="h-4 w-4" />
                </Button>
              </Link>
            )}
            <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
              <DialogTrigger asChild>
                <Button className="w-full sm:w-auto">
                  <Plus className="h-4 w-4 mr-2" />
                  New Account
                </Button>
              </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create New Account</DialogTitle>
                <DialogDescription>Add a new customer account to track</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div>
                  <Label htmlFor="name">Account Name</Label>
                  <Input 
                    id="name" 
                    value={newAccount.name} 
                    onChange={(e) => setNewAccount({ ...newAccount, name: e.target.value })}
                    placeholder="Company name"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="status">Status</Label>
                    <Select value={newAccount.status} onValueChange={(v: any) => setNewAccount({ ...newAccount, status: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {customStatuses.length > 0 ? (
                          customStatuses.map((status) => (
                            <SelectItem key={status.id} value={status.name}>
                              <Badge className={colorClasses[status.color] || colorClasses.gray}>
                                {status.label}
                              </Badge>
                            </SelectItem>
                          ))
                        ) : (
                          <>
                            <SelectItem value="prospect">Prospect</SelectItem>
                            <SelectItem value="onboarding">Onboarding</SelectItem>
                            <SelectItem value="active">Active</SelectItem>
                            <SelectItem value="inactive">Inactive</SelectItem>
                            <SelectItem value="churned">Churned</SelectItem>
                          </>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="tier">Tier</Label>
                    <Select value={newAccount.tier} onValueChange={(v: any) => setNewAccount({ ...newAccount, tier: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="enterprise">Enterprise</SelectItem>
                        <SelectItem value="mid_market">Mid-Market</SelectItem>
                        <SelectItem value="smb">SMB</SelectItem>
                        <SelectItem value="startup">Startup</SelectItem>
                        <SelectItem value="free">Free</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="revenue">Revenue</Label>
                    <Input 
                      id="revenue" 
                      type="number" 
                      value={newAccount.revenue} 
                      onChange={(e) => setNewAccount({ ...newAccount, revenue: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="annualValue">Annual Value</Label>
                    <Input 
                      id="annualValue" 
                      type="number" 
                      value={newAccount.annualValue} 
                      onChange={(e) => setNewAccount({ ...newAccount, annualValue: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                </div>
                <div>
                  <Label htmlFor="industry">Industry</Label>
                  <Input 
                    id="industry" 
                    value={newAccount.industry} 
                    onChange={(e) => setNewAccount({ ...newAccount, industry: e.target.value })}
                    placeholder="e.g., Technology, Healthcare"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="website">Website</Label>
                    <Input 
                      id="website" 
                      value={newAccount.website} 
                      onChange={(e) => setNewAccount({ ...newAccount, website: e.target.value })}
                      placeholder="https://..."
                    />
                  </div>
                  <div>
                    <Label htmlFor="email">Email</Label>
                    <Input 
                      id="email" 
                      type="email"
                      value={newAccount.email} 
                      onChange={(e) => setNewAccount({ ...newAccount, email: e.target.value })}
                      placeholder="contact@company.com"
                    />
                  </div>
                </div>
                <div>
                  <Label htmlFor="description">Description</Label>
                  <Textarea 
                    id="description" 
                    value={newAccount.description} 
                    onChange={(e) => setNewAccount({ ...newAccount, description: e.target.value })}
                    placeholder="Brief description of the account..."
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setShowCreateDialog(false)}>Cancel</Button>
                <Button onClick={() => createAccountMutation.mutate(newAccount)} disabled={!newAccount.name.trim()}>
                  Create Account
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 mb-6">
          <Card>
            <CardHeader className="pb-1 md:pb-2 p-3 md:p-6">
              <CardTitle className="text-xs md:text-sm font-medium text-muted-foreground">Total Accounts</CardTitle>
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
              <div className="text-xl md:text-2xl font-bold">{accounts.length}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-1 md:pb-2 p-3 md:p-6">
              <CardTitle className="text-xs md:text-sm font-medium text-muted-foreground">Total Revenue</CardTitle>
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
              <div className="text-xl md:text-2xl font-bold">{formatCurrency(totalRevenue)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-1 md:pb-2 p-3 md:p-6">
              <CardTitle className="text-xs md:text-sm font-medium text-muted-foreground">Annual Value</CardTitle>
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
              <div className="text-xl md:text-2xl font-bold">{formatCurrency(totalAnnualValue)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-1 md:pb-2 p-3 md:p-6">
              <CardTitle className="text-xs md:text-sm font-medium text-muted-foreground">Avg Health</CardTitle>
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
              <div className="text-xl md:text-2xl font-bold">{avgHealthScore}%</div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Account Owners</CardTitle>
              <CardDescription>Accounts by owner with revenue totals</CardDescription>
            </CardHeader>
            <CardContent>
              {ownerSummary.length === 0 ? (
                <p className="text-muted-foreground text-sm">No account owners yet</p>
              ) : (
                <div className="space-y-4">
                  {ownerSummary.map((owner) => (
                    <div key={owner.userId} className="flex items-center gap-4">
                      <Avatar className="h-10 w-10">
                        {owner.profilePhotoPath ? (
                          <AvatarImage src={owner.profilePhotoPath} alt={owner.userName} />
                        ) : null}
                        <AvatarFallback>{owner.userName.charAt(0)}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">{owner.userName}</p>
                        <p className="text-sm text-muted-foreground">{owner.accountCount} accounts</p>
                      </div>
                      <div className="text-right">
                        <p className="font-medium">{formatCurrency(owner.totalRevenue)}</p>
                        <p className="text-sm text-muted-foreground">ARR: {formatCurrency(owner.totalAnnualValue)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Capacity Scorecard</CardTitle>
              <CardDescription>Team capacity utilization</CardDescription>
            </CardHeader>
            <CardContent>
              {capacitySummary.length === 0 ? (
                <p className="text-muted-foreground text-sm">No capacity data yet</p>
              ) : (
                <div className="space-y-4">
                  {capacitySummary.map((person) => {
                    const capacityPercent = Math.min((person.totalCapacity / maxCapacity) * 100, 100);
                    const isOverCapacity = person.totalCapacity > maxCapacity * 0.8;
                    return (
                      <div key={person.userId} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Avatar className="h-6 w-6">
                              {person.profilePhotoPath ? (
                                <AvatarImage src={person.profilePhotoPath} alt={person.userName} />
                              ) : null}
                              <AvatarFallback className="text-xs">{person.userName.charAt(0)}</AvatarFallback>
                            </Avatar>
                            <span className="text-sm font-medium">{person.userName}</span>
                          </div>
                          <span className="text-sm text-muted-foreground">{person.accountCount} accounts</span>
                        </div>
                        <Progress 
                          value={capacityPercent} 
                          className={isOverCapacity ? "[&>div]:bg-red-500" : "[&>div]:bg-green-500"} 
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="p-3 md:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <CardTitle className="text-lg md:text-xl">All Accounts</CardTitle>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input 
                    placeholder="Search accounts..." 
                    className="pl-10 w-full sm:w-64"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <Select value={sortBy} onValueChange={(v: any) => setSortBy(v)}>
                  <SelectTrigger className="w-full sm:w-40">
                    <ArrowUpDown className="h-4 w-4 mr-2" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="name">Name</SelectItem>
                    <SelectItem value="revenue">Revenue</SelectItem>
                    <SelectItem value="healthScore">Health Score</SelectItem>
                    <SelectItem value="createdAt">Created Date</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {accountsLoading ? (
              <div className="text-center py-8 text-muted-foreground">Loading accounts...</div>
            ) : filteredAccounts.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                {searchQuery ? "No accounts match your search" : "No accounts yet. Create your first account!"}
              </div>
            ) : (
              <div className="space-y-2">
                {filteredAccounts.map((account) => (
                  <div 
                    key={account.id} 
                    className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 p-3 sm:p-4 rounded-lg border hover:bg-muted/50 cursor-pointer transition-colors"
                    onClick={() => setSelectedAccount(account)}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1 sm:gap-2">
                        <h3 className="font-medium truncate text-sm sm:text-base">{account.name}</h3>
                        <Badge variant="outline" className={`text-xs ${getStatusColor(account.status)}`}>
                          {getStatusLabel(account.status)}
                        </Badge>
                        <Badge variant="secondary" className="text-xs">{tierLabels[account.tier]}</Badge>
                      </div>
                      {account.industry && (
                        <p className="text-xs sm:text-sm text-muted-foreground mt-1">{account.industry}</p>
                      )}
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-6">
                      <div className="text-left sm:text-right">
                        <p className="font-medium text-sm sm:text-base">{formatCurrency(account.revenue)}</p>
                        <p className="text-xs text-muted-foreground">Revenue</p>
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="font-medium text-sm sm:text-base">{account.healthScore}%</p>
                        <p className="text-xs text-muted-foreground">Health</p>
                      </div>
                      <div className="flex -space-x-2">
                        {account.owners.slice(0, 3).map((owner) => (
                          <Avatar key={owner.id} className="h-6 w-6 sm:h-8 sm:w-8 border-2 border-background">
                            {owner.profilePhotoPath ? (
                              <AvatarImage src={owner.profilePhotoPath} alt={owner.name} />
                            ) : null}
                            <AvatarFallback className="text-xs">{owner.name.charAt(0)}</AvatarFallback>
                          </Avatar>
                        ))}
                        {account.owners.length > 3 && (
                          <div className="h-6 w-6 sm:h-8 sm:w-8 rounded-full bg-muted border-2 border-background flex items-center justify-center text-xs">
                            +{account.owners.length - 3}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Sheet open={!!selectedAccount} onOpenChange={(open) => !open && setSelectedAccount(null)}>
          <SheetContent className="w-full sm:w-[500px] sm:max-w-[500px]">
            {selectedAccount && (
              <>
                <SheetHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <SheetTitle>{selectedAccount.name}</SheetTitle>
                      <SheetDescription>
                        {selectedAccount.industry || "No industry specified"}
                      </SheetDescription>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem 
                          className="text-destructive"
                          onClick={() => deleteAccountMutation.mutate(selectedAccount.id)}
                        >
                          <Trash2 className="h-4 w-4 mr-2" />
                          Delete Account
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </SheetHeader>

                <ScrollArea className="h-[calc(100vh-140px)] mt-6">
                  <div className="space-y-6 pr-4">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className={getStatusColor(selectedAccount.status)}>
                        {getStatusLabel(selectedAccount.status)}
                      </Badge>
                      <Badge variant="secondary">{tierLabels[selectedAccount.tier]}</Badge>
                    </div>
                    
                    <div>
                      <Label className="text-sm text-muted-foreground flex items-center gap-2 mb-2">
                        <Users className="h-4 w-4" />
                        Team
                      </Label>
                      <Select
                        value={selectedAccount.teamId}
                        onValueChange={(newTeamId) => {
                          if (newTeamId !== selectedAccount.teamId) {
                            updateAccountMutation.mutate({ 
                              id: selectedAccount.id, 
                              updates: { teamId: newTeamId } 
                            });
                            setSelectedAccount({ ...selectedAccount, teamId: newTeamId });
                          }
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select team..." />
                        </SelectTrigger>
                        <SelectContent>
                          {teams?.map((team) => (
                            <SelectItem key={team.id} value={team.id}>
                              {team.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label className="text-sm text-muted-foreground flex items-center gap-2 mb-2">
                        <Users className="h-4 w-4" />
                        Account Owner
                      </Label>
                      <div className="flex items-center gap-2">
                        {selectedAccount.owners.length > 0 ? (
                          <div className="flex items-center gap-2">
                            <Avatar className="h-8 w-8">
                              {selectedAccount.owners[0].profilePhotoPath ? (
                                <AvatarImage src={selectedAccount.owners[0].profilePhotoPath} alt={selectedAccount.owners[0].name} />
                              ) : null}
                              <AvatarFallback className="text-xs">{selectedAccount.owners[0].name.charAt(0)}</AvatarFallback>
                            </Avatar>
                            <span className="text-sm font-medium">{selectedAccount.owners[0].name}</span>
                          </div>
                        ) : (
                          <span className="text-sm text-muted-foreground">No owner assigned</span>
                        )}
                      </div>
                      <Select
                        onValueChange={(userId) => {
                          assignOwnerMutation.mutate({ accountId: selectedAccount.id, userId });
                        }}
                      >
                        <SelectTrigger className="mt-2">
                          <SelectValue placeholder="Assign new owner..." />
                        </SelectTrigger>
                        <SelectContent>
                          {teamMembers.map((member) => (
                            <SelectItem key={member.id} value={member.id}>
                              <div className="flex items-center gap-2">
                                <Avatar className="h-5 w-5">
                                  {member.profilePhotoPath ? (
                                    <AvatarImage src={member.profilePhotoPath} alt={member.name} />
                                  ) : null}
                                  <AvatarFallback className="text-[10px]">{member.name.charAt(0)}</AvatarFallback>
                                </Avatar>
                                {member.name}
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <Card>
                        <CardContent className="pt-4">
                          <p className="text-sm text-muted-foreground">Revenue</p>
                          <p className="text-xl font-bold">{formatCurrency(selectedAccount.revenue)}</p>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardContent className="pt-4">
                          <p className="text-sm text-muted-foreground">Annual Value</p>
                          <p className="text-xl font-bold">{formatCurrency(selectedAccount.annualValue)}</p>
                        </CardContent>
                      </Card>
                    </div>

                    <div>
                      <h4 className="text-sm font-medium mb-2">Health Score</h4>
                      <div className="flex items-center gap-4">
                        <Progress value={selectedAccount.healthScore} className="flex-1" />
                        <span className="font-medium">{selectedAccount.healthScore}%</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label className="text-sm text-muted-foreground mb-1">Website</Label>
                        <Input
                          placeholder="https://example.com"
                          defaultValue={selectedAccount.website || ""}
                          onBlur={(e) => {
                            const newValue = e.target.value.trim();
                            if (newValue !== (selectedAccount.website || "")) {
                              updateAccountMutation.mutate({ 
                                id: selectedAccount.id, 
                                updates: { website: newValue || null } 
                              });
                            }
                          }}
                        />
                        {selectedAccount.website && (
                          <a href={selectedAccount.website} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline mt-1 block">
                            Open link
                          </a>
                        )}
                      </div>
                      <div>
                        <Label className="text-sm text-muted-foreground mb-1">Email</Label>
                        <Input
                          type="email"
                          placeholder="contact@example.com"
                          defaultValue={selectedAccount.email || ""}
                          onBlur={(e) => {
                            const newValue = e.target.value.trim();
                            if (newValue !== (selectedAccount.email || "")) {
                              updateAccountMutation.mutate({ 
                                id: selectedAccount.id, 
                                updates: { email: newValue || null } 
                              });
                            }
                          }}
                        />
                        {selectedAccount.email && (
                          <a href={`mailto:${selectedAccount.email}`} className="text-xs text-blue-600 hover:underline mt-1 block">
                            Send email
                          </a>
                        )}
                      </div>
                    </div>

                    {selectedAccount.description && (
                      <div>
                        <h4 className="text-sm font-medium mb-1">Description</h4>
                        <p className="text-sm text-muted-foreground">{selectedAccount.description}</p>
                      </div>
                    )}
                    
                    {Array.isArray(accountFieldValues) && accountFieldValues.length > 0 && (
                      <div>
                        <h4 className="text-sm font-medium mb-2">Custom Fields</h4>
                        <div className="grid gap-2">
                          {accountFieldValues.map((fv) => {
                            if (!fv || !fv.id) return null;
                            const definition = Array.isArray(fieldDefinitions) 
                              ? fieldDefinitions.find(d => d.id === fv.definitionId)
                              : null;
                            const value = String(fv.value || '');
                            const isUrl = value.startsWith('http://') || value.startsWith('https://');
                            return (
                              <div key={fv.id} className="py-2 px-3 bg-muted/50 rounded-md">
                                <span className="text-xs text-muted-foreground block mb-1">
                                  {definition?.label || 'Unknown Field'}
                                </span>
                                {isUrl ? (
                                  <a 
                                    href={value} 
                                    target="_blank" 
                                    rel="noopener noreferrer" 
                                    className="text-sm text-blue-600 hover:underline break-all"
                                  >
                                    {value}
                                  </a>
                                ) : (
                                  <span className="text-sm font-medium break-all">
                                    {value || '—'}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <Separator />

                    <div>
                      <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
                        <MessageSquare className="h-4 w-4" />
                        Notes
                      </h4>
                      
                      <div className="space-y-3 mb-4">
                        <Textarea 
                          placeholder="Add a note..."
                          value={newNote}
                          onChange={(e) => setNewNote(e.target.value)}
                          className="min-h-[80px]"
                        />
                        <Button 
                          size="sm" 
                          onClick={() => createNoteMutation.mutate({ accountId: selectedAccount.id, content: newNote })}
                          disabled={!newNote.trim() || createNoteMutation.isPending}
                        >
                          Add Note
                        </Button>
                      </div>

                      <div className="space-y-3">
                        {accountNotes.map((note) => (
                          <Card key={note.id}>
                            <CardContent className="pt-3 pb-3">
                              <div className="flex items-start gap-3">
                                <Avatar className="h-8 w-8">
                                  {note.author.profilePhotoPath ? (
                                    <AvatarImage src={note.author.profilePhotoPath} alt={note.author.name} />
                                  ) : null}
                                  <AvatarFallback className="text-xs">{note.author.name.charAt(0)}</AvatarFallback>
                                </Avatar>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-sm font-medium">{note.author.name}</span>
                                    <span className="text-xs text-muted-foreground">
                                      {format(new Date(note.createdAt), 'MMM d, yyyy h:mm a')}
                                    </span>
                                    {note.isPinned && <Pin className="h-3 w-3 text-muted-foreground" />}
                                  </div>
                                  <p className="text-sm mt-1 whitespace-pre-wrap">{note.content}</p>
                                </div>
                              </div>
                            </CardContent>
                          </Card>
                        ))}
                        {accountNotes.length === 0 && (
                          <p className="text-sm text-muted-foreground text-center py-4">No notes yet</p>
                        )}
                      </div>
                    </div>
                  </div>
                </ScrollArea>
              </>
            )}
          </SheetContent>
        </Sheet>
          </div>
        </main>
      </div>
    </div>
  );
}

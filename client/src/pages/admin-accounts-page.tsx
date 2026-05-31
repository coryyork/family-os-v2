import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Building2, Users, Target, CheckSquare, Calendar, Clock, Trash2, ChevronRight, Shield, UserCog, User as UserIcon, Database } from "lucide-react";
import { format } from "date-fns";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useState } from "react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface AccountStats {
  id: string;
  name: string;
  dateCreated: string;
  lastLogin: string | null;
  userCount: number;
  activeGoalsCount: number;
  totalTodosCount: number;
  knowledgeItemCount: number;
  knowledgeDataSize: number;
}

// Helper function to format bytes to human-readable size
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

interface CompanyUser {
  id: string;
  name: string;
  username: string;
  role: "company_admin" | "team_leader" | "team_member";
  isOwner: boolean | null;
  joinedAt: string | null;
  lastLoginAt: string | null;
}

export default function AdminAccountsPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, handleTeamChange } = useTeam();
  const { toast } = useToast();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [accountToDelete, setAccountToDelete] = useState<AccountStats | null>(null);
  const [usersDialogOpen, setUsersDialogOpen] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<AccountStats | null>(null);

  // Only allow cory@webware.io to access super admin accounts page
  const isSuperAdmin = user?.username === "cory@webware.io";
  
  const { data: accounts = [], isLoading } = useQuery<AccountStats[]>({
    queryKey: ["/api/admin/accounts"],
    enabled: isSuperAdmin,
  });

  const { data: companyUsers = [], isLoading: usersLoading } = useQuery<CompanyUser[]>({
    queryKey: ["/api/admin/accounts", selectedAccount?.id, "users"],
    enabled: usersDialogOpen && !!selectedAccount?.id,
  });

  const updateRoleMutation = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: string }) => {
      await apiRequest("PATCH", `/api/admin/accounts/${selectedAccount?.id}/users/${userId}/role`, { role });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/accounts", selectedAccount?.id, "users"] });
      toast({
        title: "Role updated",
        description: "The user's role has been updated.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update role",
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (accountId: string) => {
      await apiRequest("DELETE", `/api/admin/accounts/${accountId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/accounts"] });
      toast({
        title: "Account deleted",
        description: "The account has been permanently deleted.",
      });
      setDeleteDialogOpen(false);
      setAccountToDelete(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete account",
        variant: "destructive",
      });
    },
  });

  const handleDeleteClick = (account: AccountStats) => {
    setAccountToDelete(account);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = () => {
    if (accountToDelete) {
      deleteMutation.mutate(accountToDelete.id);
    }
  };

  const handleAccountClick = (account: AccountStats) => {
    setSelectedAccount(account);
    setUsersDialogOpen(true);
  };

  const getRoleIcon = (role: string) => {
    switch (role) {
      case "company_admin":
        return <Shield className="h-4 w-4 text-amber-500" />;
      case "team_leader":
        return <UserCog className="h-4 w-4 text-blue-500" />;
      default:
        return <UserIcon className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getRoleLabel = (role: string) => {
    switch (role) {
      case "company_admin":
        return "Admin";
      case "team_leader":
        return "Team Leader";
      default:
        return "Member";
    }
  };

  const safeTeams = teams || [];
  const safeSelectedTeamId = selectedTeamId || "";

  if (!isSuperAdmin) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Access Denied</CardTitle>
            <CardDescription>You do not have permission to view this page.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar 
        user={user} 
        teams={safeTeams} 
        selectedTeamId={safeSelectedTeamId} 
        onTeamChange={handleTeamChange}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          teams={safeTeams}
          selectedTeamId={safeSelectedTeamId}
          onTeamChange={handleTeamChange}
          user={user || undefined}
        />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="container mx-auto max-w-7xl">
            <div className="mb-6">
              <div className="flex items-center gap-3 mb-2">
                <Building2 className="h-8 w-8 text-primary" />
                <h1 className="text-3xl font-bold" data-testid="title-admin-accounts">
                  Family OS Accounts
                </h1>
                <Badge variant="destructive" className="ml-2">SUPER ADMIN</Badge>
              </div>
              <p className="text-muted-foreground">
                Platform-wide account statistics and management
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Total Accounts</CardTitle>
                  <Building2 className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold" data-testid="stat-total-accounts">
                    {accounts.length}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Total Users</CardTitle>
                  <Users className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold" data-testid="stat-total-users">
                    {accounts.reduce((sum, acc) => sum + acc.userCount, 0)}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Active Goals</CardTitle>
                  <Target className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold" data-testid="stat-total-goals">
                    {accounts.reduce((sum, acc) => sum + acc.activeGoalsCount, 0)}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Total Todos</CardTitle>
                  <CheckSquare className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold" data-testid="stat-total-todos">
                    {accounts.reduce((sum, acc) => sum + acc.totalTodosCount, 0)}
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>All Accounts</CardTitle>
                <CardDescription>
                  Complete list of all organizations using the Family OS platform
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="text-center py-8 text-muted-foreground">
                    Loading accounts...
                  </div>
                ) : accounts.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    No accounts found
                  </div>
                ) : (
                  <div className="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Organization</TableHead>
                          <TableHead className="text-center">Users</TableHead>
                          <TableHead className="text-center">Active Goals</TableHead>
                          <TableHead className="text-center">Total Todos</TableHead>
                          <TableHead className="text-center">KB Items</TableHead>
                          <TableHead className="text-center">KB Size</TableHead>
                          <TableHead>Date Created</TableHead>
                          <TableHead>Last Login</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {accounts
                          .sort((a, b) => {
                            const dateA = a.lastLogin ? new Date(a.lastLogin).getTime() : 0;
                            const dateB = b.lastLogin ? new Date(b.lastLogin).getTime() : 0;
                            return dateB - dateA;
                          })
                          .map((account) => (
                          <TableRow 
                            key={account.id} 
                            data-testid={`row-account-${account.id}`}
                            className="cursor-pointer hover:bg-muted/50"
                            onClick={() => handleAccountClick(account)}
                          >
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-2">
                                <Building2 className="h-4 w-4 text-muted-foreground" />
                                {account.name}
                                <ChevronRight className="h-4 w-4 text-muted-foreground ml-auto" />
                              </div>
                            </TableCell>
                            <TableCell className="text-center" data-testid={`cell-users-${account.id}`}>
                              <Badge variant="secondary">
                                {account.userCount}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-center" data-testid={`cell-goals-${account.id}`}>
                              <Badge variant="outline">
                                {account.activeGoalsCount}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-center" data-testid={`cell-todos-${account.id}`}>
                              <Badge variant="outline">
                                {account.totalTodosCount}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-center" data-testid={`cell-kb-items-${account.id}`}>
                              <Badge variant="outline" className="gap-1">
                                <Database className="h-3 w-3" />
                                {account.knowledgeItemCount || 0}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-center" data-testid={`cell-kb-size-${account.id}`}>
                              <span className="text-sm text-muted-foreground">
                                {formatBytes(account.knowledgeDataSize || 0)}
                              </span>
                            </TableCell>
                            <TableCell data-testid={`cell-created-${account.id}`}>
                              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <Calendar className="h-3 w-3" />
                                {format(new Date(account.dateCreated), "MMM d, yyyy")}
                              </div>
                            </TableCell>
                            <TableCell data-testid={`cell-last-login-${account.id}`}>
                              {account.lastLogin ? (
                                <div className="flex items-center gap-2 text-sm">
                                  <Clock className="h-3 w-3 text-green-600" />
                                  <span className="text-muted-foreground">
                                    {format(new Date(account.lastLogin), "MMM d, yyyy h:mm a")}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-sm text-muted-foreground">Never</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteClick(account);
                                }}
                                className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                                data-testid={`button-delete-${account.id}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </main>
      </div>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Account</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div>
                <p>
                  Are you sure you want to permanently delete <strong>{accountToDelete?.name}</strong>? 
                  This will delete all associated data including:
                </p>
                <ul className="list-disc list-inside mt-2 space-y-1">
                  <li>{accountToDelete?.userCount} user(s)</li>
                  <li>{accountToDelete?.activeGoalsCount} active goal(s)</li>
                  <li>{accountToDelete?.totalTodosCount} todo(s)</li>
                  <li>{accountToDelete?.knowledgeItemCount || 0} knowledge base item(s) ({formatBytes(accountToDelete?.knowledgeDataSize || 0)})</li>
                  <li>All teams, issues, meetings, and other data</li>
                </ul>
                <p className="mt-3 font-semibold text-destructive">This action cannot be undone.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel 
              disabled={deleteMutation.isPending}
              data-testid="button-cancel-delete"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-delete"
            >
              {deleteMutation.isPending ? "Deleting..." : "Delete Account"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={usersDialogOpen} onOpenChange={setUsersDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5" />
              {selectedAccount?.name}
            </DialogTitle>
            <DialogDescription>
              Manage users and their roles in this organization
            </DialogDescription>
          </DialogHeader>
          
          {usersLoading ? (
            <div className="text-center py-8 text-muted-foreground">
              Loading users...
            </div>
          ) : companyUsers.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No users found in this organization
            </div>
          ) : (
            <div className="space-y-3">
              {companyUsers.map((companyUser) => (
                <div 
                  key={companyUser.id} 
                  className="flex items-center justify-between p-3 rounded-lg border bg-card"
                  data-testid={`user-row-${companyUser.id}`}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex items-center justify-center w-10 h-10 rounded-full bg-muted">
                      {getRoleIcon(companyUser.role)}
                    </div>
                    <div>
                      <div className="font-medium flex items-center gap-2">
                        {companyUser.name || "Unnamed User"}
                        {companyUser.isOwner && (
                          <Badge variant="outline" className="text-xs">Owner</Badge>
                        )}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {companyUser.username}
                      </div>
                      {companyUser.lastLoginAt && (
                        <div className="text-xs text-muted-foreground mt-0.5">
                          Last login: {format(new Date(companyUser.lastLoginAt), "MMM d, yyyy h:mm a")}
                        </div>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <Select
                      value={companyUser.role}
                      onValueChange={(value) => updateRoleMutation.mutate({ userId: companyUser.id, role: value })}
                      disabled={updateRoleMutation.isPending}
                    >
                      <SelectTrigger className="w-[140px]" data-testid={`select-role-${companyUser.id}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="company_admin">
                          <div className="flex items-center gap-2">
                            <Shield className="h-4 w-4 text-amber-500" />
                            Admin
                          </div>
                        </SelectItem>
                        <SelectItem value="team_leader">
                          <div className="flex items-center gap-2">
                            <UserCog className="h-4 w-4 text-blue-500" />
                            Team Leader
                          </div>
                        </SelectItem>
                        <SelectItem value="team_member">
                          <div className="flex items-center gap-2">
                            <UserIcon className="h-4 w-4 text-muted-foreground" />
                            Member
                          </div>
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

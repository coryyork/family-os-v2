import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Building2, Users, Target, CheckSquare, Calendar, Clock } from "lucide-react";
import { format } from "date-fns";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";

interface AccountStats {
  id: string;
  name: string;
  dateCreated: string;
  lastLogin: string | null;
  userCount: number;
  activeGoalsCount: number;
  totalTodosCount: number;
}

export default function AdminAccountsPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, handleTeamChange } = useTeam();

  const { data: accounts = [], isLoading } = useQuery<AccountStats[]>({
    queryKey: ["/api/admin/accounts"],
    enabled: !!user?.isSuperAdmin,
  });

  const safeTeams = teams || [];
  const safeSelectedTeamId = selectedTeamId || "";

  if (!user?.isSuperAdmin) {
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
          onNewItem={() => {}} 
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
                  DayZero Accounts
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
                  Complete list of all organizations using the DayZero platform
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
                          <TableHead>Date Created</TableHead>
                          <TableHead>Last Login</TableHead>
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
                          <TableRow key={account.id} data-testid={`row-account-${account.id}`}>
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-2">
                                <Building2 className="h-4 w-4 text-muted-foreground" />
                                {account.name}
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
    </div>
  );
}

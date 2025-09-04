import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@tanstack/react-query";
import { User, Team } from "@shared/schema";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Search, Users, Mail, UserCheck, Crown } from "lucide-react";
import { Loader2 } from "lucide-react";

export default function DirectoryPage() {
  const { user } = useAuth();
  const [selectedTeamId, setSelectedTeamId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Fetch user's teams for sidebar
  const { data: teams, isLoading: teamsLoading } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  // Fetch all users in the company
  const { data: companyUsers, isLoading: usersLoading } = useQuery<User[]>({
    queryKey: ["/api/companies", user?.companyId, "users"],
    enabled: !!user?.companyId,
  });

  // Auto-select first team if available
  if (teams?.length && !selectedTeamId) {
    setSelectedTeamId(teams[0].id);
  }

  // Filter users based on search query
  const filteredUsers = companyUsers?.filter(companyUser =>
    companyUser.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    companyUser.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (companyUser.role || '').toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  const getUserInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const getRoleBadgeVariant = (role: string) => {
    switch (role) {
      case "company_admin":
        return "default" as const;
      case "team_leader":
        return "secondary" as const;
      default:
        return "outline" as const;
    }
  };

  const formatRole = (role: string) => {
    return role.split('_').map(word => 
      word.charAt(0).toUpperCase() + word.slice(1)
    ).join(' ');
  };

  if (teamsLoading || usersLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar 
        user={user} 
        teams={teams || []} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={setSelectedTeamId}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header onNewItem={() => {}} />
        
        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-6xl mx-auto space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-3xl font-bold text-foreground">Directory</h1>
                <p className="text-muted-foreground mt-1">
                  All users in your organization
                </p>
              </div>
              
              <div className="flex items-center space-x-2 text-muted-foreground">
                <Users className="h-5 w-5" />
                <span className="text-sm font-medium">
                  {filteredUsers.length} user{filteredUsers.length !== 1 ? 's' : ''}
                </span>
              </div>
            </div>

            {/* Search Bar */}
            <Card>
              <CardContent className="p-6">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by name, email, or role..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                    data-testid="input-search-users"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Users Grid */}
            {filteredUsers.length === 0 ? (
              <Card>
                <CardContent className="p-8">
                  <div className="text-center">
                    <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <h3 className="text-lg font-semibold text-foreground mb-2">
                      {searchQuery ? "No users found" : "No users yet"}
                    </h3>
                    <p className="text-muted-foreground">
                      {searchQuery 
                        ? "Try adjusting your search criteria" 
                        : "Users will appear here when they join your organization"
                      }
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredUsers.map((companyUser, index) => {
                  const isCurrentUser = companyUser.id === user?.id;
                  
                  return (
                    <Card key={companyUser.id} data-testid={`card-user-${index}`}>
                      <CardHeader className="pb-3">
                        <div className="flex items-center space-x-3">
                          <Avatar className="h-12 w-12">
                            <AvatarFallback className="text-sm font-medium">
                              {getUserInitials(companyUser.name)}
                            </AvatarFallback>
                          </Avatar>
                          
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center space-x-2">
                              <CardTitle className="text-lg font-semibold truncate" data-testid={`text-user-name-${index}`}>
                                {companyUser.name}
                              </CardTitle>
                              {isCurrentUser && (
                                <Badge variant="secondary" className="text-xs" data-testid={`badge-current-user-${index}`}>
                                  You
                                </Badge>
                              )}
                              {companyUser.role === "company_admin" && (
                                <Crown className="h-4 w-4 text-yellow-600" data-testid={`icon-admin-${index}`} />
                              )}
                            </div>
                            
                            <div className="flex items-center space-x-1 mt-1">
                              <Mail className="h-3 w-3 text-muted-foreground" />
                              <CardDescription className="truncate text-sm" data-testid={`text-user-email-${index}`}>
                                {companyUser.username}
                              </CardDescription>
                            </div>
                          </div>
                        </div>
                      </CardHeader>
                      
                      <CardContent className="pt-0">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <UserCheck className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm text-muted-foreground">Role</span>
                          </div>
                          
                          <Badge 
                            variant={getRoleBadgeVariant(companyUser.role || 'team_member')}
                            className="text-xs"
                            data-testid={`badge-user-role-${index}`}
                          >
                            {formatRole(companyUser.role || 'team_member')}
                          </Badge>
                        </div>
                        
                        {companyUser.createdAt && (
                          <div className="mt-3 pt-3 border-t border-border">
                            <div className="text-xs text-muted-foreground">
                              Joined {new Date(companyUser.createdAt).toLocaleDateString('en-US', {
                                year: 'numeric',
                                month: 'short',
                                day: 'numeric'
                              })}
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
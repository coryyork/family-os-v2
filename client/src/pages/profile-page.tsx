import { useState } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  ArrowLeft, 
  Mail, 
  Calendar, 
  Clock, 
  CheckSquare, 
  Bug, 
  Target,
  Timer,
  Users,
  Crown,
  Circle,
  User,
  Phone,
  BarChart3,
  Building2,
  GitBranch,
  AlertTriangle
} from "lucide-react";
import { Link } from "wouter";
import { Progress } from "@/components/ui/progress";
import { format, formatDistanceToNow } from "date-fns";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";

interface ProfileUser {
  id: string;
  name: string;
  username: string;
  role: string;
  createdAt: string;
  profilePhotoPath?: string;
  phoneNumber?: string;
  lastSeen?: string;
  lastLogin?: string;
}

interface UserStats {
  totalTodos: number;
  completedTodos: number;
  openIssues: number;
  totalTimeTracked: number; // in seconds
  teamsCount: number;
}

interface UserActivity {
  id: string;
  type: string;
  description: string;
  timestamp: string;
  todoTitle?: string;
  issueTitle?: string;
}

export default function ProfilePage() {
  const params = useParams();
  const [location] = useLocation();
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { teams, selectedTeamId, setSelectedTeamId } = useTeam();
  
  // Manual extraction since useParams() might not be working consistently
  const userId = params.userId || location.split('/').pop();

  // Get profile user data
  const { data: profileUser, isLoading: userLoading } = useQuery<ProfileUser>({
    queryKey: [`/api/users/${userId}`],
    enabled: !!userId,
  });

  // Get user statistics
  const { data: userStats } = useQuery<UserStats>({
    queryKey: [`/api/users/${userId}/stats`],
    enabled: !!userId,
  });

  // Get user's recent activity
  const { data: userActivity = [] } = useQuery<UserActivity[]>({
    queryKey: [`/api/users/${userId}/activity`],
    enabled: !!userId,
  });

  // Get user's assigned todos
  const { data: assignedTodos = [] } = useQuery<any[]>({
    queryKey: [`/api/users/${userId}/todos`],
    enabled: !!userId,
  });

  // Get user's teams
  const { data: userTeams = [] } = useQuery<any[]>({
    queryKey: [`/api/users/${userId}/teams`],
    enabled: !!userId,
  });

  // Get user's time tracking entries
  const { data: timeEntries = [] } = useQuery<any[]>({
    queryKey: [`/api/users/${userId}/time-entries`],
    enabled: !!userId,
  });

  // Get user's goals
  const { data: userGoals = [] } = useQuery<any[]>({
    queryKey: [`/api/users/${userId}/goals`],
    enabled: !!userId,
  });

  // Get user's issues
  const { data: userIssues = [] } = useQuery<any[]>({
    queryKey: [`/api/users/${userId}/issues`],
    enabled: !!userId,
  });

  // Get user's scorecard metrics
  const { data: userScorecardItems = [] } = useQuery<any[]>({
    queryKey: [`/api/users/${userId}/scorecard-line-items`],
    enabled: !!userId,
  });

  // Get org chart seats (filter for user's seats)
  const { data: allOrgChartSeats = [] } = useQuery<any[]>({
    queryKey: ["/api/org-chart/seats"],
    enabled: !!userId,
  });
  const userOrgChartSeats = allOrgChartSeats.filter((seat: any) => seat.assignedUserId === userId);

  // Get all process maps to find stages owned by user's seats
  const { data: processMaps = [] } = useQuery<any[]>({
    queryKey: ["/api/process-maps"],
    enabled: !!userId,
  });

  // Get process stages for all maps the user might own (via their seats)
  const userSeatIds = userOrgChartSeats.map((seat: any) => seat.id);

  const getUserInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const formatRole = (role: string) => {
    switch (role) {
      case 'company_admin': return 'Company Admin';
      case 'team_leader': return 'Team Leader';
      case 'team_member': return 'Team Member';
      default: return 'Member';
    }
  };

  const getRoleBadgeVariant = (role: string) => {
    switch (role) {
      case 'company_admin': return 'default' as const;
      case 'team_leader': return 'secondary' as const;
      default: return 'outline' as const;
    }
  };

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  };

  if (!userId) {
    return <div>User ID not provided</div>;
  }

  if (userLoading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="flex">
          <Sidebar 
            user={user!}
            teams={teams}
            selectedTeamId={selectedTeamId}
            onTeamChange={setSelectedTeamId}
          />
          <div className="flex-1 flex flex-col">
            <Header 
              teams={teams}
              selectedTeamId={selectedTeamId}
              onTeamChange={setSelectedTeamId}
            />
            <main className="flex-1 p-4 md:p-6">
              <div className="max-w-6xl mx-auto">
                <div className="text-center py-12">
                  <div className="animate-pulse space-y-4">
                    <div className="h-8 bg-muted rounded w-1/3 mx-auto"></div>
                    <div className="h-4 bg-muted rounded w-1/4 mx-auto"></div>
                  </div>
                </div>
              </div>
            </main>
          </div>
        </div>
      </div>
    );
  }

  if (!profileUser) {
    return (
      <div className="min-h-screen bg-background">
        <div className="flex">
          <Sidebar 
            user={user!}
            teams={teams}
            selectedTeamId={selectedTeamId}
            onTeamChange={setSelectedTeamId}
          />
          <div className="flex-1 flex flex-col">
            <Header 
              teams={teams}
              selectedTeamId={selectedTeamId}
              onTeamChange={setSelectedTeamId}
            />
            <main className="flex-1 p-4 md:p-6">
              <div className="max-w-6xl mx-auto">
                <div className="text-center py-12">
                  <h2 className="text-2xl font-bold text-muted-foreground mb-2">User Not Found</h2>
                  <p className="text-muted-foreground mb-4">The requested user profile could not be found.</p>
                  <Button onClick={() => setLocation("/directory")} variant="outline">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Directory
                  </Button>
                </div>
              </div>
            </main>
          </div>
        </div>
      </div>
    );
  }

  const isCurrentUser = profileUser.id === user?.id;

  return (
    <div className="min-h-screen bg-background">
      <div className="flex">
        <Sidebar 
          user={user!}
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={setSelectedTeamId}
        />
        <div className="flex-1 flex flex-col">
          <Header 
            teams={teams}
            selectedTeamId={selectedTeamId}
            onTeamChange={setSelectedTeamId}
          />
          <main className="flex-1 p-4 md:p-6">
            <div className="max-w-6xl mx-auto">
              {/* Back Button */}
              <div className="mb-6">
                <Button
                  variant="ghost"
                  onClick={() => setLocation("/directory")}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back to Directory
                </Button>
              </div>

              {/* Profile Header */}
              <Card className="mb-6">
                <CardContent className="p-4 md:p-6">
                  <div className="flex flex-col lg:flex-row lg:items-center gap-6 pt-8 lg:pt-0">
                    <Avatar className="h-24 w-24 mx-auto lg:mx-0">
                      <AvatarImage src={profileUser.profilePhotoPath} />
                      <AvatarFallback className="text-2xl font-medium">
                        {getUserInitials(profileUser.name)}
                      </AvatarFallback>
                    </Avatar>
                    
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h1 className="text-3xl font-bold">{profileUser.name}</h1>
                        {isCurrentUser && (
                          <Badge variant="secondary">You</Badge>
                        )}
                        {profileUser.role === "company_admin" && (
                          <Crown className="h-5 w-5 text-yellow-600" />
                        )}
                      </div>
                      
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <Mail className="h-4 w-4" />
                          <span>{profileUser.username}</span>
                        </div>
                        
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 text-muted-foreground" />
                          <Badge variant={getRoleBadgeVariant(profileUser.role)}>
                            {formatRole(profileUser.role)}
                          </Badge>
                        </div>
                        
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <Calendar className="h-4 w-4" />
                          <span>Joined {format(new Date(profileUser.createdAt), 'MMMM yyyy')}</span>
                        </div>
                        
                        {profileUser.phoneNumber && (
                          <div className="flex items-center gap-2 text-muted-foreground" data-testid="text-phone-number">
                            <Phone className="h-4 w-4" />
                            <span>{profileUser.phoneNumber}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Stats Cards */}
                    {userStats && (
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="text-center">
                          <div className="text-2xl font-bold text-primary">{userStats.completedTodos}</div>
                          <div className="text-xs text-muted-foreground">Completed</div>
                        </div>
                        <div className="text-center">
                          <div className="text-2xl font-bold text-orange-600">{userStats.totalTodos - userStats.completedTodos}</div>
                          <div className="text-xs text-muted-foreground">Active</div>
                        </div>
                        <div className="text-center">
                          <div className="text-2xl font-bold text-red-600">{userStats.openIssues}</div>
                          <div className="text-xs text-muted-foreground">Issues</div>
                        </div>
                        <div className="text-center">
                          <div className="text-2xl font-bold text-blue-600">{formatTime(userStats.totalTimeTracked)}</div>
                          <div className="text-xs text-muted-foreground">Time</div>
                        </div>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Content Tabs */}
              <Tabs defaultValue="overview" className="space-y-6">
                <TabsList className="flex w-full overflow-x-auto sm:grid sm:grid-cols-5">
                  <TabsTrigger value="overview" className="flex-shrink-0">Overview</TabsTrigger>
                  <TabsTrigger value="activity" className="flex-shrink-0">Activity</TabsTrigger>
                  <TabsTrigger value="work" className="flex-shrink-0">
                    <span className="sm:hidden">Work</span>
                    <span className="hidden sm:inline">Assigned Work</span>
                  </TabsTrigger>
                  <TabsTrigger value="timesheet" className="flex-shrink-0">Timesheet</TabsTrigger>
                  <TabsTrigger value="teams" className="flex-shrink-0">Teams</TabsTrigger>
                </TabsList>

                {/* Overview Tab */}
                <TabsContent value="overview" className="space-y-6">
                  <Card className="mb-0">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Mail className="h-5 w-5" />
                        Contact Details
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
                          <Mail className="h-5 w-5 text-primary flex-shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs text-muted-foreground">Email</p>
                            <a href={`mailto:${profileUser.username}`} className="text-sm font-medium truncate block hover:underline">
                              {profileUser.username}
                            </a>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
                          <Phone className="h-5 w-5 text-primary flex-shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs text-muted-foreground">Phone</p>
                            {profileUser.phoneNumber ? (
                              <a href={`tel:${profileUser.phoneNumber}`} className="text-sm font-medium truncate block hover:underline">
                                {profileUser.phoneNumber}
                              </a>
                            ) : (
                              <p className="text-sm text-muted-foreground italic">Not provided</p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
                          <Building2 className="h-5 w-5 text-primary flex-shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs text-muted-foreground">Role</p>
                            <p className="text-sm font-medium">{formatRole(profileUser.role)}</p>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <div className="grid lg:grid-cols-2 gap-6">
                    {/* Recent Activity */}
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Clock className="h-5 w-5" />
                          Recent Activity
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        {userActivity.length > 0 ? (
                          <div className="space-y-4">
                            {userActivity.slice(0, 5).map((activity) => (
                              <div key={activity.id} className="flex items-start gap-3 text-sm">
                                <div className="w-2 h-2 rounded-full bg-primary mt-2 flex-shrink-0" />
                                <div className="flex-1">
                                  <p className="text-foreground">{activity.description}</p>
                                  <p className="text-muted-foreground text-xs">
                                    {formatDistanceToNow(new Date(activity.timestamp), { addSuffix: true })}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-muted-foreground text-center py-4">No recent activity</p>
                        )}
                      </CardContent>
                    </Card>

                    {/* Quick Stats */}
                    <Card>
                      <CardHeader>
                        <CardTitle>Work Summary</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-4">
                          <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                            <div className="flex items-center gap-3">
                              <CheckSquare className="h-5 w-5 text-primary" />
                              <span>Total Todos</span>
                            </div>
                            <span className="font-medium">{userStats?.totalTodos || 0}</span>
                          </div>
                          
                          <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                            <div className="flex items-center gap-3">
                              <Bug className="h-5 w-5 text-red-600" />
                              <span>Open Issues</span>
                            </div>
                            <span className="font-medium">{userStats?.openIssues || 0}</span>
                          </div>
                          
                          <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                            <div className="flex items-center gap-3">
                              <Timer className="h-5 w-5 text-blue-600" />
                              <span>Time Tracked</span>
                            </div>
                            <span className="font-medium">{formatTime(userStats?.totalTimeTracked || 0)}</span>
                          </div>
                          
                          <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                            <div className="flex items-center gap-3">
                              <Users className="h-5 w-5 text-green-600" />
                              <span>Teams</span>
                            </div>
                            <span className="font-medium">{userStats?.teamsCount || 0}</span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </TabsContent>

                {/* Activity Tab */}
                <TabsContent value="activity">
                  <Card>
                    <CardHeader>
                      <CardTitle>Activity History</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {userActivity.length > 0 ? (
                        <div className="space-y-4">
                          {userActivity.map((activity) => (
                            <div key={activity.id} className="flex items-start gap-3 p-4 border rounded-lg">
                              <div className="w-3 h-3 rounded-full bg-primary mt-1 flex-shrink-0" />
                              <div className="flex-1">
                                <p className="font-medium">{activity.description}</p>
                                {activity.todoTitle && (
                                  <p className="text-sm text-muted-foreground">Todo: {activity.todoTitle}</p>
                                )}
                                {activity.issueTitle && (
                                  <p className="text-sm text-muted-foreground">Issue: {activity.issueTitle}</p>
                                )}
                                <p className="text-xs text-muted-foreground mt-1">
                                  {format(new Date(activity.timestamp), 'PPpp')}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-muted-foreground text-center py-8">No activity recorded</p>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>

                {/* Assigned Work Tab */}
                <TabsContent value="work">
                  <div className="space-y-6">
                    {/* Goals Section */}
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Target className="h-5 w-5" />
                          Goals
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        {userGoals.length > 0 ? (
                          <div className="space-y-4">
                            {userGoals.map((goal) => (
                              <Link key={goal.id} href={`/goals/${goal.id}`} className="block">
                                <div className="p-4 border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer">
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-4">
                                      <div className="w-12 h-12 bg-blue-500 bg-opacity-10 rounded-lg flex items-center justify-center">
                                        <Target className="h-6 w-6 text-blue-500" />
                                      </div>
                                      <div className="flex-1">
                                        <h4 className="font-medium text-foreground">{goal.title}</h4>
                                        {goal.description && (
                                          <p className="text-muted-foreground text-sm mt-1">{goal.description}</p>
                                        )}
                                        <div className="flex items-center gap-4 mt-2 text-sm text-muted-foreground">
                                          {goal.dueDate && (
                                            <span className="flex items-center gap-1">
                                              <Calendar className="h-3 w-3" />
                                              Due: {format(new Date(goal.dueDate), 'MMM dd, yyyy')}
                                            </span>
                                          )}
                                          <Badge variant="outline" className="text-xs">
                                            {goal.status === 'on_track' ? 'On Track' : 
                                             goal.status === 'at_risk' ? 'At Risk' : 
                                             goal.status === 'off_track' ? 'Off Track' : 
                                             goal.status === 'completed' ? 'Completed' : 'Unknown'}
                                          </Badge>
                                        </div>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-3">
                                      <Progress value={goal.progress || 0} className="w-24" />
                                      <span className="text-sm font-medium min-w-[40px]">
                                        {goal.progress || 0}%
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </Link>
                            ))}
                          </div>
                        ) : (
                          <div className="text-center py-8">
                            <Target className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                            <p className="text-muted-foreground">No goals assigned</p>
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    {/* Todos Section */}
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <CheckSquare className="h-5 w-5" />
                          Assigned Todos
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        {assignedTodos.length > 0 ? (
                          <div className="space-y-3">
                            {assignedTodos.map((todo) => (
                              <Link key={todo.id} href={`/todos/${todo.id}`} className="block">
                                <div className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer">
                                  <div className="flex items-center gap-3">
                                    <Circle className={`h-4 w-4 ${
                                      todo.status === 'completed' ? 'text-green-600' : 'text-muted-foreground'
                                    }`} />
                                    <div className="flex-1">
                                      <span className={todo.status === 'completed' ? 'line-through text-muted-foreground' : ''}>
                                        {todo.title}
                                      </span>
                                      {todo.dueDate && (
                                        <div className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                                          <Calendar className="h-3 w-3" />
                                          Due: {format(new Date(todo.dueDate), 'MMM dd, yyyy')}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {todo.priority && (
                                      <Badge 
                                        variant={
                                          todo.priority === '1' ? 'destructive' : 
                                          todo.priority === '2' ? 'default' : 
                                          'secondary'
                                        }
                                        className="text-xs"
                                      >
                                        {todo.priority === '1' ? 'High' : 
                                         todo.priority === '2' ? 'Med' : 'Low'}
                                      </Badge>
                                    )}
                                    <Badge variant={todo.status === 'completed' ? 'default' : 'secondary'}>
                                      {todo.status === 'completed' ? 'Completed' : 
                                       todo.status === 'in_progress' ? 'In Progress' :
                                       todo.status === 'blocked' ? 'Blocked' :
                                       todo.status === 'on_hold' ? 'On Hold' : 'Active'}
                                    </Badge>
                                  </div>
                                </div>
                              </Link>
                            ))}
                          </div>
                        ) : (
                          <div className="text-center py-8">
                            <CheckSquare className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                            <p className="text-muted-foreground">No assigned todos</p>
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    {/* Issues Section */}
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <AlertTriangle className="h-5 w-5" />
                          Assigned Issues
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        {userIssues.length > 0 ? (
                          <div className="space-y-3">
                            {userIssues.map((issue: any) => (
                              <Link key={issue.id} href={`/issues/${issue.id}`} className="block">
                                <div className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer">
                                  <div className="flex items-center gap-3">
                                    <AlertTriangle className={`h-4 w-4 ${
                                      issue.priority === 'critical' ? 'text-red-600' :
                                      issue.priority === 'high' ? 'text-orange-500' :
                                      issue.priority === 'medium' ? 'text-yellow-500' : 'text-green-500'
                                    }`} />
                                    <div className="flex-1">
                                      <span className={issue.status === 'resolved' ? 'line-through text-muted-foreground' : ''}>
                                        {issue.title}
                                      </span>
                                      {issue.teamName && (
                                        <div className="text-xs text-muted-foreground mt-1">
                                          Team: {issue.teamName}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <Badge 
                                      variant={
                                        issue.priority === 'critical' ? 'destructive' : 
                                        issue.priority === 'high' ? 'default' : 
                                        'secondary'
                                      }
                                      className="text-xs"
                                    >
                                      {issue.priority?.charAt(0).toUpperCase() + issue.priority?.slice(1) || 'Medium'}
                                    </Badge>
                                    <Badge variant={issue.status === 'resolved' ? 'default' : 'secondary'}>
                                      {issue.status === 'resolved' ? 'Resolved' : 
                                       issue.status === 'in_progress' ? 'In Progress' :
                                       issue.status === 'cancelled' ? 'Cancelled' : 'Open'}
                                    </Badge>
                                  </div>
                                </div>
                              </Link>
                            ))}
                          </div>
                        ) : (
                          <div className="text-center py-8">
                            <AlertTriangle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                            <p className="text-muted-foreground">No assigned issues</p>
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    {/* Accountability Seats (Org Chart) Section */}
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Building2 className="h-5 w-5" />
                          Accountability Seats
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        {userOrgChartSeats.length > 0 ? (
                          <div className="space-y-3">
                            {userOrgChartSeats.map((seat: any) => (
                              <div key={seat.id} className="flex items-center justify-between p-3 border rounded-lg">
                                <div className="flex items-center gap-3">
                                  <Building2 className="h-4 w-4 text-primary" />
                                  <div className="flex-1">
                                    <span className="font-medium">{seat.title}</span>
                                    {seat.roles && seat.roles.length > 0 && (
                                      <div className="text-xs text-muted-foreground mt-1">
                                        Roles: {seat.roles.map((r: any) => r.name).join(', ')}
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <Badge variant="outline">Seat Holder</Badge>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-center py-8">
                            <Building2 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                            <p className="text-muted-foreground">No accountability seats assigned</p>
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    {/* Scorecard Metrics Section */}
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <BarChart3 className="h-5 w-5" />
                          Scorecard Metrics
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        {userScorecardItems.length > 0 ? (
                          <div className="space-y-3">
                            {userScorecardItems.map((item: any) => (
                              <div key={item.id} className="flex items-center justify-between p-3 border rounded-lg">
                                <div className="flex items-center gap-3">
                                  <BarChart3 className="h-4 w-4 text-blue-500" />
                                  <div className="flex-1">
                                    <span className="font-medium">{item.name}</span>
                                    {item.description && (
                                      <div className="text-xs text-muted-foreground mt-1">{item.description}</div>
                                    )}
                                    <div className="text-xs text-muted-foreground mt-1">
                                      Goal: {item.goalOperator === 'gte' ? '≥' : item.goalOperator === 'lte' ? '≤' : '='} {item.goalValue}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  {item.latestEntry && (
                                    <span className={`text-sm font-medium ${
                                      item.latestEntry.value >= item.goalValue ? 'text-green-600' : 'text-red-600'
                                    }`}>
                                      {item.latestEntry.value}
                                    </span>
                                  )}
                                  <Badge variant="outline">{item.frequency || 'Weekly'}</Badge>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-center py-8">
                            <BarChart3 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                            <p className="text-muted-foreground">No scorecard metrics owned</p>
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    {/* Process Map Steps Section */}
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <GitBranch className="h-5 w-5" />
                          Process Map Stages Owned
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        {processMaps.length > 0 ? (
                          <div className="space-y-3">
                            {processMaps.flatMap((processMap: any) => 
                              (processMap.stages || [])
                                .filter((stage: any) => userSeatIds.includes(stage.seatId))
                                .map((stage: any) => (
                                  <div key={stage.id} className="flex items-center justify-between p-3 border rounded-lg">
                                    <div className="flex items-center gap-3">
                                      <GitBranch className="h-4 w-4 text-purple-500" />
                                      <div className="flex-1">
                                        <span className="font-medium">{stage.name}</span>
                                        <div className="text-xs text-muted-foreground mt-1">
                                          Process: {processMap.name}
                                        </div>
                                        {stage.slaValue && stage.slaUnit && (
                                          <div className="text-xs text-muted-foreground">
                                            SLA: {stage.slaValue} {stage.slaUnit}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                    <Badge variant="outline">Stage {stage.stageOrder + 1}</Badge>
                                  </div>
                                ))
                            )}
                            {processMaps.flatMap((pm: any) => 
                              (pm.stages || []).filter((s: any) => userSeatIds.includes(s.seatId))
                            ).length === 0 && (
                              <div className="text-center py-8">
                                <GitBranch className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                                <p className="text-muted-foreground">No process map stages owned</p>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="text-center py-8">
                            <GitBranch className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                            <p className="text-muted-foreground">No process maps available</p>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                </TabsContent>

                {/* Timesheet Tab */}
                <TabsContent value="timesheet">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Clock className="h-5 w-5" />
                        Time Tracking Records
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      {timeEntries.length > 0 ? (
                        <div className="space-y-4">
                          {/* Total Time Summary */}
                          <div className="bg-muted/50 rounded-lg p-4 mb-6">
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-medium">Total Time Tracked</span>
                              <span className="text-lg font-bold text-primary">
                                {formatTime(timeEntries.reduce((total, entry) => {
                                  return total + (entry.duration || 0);
                                }, 0))}
                              </span>
                            </div>
                          </div>

                          {/* Time Entries Table */}
                          <div className="rounded-lg border">
                            <div className="overflow-x-auto">
                              <table className="w-full">
                                <thead className="border-b bg-muted/50">
                                  <tr>
                                    <th className="px-4 py-3 text-left text-sm font-medium">Todo</th>
                                    <th className="px-4 py-3 text-left text-sm font-medium">Description</th>
                                    <th className="px-4 py-3 text-left text-sm font-medium">Start Time</th>
                                    <th className="px-4 py-3 text-left text-sm font-medium">Duration</th>
                                    <th className="px-4 py-3 text-left text-sm font-medium">Status</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y">
                                  {timeEntries.map((entry) => (
                                    <tr key={entry.id} className="hover:bg-muted/25">
                                      <td className="px-4 py-3">
                                        <div>
                                          <div className="font-medium text-sm">
                                            {entry.todo?.title || 'Unknown Todo'}
                                          </div>
                                        </div>
                                      </td>
                                      <td className="px-4 py-3">
                                        <span className="text-sm text-muted-foreground">
                                          {entry.description || 'No description'}
                                        </span>
                                      </td>
                                      <td className="px-4 py-3">
                                        <div className="text-sm">
                                          <div>{format(new Date(entry.startTime), 'MMM dd, yyyy')}</div>
                                          <div className="text-muted-foreground">
                                            {format(new Date(entry.startTime), 'h:mm a')}
                                          </div>
                                        </div>
                                      </td>
                                      <td className="px-4 py-3">
                                        <span className="font-mono text-sm">
                                          {entry.duration ? formatTime(entry.duration) : '-'}
                                        </span>
                                      </td>
                                      <td className="px-4 py-3">
                                        <Badge variant={entry.isRunning ? 'default' : 'secondary'}>
                                          {entry.isRunning ? 'Running' : 'Completed'}
                                        </Badge>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center py-12">
                          <Clock className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                          <p className="text-muted-foreground">No time tracking entries found</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>

                {/* Teams Tab */}
                <TabsContent value="teams">
                  <Card>
                    <CardHeader>
                      <CardTitle>Team Memberships</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {userTeams.length > 0 ? (
                        <div className="space-y-3">
                          {userTeams.map((team) => (
                            <div key={team.id} className="flex items-center justify-between p-4 border rounded-lg">
                              <div>
                                <h3 className="font-medium">{team.name}</h3>
                                {team.description && (
                                  <p className="text-sm text-muted-foreground mt-1">{team.description}</p>
                                )}
                              </div>
                              <Badge variant={team.leaderId === profileUser.id ? 'default' : 'secondary'}>
                                {team.leaderId === profileUser.id ? 'Leader' : 'Member'}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-muted-foreground text-center py-8">Not a member of any teams</p>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
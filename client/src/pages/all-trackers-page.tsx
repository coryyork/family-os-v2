import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { 
  Clock, 
  Users, 
  Timer, 
  PlayCircle,
  Pause,
  ArrowUpDown,
  ChevronDown,
  ChevronUp
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format, parseISO, formatDistanceToNow } from "date-fns";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Link } from "wouter";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

interface ActiveTimer {
  id: string;
  todoId: string;
  todoTitle: string;
  startTime: string;
  description?: string;
  isRunning: boolean;
  isPaused?: boolean;
  pausedAt?: string;
  pausedDuration?: number;
  userId: string;
  userName: string;
  userAvatar?: string;
}

interface TimeEntry {
  id: string;
  todoId: string;
  userId: string;
  startTime: string;
  endTime?: string;
  duration?: number;
  description?: string;
  isRunning: boolean;
  isPaused?: boolean;
  pausedAt?: string;
  pausedDuration?: number;
  user?: {
    id: string;
    name: string;
  };
  todo?: {
    title: string;
  };
}

export default function AllTrackersPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, handleTeamChange } = useTeam();
  const [currentTime, setCurrentTime] = useState(new Date());
  const [activeTimersOpen, setActiveTimersOpen] = useState(true);
  const [sorting, setSorting] = useState({
    sortBy: 'startTime',
    sortOrder: 'desc' as 'asc' | 'desc',
  });

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const isAdmin = user?.role === 'company_admin' || user?.role === 'super_admin';
  
  const { data: allActiveTimers = [], isLoading: activeTimersLoading } = useQuery<ActiveTimer[]>({
    queryKey: ['/api/timesheets/active-timers'],
    enabled: isAdmin,
    refetchInterval: 10000,
  });

  const queryParams = new URLSearchParams();
  queryParams.set('sortBy', sorting.sortBy);
  queryParams.set('sortOrder', sorting.sortOrder);
  const timesheetsUrl = `/api/timesheets?${queryParams.toString()}`;

  const { data: timeEntries = [], isLoading: entriesLoading } = useQuery<TimeEntry[]>({
    queryKey: [timesheetsUrl],
    enabled: isAdmin,
    refetchInterval: 30000,
  });

  const calculateDuration = (timer: ActiveTimer | TimeEntry) => {
    const start = new Date(timer.startTime);
    let diff = Math.floor((currentTime.getTime() - start.getTime()) / 1000);
    
    if ('pausedDuration' in timer && timer.pausedDuration) {
      diff -= timer.pausedDuration;
    }
    
    if ('isPaused' in timer && timer.isPaused && 'pausedAt' in timer && timer.pausedAt) {
      const pausedTime = Math.floor((currentTime.getTime() - new Date(timer.pausedAt).getTime()) / 1000);
      diff -= pausedTime;
    }
    
    const hours = Math.floor(diff / 3600);
    const minutes = Math.floor((diff % 3600) / 60);
    const seconds = diff % 60;
    
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const formatTime = (seconds: number | undefined) => {
    if (!seconds) return '0m';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  };

  const handleSortChange = (newSortBy: string) => {
    setSorting(prev => ({
      sortBy: newSortBy,
      sortOrder: prev.sortBy === newSortBy && prev.sortOrder === 'asc' ? 'desc' : 'asc',
    }));
  };

  const getSortIcon = (columnKey: string) => {
    if (sorting.sortBy !== columnKey) return <ArrowUpDown className="h-4 w-4" />;
    return sorting.sortOrder === 'asc' ? <ArrowUpDown className="h-4 w-4" /> : <ArrowUpDown className="h-4 w-4 rotate-180" />;
  };

  if (user?.role !== 'company_admin' && user?.role !== 'super_admin') {
    return (
      <div className="flex h-screen overflow-hidden bg-background">
        <Sidebar 
          user={user} 
          teams={teams || []} 
          selectedTeamId={selectedTeamId || ''} 
          onTeamChange={handleTeamChange}
        />
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header 
            teams={teams || []}
            selectedTeamId={selectedTeamId || ''}
            onTeamChange={handleTeamChange}
          />
          <main className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="text-center py-12">
              <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h2 className="text-xl font-semibold mb-2">Access Denied</h2>
              <p className="text-muted-foreground">
                This page is only available to company administrators.
              </p>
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
        selectedTeamId={selectedTeamId || ''} 
        onTeamChange={handleTeamChange}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          teams={teams || []}
          selectedTeamId={selectedTeamId || ''}
          onTeamChange={handleTeamChange}
        />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold">All Time Trackers</h1>
              <p className="text-muted-foreground">
                View all active timers and time entries across the organization
              </p>
            </div>
          </div>

          <Collapsible open={activeTimersOpen} onOpenChange={setActiveTimersOpen}>
            <Card>
              <CollapsibleTrigger asChild>
                <CardHeader className="cursor-pointer hover:bg-muted/50 transition-colors">
                  <CardTitle className="flex items-center gap-2">
                    <PlayCircle className="h-5 w-5 text-green-500" />
                    Active Timers
                    <Badge variant="default" className="ml-2 bg-green-600">
                      {allActiveTimers.length} running
                    </Badge>
                    <div className="ml-auto">
                      {activeTimersOpen ? (
                        <ChevronUp className="h-5 w-5 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="h-5 w-5 text-muted-foreground" />
                      )}
                    </div>
                  </CardTitle>
                </CardHeader>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <CardContent>
                  {activeTimersLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                    </div>
                  ) : allActiveTimers.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {allActiveTimers.map((timer) => (
                        <Link 
                          key={timer.id} 
                          href={`/todos/${timer.todoId}`}
                          className="block"
                        >
                          <div 
                            className={cn(
                              "p-4 rounded-lg border transition-all cursor-pointer hover:shadow-md",
                              timer.isPaused 
                                ? "bg-yellow-50/80 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800"
                                : "bg-gradient-to-r from-green-50/80 to-blue-50/80 dark:from-green-900/20 dark:to-blue-900/20 border-green-200/50 dark:border-green-800/30"
                            )}
                            data-testid={`active-timer-card-${timer.id}`}
                          >
                            <div className="flex items-center gap-3 mb-3">
                              <Avatar className="h-10 w-10">
                                <AvatarImage src={`/api/avatar/${timer.userId}`} alt={timer.userName} />
                                <AvatarFallback className="bg-primary/10 text-primary font-medium">
                                  {timer.userName?.charAt(0).toUpperCase() || '?'}
                                </AvatarFallback>
                              </Avatar>
                              <div className="flex-1 min-w-0">
                                <p className="font-medium text-sm truncate">{timer.userName}</p>
                                <div className="flex items-center gap-1">
                                  <div className={cn(
                                    "w-2 h-2 rounded-full",
                                    timer.isPaused ? "bg-yellow-500" : "bg-green-500 animate-pulse"
                                  )} />
                                  <span className="text-xs text-muted-foreground">
                                    {timer.isPaused ? 'Paused' : 'Running'}
                                  </span>
                                </div>
                              </div>
                              {timer.isPaused ? (
                                <Pause className="h-5 w-5 text-yellow-600" />
                              ) : (
                                <PlayCircle className="h-5 w-5 text-green-600" />
                              )}
                            </div>
                            
                            <div className="space-y-2">
                              <p className="text-sm font-medium line-clamp-2">{timer.todoTitle}</p>
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1 text-muted-foreground">
                                  <Clock className="h-3.5 w-3.5" />
                                  <span className="text-xs">
                                    Started {formatDistanceToNow(new Date(timer.startTime), { addSuffix: true })}
                                  </span>
                                </div>
                                <span className="text-lg font-mono font-semibold text-green-700 dark:text-green-300 tabular-nums">
                                  {calculateDuration(timer)}
                                </span>
                              </div>
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8">
                      <Timer className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                      <p className="text-muted-foreground">No active timers at the moment</p>
                    </div>
                  )}
                </CardContent>
              </CollapsibleContent>
            </Card>
          </Collapsible>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5" />
                All Time Entries
                {timeEntries.length > 0 && (
                  <Badge variant="secondary" className="ml-auto">
                    {timeEntries.length} entries
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {entriesLoading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                </div>
              ) : timeEntries.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="border-b">
                      <tr>
                        <th className="px-4 py-3 text-left">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => handleSortChange('userName')}
                            className="h-auto p-0 font-medium"
                            data-testid="sort-user"
                          >
                            User {getSortIcon('userName')}
                          </Button>
                        </th>
                        <th className="px-4 py-3 text-left">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => handleSortChange('startTime')}
                            className="h-auto p-0 font-medium"
                            data-testid="sort-start-time"
                          >
                            Start Time {getSortIcon('startTime')}
                          </Button>
                        </th>
                        <th className="px-4 py-3 text-left hidden md:table-cell">Todo</th>
                        <th className="px-4 py-3 text-left hidden lg:table-cell">Description</th>
                        <th className="px-4 py-3 text-left">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => handleSortChange('duration')}
                            className="h-auto p-0 font-medium"
                            data-testid="sort-duration"
                          >
                            Duration {getSortIcon('duration')}
                          </Button>
                        </th>
                        <th className="px-4 py-3 text-left">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {timeEntries.map((entry) => (
                        <tr key={entry.id} className="hover:bg-muted/25">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <Avatar className="h-8 w-8">
                                <AvatarImage src={`/api/avatar/${entry.userId}`} alt={entry.user?.name} />
                                <AvatarFallback className="bg-primary/10 text-primary text-xs">
                                  {entry.user?.name?.charAt(0).toUpperCase() || '?'}
                                </AvatarFallback>
                              </Avatar>
                              <span className="font-medium">{entry.user?.name || 'Unknown'}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-sm">
                              <div>{format(parseISO(entry.startTime), 'MMM dd, yyyy')}</div>
                              <div className="text-muted-foreground">
                                {format(parseISO(entry.startTime), 'h:mm a')}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 hidden md:table-cell">
                            <Link href={`/todos/${entry.todoId}`} className="hover:underline">
                              <span className="font-medium text-sm line-clamp-1">
                                {entry.todo?.title || 'Unknown Todo'}
                              </span>
                            </Link>
                          </td>
                          <td className="px-4 py-3 hidden lg:table-cell">
                            <div className="text-sm text-muted-foreground max-w-xs truncate">
                              {entry.description || 'No description'}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-mono text-sm font-medium">
                              {entry.isRunning ? (
                                <span className="text-green-600 dark:text-green-400">
                                  {calculateDuration(entry)}
                                </span>
                              ) : (
                                formatTime(entry.duration)
                              )}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <Badge 
                              variant={entry.isRunning ? 'default' : 'secondary'}
                              className={entry.isRunning ? 'bg-green-600' : ''}
                            >
                              {entry.isRunning ? (
                                entry.isPaused ? 'Paused' : 'Running'
                              ) : 'Completed'}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-12">
                  <Clock className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">No time entries found</p>
                </div>
              )}
            </CardContent>
          </Card>
        </main>
      </div>
    </div>
  );
}

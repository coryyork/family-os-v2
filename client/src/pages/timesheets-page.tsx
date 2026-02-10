import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import type { DateRange } from "react-day-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { 
  Clock, 
  Calendar as CalendarIcon, 
  Filter, 
  Download, 
  Timer, 
  TrendingUp,
  ArrowUpDown,
  ChevronDown 
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";

interface TimeEntry {
  id: string;
  todoId: string;
  userId: string;
  startTime: string;
  endTime?: string;
  duration?: number;
  description?: string;
  isRunning: boolean;
  user?: {
    name: string;
  };
  todo?: {
    title: string;
  };
}

interface TimesheetAnalytics {
  totalEntries: number;
  totalDuration: number;
  averageDuration: number;
  activeTimers: number;
  topUsers: Array<{ name: string; duration: number; entryCount: number; }>;
  dailyBreakdown: Array<{ date: string; duration: number; entryCount: number; }>;
}

export default function TimesheetsPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  
  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
  });
  
  const [sorting, setSorting] = useState({
    sortBy: 'startTime',
    sortOrder: 'desc' as 'asc' | 'desc',
  });
  
  const [showFilters, setShowFilters] = useState(false);
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);

  const queryParams = new URLSearchParams();
  if (user?.id) queryParams.set('userId', user.id);
  if (filters.startDate) queryParams.set('startDate', filters.startDate);
  if (filters.endDate) queryParams.set('endDate', filters.endDate);
  queryParams.set('sortBy', sorting.sortBy);
  queryParams.set('sortOrder', sorting.sortOrder);
  
  const timesheetsUrl = `/api/timesheets?${queryParams.toString()}`;

  const { data: timeEntries = [], isLoading } = useQuery<TimeEntry[]>({
    queryKey: ['/api/timesheets', user?.id, filters.startDate, filters.endDate, sorting.sortBy, sorting.sortOrder],
    queryFn: () => fetch(timesheetsUrl, { credentials: 'include' }).then(r => r.json()),
    enabled: !!user?.id,
    refetchInterval: 30000,
  });

  const analyticsParams = new URLSearchParams();
  if (user?.id) analyticsParams.set('userId', user.id);
  if (filters.startDate) analyticsParams.set('startDate', filters.startDate);
  if (filters.endDate) analyticsParams.set('endDate', filters.endDate);
  
  const analyticsUrl = `/api/timesheets/analytics?${analyticsParams.toString()}`;

  const { data: analytics } = useQuery<TimesheetAnalytics>({
    queryKey: ['/api/timesheets/analytics', user?.id, filters.startDate, filters.endDate],
    queryFn: () => fetch(analyticsUrl, { credentials: 'include' }).then(r => r.json()),
    enabled: !!user?.id,
    refetchInterval: 60000,
  });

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

  const handleDateRangeChange = (range: DateRange | undefined) => {
    setDateRange(range);
    setFilters(prev => ({
      ...prev,
      startDate: range?.from ? range.from.toISOString().split('T')[0] : '',
      endDate: range?.to ? range.to.toISOString().split('T')[0] : '',
    }));
  };

  const clearFilters = () => {
    setFilters({ startDate: '', endDate: '' });
    setDateRange(undefined);
  };

  const getSortIcon = (columnKey: string) => {
    if (sorting.sortBy !== columnKey) return <ArrowUpDown className="h-4 w-4" />;
    return sorting.sortOrder === 'asc' ? <ArrowUpDown className="h-4 w-4" /> : <ArrowUpDown className="h-4 w-4 rotate-180" />;
  };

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
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold">Timesheets</h1>
              <p className="text-muted-foreground">
                Your tracked time entries
              </p>
            </div>
            
            <div className="flex items-center gap-2">
              <Button 
                variant="outline" 
                size="sm"
                onClick={() => setShowFilters(!showFilters)}
                className="gap-2"
                data-testid="button-toggle-filters"
              >
                <Filter className="h-4 w-4" />
                Filters
                <ChevronDown className={cn("h-4 w-4 transition-transform", showFilters && "rotate-180")} />
              </Button>
              
              <Button variant="outline" size="sm" className="gap-2" data-testid="button-export">
                <Download className="h-4 w-4" />
                Export
              </Button>
            </div>
          </div>

          {/* Analytics Cards */}
          {analytics && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Total Entries</CardTitle>
                  <Clock className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{analytics.totalEntries.toLocaleString()}</div>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Total Duration</CardTitle>
                  <Timer className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{formatTime(analytics.totalDuration)}</div>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Average Entry</CardTitle>
                  <TrendingUp className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{formatTime(analytics.averageDuration)}</div>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Active Timers</CardTitle>
                  <Clock className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-green-600">{analytics.activeTimers}</div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Filters */}
          {showFilters && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Filters</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Date Range */}
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Date Range</label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full justify-start text-left font-normal",
                            !dateRange?.from && "text-muted-foreground"
                          )}
                          data-testid="button-date-range"
                        >
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {dateRange?.from ? (
                            dateRange.to ? (
                              <>
                                {format(dateRange.from, "LLL dd, y")} -{" "}
                                {format(dateRange.to, "LLL dd, y")}
                              </>
                            ) : (
                              format(dateRange.from, "LLL dd, y")
                            )
                          ) : (
                            <span>Pick a date range</span>
                          )}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          initialFocus
                          mode="range"
                          defaultMonth={dateRange?.from}
                          selected={dateRange}
                          onSelect={handleDateRangeChange}
                          numberOfMonths={2}
                        />
                      </PopoverContent>
                    </Popover>
                  </div>

                  {/* Clear Filters */}
                  <div className="space-y-2 flex items-end">
                    <Button 
                      variant="outline" 
                      onClick={clearFilters}
                      data-testid="button-clear-filters"
                    >
                      Clear Filters
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Timesheets Table */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5" />
                Time Entries
                {timeEntries.length > 0 && (
                  <Badge variant="secondary" className="ml-auto">
                    {timeEntries.length} entries
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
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
                            onClick={() => handleSortChange('startTime')}
                            className="h-auto p-0 font-medium"
                            data-testid="sort-start-time"
                          >
                            Start Time {getSortIcon('startTime')}
                          </Button>
                        </th>
                        <th className="px-4 py-3 text-left">Todo</th>
                        <th className="px-4 py-3 text-left">Description</th>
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
                            <div className="text-sm">
                              <div>{format(parseISO(entry.startTime), 'MMM dd, yyyy')}</div>
                              <div className="text-muted-foreground">
                                {format(parseISO(entry.startTime), 'h:mm a')}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-sm">
                              {entry.todo?.title || 'Unknown Todo'}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-sm text-muted-foreground max-w-xs truncate">
                              {entry.description || 'No description'}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-mono text-sm font-medium">
                              {formatTime(entry.duration)}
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
              ) : (
                <div className="text-center py-12">
                  <Clock className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">No time entries found</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Try adjusting your filters or date range
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Daily Breakdown */}
          {analytics && analytics.dailyBreakdown.length > 0 && (
            <div className="grid grid-cols-1 gap-6">
              <Card>
                  <CardHeader>
                    <CardTitle>Recent Activity</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      {analytics.dailyBreakdown.slice(-7).map((day) => (
                        <div key={day.date} className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium">
                              {format(parseISO(day.date), 'MMM dd')}
                            </span>
                          </div>
                          <div className="text-right">
                            <div className="text-sm font-medium">{formatTime(day.duration)}</div>
                            <div className="text-xs text-muted-foreground">
                              {day.entryCount} entries
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
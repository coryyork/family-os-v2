import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useQuery } from "@tanstack/react-query";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, BarChart3, TrendingUp, RefreshCw } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";

type InsightTab = "rocks" | "meetings" | "todos" | "issues";
type TeamFilter = "all" | string;
type TypeFilter = "all" | string;
type TimePeriodFilter = "current_quarter" | "this_month" | "last_30_days" | "this_year";

interface RockStats {
  totalRocks: number;
  onTrack: number;
  offTrack: number;
  completed: number;
  cancelled: number;
  completionRate: number;
}

interface MilestoneProgress {
  totalMilestones: number;
  completedMilestones: number;
  remainingMilestones: number;
  completionPercent: number;
  progressData: Array<{ date: string; actual: number; target: number }>;
}

export default function InsightsPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const [activeTab, setActiveTab] = useState<InsightTab>("rocks");
  const [teamFilter, setTeamFilter] = useState<TeamFilter>("all");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [timePeriodFilter, setTimePeriodFilter] = useState<TimePeriodFilter>("current_quarter");

  // Build query strings for API calls
  const rocksQueryParams = new URLSearchParams();
  if (teamFilter && teamFilter !== 'all') rocksQueryParams.set('teamId', teamFilter);
  if (timePeriodFilter) rocksQueryParams.set('timePeriod', timePeriodFilter);
  const rocksQueryString = rocksQueryParams.toString();
  const rocksUrl = `/api/insights/rocks${rocksQueryString ? `?${rocksQueryString}` : ''}`;

  const milestonesQueryParams = new URLSearchParams();
  if (teamFilter && teamFilter !== 'all') milestonesQueryParams.set('teamId', teamFilter);
  if (timePeriodFilter) milestonesQueryParams.set('timePeriod', timePeriodFilter);
  const milestonesQueryString = milestonesQueryParams.toString();
  const milestonesUrl = `/api/insights/milestones${milestonesQueryString ? `?${milestonesQueryString}` : ''}`;

  const { data: rockStats, isLoading: rocksLoading, refetch: refetchRocks } = useQuery<RockStats>({
    queryKey: [rocksUrl],
  });

  const { data: milestoneProgress, isLoading: milestonesLoading, refetch: refetchMilestones } = useQuery<MilestoneProgress>({
    queryKey: [milestonesUrl],
  });

  const handleRefresh = () => {
    refetchRocks();
    refetchMilestones();
  };

  const rockProgressData = rockStats || {
    completionRate: 0,
    totalRocks: 0,
    onTrack: 0,
    offTrack: 0,
    completed: 0,
    cancelled: 0,
  };

  const pieChartData = [
    { name: "On-track", value: rockProgressData.onTrack, color: "#06b6d4" },
    { name: "Off-track", value: rockProgressData.offTrack, color: "#ef4444" },
    { name: "Complete", value: rockProgressData.completed, color: "#10b981" },
    { name: "Canceled", value: rockProgressData.cancelled, color: "#6b7280" },
  ];

  const hasRockData = pieChartData.some(item => item.value > 0);

  const tabs: { id: InsightTab; label: string }[] = [
    { id: "rocks", label: "Rocks" },
    { id: "meetings", label: "Meetings" },
    { id: "todos", label: "To-Dos" },
    { id: "issues", label: "Issues" },
  ];

  return (
    <div className="flex h-screen bg-background">
      <Sidebar user={user} teams={teams} selectedTeamId={selectedTeamId} onTeamChange={handleTeamChange} />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header user={user} teams={teams} selectedTeamId={selectedTeamId} onTeamChange={handleTeamChange} />
        
        <main className="flex-1 overflow-auto">
          <div className="p-6 space-y-6">
            <div className="flex items-start justify-between">
              <div>
                <h1 className="text-3xl font-bold text-foreground">Insights</h1>
                <p className="text-muted-foreground mt-1">
                  Explore, analyze, and act on insights to drive data-driven decisions across your organization.
                </p>
              </div>
              <Button className="bg-orange-500 hover:bg-orange-600 text-white" data-testid="button-create-insight">
                <Plus className="w-4 h-4" />
                Create
              </Button>
            </div>

            <div className="border-b border-border">
              <div className="flex space-x-6">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`pb-3 px-1 text-sm font-medium border-b-2 transition-colors ${
                      activeTab === tab.id
                        ? "border-foreground text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                    data-testid={`tab-${tab.id}`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 items-center">
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-muted-foreground">Team:</label>
                <Select value={teamFilter} onValueChange={(value) => setTeamFilter(value as TeamFilter)}>
                  <SelectTrigger className="w-32" data-testid="select-team-filter">
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {teams.map((team) => (
                      <SelectItem key={team.id} value={team.id} data-testid={`team-filter-${team.id}`}>
                        {team.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-muted-foreground">Type:</label>
                <Select value={typeFilter} onValueChange={(value) => setTypeFilter(value as TypeFilter)}>
                  <SelectTrigger className="w-32" data-testid="select-type-filter">
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="overdue">Overdue</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-muted-foreground">Time Period:</label>
                <Select value={timePeriodFilter} onValueChange={(value) => setTimePeriodFilter(value as TimePeriodFilter)}>
                  <SelectTrigger className="w-40" data-testid="select-time-period-filter">
                    <SelectValue placeholder="Current Quarter" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="current_quarter">Current Quarter</SelectItem>
                    <SelectItem value="this_month">This Month</SelectItem>
                    <SelectItem value="last_30_days">Last 30 Days</SelectItem>
                    <SelectItem value="this_year">This Year</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <Button variant="outline" size="sm" className="ml-auto gap-2" onClick={handleRefresh} data-testid="button-refresh-insights">
                <RefreshCw className="w-4 h-4" />
                Refresh
              </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="hover:shadow-lg transition-shadow" data-testid="card-rock-progress">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <BarChart3 className="w-4 h-4" />
                    Rock progress
                  </CardTitle>
                  <button className="text-xs text-muted-foreground hover:text-foreground transition-colors" data-testid="button-expand-rock-details">
                    Expand details →
                  </button>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground mb-6">
                    Rock progress and delays, based on due dates.
                  </p>
                  
                  {rocksLoading ? (
                    <div className="flex justify-center mb-6">
                      <Skeleton className="w-48 h-48 rounded-full" />
                    </div>
                  ) : !hasRockData ? (
                    <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                      <BarChart3 className="w-12 h-12 mb-4 opacity-50" />
                      <p className="text-sm">No rocks found for the selected filters</p>
                      <p className="text-xs mt-1">Create goals to see rock progress insights</p>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-center mb-6">
                        <div className="relative w-48 h-48">
                          <ResponsiveContainer width={200} height={200}>
                            <PieChart>
                              <Pie
                                data={pieChartData}
                                cx={100}
                                cy={100}
                                innerRadius={60}
                                outerRadius={90}
                                startAngle={90}
                                endAngle={450}
                                dataKey="value"
                              >
                                {pieChartData.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                              </Pie>
                            </PieChart>
                          </ResponsiveContainer>
                          <div className="absolute inset-0 flex items-center justify-center">
                            <div className="text-center">
                              <p className="text-3xl font-bold text-foreground">{rockProgressData.completionRate}%</p>
                              <p className="text-xs text-muted-foreground">Completion rate</p>
                              <p className="text-xs text-muted-foreground mt-1">{rockProgressData.totalRocks} Rocks</p>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center gap-2 text-sm">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: "#06b6d4" }} />
                          <span className="text-muted-foreground">On-track ({rockProgressData.onTrack})</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: "#ef4444" }} />
                          <span className="text-muted-foreground">Off-track ({rockProgressData.offTrack})</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: "#10b981" }} />
                          <span className="text-muted-foreground">Complete ({rockProgressData.completed})</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: "#6b7280" }} />
                          <span className="text-muted-foreground">Canceled ({rockProgressData.cancelled})</span>
                        </div>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>

              <Card className="hover:shadow-lg transition-shadow" data-testid="card-milestones-progress">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <TrendingUp className="w-4 h-4" />
                    Milestones: Progress to completion
                  </CardTitle>
                  <button className="text-xs text-muted-foreground hover:text-foreground transition-colors" data-testid="button-expand-milestone-details">
                    Expand details →
                  </button>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground mb-4">
                    Number of remaining Milestones at the end of each time period. The goal is to reach 0 Milestones at the end of the date range.
                  </p>

                  {milestonesLoading ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-3 gap-4">
                        <Skeleton className="h-16" />
                        <Skeleton className="h-16" />
                        <Skeleton className="h-16" />
                      </div>
                      <Skeleton className="h-[250px]" />
                    </div>
                  ) : !milestoneProgress || milestoneProgress.totalMilestones === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                      <TrendingUp className="w-12 h-12 mb-4 opacity-50" />
                      <p className="text-sm">No milestones found for the selected filters</p>
                      <p className="text-xs mt-1">Add milestones to your goals to see progress insights</p>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-3 gap-4 mb-6">
                        <div className="text-center">
                          <p className="text-sm text-muted-foreground">Total Milestones</p>
                          <p className="text-2xl font-bold text-foreground">{milestoneProgress.totalMilestones}</p>
                        </div>
                        <div className="text-center">
                          <p className="text-sm text-muted-foreground">Completed</p>
                          <p className="text-2xl font-bold text-cyan-600">{milestoneProgress.completionPercent}%</p>
                          <p className="text-xs text-muted-foreground">{milestoneProgress.completedMilestones}</p>
                        </div>
                        <div className="text-center">
                          <p className="text-sm text-muted-foreground">Remaining as of today</p>
                          <p className="text-2xl font-bold text-orange-600">{100 - milestoneProgress.completionPercent}%</p>
                          <p className="text-xs text-muted-foreground">{milestoneProgress.remainingMilestones}</p>
                        </div>
                      </div>

                      {milestoneProgress.progressData.length > 0 && (
                        <ResponsiveContainer width="100%" height={250}>
                          <LineChart data={milestoneProgress.progressData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                            <XAxis 
                              dataKey="date" 
                              tick={{ fontSize: 12 }}
                              stroke="#9ca3af"
                            />
                            <YAxis 
                              tick={{ fontSize: 12 }}
                              stroke="#9ca3af"
                            />
                            <Tooltip 
                              contentStyle={{
                                backgroundColor: "#fff",
                                border: "1px solid #e5e7eb",
                                borderRadius: "6px"
                              }}
                            />
                            <Legend />
                            <Line 
                              type="monotone" 
                              dataKey="actual" 
                              stroke="#06b6d4" 
                              name="Actual"
                              isAnimationActive={false}
                            />
                            <Line 
                              type="monotone" 
                              dataKey="target" 
                              stroke="#06b6d4" 
                              strokeDasharray="5 5"
                              name="Target"
                              isAnimationActive={false}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

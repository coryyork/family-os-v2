import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Users, Clock, CheckSquare, BarChart2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import {
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
} from "date-fns";

interface UserSummary {
  id: string;
  name: string;
  email: string;
  profileImage?: string | null;
  role?: string;
  totalTime: number;
  totalTasks: number;
  completedTasks: number;
}

type Period = "today" | "this_week" | "this_month" | "all_time";

function formatDuration(seconds: number): string {
  if (!seconds || seconds === 0) return "0m";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

function getDateRange(period: Period): { startDate?: string; endDate?: string } {
  const now = new Date();
  if (period === "today") {
    return {
      startDate: startOfDay(now).toISOString(),
      endDate: endOfDay(now).toISOString(),
    };
  }
  if (period === "this_week") {
    return {
      startDate: startOfWeek(now, { weekStartsOn: 1 }).toISOString(),
      endDate: endOfWeek(now, { weekStartsOn: 1 }).toISOString(),
    };
  }
  if (period === "this_month") {
    return {
      startDate: startOfMonth(now).toISOString(),
      endDate: endOfMonth(now).toISOString(),
    };
  }
  return {};
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function RoleBadge({ role }: { role?: string }) {
  if (!role) return null;
  const map: Record<string, { label: string; variant: "default" | "secondary" | "outline" }> = {
    company_admin: { label: "Admin", variant: "default" },
    team_leader: { label: "Leader", variant: "secondary" },
    team_member: { label: "Member", variant: "outline" },
  };
  const config = map[role] || { label: role, variant: "outline" as const };
  return <Badge variant={config.variant} className="text-xs">{config.label}</Badge>;
}

export default function AdminUsersDashboardPage() {
  const { user } = useAuth();
  const [period, setPeriod] = useState<Period>("this_week");

  const dateRange = useMemo(() => getDateRange(period), [period]);

  const params = new URLSearchParams();
  if (dateRange.startDate) params.set("startDate", dateRange.startDate);
  if (dateRange.endDate) params.set("endDate", dateRange.endDate);
  const queryString = params.toString();

  const { data: userSummaries = [], isLoading } = useQuery<UserSummary[]>({
    queryKey: ["/api/admin/users-summary", period],
    queryFn: async () => {
      const res = await fetch(`/api/admin/users-summary${queryString ? `?${queryString}` : ""}`);
      if (!res.ok) throw new Error("Failed to fetch user summaries");
      return res.json();
    },
    enabled: user?.role === "company_admin" || user?.role === "super_admin",
  });

  const isAdmin = user?.role === "company_admin" || user?.role === "super_admin";

  const totalTime = useMemo(
    () => userSummaries.reduce((sum, u) => sum + u.totalTime, 0),
    [userSummaries]
  );
  const totalTasks = useMemo(
    () => userSummaries.reduce((sum, u) => sum + u.totalTasks, 0),
    [userSummaries]
  );
  const totalCompleted = useMemo(
    () => userSummaries.reduce((sum, u) => sum + u.completedTasks, 0),
    [userSummaries]
  );

  const periods: { value: Period; label: string }[] = [
    { value: "today", label: "Today" },
    { value: "this_week", label: "This Week" },
    { value: "this_month", label: "This Month" },
    { value: "all_time", label: "All Time" },
  ];

  if (!isAdmin) {
    return (
      <div className="flex h-screen overflow-hidden">
        <Sidebar />
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header title="User Dashboard" />
          <main className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h2 className="text-xl font-semibold mb-2">Access Denied</h2>
              <p className="text-muted-foreground">Only company admins can view this dashboard.</p>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header title="User Dashboard" />
        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-6xl mx-auto space-y-6">

            {/* Period filter */}
            <div className="flex items-center gap-2">
              {periods.map((p) => (
                <Button
                  key={p.value}
                  variant={period === p.value ? "default" : "outline"}
                  size="sm"
                  onClick={() => setPeriod(p.value)}
                >
                  {p.label}
                </Button>
              ))}
            </div>

            {/* Summary cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Card>
                <CardContent className="flex items-center gap-4 p-5">
                  <div className="p-2 rounded-lg bg-primary/10">
                    <Users className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Total Users</p>
                    <p className="text-2xl font-bold">{userSummaries.length}</p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="flex items-center gap-4 p-5">
                  <div className="p-2 rounded-lg bg-blue-500/10">
                    <Clock className="h-5 w-5 text-blue-500" />
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Total Time Logged</p>
                    <p className="text-2xl font-bold">{formatDuration(totalTime)}</p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="flex items-center gap-4 p-5">
                  <div className="p-2 rounded-lg bg-green-500/10">
                    <CheckSquare className="h-5 w-5 text-green-500" />
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Tasks Completed</p>
                    <p className="text-2xl font-bold">
                      {totalCompleted}
                      <span className="text-base font-normal text-muted-foreground ml-1">/ {totalTasks}</span>
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Per-user table */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart2 className="h-4 w-4" />
                  Users
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {isLoading ? (
                  <div className="p-8 text-center text-muted-foreground">Loading...</div>
                ) : userSummaries.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground">No users found.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b bg-muted/40">
                          <th className="text-left px-6 py-3 font-medium text-muted-foreground">User</th>
                          <th className="text-left px-6 py-3 font-medium text-muted-foreground">Role</th>
                          <th className="text-left px-6 py-3 font-medium text-muted-foreground">Time Logged</th>
                          <th className="text-left px-6 py-3 font-medium text-muted-foreground">Tasks</th>
                          <th className="text-left px-6 py-3 font-medium text-muted-foreground w-48">Completion</th>
                        </tr>
                      </thead>
                      <tbody>
                        {userSummaries.map((u, idx) => {
                          const pct =
                            u.totalTasks > 0
                              ? Math.round((u.completedTasks / u.totalTasks) * 100)
                              : 0;
                          return (
                            <tr
                              key={u.id}
                              className={`border-b last:border-0 hover:bg-muted/30 transition-colors ${idx % 2 === 0 ? "" : "bg-muted/10"}`}
                            >
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-3">
                                  <Avatar className="h-8 w-8">
                                    <AvatarImage src={u.profileImage || undefined} />
                                    <AvatarFallback className="text-xs">
                                      {getInitials(u.name)}
                                    </AvatarFallback>
                                  </Avatar>
                                  <div>
                                    <p className="font-medium leading-tight">{u.name}</p>
                                    <p className="text-xs text-muted-foreground">{u.email}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                <RoleBadge role={u.role} />
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-1.5">
                                  <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                                  <span className={u.totalTime > 0 ? "font-medium" : "text-muted-foreground"}>
                                    {formatDuration(u.totalTime)}
                                  </span>
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                <span className={u.totalTasks > 0 ? "font-medium" : "text-muted-foreground"}>
                                  {u.completedTasks}
                                  <span className="text-muted-foreground font-normal"> / {u.totalTasks}</span>
                                </span>
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-2">
                                  <Progress value={pct} className="h-2 flex-1" />
                                  <span className="text-xs text-muted-foreground w-8 text-right">{pct}%</span>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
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

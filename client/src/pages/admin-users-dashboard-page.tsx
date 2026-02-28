import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Users, Clock, CheckSquare, BarChart2,
  ChevronDown, ChevronRight, ListTodo, Search,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { format, parseISO } from "date-fns";
import {
  startOfDay, endOfDay,
  startOfWeek, endOfWeek,
  startOfMonth, endOfMonth,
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
  lastEntryDate?: string | null;
}

interface TimeEntry {
  id: string;
  todoId: string;
  userId: string;
  startTime?: string | null;
  duration?: number;
  todo?: { title: string; goalId?: string | null; issueId?: string | null } | null;
}

interface TaskGroup {
  todoId: string;
  title: string;
  totalTime: number;
  entries: { id: string; date: string; duration: number }[];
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
    return { startDate: startOfDay(now).toISOString(), endDate: endOfDay(now).toISOString() };
  }
  if (period === "this_week") {
    return {
      startDate: startOfWeek(now, { weekStartsOn: 1 }).toISOString(),
      endDate: endOfWeek(now, { weekStartsOn: 1 }).toISOString(),
    };
  }
  if (period === "this_month") {
    return { startDate: startOfMonth(now).toISOString(), endDate: endOfMonth(now).toISOString() };
  }
  return {};
}

function getInitials(name: string): string {
  return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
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

function TaskDetail({ userId, queryString }: { userId: string; queryString: string }) {
  const { data: entries = [], isLoading } = useQuery<TimeEntry[]>({
    queryKey: ["/api/timesheets", userId, queryString],
    queryFn: async () => {
      const sep = queryString ? "&" : "";
      const res = await fetch(`/api/timesheets?userId=${userId}${sep}${queryString}`);
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const taskGroups: TaskGroup[] = useMemo(() => {
    const map = new Map<string, TaskGroup>();
    for (const entry of entries) {
      if (!entry.todoId) continue;
      const title = entry.todo?.title || "Untitled Task";
      const duration = entry.duration || 0;
      const dateStr = entry.startTime
        ? format(parseISO(entry.startTime), "MMM d, yyyy")
        : "Unknown date";

      const existing = map.get(entry.todoId);
      if (existing) {
        existing.totalTime += duration;
        existing.entries.push({ id: entry.id, date: dateStr, duration });
      } else {
        map.set(entry.todoId, {
          todoId: entry.todoId,
          title,
          totalTime: duration,
          entries: [{ id: entry.id, date: dateStr, duration }],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.totalTime - a.totalTime);
  }, [entries]);

  if (isLoading) {
    return <p className="text-xs text-muted-foreground py-2">Loading tasks...</p>;
  }
  if (taskGroups.length === 0) {
    return <p className="text-xs text-muted-foreground py-2">No time entries found for this period.</p>;
  }

  return (
    <div className="space-y-3">
      {taskGroups.map((task) => (
        <div key={task.todoId}>
          <div className="flex items-center justify-between py-1">
            <div className="flex items-center gap-1.5 text-xs font-medium">
              <ListTodo className="h-3 w-3 text-muted-foreground shrink-0" />
              <span>{task.title}</span>
            </div>
            <span className="text-xs font-semibold text-foreground">
              {formatDuration(task.totalTime)} total
            </span>
          </div>
          <div className="ml-5 border-l border-border/50 pl-3 space-y-0.5">
            {task.entries.map((e) => (
              <div key={e.id} className="flex items-center justify-between text-xs text-muted-foreground py-0.5">
                <div className="flex items-center gap-1.5">
                  <Clock className="h-2.5 w-2.5" />
                  <span>{e.date}</span>
                </div>
                <span className={e.duration > 0 ? "text-foreground" : ""}>
                  {formatDuration(e.duration)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function UserTasksRow({ userId, queryString }: { userId: string; queryString: string }) {
  return (
    <tr>
      <td colSpan={7} className="px-0 pb-0 pt-0">
        <div className="bg-muted/20 border-t border-b px-16 py-3">
          <TaskDetail userId={userId} queryString={queryString} />
        </div>
      </td>
    </tr>
  );
}

function UserMobileCard({
  u,
  isExpanded,
  onToggle,
  queryString,
}: {
  u: UserSummary;
  isExpanded: boolean;
  onToggle: () => void;
  queryString: string;
}) {
  const pct = u.totalTasks > 0 ? Math.round((u.completedTasks / u.totalTasks) * 100) : 0;

  return (
    <div className="border-b last:border-b-0">
      <button
        onClick={onToggle}
        className="w-full text-left px-4 py-3 hover:bg-muted/30 transition-colors"
        aria-expanded={isExpanded}
      >
        <div className="flex items-center gap-3">
          <Avatar className="h-9 w-9 shrink-0">
            <AvatarImage src={u.profileImage || undefined} />
            <AvatarFallback className="text-xs">{getInitials(u.name)}</AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-sm leading-tight truncate">{u.name}</p>
              <div className="flex items-center gap-1.5 shrink-0">
                <RoleBadge role={u.role} />
                {isExpanded
                  ? <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  : <ChevronRight className="h-4 w-4 text-muted-foreground" />
                }
              </div>
            </div>
            <p className="text-xs text-muted-foreground truncate">{u.email}</p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
          <div className="flex flex-col gap-0.5">
            <span className="text-muted-foreground">Time</span>
            <div className="flex items-center gap-1">
              <Clock className="h-3 w-3 text-muted-foreground" />
              <span className={u.totalTime > 0 ? "font-medium" : "text-muted-foreground"}>
                {formatDuration(u.totalTime)}
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-muted-foreground">Last Entry</span>
            <span className={u.lastEntryDate ? "font-medium" : "text-muted-foreground"}>
              {u.lastEntryDate ? format(parseISO(u.lastEntryDate), "MMM d") : "—"}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-muted-foreground">Tasks</span>
            <span className={u.totalTasks > 0 ? "font-medium" : "text-muted-foreground"}>
              {u.completedTasks}
              <span className="text-muted-foreground font-normal"> / {u.totalTasks}</span>
            </span>
          </div>
        </div>

        <div className="mt-2 flex items-center gap-2">
          <Progress value={pct} className="h-1.5 flex-1" />
          <span className="text-xs text-muted-foreground w-8 text-right">{pct}%</span>
        </div>
      </button>

      {isExpanded && (
        <div className="bg-muted/20 border-t px-4 py-3">
          <TaskDetail userId={u.id} queryString={queryString} />
        </div>
      )}
    </div>
  );
}

export default function AdminUsersDashboardPage() {
  const { user } = useAuth();
  const [period, setPeriod] = useState<Period>("this_week");
  const [expandedUsers, setExpandedUsers] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");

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

  const filteredUsers = useMemo(() => {
    if (!search.trim()) return userSummaries;
    const q = search.toLowerCase();
    return userSummaries.filter(
      (u) => (u.name?.toLowerCase() || '').includes(q) || (u.email?.toLowerCase() || '').includes(q)
    );
  }, [userSummaries, search]);

  const totalTime = useMemo(() => userSummaries.reduce((sum, u) => sum + u.totalTime, 0), [userSummaries]);
  const totalTasks = useMemo(() => userSummaries.reduce((sum, u) => sum + u.totalTasks, 0), [userSummaries]);
  const totalCompleted = useMemo(() => userSummaries.reduce((sum, u) => sum + u.completedTasks, 0), [userSummaries]);

  function toggleUser(id: string) {
    setExpandedUsers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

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
        <main className="flex-1 overflow-y-auto p-3 sm:p-6">
          <div className="max-w-6xl mx-auto space-y-4 sm:space-y-6">

            {/* Period filter */}
            <div className="flex flex-wrap items-center gap-2">
              {periods.map((p) => (
                <Button
                  key={p.value}
                  variant={period === p.value ? "default" : "outline"}
                  size="sm"
                  onClick={() => { setPeriod(p.value); setExpandedUsers(new Set()); }}
                >
                  {p.label}
                </Button>
              ))}
            </div>

            {/* Summary cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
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

            {/* Per-user section */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <BarChart2 className="h-4 w-4" />
                    Users
                  </CardTitle>
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      placeholder="Search users..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="pl-8 h-8 text-sm w-full"
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {isLoading ? (
                  <div className="p-8 text-center text-muted-foreground">Loading...</div>
                ) : filteredUsers.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground">
                    {search ? `No users matching "${search}"` : "No users found."}
                  </div>
                ) : (
                  <>
                    {/* Mobile card list */}
                    <div className="md:hidden">
                      {filteredUsers.map((u) => (
                        <UserMobileCard
                          key={u.id}
                          u={u}
                          isExpanded={expandedUsers.has(u.id)}
                          onToggle={() => toggleUser(u.id)}
                          queryString={queryString}
                        />
                      ))}
                    </div>

                    {/* Desktop table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b bg-muted/40">
                            <th className="w-8 px-3 py-3"></th>
                            <th className="text-left px-4 py-3 font-medium text-muted-foreground">User</th>
                            <th className="text-left px-4 py-3 font-medium text-muted-foreground">Role</th>
                            <th className="text-left px-4 py-3 font-medium text-muted-foreground">Time Logged</th>
                            <th className="text-left px-4 py-3 font-medium text-muted-foreground">Date</th>
                            <th className="text-left px-4 py-3 font-medium text-muted-foreground">Tasks</th>
                            <th className="text-left px-4 py-3 font-medium text-muted-foreground w-44">Completion</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredUsers.map((u, idx) => {
                            const pct = u.totalTasks > 0 ? Math.round((u.completedTasks / u.totalTasks) * 100) : 0;
                            const isExpanded = expandedUsers.has(u.id);
                            return (
                              <>
                                <tr
                                  key={u.id}
                                  className={`border-b hover:bg-muted/30 transition-colors ${idx % 2 === 0 ? "" : "bg-muted/10"} ${isExpanded ? "bg-muted/20" : ""}`}
                                >
                                  <td className="px-3 py-4">
                                    <button
                                      onClick={() => toggleUser(u.id)}
                                      className="flex items-center justify-center w-6 h-6 rounded hover:bg-muted transition-colors text-muted-foreground"
                                      aria-label={isExpanded ? "Collapse" : "Expand"}
                                    >
                                      {isExpanded
                                        ? <ChevronDown className="h-4 w-4" />
                                        : <ChevronRight className="h-4 w-4" />
                                      }
                                    </button>
                                  </td>
                                  <td className="px-4 py-4">
                                    <div className="flex items-center gap-3">
                                      <Avatar className="h-8 w-8">
                                        <AvatarImage src={u.profileImage || undefined} />
                                        <AvatarFallback className="text-xs">{getInitials(u.name)}</AvatarFallback>
                                      </Avatar>
                                      <div>
                                        <p className="font-medium leading-tight">{u.name}</p>
                                        <p className="text-xs text-muted-foreground">{u.email}</p>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-4 py-4">
                                    <RoleBadge role={u.role} />
                                  </td>
                                  <td className="px-4 py-4">
                                    <div className="flex items-center gap-1.5">
                                      <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                                      <span className={u.totalTime > 0 ? "font-medium" : "text-muted-foreground"}>
                                        {formatDuration(u.totalTime)}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-4 py-4 text-sm">
                                    {u.lastEntryDate
                                      ? <span className="text-foreground">{format(parseISO(u.lastEntryDate), "MMM d, yyyy")}</span>
                                      : <span className="text-muted-foreground">—</span>
                                    }
                                  </td>
                                  <td className="px-4 py-4">
                                    <span className={u.totalTasks > 0 ? "font-medium" : "text-muted-foreground"}>
                                      {u.completedTasks}
                                      <span className="text-muted-foreground font-normal"> / {u.totalTasks}</span>
                                    </span>
                                  </td>
                                  <td className="px-4 py-4">
                                    <div className="flex items-center gap-2">
                                      <Progress value={pct} className="h-2 flex-1" />
                                      <span className="text-xs text-muted-foreground w-8 text-right">{pct}%</span>
                                    </div>
                                  </td>
                                </tr>
                                {isExpanded && (
                                  <UserTasksRow key={`tasks-${u.id}`} userId={u.id} queryString={queryString} />
                                )}
                              </>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    </div>
  );
}

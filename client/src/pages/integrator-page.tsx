import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest } from "@/lib/queryClient";
import { useTeam } from "@/contexts/team-context";
import { Helmet } from "react-helmet-async";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Shield,
  AlertTriangle,
  AlertCircle,
  Info,
  CheckCircle2,
  TrendingUp,
  Users,
  Target,
  Bug,
  CheckSquare,
  Activity,
  RefreshCw,
  Brain,
  Trophy,
  UserX,
  Loader2,
  ClipboardList,
  Calendar,
  ChevronRight,
} from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface TeamBreakdown {
  teamId: string;
  teamName: string;
  overdueTodos: number;
  openIssues: number;
  staleGoals: number;
  pulseParticipation: number;
  completionRate: number;
}

interface RawData {
  totalOverdueTodos: number;
  totalOpenIssues: number;
  totalStaleGoals: number;
  avgPulseParticipation: number;
  avgCompletionRate: number;
  todosCompletedLast7Days: number;
  totalActiveTodos: number;
}

interface IntegratorReport {
  generatedAt: string;
  companyId: string;
  healthScore: number;
  summary: string;
  priorities: { title: string; description: string; severity: 'critical' | 'warning' | 'info' }[];
  teamBreakdowns: TeamBreakdown[];
  peopleNeedingFollowUp: { userId: string; userName: string; reasons: string[] }[];
  wins: string[];
  rawData: RawData;
}

interface SnapshotData {
  teamBreakdowns: TeamBreakdown[];
  rawData: RawData;
}

function HealthScoreRing({ score }: { score: number }) {
  const percentage = (score / 10) * 100;
  const color = score >= 7 ? 'text-green-500' : score >= 4 ? 'text-yellow-500' : 'text-red-500';
  const bgColor = score >= 7 ? 'bg-green-500/10' : score >= 4 ? 'bg-yellow-500/10' : 'bg-red-500/10';
  const strokeColor = score >= 7 ? '#22c55e' : score >= 4 ? '#eab308' : '#ef4444';
  const circumference = 2 * Math.PI * 45;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  return (
    <div className={`relative inline-flex items-center justify-center rounded-full ${bgColor} p-2`}>
      <svg width="120" height="120" className="-rotate-90">
        <circle cx="60" cy="60" r="45" fill="none" stroke="currentColor" strokeWidth="8" className="text-muted/20" />
        <circle
          cx="60" cy="60" r="45" fill="none" stroke={strokeColor} strokeWidth="8"
          strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={strokeDashoffset}
          className="transition-all duration-1000"
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className={`text-3xl font-bold ${color}`}>{score}</span>
        <span className="text-xs text-muted-foreground">/10</span>
      </div>
    </div>
  );
}

function SeverityIcon({ severity }: { severity: string }) {
  switch (severity) {
    case 'critical': return <AlertCircle className="h-5 w-5 text-red-500" />;
    case 'warning': return <AlertTriangle className="h-5 w-5 text-yellow-500" />;
    default: return <Info className="h-5 w-5 text-blue-500" />;
  }
}

function SeverityBadge({ severity }: { severity: string }) {
  const variant = severity === 'critical' ? 'destructive' : severity === 'warning' ? 'outline' : 'secondary';
  return <Badge variant={variant} className="capitalize">{severity}</Badge>;
}

function StatCard({ icon: Icon, label, value, subtext, color }: {
  icon: any; label: string; value: number | string; subtext?: string; color: string;
}) {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg ${color}`}>
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <p className="text-2xl font-bold">{value}</p>
            <p className="text-sm text-muted-foreground">{label}</p>
            {subtext && <p className="text-xs text-muted-foreground mt-0.5">{subtext}</p>}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function SnapshotView({ data }: { data: SnapshotData }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <StatCard icon={CheckSquare} label="Overdue Todos" value={data.rawData.totalOverdueTodos}
          color={data.rawData.totalOverdueTodos > 0 ? "bg-red-100 dark:bg-red-900/30 text-red-600" : "bg-green-100 dark:bg-green-900/30 text-green-600"} />
        <StatCard icon={Bug} label="Open Issues" value={data.rawData.totalOpenIssues}
          color={data.rawData.totalOpenIssues > 5 ? "bg-orange-100 dark:bg-orange-900/30 text-orange-600" : "bg-blue-100 dark:bg-blue-900/30 text-blue-600"} />
        <StatCard icon={Target} label="Stale Goals" value={data.rawData.totalStaleGoals}
          subtext="Not updated in 7+ days"
          color={data.rawData.totalStaleGoals > 0 ? "bg-yellow-100 dark:bg-yellow-900/30 text-yellow-600" : "bg-green-100 dark:bg-green-900/30 text-green-600"} />
        <StatCard icon={Activity} label="Pulse Participation" value={`${data.rawData.avgPulseParticipation}%`}
          subtext="Last 3 business days"
          color={data.rawData.avgPulseParticipation >= 70 ? "bg-green-100 dark:bg-green-900/30 text-green-600" : "bg-yellow-100 dark:bg-yellow-900/30 text-yellow-600"} />
        <StatCard icon={TrendingUp} label="Completion Rate" value={`${data.rawData.avgCompletionRate}%`}
          subtext={`${data.rawData.todosCompletedLast7Days} completed this week`}
          color={data.rawData.avgCompletionRate >= 50 ? "bg-green-100 dark:bg-green-900/30 text-green-600" : "bg-orange-100 dark:bg-orange-900/30 text-orange-600"} />
      </div>

      {data.teamBreakdowns.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Users className="h-5 w-5" />
              Team Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {data.teamBreakdowns.map(team => (
                <div key={team.teamId} className="border rounded-lg p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="font-semibold">{team.teamName}</h4>
                    <div className="flex gap-2">
                      {team.overdueTodos > 0 && (
                        <Badge variant="destructive" className="text-xs">{team.overdueTodos} overdue</Badge>
                      )}
                      {team.openIssues > 0 && (
                        <Badge variant="outline" className="text-xs">{team.openIssues} issues</Badge>
                      )}
                      {team.staleGoals > 0 && (
                        <Badge variant="secondary" className="text-xs">{team.staleGoals} stale goals</Badge>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="text-muted-foreground">Pulse Participation</span>
                        <span className="font-medium">{team.pulseParticipation}%</span>
                      </div>
                      <Progress value={team.pulseParticipation} className="h-2" />
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="text-muted-foreground">Completion Rate</span>
                        <span className="font-medium">{team.completionRate}%</span>
                      </div>
                      <Progress value={team.completionRate} className="h-2" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

interface MeetingPrepData {
  teamName: string;
  generatedAt: string;
  summary: {
    totalOpenTodos: number;
    overdueTodos: number;
    recentlyCompleted: number;
    activeGoals: number;
    staleGoals: number;
    openIssues: number;
    teamMembers: number;
  };
  attentionItems: Array<{
    type: string;
    title: string;
    assignee: string;
    dueDate?: string;
    lastUpdated?: string;
    priority?: string;
  }>;
  wins: Array<{ title: string; completedBy: string }>;
  discussionTopics: string[];
}

function MeetingPrepSection({ teams }: { teams: any[] }) {
  const { user } = useAuth();
  const [selectedPrepTeamId, setSelectedPrepTeamId] = useState<string>("");

  // Key includes active companyId so an org switch can't render the prior
  // org's cached briefing; server returns 409 on mismatched pins.
  const { data: prepData, isLoading: prepLoading } = useQuery<MeetingPrepData>({
    queryKey: ["/api/integrator/meeting-prep", selectedPrepTeamId, user?.companyId],
    queryFn: async () => {
      const res = await apiRequest(
        "GET",
        `/api/integrator/meeting-prep/${selectedPrepTeamId}${user?.companyId ? `?companyId=${user.companyId}` : ""}`
      );
      return res.json();
    },
    enabled: !!selectedPrepTeamId && !!user?.companyId,
  });

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-primary" />
          <CardTitle className="text-lg">Meeting Prep Intelligence</CardTitle>
        </div>
        <CardDescription>Auto-generated briefing for your next team meeting</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-4">
          <Select value={selectedPrepTeamId} onValueChange={setSelectedPrepTeamId}>
            <SelectTrigger className="w-full md:w-64">
              <SelectValue placeholder="Select a team..." />
            </SelectTrigger>
            <SelectContent>
              {teams.map((team: any) => (
                <SelectItem key={team.id} value={team.id}>{team.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {!selectedPrepTeamId && (
          <p className="text-sm text-muted-foreground">Select a team above to generate a meeting prep briefing.</p>
        )}

        {prepLoading && (
          <div className="flex items-center gap-2 py-8 justify-center">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span className="text-sm text-muted-foreground">Generating briefing...</span>
          </div>
        )}

        {prepData && !prepLoading && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-muted/50 rounded-lg p-3 text-center">
                <p className="text-2xl font-bold">{prepData.summary.totalOpenTodos}</p>
                <p className="text-xs text-muted-foreground">Open Todos</p>
              </div>
              <div className="bg-muted/50 rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-red-500">{prepData.summary.overdueTodos}</p>
                <p className="text-xs text-muted-foreground">Overdue</p>
              </div>
              <div className="bg-muted/50 rounded-lg p-3 text-center">
                <p className="text-2xl font-bold">{prepData.summary.activeGoals}</p>
                <p className="text-xs text-muted-foreground">Active Goals</p>
              </div>
              <div className="bg-muted/50 rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-orange-500">{prepData.summary.openIssues}</p>
                <p className="text-xs text-muted-foreground">Open Issues</p>
              </div>
            </div>

            {prepData.discussionTopics.length > 0 && (
              <div>
                <h4 className="text-sm font-medium mb-2 flex items-center gap-1">
                  <Calendar className="h-4 w-4" /> Suggested Discussion Topics
                </h4>
                <ul className="space-y-1">
                  {prepData.discussionTopics.map((topic, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm p-2 rounded bg-blue-50 dark:bg-blue-900/20">
                      <ChevronRight className="h-4 w-4 mt-0.5 text-blue-500 shrink-0" />
                      <span>{topic}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {prepData.attentionItems.length > 0 && (
              <div>
                <h4 className="text-sm font-medium mb-2 flex items-center gap-1">
                  <AlertTriangle className="h-4 w-4 text-amber-500" /> Attention Items
                </h4>
                <div className="space-y-1">
                  {prepData.attentionItems.slice(0, 8).map((item, i) => (
                    <div key={i} className="flex items-center justify-between text-sm p-2 rounded bg-amber-50 dark:bg-amber-900/20">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-xs">
                          {item.type === 'overdue_todo' ? 'Overdue' : item.type === 'stale_goal' ? 'Stale' : 'Issue'}
                        </Badge>
                        <span className="truncate max-w-[200px]">{item.title}</span>
                      </div>
                      <span className="text-xs text-muted-foreground">{item.assignee}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {prepData.wins.length > 0 && (
              <div>
                <h4 className="text-sm font-medium mb-2 flex items-center gap-1">
                  <Trophy className="h-4 w-4 text-green-500" /> Recent Wins
                </h4>
                <div className="space-y-1">
                  {prepData.wins.map((win, i) => (
                    <div key={i} className="flex items-center gap-2 text-sm p-2 rounded bg-green-50 dark:bg-green-900/20">
                      <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0" />
                      <span>{win.title}</span>
                      <span className="text-xs text-muted-foreground ml-auto">by {win.completedBy}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function IntegratorPage() {
  const { user } = useAuth();
  const { teams, selectedTeamId, handleTeamChange } = useTeam();
  const [showFullReport, setShowFullReport] = useState(false);

  // Keys include the active companyId so an org switch can't render the
  // previous org's cached snapshot/report; server returns 409 on mismatched
  // pins (matches the /api/goals/company-level pattern).
  const { data: snapshot, isLoading: snapshotLoading } = useQuery<SnapshotData>({
    queryKey: ["/api/integrator/snapshot", user?.companyId],
    queryFn: async () => {
      const res = await apiRequest(
        "GET",
        `/api/integrator/snapshot${user?.companyId ? `?companyId=${user.companyId}` : ""}`
      );
      return res.json();
    },
    enabled: !!user?.companyId,
    refetchInterval: 5 * 60 * 1000,
  });

  const { data: report, isLoading: reportLoading, refetch: refetchReport, isFetching: reportFetching } = useQuery<IntegratorReport>({
    queryKey: ["/api/integrator/report", user?.companyId],
    queryFn: async () => {
      const res = await apiRequest(
        "GET",
        `/api/integrator/report${user?.companyId ? `?companyId=${user.companyId}` : ""}`
      );
      return res.json();
    },
    enabled: showFullReport && !!user?.companyId,
    staleTime: 10 * 60 * 1000,
  });

  if (!user) return null;

  return (
    <div className="flex h-screen bg-background">
      <Sidebar user={user} teams={teams ?? []} selectedTeamId={selectedTeamId} onTeamChange={handleTeamChange} />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header user={user} teams={teams ?? []} selectedTeamId={selectedTeamId} onTeamChange={handleTeamChange} />
        <main className="flex-1 overflow-auto">
      <Helmet>
        <title>Integrator Dashboard | Family OS</title>
      </Helmet>
      <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Shield className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Integrator Dashboard</h1>
              <p className="text-sm text-muted-foreground">
                Your AI-powered company health overview
              </p>
            </div>
          </div>
          {!showFullReport ? (
            <Button onClick={() => setShowFullReport(true)} className="gap-2">
              <Brain className="h-4 w-4" />
              Generate AI Report
            </Button>
          ) : (
            <Button variant="outline" onClick={() => refetchReport()} disabled={reportFetching} className="gap-2">
              <RefreshCw className={`h-4 w-4 ${reportFetching ? 'animate-spin' : ''}`} />
              Refresh Report
            </Button>
          )}
        </div>

        {snapshotLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {[...Array(5)].map((_, i) => (
              <Card key={i}>
                <CardContent className="pt-6">
                  <Skeleton className="h-16 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : snapshot ? (
          <SnapshotView data={snapshot} />
        ) : null}

        {teams && teams.length > 0 && (
          <MeetingPrepSection teams={teams} />
        )}

        {showFullReport && (
          <div className="space-y-6">
            {reportLoading || reportFetching ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-16 gap-4">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  <div className="text-center">
                    <p className="font-medium">Generating AI Integrator Report...</p>
                    <p className="text-sm text-muted-foreground">Analyzing all teams, goals, todos, issues, and metrics</p>
                  </div>
                </CardContent>
              </Card>
            ) : report ? (
              <>
                <Card>
                  <CardHeader>
                    <div className="flex flex-col md:flex-row items-start md:items-center gap-6">
                      <HealthScoreRing score={report.healthScore} />
                      <div className="flex-1">
                        <CardTitle className="text-xl mb-2">Company Health Score</CardTitle>
                        <CardDescription className="text-base whitespace-pre-line">
                          {report.summary}
                        </CardDescription>
                        <p className="text-xs text-muted-foreground mt-2">
                          Report generated {new Date(report.generatedAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  </CardHeader>
                </Card>

                {report.priorities.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg flex items-center gap-2">
                        <AlertTriangle className="h-5 w-5 text-yellow-500" />
                        Top Priorities
                      </CardTitle>
                      <CardDescription>Issues that need your attention now</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        {report.priorities.map((priority, index) => (
                          <div key={index} className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
                            <SeverityIcon severity={priority.severity} />
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-1">
                                <h4 className="font-semibold">{priority.title}</h4>
                                <SeverityBadge severity={priority.severity} />
                              </div>
                              <p className="text-sm text-muted-foreground">{priority.description}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}

                {report.peopleNeedingFollowUp.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg flex items-center gap-2">
                        <UserX className="h-5 w-5 text-orange-500" />
                        People Needing Follow-Up
                      </CardTitle>
                      <CardDescription>Team members who may need coaching or support</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {report.peopleNeedingFollowUp.map((person, index) => (
                          <div key={index} className="flex items-start gap-3 p-3 rounded-lg border">
                            <div className="p-2 rounded-full bg-orange-100 dark:bg-orange-900/30">
                              <Users className="h-4 w-4 text-orange-600" />
                            </div>
                            <div>
                              <h4 className="font-semibold">{person.userName}</h4>
                              <ul className="mt-1 space-y-0.5">
                                {person.reasons.map((reason, ri) => (
                                  <li key={ri} className="text-sm text-muted-foreground flex items-center gap-1.5">
                                    <span className="w-1 h-1 rounded-full bg-orange-400 shrink-0" />
                                    {reason}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}

                {report.wins.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg flex items-center gap-2">
                        <Trophy className="h-5 w-5 text-green-500" />
                        Wins to Celebrate
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        {report.wins.map((win, index) => (
                          <div key={index} className="flex items-center gap-2 p-2 rounded-lg bg-green-50 dark:bg-green-900/20">
                            <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0" />
                            <p className="text-sm">{win}</p>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}
              </>
            ) : null}
          </div>
        )}
      </div>
        </main>
      </div>
    </div>
  );
}

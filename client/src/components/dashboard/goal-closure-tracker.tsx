import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendingUp, Circle, CheckCircle2, X, Target } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { cn } from "@/lib/utils";
import { useTeam } from "@/contexts/team-context";

interface GoalStats {
  statusBreakdown: { status: string; count: number }[];
  total: number;
  closed: number;
  completed: number;
}

interface GoalClosureTrackerProps {
  teamId: string;
}

interface QuarterCountdown {
  quarter: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
}

function computeQuarterCountdown(now: Date): QuarterCountdown {
  const year = now.getFullYear();
  const month = now.getMonth();
  const quarter = Math.floor(month / 3); // 0-3 → Q1..Q4
  // End of quarter = midnight on the first day of the next quarter.
  // new Date(year, 12, 1) correctly rolls over to Jan 1 of next year.
  const end = new Date(year, (quarter + 1) * 3, 1, 0, 0, 0, 0);
  const totalMs = Math.max(0, end.getTime() - now.getTime());
  const days = Math.floor(totalMs / 86_400_000);
  const hours = Math.floor((totalMs % 86_400_000) / 3_600_000);
  const minutes = Math.floor((totalMs % 3_600_000) / 60_000);
  const seconds = Math.floor((totalMs % 60_000) / 1_000);
  return { quarter: quarter + 1, days, hours, minutes, seconds, totalMs };
}

function useQuarterCountdown(): QuarterCountdown {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return computeQuarterCountdown(now);
}

interface UrgencyStyle {
  emoji: string;
  label: string;
  bannerClass: string;
  labelClass: string;
  timerClass: string;
  pulse: boolean;
}

function getQuarterUrgency(days: number): UrgencyStyle {
  if (days <= 3) {
    return {
      emoji: "🚨",
      label: "Final days — close 'em out!",
      bannerClass:
        "border-rose-300 dark:border-rose-700 bg-gradient-to-r from-rose-50 to-red-50 dark:from-rose-950/50 dark:to-red-950/50",
      labelClass: "text-rose-700 dark:text-rose-300",
      timerClass: "bg-gradient-to-r from-rose-500 to-red-600 bg-clip-text text-transparent",
      pulse: true,
    };
  }
  if (days <= 7) {
    return {
      emoji: "🔥",
      label: "Crunch time!",
      bannerClass:
        "border-orange-300 dark:border-orange-700 bg-gradient-to-r from-orange-50 to-rose-50 dark:from-orange-950/40 dark:to-rose-950/40",
      labelClass: "text-orange-700 dark:text-orange-300",
      timerClass: "bg-gradient-to-r from-orange-500 to-rose-500 bg-clip-text text-transparent",
      pulse: false,
    };
  }
  if (days <= 21) {
    return {
      emoji: "⏳",
      label: "Quarter's winding down",
      bannerClass:
        "border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30",
      labelClass: "text-amber-700 dark:text-amber-300",
      timerClass: "text-amber-700 dark:text-amber-300",
      pulse: false,
    };
  }
  return {
    emoji: "🗓️",
    label: "Plenty of runway",
    bannerClass: "border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30",
    labelClass: "text-sky-700 dark:text-sky-300",
    timerClass: "text-sky-700 dark:text-sky-300",
    pulse: false,
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

const statusMeta: Record<string, {
  label: string;
  emoji: string;
  icon: React.ReactNode;
  cardClass: string;
  iconClass: string;
  countClass: string;
}> = {
  on_track: {
    label: "On Track",
    emoji: "🚀",
    icon: <TrendingUp className="h-3.5 w-3.5" />,
    cardClass: "bg-cyan-50 dark:bg-cyan-950/30 border-cyan-200 dark:border-cyan-800 hover:border-cyan-400",
    iconClass: "text-cyan-600 dark:text-cyan-400",
    countClass: "text-cyan-700 dark:text-cyan-300",
  },
  off_track: {
    label: "Off Track",
    emoji: "⚠️",
    icon: <Circle className="h-3.5 w-3.5" />,
    cardClass: "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 hover:border-amber-400",
    iconClass: "text-amber-600 dark:text-amber-400",
    countClass: "text-amber-700 dark:text-amber-300",
  },
  completed: {
    label: "Completed",
    emoji: "🏆",
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
    cardClass: "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 hover:border-emerald-400",
    iconClass: "text-emerald-600 dark:text-emerald-400",
    countClass: "text-emerald-700 dark:text-emerald-300",
  },
  failed: {
    label: "Failed",
    emoji: "💔",
    icon: <X className="h-3.5 w-3.5" />,
    cardClass: "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 hover:border-rose-400",
    iconClass: "text-rose-600 dark:text-rose-400",
    countClass: "text-rose-700 dark:text-rose-300",
  },
  cancelled: {
    label: "Cancelled",
    emoji: "🚫",
    icon: <X className="h-3.5 w-3.5" />,
    cardClass: "bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-700 hover:border-slate-400",
    iconClass: "text-slate-600 dark:text-slate-400",
    countClass: "text-slate-700 dark:text-slate-300",
  },
};

export default function GoalClosureTracker({ teamId: _teamIdProp }: GoalClosureTrackerProps) {
  // Mirror the Goals page: scope to the user's selected team / All Teams
  // from team context. The dashboard always passes teamId="ALL", but the
  // tracker (and the /goals page it deep-links to) should reflect the
  // current team selector so the numbers and click-through stay consistent.
  const { selectedTeamId } = useTeam();
  const teamId = selectedTeamId || "ALL";

  const countdown = useQuarterCountdown();
  const urgency = getQuarterUrgency(countdown.days);

  const { data: goalStats, isLoading } = useQuery<GoalStats>({
    queryKey: ["/api/teams", teamId, "goals", "stats"],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/teams/${teamId}/goals/stats`);
      return res.json();
    },
    enabled: !!teamId,
  });

  if (isLoading) {
    return (
      <Card data-testid="card-goal-closure-tracker-loading">
        <CardContent className="p-4 space-y-3">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-3 w-full" />
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!goalStats || goalStats.total === 0) {
    return (
      <Card data-testid="card-goal-closure-tracker-empty">
        <CardContent className="p-4">
          <Link href="/goals">
            <div className="flex items-center gap-3 cursor-pointer hover-elevate rounded-md p-2 -m-2">
              <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center">
                <Target className="h-5 w-5 text-muted-foreground" />
              </div>
              <div>
                <div className="font-semibold text-foreground">Quarter Closure Tracker</div>
                <div className="text-sm text-muted-foreground">
                  No goals yet — head to Goals to create one.
                </div>
              </div>
            </div>
          </Link>
        </CardContent>
      </Card>
    );
  }

  const closurePct = Math.round((goalStats.closed / goalStats.total) * 100);
  const completionPct = Math.round((goalStats.completed / goalStats.total) * 100);
  const remaining = goalStats.total - goalStats.closed;
  const isVictory = closurePct >= 100;
  const isOnFire = closurePct >= 75 && closurePct < 100;

  return (
    <Card
      className={cn(
        "border-2 overflow-hidden",
        isVictory
          ? "border-emerald-400 dark:border-emerald-600 bg-gradient-to-br from-emerald-50 via-cyan-50 to-amber-50 dark:from-emerald-950/40 dark:via-cyan-950/40 dark:to-amber-950/40"
          : isOnFire
            ? "border-orange-300 dark:border-orange-700 bg-gradient-to-br from-orange-50 via-amber-50 to-rose-50 dark:from-orange-950/30 dark:via-amber-950/30 dark:to-rose-950/30"
            : "border-border/60 bg-gradient-to-br from-card to-muted/30",
      )}
      data-testid="card-goal-closure-tracker"
    >
      <CardContent className="p-3 sm:p-4 space-y-3">
        <Link href="/goals">
          <div className="flex items-start justify-between gap-3 cursor-pointer hover-elevate rounded-md p-1 -m-1" data-testid="link-closure-header">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-lg" aria-hidden="true">
                  {isVictory ? "🎉" : isOnFire ? "🔥" : closurePct >= 50 ? "💪" : "🎯"}
                </span>
                <h3 className="text-sm sm:text-base font-bold text-foreground truncate" data-testid="text-closure-headline">
                  {isVictory
                    ? "Quarter Crushed — 100% Closed!"
                    : isOnFire
                      ? `So close! ${remaining} more to 100%`
                      : closurePct >= 50
                        ? `Halfway there — ${remaining} left`
                        : `${closurePct}% closed · let's go!`}
                </h3>
              </div>
              <p className="text-xs text-muted-foreground">
                <span className="font-semibold text-foreground" data-testid="text-closed-count">{goalStats.closed}</span>
                <span> of </span>
                <span className="font-semibold text-foreground">{goalStats.total}</span>
                <span> goals closed this quarter</span>
                {goalStats.completed > 0 && (
                  <span className="ml-1">
                    · <span className="font-semibold text-emerald-600 dark:text-emerald-400">{goalStats.completed}</span> won 🏆
                  </span>
                )}
              </p>
            </div>
            <div className="text-right flex-shrink-0">
              <div
                className={cn(
                  "text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums leading-none",
                  isVictory
                    ? "bg-gradient-to-r from-emerald-500 to-cyan-500 bg-clip-text text-transparent"
                    : isOnFire
                      ? "bg-gradient-to-r from-orange-500 to-rose-500 bg-clip-text text-transparent"
                      : "text-foreground",
                )}
                data-testid="text-closure-percent"
              >
                {closurePct}%
              </div>
              <div className="text-[9px] uppercase tracking-wider font-semibold text-muted-foreground mt-0.5">
                Closure
              </div>
            </div>
          </div>
        </Link>

        {/* Live end-of-quarter countdown */}
        <div
          className={cn(
            "flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 sm:px-3 sm:py-2",
            urgency.bannerClass,
          )}
          data-testid="quarter-countdown"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={cn("text-base sm:text-lg flex-shrink-0", urgency.pulse && "animate-pulse")}
              aria-hidden="true"
            >
              {urgency.emoji}
            </span>
            <div className="min-w-0">
              <div className={cn("text-[11px] sm:text-xs font-bold leading-tight truncate", urgency.labelClass)}>
                {urgency.label}
              </div>
              <div className="text-[9px] sm:text-[10px] uppercase tracking-wider font-semibold text-muted-foreground leading-tight">
                Q{countdown.quarter} · {countdown.days} {countdown.days === 1 ? "day" : "days"} left
              </div>
            </div>
          </div>
          <div
            className={cn(
              "flex items-baseline gap-1 tabular-nums font-extrabold tracking-tight flex-shrink-0 leading-none",
              urgency.timerClass,
              urgency.pulse && "animate-pulse",
            )}
            data-testid="text-quarter-countdown-timer"
            aria-label={`${countdown.days} days ${countdown.hours} hours ${countdown.minutes} minutes ${countdown.seconds} seconds left in the quarter`}
          >
            <span className="text-lg sm:text-xl">{countdown.days}</span>
            <span className="text-[10px] font-bold opacity-70 mr-0.5">d</span>
            <span className="text-lg sm:text-xl">
              {pad(countdown.hours)}:{pad(countdown.minutes)}:{pad(countdown.seconds)}
            </span>
          </div>
        </div>

        {/* Progress bar to 100% */}
        <div className="relative">
          <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-700 ease-out",
                isVictory
                  ? "bg-gradient-to-r from-emerald-400 via-cyan-400 to-emerald-500"
                  : isOnFire
                    ? "bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 animate-pulse"
                    : closurePct >= 50
                      ? "bg-gradient-to-r from-cyan-400 to-emerald-500"
                      : "bg-gradient-to-r from-cyan-400 to-blue-500",
              )}
              style={{ width: `${Math.min(100, closurePct)}%` }}
              data-testid="bar-closure-progress"
            />
          </div>
          {completionPct > 0 && completionPct < closurePct && (
            <div
              className="absolute top-0 h-2.5 border-r-2 border-white/70 dark:border-black/40"
              style={{ left: `${Math.min(100, completionPct)}%` }}
              title={`${completionPct}% completed`}
            />
          )}
        </div>

        {/* Status count cards — link to /goals with filter applied */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          {goalStats.statusBreakdown.map((sb) => {
            const meta = statusMeta[sb.status];
            if (!meta) return null;
            return (
              <Link
                key={sb.status}
                href={`/goals?status=${sb.status}`}
                data-testid={`link-closure-status-${sb.status}`}
              >
                <div
                  className={cn(
                    "rounded-lg border px-2 py-1.5 transition-all hover:scale-[1.03] hover:shadow-sm cursor-pointer",
                    meta.cardClass,
                  )}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className={cn("flex-shrink-0", meta.iconClass)}>{meta.icon}</span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider truncate text-foreground/80">
                        <span className="mr-0.5" aria-hidden="true">{meta.emoji}</span>
                        {meta.label}
                      </span>
                    </div>
                    <span className={cn("text-base font-bold flex-shrink-0 tabular-nums", meta.countClass)}>
                      {sb.count}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

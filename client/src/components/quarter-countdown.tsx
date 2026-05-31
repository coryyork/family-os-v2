import { differenceInDays, endOfQuarter, startOfQuarter, getQuarter } from "date-fns";
import { toZonedTime } from "date-fns-tz";
import { CalendarClock, Flame, Rocket } from "lucide-react";
import { cn } from "@/lib/utils";
import { useUserTimezone } from "@/hooks/use-user-timezone";

interface QuarterCountdownProps {
  className?: string;
}

export function QuarterCountdown({ className }: QuarterCountdownProps) {
  const { orgTimezone } = useUserTimezone();

  // Compute the quarter in the organization's timezone so globally distributed
  // teams all see the same number, regardless of where the viewer sits.
  // toZonedTime returns a Date whose local fields represent the org-timezone
  // wall clock, so the date-fns helpers (which read local fields) operate on
  // the org's view of the calendar.
  const now = toZonedTime(new Date(), orgTimezone);
  const quarterEnd = endOfQuarter(now);
  const quarterStart = startOfQuarter(now);
  const daysLeft = Math.max(0, differenceInDays(quarterEnd, now));
  const quarterLabel = `Q${getQuarter(now)}`;
  const totalDays = Math.max(1, differenceInDays(quarterEnd, quarterStart));
  const elapsed = Math.max(0, Math.min(totalDays, differenceInDays(now, quarterStart)));
  const progressPct = Math.round((elapsed / totalDays) * 100);

  // Urgency tiers — calmer with lots of time, warmer as the deadline nears.
  const urgent = daysLeft <= 7;
  const soon = daysLeft > 7 && daysLeft <= 21;
  const theme = urgent
    ? {
        wrap: "border-red-500/40 bg-gradient-to-br from-red-500/15 via-orange-500/10 to-amber-500/15 dark:from-red-500/25 dark:via-orange-500/15 dark:to-amber-500/20",
        ring: "ring-red-500/30",
        accent: "text-red-600 dark:text-red-400",
        iconBg: "bg-red-500/15 text-red-600 dark:text-red-400",
        bar: "bg-gradient-to-r from-orange-500 to-red-500",
        Icon: Flame,
        pulse: true,
      }
    : soon
      ? {
          wrap: "border-amber-500/40 bg-gradient-to-br from-amber-400/15 via-amber-300/10 to-yellow-400/15 dark:from-amber-500/20 dark:via-amber-400/10 dark:to-yellow-500/15",
          ring: "ring-amber-500/30",
          accent: "text-amber-600 dark:text-amber-400",
          iconBg: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
          bar: "bg-gradient-to-r from-yellow-400 to-amber-500",
          Icon: CalendarClock,
          pulse: false,
        }
      : {
          wrap: "border-cyan-500/40 bg-gradient-to-br from-cyan-400/15 via-sky-300/10 to-emerald-400/15 dark:from-cyan-500/20 dark:via-sky-500/10 dark:to-emerald-500/15",
          ring: "ring-cyan-500/30",
          accent: "text-cyan-600 dark:text-cyan-400",
          iconBg: "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400",
          bar: "bg-gradient-to-r from-cyan-400 to-emerald-500",
          Icon: Rocket,
          pulse: false,
        };
  const { Icon } = theme;

  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-xl border px-3 py-2 shadow-sm ring-1 ring-inset transition-colors",
        theme.wrap,
        theme.ring,
        className,
      )}
      data-testid="badge-quarter-countdown"
    >
      <div
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
          theme.iconBg,
          theme.pulse && "animate-pulse",
        )}
      >
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        {daysLeft === 0 ? (
          <div className={cn("text-sm font-extrabold leading-tight", theme.accent)}>
            Last day of {quarterLabel}! 🎉
          </div>
        ) : (
          <div className="flex items-baseline gap-1.5 leading-none">
            <span className={cn("text-2xl font-extrabold tabular-nums", theme.accent)}>
              {daysLeft}
            </span>
            <span className="text-xs font-semibold text-foreground/80">
              day{daysLeft !== 1 ? "s" : ""} left in
            </span>
            <span className={cn("text-sm font-bold", theme.accent)}>
              {quarterLabel}
            </span>
          </div>
        )}
        <div className="mt-1.5 flex items-center gap-2">
          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-foreground/10 sm:w-32">
            <div
              className={cn("h-full rounded-full transition-all", theme.bar)}
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span className="text-[10px] font-medium text-muted-foreground whitespace-nowrap">
            {progressPct}% through
          </span>
        </div>
      </div>
    </div>
  );
}

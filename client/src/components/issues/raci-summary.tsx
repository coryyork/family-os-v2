import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Users, HelpCircle } from "lucide-react";
import { RaciHelpTooltipContent } from "./raci-help";

export type RaciRole = "responsible" | "accountable" | "consulted" | "informed";

export interface RaciSummaryAssignment {
  id: string;
  userId: string;
  role: RaciRole;
  user?: {
    id: string;
    name?: string | null;
    email?: string | null;
    profileImageUrl?: string | null;
  } | null;
}

interface Props {
  assignments?: RaciSummaryAssignment[] | null;
  className?: string;
  maxAvatars?: number;
}

const ROLE_BADGE: Record<RaciRole, { letter: string; colorClass: string; label: string }> = {
  responsible: { letter: "R", label: "Responsible", colorClass: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300" },
  accountable: { letter: "A", label: "Accountable", colorClass: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300" },
  consulted: { letter: "C", label: "Consulted", colorClass: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300" },
  informed: { letter: "I", label: "Informed", colorClass: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300" },
};

function initials(name?: string | null) {
  if (!name) return "?";
  return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}

export function IssueRaciSummary({ assignments, className = "", maxAvatars = 3 }: Props) {
  if (!assignments || assignments.length === 0) return null;

  const counts: Record<RaciRole, number> = {
    responsible: 0,
    accountable: 0,
    consulted: 0,
    informed: 0,
  };
  for (const a of assignments) {
    if (counts[a.role] !== undefined) counts[a.role]++;
  }

  const accountable = assignments.filter((a) => a.role === "accountable");
  const others = assignments.filter((a) => a.role !== "accountable");
  const orderedForAvatars = [...accountable, ...others];
  const shown = orderedForAvatars.slice(0, maxAvatars);
  const extra = orderedForAvatars.length - shown.length;

  return (
    <TooltipProvider delayDuration={150}>
      <div
        className={`flex items-center gap-2 ${className}`}
        data-testid="issue-raci-summary"
      >
        <Users className="h-3 w-3 text-muted-foreground flex-shrink-0" />

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className="inline-flex items-center justify-center text-muted-foreground hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-full"
              aria-label="What do RACI roles mean?"
              onClick={(e) => e.stopPropagation()}
              data-testid="button-issue-raci-summary-help"
            >
              <HelpCircle className="h-3 w-3" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-xs">
            <RaciHelpTooltipContent />
          </TooltipContent>
        </Tooltip>

        {shown.length > 0 && (
          <div className="flex -space-x-1.5">
            {shown.map((a) => {
              const meta = ROLE_BADGE[a.role];
              const name = a.user?.name || a.user?.email || "Unknown";
              return (
                <Tooltip key={a.id}>
                  <TooltipTrigger asChild>
                    <Avatar
                      className="h-5 w-5 ring-1 ring-background"
                      data-testid={`raci-summary-avatar-${a.id}`}
                    >
                      {a.user?.profileImageUrl && <AvatarImage src={a.user.profileImageUrl} />}
                      <AvatarFallback className="text-[9px]">{initials(a.user?.name)}</AvatarFallback>
                    </Avatar>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    <span className="text-xs">
                      <span className="font-semibold">{meta.letter}</span> · {name}
                    </span>
                  </TooltipContent>
                </Tooltip>
              );
            })}
            {extra > 0 && (
              <span
                className="inline-flex items-center justify-center h-5 min-w-[20px] px-1 rounded-full text-[9px] font-medium bg-muted text-muted-foreground ring-1 ring-background"
                data-testid="raci-summary-avatar-extra"
              >
                +{extra}
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-1">
          {(Object.keys(counts) as RaciRole[]).map((role) => {
            const n = counts[role];
            if (n === 0) return null;
            const meta = ROLE_BADGE[role];
            return (
              <Tooltip key={role}>
                <TooltipTrigger asChild>
                  <span
                    className={`inline-flex items-center justify-center h-4 min-w-[18px] px-1 rounded-full text-[9px] font-semibold ${meta.colorClass}`}
                    data-testid={`raci-summary-count-${role}`}
                  >
                    {meta.letter}
                    {n > 1 ? n : ""}
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top">
                  <span className="text-xs">
                    {n} {meta.label}
                  </span>
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      </div>
    </TooltipProvider>
  );
}

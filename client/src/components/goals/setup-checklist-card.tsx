import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle2, Circle, ListChecks, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type SetupStep = {
  key: "outcome" | "strategies" | "milestones" | "linked";
  label: string;
  done: boolean;
  targetId: string;
};

interface Props {
  steps: SetupStep[];
}

export function SetupChecklistCard({ steps }: Props) {
  const allDone = steps.every((s) => s.done);
  if (allDone) return null;
  const doneCount = steps.filter((s) => s.done).length;

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <Card className="border-purple-200 dark:border-purple-900/50 bg-gradient-to-br from-purple-50/50 to-cyan-50/30 dark:from-purple-950/20 dark:to-cyan-950/10" data-testid="card-setup-checklist">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <ListChecks className="h-5 w-5 text-purple-500" />
          Complete setup
          <span className="ml-auto text-xs font-normal text-muted-foreground">
            {doneCount}/{steps.length} done
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2">
          {steps.map((step) => (
            <li key={step.key}>
              <button
                type="button"
                onClick={() => scrollTo(step.targetId)}
                disabled={step.done}
                className={cn(
                  "w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-left transition-colors",
                  step.done
                    ? "text-muted-foreground line-through cursor-default"
                    : "hover:bg-purple-100/60 dark:hover:bg-purple-900/20"
                )}
                data-testid={`setup-step-${step.key}`}
              >
                {step.done ? (
                  <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0" />
                ) : (
                  <Circle className="h-4 w-4 text-muted-foreground shrink-0" />
                )}
                <span className="flex-1">{step.label}</span>
                {!step.done && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
              </button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

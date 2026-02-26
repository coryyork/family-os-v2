import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Clock, ChevronDown, ChevronUp } from "lucide-react";
import { format } from "date-fns";
import { Link } from "wouter";

interface TodayEntry {
  id: string;
  todoId: string;
  duration: number;
  isRunning: boolean;
  todo: { id: string; title: string } | null;
}

export default function TodayWork() {
  const { user } = useAuth();
  const [isExpanded, setIsExpanded] = useState(true);

  const todayStr = format(new Date(), 'yyyy-MM-dd');

  const { data: todayEntries = [], isLoading } = useQuery<TodayEntry[]>({
    queryKey: ['/api/time-entries', todayStr],
    queryFn: () =>
      fetch(`/api/time-entries?startDate=${todayStr}&endDate=${todayStr}`, { credentials: 'include' })
        .then(r => r.json()),
    enabled: !!user?.id,
    refetchInterval: 30000,
    staleTime: 20000,
  });

  const formatTime = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hours > 0) return `${hours}h ${minutes}m`;
    if (minutes > 0) return `${minutes}m`;
    return `${secs}s`;
  };

  // Group completed entries by todo, sum durations
  const completedEntries = todayEntries.filter(e => !e.isRunning);
  const taskMap = new Map<string, { title: string; todoId: string; totalSeconds: number }>();
  for (const entry of completedEntries) {
    const key = entry.todoId || 'unknown';
    const existing = taskMap.get(key);
    if (existing) {
      existing.totalSeconds += entry.duration || 0;
    } else {
      taskMap.set(key, {
        todoId: entry.todoId,
        title: entry.todo?.title || 'Unknown task',
        totalSeconds: entry.duration || 0,
      });
    }
  }
  const taskSummary = Array.from(taskMap.values()).sort((a, b) => b.totalSeconds - a.totalSeconds);
  const totalSecondsToday = taskSummary.reduce((sum, t) => sum + t.totalSeconds, 0);

  return (
    <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
      <Card className={isExpanded ? "" : "h-fit"}>
        <CardHeader className="py-3 sm:py-4">
          <CollapsibleTrigger asChild>
            <button className="flex items-center justify-between gap-2 hover:bg-accent/50 active:bg-accent/70 transition-colors cursor-pointer w-full min-h-[44px] -mx-2 px-2 rounded-md">
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                <Clock className="h-5 w-5 text-blue-500" />
                Today's Work
                {totalSecondsToday > 0 && (
                  <Badge variant="secondary" className="text-xs">
                    {formatTime(totalSecondsToday)} total
                  </Badge>
                )}
              </CardTitle>
              <div className="flex items-center justify-center h-8 w-8 rounded-full bg-muted/50">
                {isExpanded ? (
                  <ChevronUp className="h-5 w-5 text-muted-foreground" />
                ) : (
                  <ChevronDown className="h-5 w-5 text-muted-foreground" />
                )}
              </div>
            </button>
          </CollapsibleTrigger>
        </CardHeader>
        <CollapsibleContent>
          <CardContent>
            {isLoading ? (
              <div className="animate-pulse space-y-2">
                <div className="h-4 bg-muted rounded w-3/4"></div>
                <div className="h-4 bg-muted rounded w-1/2"></div>
              </div>
            ) : taskSummary.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-6 text-center text-muted-foreground">
                <Clock className="h-8 w-8 mb-2 opacity-30" />
                <p className="text-sm">No time tracked yet today.</p>
                <p className="text-xs mt-1">Start a timer on any to-do to get started.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {taskSummary.map((task) => (
                  <div
                    key={task.todoId}
                    className="flex items-center justify-between p-3 border rounded-lg bg-gradient-to-r from-blue-50/50 to-indigo-50/50 dark:from-blue-900/10 dark:to-indigo-900/10"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <div className="w-2 h-2 rounded-full bg-blue-400 flex-shrink-0"></div>
                      <Link href={`/todos/${task.todoId}`} className="min-w-0 flex-1">
                        <span className="text-sm font-medium hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer transition-colors hover:underline underline-offset-4 break-words">
                          {task.title}
                        </span>
                      </Link>
                    </div>
                    <span className="text-sm font-mono font-semibold text-blue-600 dark:text-blue-400 flex-shrink-0 ml-3">
                      {formatTime(task.totalSeconds)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}

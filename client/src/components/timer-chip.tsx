import { Badge } from "@/components/ui/badge";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";

interface TimerChipProps {
  /** Total elapsed time in milliseconds */
  totalMs: number;
  /** Planned duration in minutes (null means no time limit) */
  plannedDurationMin?: number | null;
  /** Whether the meeting is currently active */
  isActive?: boolean;
  /** Additional CSS classes */
  className?: string;
  /** Test ID for the component */
  "data-testid"?: string;
}

export function TimerChip({ 
  totalMs, 
  plannedDurationMin, 
  isActive = false, 
  className,
  "data-testid": dataTestId 
}: TimerChipProps) {
  // Format milliseconds to MM:SS format
  const formatTime = (ms: number): string => {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  // Check if time is over the planned duration (overrun)
  const isOverrun = plannedDurationMin ? (totalMs / 1000 / 60) > plannedDurationMin : false;

  return (
    <Badge 
      variant={isOverrun ? "destructive" : "secondary"}
      className={cn(
        "ml-2 px-2 py-1 text-xs font-mono",
        isActive && "animate-pulse",
        isOverrun && "bg-red-100 text-red-800 border-red-200 dark:bg-red-900 dark:text-red-300 dark:border-red-800",
        className
      )}
      data-testid={dataTestId}
    >
      <Clock className="h-3 w-3 mr-1" />
      {formatTime(totalMs)}
      {isOverrun && plannedDurationMin && (
        <span className="ml-1 text-xs">
          (+{formatTime(totalMs - (plannedDurationMin * 60 * 1000))})
        </span>
      )}
    </Badge>
  );
}
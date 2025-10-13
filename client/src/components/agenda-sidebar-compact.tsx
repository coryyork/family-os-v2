import { useMemo, useCallback } from "react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { 
  CheckCircle, 
  Circle, 
  Timer,
  SkipForward
} from "lucide-react";
import { formatDuration, intervalToDuration } from "date-fns";
import type { Meeting } from "@shared/schema";

interface SectionTiming {
  sectionKey: string;
  totalMs: number;
  plannedDurationMin: number | null;
  status: string;
  lastStartedAt: Date | null;
}

interface AgendaSidebarCompactProps {
  meeting: Meeting;
  sectionTimings?: SectionTiming[];
  className?: string;
  currentViewSection?: string;
  onSectionChange?: (section: string) => void;
}

interface AgendaSection {
  id: string;
  name: string;
  plannedDuration: number;
  order: number;
  status: "pending" | "in_progress" | "completed" | "skipped";
}

export function AgendaSidebarCompact({ 
  meeting, 
  sectionTimings = [], 
  className = "", 
  currentViewSection, 
  onSectionChange 
}: AgendaSidebarCompactProps) {
  
  // Default 7-section Weekly Pulse template
  const defaultAgenda: AgendaSection[] = [
    { id: "segue", name: "Segue", plannedDuration: 5, order: 1, status: "pending" },
    { id: "scorecard", name: "Scorecard", plannedDuration: 5, order: 2, status: "pending" },
    { id: "goals", name: "Goals", plannedDuration: 5, order: 3, status: "pending" },
    { id: "headlines", name: "Headlines", plannedDuration: 5, order: 4, status: "pending" },
    { id: "todos", name: "To-Dos", plannedDuration: 5, order: 5, status: "pending" },
    { id: "ids", name: "IDS", plannedDuration: 60, order: 6, status: "pending" },
    { id: "conclude", name: "Conclude", plannedDuration: 5, order: 7, status: "pending" }
  ];

  // Merge with timing data
  const agendaSections = useMemo(() => {
    return defaultAgenda.map(section => {
      const timing = sectionTimings.find(t => t.sectionKey === section.id);
      if (timing) {
        return {
          ...section,
          status: timing.status as "pending" | "in_progress" | "completed" | "skipped"
        };
      }
      return section;
    });
  }, [sectionTimings]);

  // Calculate progress
  const calculateProgress = useCallback(() => {
    const completed = agendaSections.filter(s => s.status === "completed").length;
    const total = agendaSections.length;
    return (completed / total) * 100;
  }, [agendaSections]);

  // Get status display
  const getStatusIcon = (status: string) => {
    switch (status) {
      case "completed":
        return <CheckCircle className="h-3.5 w-3.5 text-green-600" />;
      case "in_progress":
        return <Timer className="h-3.5 w-3.5 text-blue-600" />;
      case "skipped":
        return <SkipForward className="h-3.5 w-3.5 text-gray-400" />;
      default:
        return <Circle className="h-3.5 w-3.5 text-gray-400" />;
    }
  };

  const contentMap: Record<string, string> = {
    "segue": "overview",
    "scorecard": "scorecard",
    "goals": "goals",
    "headlines": "headlines",
    "todos": "todos",
    "ids": "issues",
    "conclude": "overview"
  };

  return (
    <div className={`hidden xl:flex lg:w-80 border-l border-border bg-card flex-col h-full ${className}`}>
      {/* Header */}
      <div className="p-3 border-b border-border">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-semibold text-sm text-foreground">Meeting Agenda</h3>
          <Badge variant="outline" className="text-xs">
            {agendaSections.filter(s => s.status === "completed").length}/{agendaSections.length}
          </Badge>
        </div>
        
        {/* Overall Progress */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Progress</span>
            <span className="text-muted-foreground">{Math.round(calculateProgress())}%</span>
          </div>
          <Progress value={calculateProgress()} className="h-1.5" />
        </div>
      </div>

      {/* Compact Agenda List - All 7 items always visible, no scroll */}
      <div className="flex-1 flex flex-col p-2 gap-1 overflow-hidden" style={{ display: 'flex' }}>
        {agendaSections.map((section) => {
          const viewSection = contentMap[section.id] || "overview";
          const isCurrentView = currentViewSection === viewSection;
          
          return (
            <button
              key={`section-${section.order}`}
              onClick={() => {
                if (onSectionChange) {
                  onSectionChange(viewSection);
                }
              }}
              className={`flex items-center gap-2 px-2 py-1.5 rounded-md transition-all text-left min-h-0 ${
                isCurrentView 
                  ? 'bg-primary/10 border-2 border-primary/40' 
                  : 'bg-card border border-border hover:bg-muted/50'
              } ${
                section.status === 'completed' ? 'opacity-60' : ''
              } ${
                section.status === 'skipped' ? 'opacity-40' : ''
              }`}
              style={{ flex: '1 1 0' }}
              data-testid={`button-section-${section.id}`}
            >
              {getStatusIcon(section.status)}
              <span className="flex-1 font-medium text-xs truncate">{section.name}</span>
              {section.status === 'in_progress' && (
                <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse shrink-0" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

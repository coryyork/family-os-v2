import { useState, useEffect, useCallback, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { 
  Pause,
  Play,
  Square,
  CheckCircle, 
  Circle, 
  Clock,
  SkipForward,
  X,
  ChevronLeft,
  ChevronRight,
  Target,
  Eye,
  StickyNote
} from "lucide-react";
import { intervalToDuration } from "date-fns";
import type { Meeting, MeetingSession } from "@shared/schema";

interface SectionTiming {
  sectionKey: string;
  totalMs: number;
  plannedDurationMin: number | null;
  status: string;
  lastStartedAt: Date | null;
}

interface AgendaSidebarProps {
  meeting: Meeting;
  sectionTimings?: SectionTiming[];
  className?: string;
  currentViewSection?: string;
  onSectionChange?: (section: string, isManual?: boolean) => void;
  isMobileOpen?: boolean;
  onMobileClose?: () => void;
  onStart?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  onComplete?: () => void;
  isControlLoading?: boolean;
}

interface SectionTimer {
  isRunning: boolean;
  elapsedTime: number;
}

interface SectionTimers {
  [sectionId: string]: SectionTimer;
}

interface AgendaSection {
  id: string;
  name: string;
  plannedDuration: number;
  order: number;
  status: "pending" | "in_progress" | "completed" | "skipped";
  notes?: string;
}

interface MeetingAgendaTemplate {
  id: string;
  teamId: string;
  name: string;
  description: string | null;
  isDefault: boolean;
  sections: {
    id: string;
    agendaId: string;
    name: string;
    description: string | null;
    durationMinutes: number;
    sortOrder: number;
  }[];
}

export function AgendaSidebar({ 
  meeting, 
  sectionTimings = [], 
  className = "", 
  currentViewSection, 
  onSectionChange, 
  isMobileOpen = false, 
  onMobileClose, 
  onStart, 
  onPause, 
  onResume, 
  onComplete, 
  isControlLoading = false 
}: AgendaSidebarProps) {
  const { toast } = useToast();
  const [sectionTimers, setSectionTimers] = useState<SectionTimers>({});
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [sectionNotes, setSectionNotes] = useState<Record<string, string>>({});

  // Fetch meeting sessions (agenda items)
  const { data: sessions = [] } = useQuery<MeetingSession[]>({
    queryKey: ["/api/meetings", meeting.id, "sessions"],
    enabled: !!meeting.id
  });

  // Fetch team's default agenda template
  const { data: teamDefaultAgenda } = useQuery<MeetingAgendaTemplate | null>({
    queryKey: ["/api/teams", meeting.teamId, "meeting-agendas", "default"],
    enabled: !!meeting.teamId && sessions.length === 0
  });

  // Default agenda sections - matching the reference design names
  const hardcodedDefaultAgenda: AgendaSection[] = [
    { id: "segue", name: "SEGUE", plannedDuration: 5, order: 1, status: "pending" },
    { id: "scorecard", name: "SCORECARD", plannedDuration: 5, order: 2, status: "pending" },
    { id: "goals", name: "ROCK REVIEW", plannedDuration: 5, order: 3, status: "pending" },
    { id: "headlines", name: "CUSTOMER / EMPLOYEE HEADLINES", plannedDuration: 5, order: 4, status: "pending" },
    { id: "todos", name: "TO-DO LIST", plannedDuration: 5, order: 5, status: "pending" },
    { id: "ids", name: "IDS™", plannedDuration: 60, order: 6, status: "pending" },
    { id: "conclude", name: "CONCLUDE", plannedDuration: 5, order: 7, status: "pending" }
  ];

  // Use team's custom agenda template if available
  const defaultAgenda: AgendaSection[] = teamDefaultAgenda?.sections?.length 
    ? teamDefaultAgenda.sections.map((section) => ({
        id: section.id,
        name: section.name.toUpperCase(),
        plannedDuration: section.durationMinutes,
        order: section.sortOrder,
        status: "pending" as const,
        notes: section.description || ""
      }))
    : hardcodedDefaultAgenda;

  // Convert sessions to agenda sections
  const baseAgendaSections: AgendaSection[] = sessions.length > 0 
    ? sessions.map(session => ({
        id: session.id,
        name: session.sectionName.toUpperCase(),
        plannedDuration: session.plannedDuration || 5,
        order: session.sectionOrder,
        status: session.status as "pending" | "in_progress" | "completed" | "skipped",
        notes: session.notes || ""
      })).sort((a, b) => a.order - b.order)
    : defaultAgenda;

  // Helper to normalize section names to keys
  const normalizeToKey = useCallback((name: string): string => {
    const lower = name.toLowerCase();
    if (lower.includes("segue") || lower.includes("wins")) return "segue";
    if (lower.includes("scorecard")) return "scorecard";
    if (lower.includes("goal") || lower.includes("rock")) return "goals";
    if (lower.includes("headline")) return "headlines";
    if (lower.includes("todo") || lower.includes("to-do")) return "todos";
    if (lower.includes("ids") || lower.includes("issue") || lower.includes("discuss")) return "ids";
    if (lower.includes("conclude")) return "conclude";
    return name.toLowerCase().replace(/[^a-z]/g, "");
  }, []);

  // Merge section timing data
  const agendaSections = useMemo(() => {
    return baseAgendaSections.map(section => {
      const timingKey = normalizeToKey(section.name);
      const timing = sectionTimings.find(t => t.sectionKey === timingKey || normalizeToKey(t.sectionKey) === timingKey);
      
      if (timing) {
        return {
          ...section,
          status: timing.status as "pending" | "in_progress" | "completed" | "skipped"
        };
      }
      
      return section;
    });
  }, [baseAgendaSections, sectionTimings, normalizeToKey]);

  // Get display sections sorted by order
  const displaySections = useMemo(() => {
    return [...agendaSections].sort((a, b) => a.order - b.order);
  }, [agendaSections]);

  // Calculate total meeting duration
  const totalPlannedDuration = useMemo(() => {
    return displaySections.reduce((sum, s) => sum + s.plannedDuration, 0);
  }, [displaySections]);

  // Calculate elapsed meeting time
  const [elapsedTime, setElapsedTime] = useState(0);
  const [currentSectionElapsed, setCurrentSectionElapsed] = useState(0);
  
  useEffect(() => {
    if (meeting.status === "in_progress" && meeting.startedAt) {
      const interval = setInterval(() => {
        const totalPausedMs = meeting.totalPausedMs || 0;
        const startTime = new Date(meeting.startedAt!).getTime();
        const elapsed = Math.max(0, Date.now() - startTime - totalPausedMs);
        setElapsedTime(elapsed);
      }, 1000);
      return () => clearInterval(interval);
    } else if (meeting.status === "paused" && meeting.startedAt && meeting.pausedAt) {
      const totalPausedMs = meeting.totalPausedMs || 0;
      const startTime = new Date(meeting.startedAt).getTime();
      const pausedAtTime = new Date(meeting.pausedAt).getTime();
      const elapsed = Math.max(0, pausedAtTime - startTime - totalPausedMs);
      setElapsedTime(elapsed);
    }
  }, [meeting.status, meeting.startedAt, meeting.pausedAt, meeting.totalPausedMs]);

  // Track current section elapsed time from sectionTimings
  useEffect(() => {
    const runningSection = sectionTimings.find(t => t.status === "in_progress");
    if (runningSection && runningSection.lastStartedAt) {
      const interval = setInterval(() => {
        const baseTime = runningSection.totalMs || 0;
        const startTime = new Date(runningSection.lastStartedAt!).getTime();
        const currentElapsed = baseTime + Math.max(0, Date.now() - startTime);
        setCurrentSectionElapsed(currentElapsed);
      }, 1000);
      return () => clearInterval(interval);
    } else if (runningSection) {
      setCurrentSectionElapsed(runningSection.totalMs || 0);
    } else {
      setCurrentSectionElapsed(0);
    }
  }, [sectionTimings]);

  // Initialize notes from sessions
  useEffect(() => {
    const notes: Record<string, string> = {};
    sessions.forEach(session => {
      if (session.notes) {
        notes[session.id] = session.notes;
      }
    });
    setSectionNotes(notes);
  }, [sessions]);

  // Continuously update section timers from server state
  useEffect(() => {
    const updateTimers = () => {
      const timers: SectionTimers = {};
      
      sectionTimings.forEach(timing => {
        const correspondingSection = displaySections.find(section => {
          const sectionKey = normalizeToKey(section.name);
          return timing.sectionKey === sectionKey;
        });
        
        if (correspondingSection) {
          const isRunning = timing.status === 'in_progress';
          let elapsed = timing.totalMs || 0;
          if (isRunning && timing.lastStartedAt) {
            const startTime = new Date(timing.lastStartedAt).getTime();
            elapsed += Math.max(0, Date.now() - startTime);
          }
          
          timers[correspondingSection.id] = {
            isRunning,
            elapsedTime: elapsed
          };
          
          if (isRunning) {
            setActiveSection(correspondingSection.id);
          }
        }
      });
      
      setSectionTimers(timers);
    };

    // Initial update
    updateTimers();

    // Set up interval for continuous updates when meeting is in progress
    if (meeting.status === "in_progress") {
      const interval = setInterval(updateTimers, 1000);
      return () => clearInterval(interval);
    }
  }, [displaySections, sectionTimings, normalizeToKey, meeting.status]);

  // Section mutations
  const startSectionMutation = useMutation({
    mutationFn: (sectionId: string) => 
      apiRequest("POST", `/api/sessions/${sectionId}/start`),
    onSuccess: (_, sectionId) => {
      setActiveSection(sectionId);
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meeting.id, "sessions"] });
    }
  });

  const completeSectionMutation = useMutation({
    mutationFn: (sectionId: string) => 
      apiRequest("POST", `/api/sessions/${sectionId}/complete`),
    onSuccess: () => {
      setActiveSection(null);
      toast({ title: "Section completed" });
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meeting.id, "sessions"] });
    }
  });

  // Format time display
  const formatTime = useCallback((ms: number): string => {
    const totalSeconds = Math.floor(ms / 1000);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }, []);

  // Calculate progress percentage
  const progressPercent = useMemo(() => {
    const completed = displaySections.filter(s => s.status === "completed").length;
    return (completed / displaySections.length) * 100;
  }, [displaySections]);

  // Find current active section
  const currentActiveSection = useMemo(() => {
    return displaySections.find(s => s.status === "in_progress");
  }, [displaySections]);

  // Handle section click
  const handleSectionClick = useCallback((section: AgendaSection) => {
    if (onSectionChange) {
      const viewMap: Record<string, string> = {
        "segue": "overview",
        "scorecard": "scorecard", 
        "goals": "goals",
        "headlines": "headlines",
        "todos": "todos",
        "ids": "issues",
        "conclude": "conclude"
      };
      
      const key = normalizeToKey(section.name);
      const viewSection = viewMap[key] || viewMap[section.id] || "overview";
      onSectionChange(viewSection);
    }
  }, [onSectionChange, normalizeToKey]);

  // Handle mark complete and next
  const handleCompleteAndNext = useCallback(async (section: AgendaSection) => {
    // Only works when we have real sessions - button should be disabled if not
    if (sessions.length === 0) {
      return;
    }

    try {
      await completeSectionMutation.mutateAsync(section.id);
      
      const currentIndex = displaySections.findIndex(s => s.id === section.id);
      const nextSection = displaySections[currentIndex + 1];
      
      if (nextSection) {
        const sessionData = sessions.find(s => 
          s.id === nextSection.id || s.sectionOrder === nextSection.order
        );
        
        if (sessionData) {
          await startSectionMutation.mutateAsync(sessionData.id);
        }
        
        handleSectionClick(nextSection);
      }
    } catch (error) {
      console.error("Failed to complete section:", error);
      toast({ title: "Failed to complete section", variant: "destructive" });
    }
  }, [completeSectionMutation, startSectionMutation, displaySections, sessions, handleSectionClick, toast]);

  // Sidebar content
  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-gray-950">
      {/* Total Timer Header */}
      <div className="p-3 border-b">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-muted-foreground font-medium">Total</span>
          <span className="text-sm font-mono font-bold">{formatTime(elapsedTime)}</span>
        </div>
        {/* Orange Progress Bar */}
        <Progress 
          value={Math.min((elapsedTime / (totalPlannedDuration * 60 * 1000)) * 100, 100)} 
          className="h-1 [&>div]:bg-orange-500"
        />
      </div>

      {/* Section Timer with Controls - Only show when in progress */}
      {meeting.status === "in_progress" && currentActiveSection && (
        <div className="p-3 border-b">
          <div className="flex items-center justify-between mb-2">
            <span className="text-lg font-mono font-bold">
              {formatTime(currentSectionElapsed)}
            </span>
          </div>
          {/* Playback Controls */}
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button 
              variant="ghost" 
              size="sm" 
              className="h-7 w-7 p-0"
              onClick={onPause}
              disabled={isControlLoading}
            >
              <Pause className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0">
              <ChevronRight className="h-4 w-4" />
            </Button>
            <span className="text-xs text-muted-foreground ml-2">ELAPSED</span>
          </div>
        </div>
      )}

      {/* Paused Controls */}
      {meeting.status === "paused" && (
        <div className="p-3 border-b">
          <div className="flex items-center justify-between mb-2">
            <span className="text-lg font-mono font-bold text-yellow-600">
              {formatTime(elapsedTime)}
            </span>
            <Badge variant="secondary">Paused</Badge>
          </div>
          <Button 
            onClick={onResume}
            disabled={isControlLoading}
            size="sm"
            className="w-full bg-green-600 hover:bg-green-700 text-white"
          >
            <Play className="h-4 w-4 mr-2" />
            Resume
          </Button>
        </div>
      )}

      {/* Start Meeting Button (for scheduled state) */}
      {meeting.status === "scheduled" && onStart && (
        <div className="p-3 border-b">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground">Ready to start</span>
            <Badge variant="outline">Scheduled</Badge>
          </div>
          <Button
            onClick={onStart}
            disabled={isControlLoading}
            className="w-full bg-green-600 hover:bg-green-700 text-white"
          >
            <Play className="h-4 w-4 mr-2" />
            Start Meeting
          </Button>
        </div>
      )}

      {/* Agenda Header */}
      <div className="px-3 py-2 border-b">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium">Agenda</span>
          <span className="text-xs text-muted-foreground">{displaySections.filter(s => s.status === "completed").length}/{displaySections.length}</span>
        </div>
        <div className="flex items-center justify-between text-xs text-muted-foreground mt-1">
          <span>Progress</span>
          <span>{Math.round(progressPercent)}%</span>
        </div>
      </div>

      {/* Agenda Items List */}
      <ScrollArea className="flex-1">
        <div className="py-1">
          {displaySections.map((section, index) => {
            const isActive = section.status === "in_progress";
            const isCompleted = section.status === "completed";
            const isPending = section.status === "pending";
            const timer = sectionTimers[section.id];
            
            return (
              <div key={section.id} className="px-2 py-1">
                {/* Section Row */}
                <button
                  onClick={() => handleSectionClick(section)}
                  className={`w-full text-left py-2 px-2 rounded transition-colors ${
                    isActive ? 'bg-orange-50 dark:bg-orange-950/20 border-l-2 border-orange-500' : 'hover:bg-muted/50'
                  } ${isCompleted ? 'opacity-60' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      {isCompleted ? (
                        <CheckCircle className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                      ) : isActive ? (
                        <Circle className="h-4 w-4 text-orange-500 fill-orange-500 mt-0.5 shrink-0" />
                      ) : (
                        <Circle className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className={`text-xs font-medium leading-tight ${
                          isCompleted ? 'text-muted-foreground line-through' : 
                          isActive ? 'text-orange-600 dark:text-orange-400' : ''
                        }`}>
                          {section.name}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2">
                          <span>{section.plannedDuration} min planned</span>
                          {/* Show elapsed time for active/completed sections */}
                          {timer && timer.elapsedTime > 0 && (
                            <span className={`font-mono ${
                              isActive ? 'text-orange-600 dark:text-orange-400' : ''
                            }`}>
                              ({formatTime(timer.elapsedTime)})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <Badge variant={isPending ? "outline" : isActive ? "default" : "secondary"} className="text-xs shrink-0">
                      {isPending ? "pending" : isActive ? "active" : section.status}
                    </Badge>
                  </div>
                </button>
                
                {/* Mark Complete Button - only for pending/in_progress */}
                {(isPending || isActive) && (
                  <Button
                    onClick={() => handleCompleteAndNext(section)}
                    disabled={completeSectionMutation.isPending || sessions.length === 0}
                    variant="secondary"
                    size="sm"
                    className="w-full mt-1 h-7 text-xs bg-gray-900 hover:bg-gray-800 text-white dark:bg-gray-100 dark:hover:bg-gray-200 dark:text-gray-900 disabled:opacity-50"
                  >
                    <CheckCircle className="h-3 w-3 mr-1" />
                    Mark Complete & Next
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </ScrollArea>

      {/* Bottom Action Buttons */}
      <div className="p-3 border-t space-y-2">
        <div className="flex flex-col gap-1">
          <Button variant="ghost" size="sm" className="justify-start h-8 text-xs">
            <Target className="h-3 w-3 mr-2" />
            Tangent
          </Button>
          <Button variant="ghost" size="sm" className="justify-start h-8 text-xs">
            <Eye className="h-3 w-3 mr-2" />
            View tools
          </Button>
          <Button variant="ghost" size="sm" className="justify-start h-8 text-xs">
            <StickyNote className="h-3 w-3 mr-2" />
            Show notes
          </Button>
        </div>
        
        {/* Finish Button */}
        {(meeting.status === "in_progress" || meeting.status === "paused") && onComplete && (
          <Button
            onClick={onComplete}
            disabled={isControlLoading}
            className="w-full bg-orange-500 hover:bg-orange-600 text-white"
          >
            <Square className="h-4 w-4 mr-2" />
            Finish
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <div className={`hidden md:flex flex-col h-full border-r ${className}`}>
        {sidebarContent}
      </div>

      {/* Mobile Bottom Sheet Overlay */}
      {isMobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/50" onClick={onMobileClose}>
          <div 
            className="fixed bottom-0 left-0 right-0 max-h-[85vh] bg-card border-t border-border rounded-t-2xl flex flex-col shadow-2xl" 
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drag Handle */}
            <div className="flex justify-center py-2">
              <div className="w-10 h-1 bg-muted-foreground/30 rounded-full" />
            </div>
            
            {/* Mobile Header */}
            <div className="px-4 pb-3 border-b flex items-center justify-between">
              <h3 className="font-semibold">Meeting Agenda</h3>
              <Button variant="ghost" size="sm" onClick={onMobileClose}>
                <X className="h-5 w-5" />
              </Button>
            </div>
            
            <div className="flex-1 overflow-auto">
              {sidebarContent}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

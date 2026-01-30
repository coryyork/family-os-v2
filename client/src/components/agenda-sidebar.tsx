import { useState, useEffect, useCallback, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { 
  Pause,
  Play,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Target,
  ExternalLink,
  StickyNote,
  LogOut,
  X
} from "lucide-react";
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

interface AgendaSection {
  id: string;
  name: string;
  plannedDuration: number;
  order: number;
  status: "pending" | "in_progress" | "completed" | "skipped";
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
  const [activeSection, setActiveSection] = useState<string | null>(null);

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
        status: "pending" as const
      }))
    : hardcodedDefaultAgenda;

  // Convert sessions to agenda sections
  const baseAgendaSections: AgendaSection[] = sessions.length > 0 
    ? sessions.map(session => ({
        id: session.id,
        name: session.sectionName.toUpperCase(),
        plannedDuration: session.plannedDuration || 5,
        order: session.sectionOrder,
        status: session.status as "pending" | "in_progress" | "completed" | "skipped"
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

  // Track active section from timing data
  useEffect(() => {
    const runningSection = sectionTimings.find(t => t.status === "in_progress");
    if (runningSection) {
      const correspondingSection = displaySections.find(section => {
        const sectionKey = normalizeToKey(section.name);
        return runningSection.sectionKey === sectionKey;
      });
      if (correspondingSection) {
        setActiveSection(correspondingSection.id);
      }
    }
  }, [sectionTimings, displaySections, normalizeToKey]);

  // Format time display (MM:SS)
  const formatTime = useCallback((ms: number): string => {
    const totalSeconds = Math.floor(ms / 1000);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }, []);

  // Calculate progress percentage based on time
  const progressPercent = useMemo(() => {
    const totalPlannedMs = totalPlannedDuration * 60 * 1000;
    return Math.min((elapsedTime / totalPlannedMs) * 100, 100);
  }, [elapsedTime, totalPlannedDuration]);

  // Find current active section index
  const currentActiveSectionData = useMemo(() => {
    return displaySections.find(s => s.status === "in_progress" || s.id === activeSection);
  }, [displaySections, activeSection]);

  // Determine which section is the first incomplete one (for visual active state)
  const firstIncompleteIndex = useMemo(() => {
    const idx = displaySections.findIndex(s => s.status !== "completed");
    return idx >= 0 ? idx : 0;
  }, [displaySections]);

  // Handle section click - navigate to section and show toast notification
  const handleSectionClick = useCallback((section: AgendaSection, index: number) => {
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
      
      // Show toast notification when switching sections
      toast({
        title: `${section.name}`,
        description: `Now viewing section ${index + 1} of ${displaySections.length}`,
        duration: 2000,
      });
      
      onSectionChange(viewSection, true); // true = manual navigation
    }
  }, [onSectionChange, normalizeToKey, toast, displaySections.length]);

  // Sidebar content matching reference design exactly
  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-gray-950" style={{ width: '140px' }}>
      {/* Total Timer Header */}
      <div className="p-2 border-b border-gray-200 dark:border-gray-800">
        <div className="flex items-center gap-1.5 mb-1.5">
          <span className="text-[10px] text-gray-500 font-medium">Total:</span>
          <span className="text-[10px] font-mono font-medium">{formatTime(elapsedTime)}</span>
        </div>
        {/* Orange Progress Bar */}
        <Progress 
          value={progressPercent} 
          className="h-1 [&>div]:bg-orange-500"
        />
      </div>

      {/* Section Timer with Controls */}
      {(meeting.status === "in_progress" || meeting.status === "paused") && (
        <div className="p-2 border-b border-gray-200 dark:border-gray-800">
          <div className="text-sm font-mono font-bold mb-1.5">
            {formatTime(currentSectionElapsed)}
          </div>
          {/* Playback Controls */}
          <div className="flex items-center gap-0.5">
            <button className="p-0.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded text-gray-600">
              <ChevronsLeft className="h-3 w-3" />
            </button>
            <button className="p-0.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded text-gray-600">
              <ChevronLeft className="h-3 w-3" />
            </button>
            {meeting.status === "paused" ? (
              <button 
                onClick={onResume}
                disabled={isControlLoading}
                className="p-0.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded text-gray-600"
              >
                <Play className="h-3 w-3" />
              </button>
            ) : (
              <button 
                onClick={onPause}
                disabled={isControlLoading}
                className="p-0.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded text-gray-600"
              >
                <Pause className="h-3 w-3" />
              </button>
            )}
            <button className="p-0.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded text-gray-600">
              <ChevronRight className="h-3 w-3" />
            </button>
            <span className="text-[9px] text-gray-400 ml-1 uppercase">Elapsed</span>
          </div>
        </div>
      )}

      {/* Start Meeting Button (for scheduled state) */}
      {meeting.status === "scheduled" && onStart && (
        <div className="p-2 border-b border-gray-200 dark:border-gray-800">
          <Button
            onClick={onStart}
            disabled={isControlLoading}
            size="sm"
            className="w-full h-7 text-[10px] bg-green-600 hover:bg-green-700 text-white"
          >
            <Play className="h-3 w-3 mr-1" />
            Start Meeting
          </Button>
        </div>
      )}

      {/* Agenda Items List */}
      <ScrollArea className="flex-1">
        <div className="py-1">
          {displaySections.map((section, index) => {
            const isActive = section.status === "in_progress" || 
              (section.id === activeSection) || 
              (meeting.status === "in_progress" && index === firstIncompleteIndex && !activeSection);
            const isCompleted = section.status === "completed";
            
            return (
              <button
                key={section.id}
                onClick={() => handleSectionClick(section, index)}
                className={`w-full text-left py-1.5 px-2 transition-colors ${
                  isActive ? 'border-l-2 border-orange-500 bg-orange-50/50 dark:bg-orange-950/20' : 'border-l-2 border-transparent'
                } ${isCompleted ? 'opacity-50' : ''} hover:bg-gray-50 dark:hover:bg-gray-900`}
              >
                <div className="flex items-start justify-between gap-1">
                  <div className="min-w-0 flex-1">
                    <span className={`text-[10px] font-medium leading-tight ${
                      isActive ? 'text-orange-600 dark:text-orange-400' : 
                      isCompleted ? 'text-gray-400 line-through' : 'text-gray-700 dark:text-gray-300'
                    }`}>
                      {index + 1}. {section.name}
                    </span>
                  </div>
                  <span className="text-[10px] text-gray-400 shrink-0 whitespace-nowrap">
                    {section.plannedDuration} MIN
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </ScrollArea>

      {/* Bottom Action Buttons */}
      <div className="p-2 border-t border-gray-200 dark:border-gray-800 space-y-1">
        <button className="w-full flex items-center gap-1.5 py-1 px-1.5 text-[10px] text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-900 rounded transition-colors">
          <Target className="h-3 w-3" />
          <span>Tangent</span>
        </button>
        <button className="w-full flex items-center gap-1.5 py-1 px-1.5 text-[10px] text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-900 rounded transition-colors">
          <ExternalLink className="h-3 w-3" />
          <span>View tools</span>
        </button>
        <button className="w-full flex items-center gap-1.5 py-1 px-1.5 text-[10px] text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-900 rounded transition-colors">
          <StickyNote className="h-3 w-3" />
          <span>Show notes</span>
        </button>
        
        {/* Red Finish Button */}
        {(meeting.status === "in_progress" || meeting.status === "paused") && onComplete && (
          <button
            onClick={onComplete}
            disabled={isControlLoading}
            className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 mt-2 text-[10px] font-medium text-white bg-red-500 hover:bg-red-600 rounded transition-colors disabled:opacity-50"
          >
            <LogOut className="h-3 w-3" />
            <span>Finish</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <div className={`hidden md:flex flex-col h-full border-r border-gray-200 dark:border-gray-800 ${className}`} style={{ width: '140px' }}>
        {sidebarContent}
      </div>

      {/* Mobile Bottom Sheet Overlay */}
      {isMobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/50" onClick={onMobileClose}>
          <div 
            className="fixed bottom-0 left-0 right-0 max-h-[85vh] bg-white dark:bg-gray-950 border-t border-gray-200 dark:border-gray-800 rounded-t-2xl flex flex-col shadow-2xl" 
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drag Handle */}
            <div className="flex justify-center py-2">
              <div className="w-10 h-1 bg-gray-300 dark:bg-gray-700 rounded-full" />
            </div>
            
            {/* Mobile Header */}
            <div className="px-4 pb-3 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
              <h3 className="font-semibold text-sm">Meeting Agenda</h3>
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

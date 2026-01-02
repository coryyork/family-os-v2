import { useState, useEffect, useCallback, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { 
  Pause,
  Play,
  Square,
  CheckCircle, 
  Circle, 
  Timer,
  Clock,
  FileText,
  Edit3,
  Save,
  SkipForward,
  X
} from "lucide-react";
import { format, formatDuration, intervalToDuration } from "date-fns";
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
  plannedDuration: number; // in minutes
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

export function AgendaSidebar({ meeting, sectionTimings = [], className = "", currentViewSection, onSectionChange, isMobileOpen = false, onMobileClose, onStart, onPause, onResume, onComplete, isControlLoading = false }: AgendaSidebarProps) {
  const { toast } = useToast();
  const [sectionTimers, setSectionTimers] = useState<SectionTimers>({});
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [editingNotes, setEditingNotes] = useState<string | null>(null);
  const [sectionNotes, setSectionNotes] = useState<Record<string, string>>({});

  // Fetch meeting sessions (agenda items)
  const { data: sessions = [], isLoading: sessionsLoading } = useQuery<MeetingSession[]>({
    queryKey: ["/api/meetings", meeting.id, "sessions"],
    enabled: !!meeting.id
  });

  // Fetch team's default agenda template (for when no sessions exist yet)
  const { data: teamDefaultAgenda } = useQuery<MeetingAgendaTemplate | null>({
    queryKey: ["/api/teams", meeting.teamId, "meeting-agendas", "default"],
    enabled: !!meeting.teamId && sessions.length === 0
  });

  // COMPLETE Weekly Pulse template (7 sections) if no sessions exist and no custom template
  const hardcodedDefaultAgenda: AgendaSection[] = [
    { id: "segue", name: "Segue", plannedDuration: 5, order: 1, status: "pending" },
    { id: "scorecard", name: "Scorecard Review", plannedDuration: 5, order: 2, status: "pending" },
    { id: "goals", name: "Goals Review", plannedDuration: 5, order: 3, status: "pending" },
    { id: "headlines", name: "Headlines", plannedDuration: 5, order: 4, status: "pending" },
    { id: "todos", name: "To-Do List", plannedDuration: 5, order: 5, status: "pending" },
    { id: "ids", name: "IDS (Issues/Discussions)", plannedDuration: 60, order: 6, status: "pending" },
    { id: "conclude", name: "Conclude", plannedDuration: 5, order: 7, status: "pending" }
  ];

  // Use team's custom agenda template if available, otherwise use hardcoded default
  const defaultAgenda: AgendaSection[] = teamDefaultAgenda?.sections?.length 
    ? teamDefaultAgenda.sections.map((section, index) => ({
        id: section.id,
        name: section.name,
        plannedDuration: section.durationMinutes,
        order: section.sortOrder,
        status: "pending" as const,
        notes: section.description || ""
      }))
    : hardcodedDefaultAgenda;

  // Convert sessions to agenda sections or use default
  const baseAgendaSections: AgendaSection[] = sessions.length > 0 
    ? sessions.map(session => ({
        id: session.id,
        name: session.sectionName,
        plannedDuration: session.plannedDuration || 5,
        order: session.sectionOrder,
        status: session.status as "pending" | "in_progress" | "completed" | "skipped",
        notes: session.notes || ""
      })).sort((a, b) => a.order - b.order)
    : defaultAgenda;

  // Merge section timing data to get real-time status
  const agendaSections = useMemo(() => {
    return baseAgendaSections.map(section => {
      // Normalize section name to key - handle all variants
      const normalizeToKey = (name: string): string => {
        const lower = name.toLowerCase();
        if (lower.includes("segue") || lower.includes("wins")) return "segue";
        if (lower.includes("scorecard")) return "scorecard";
        if (lower.includes("goal")) return "goals";
        if (lower.includes("headline")) return "headlines";
        if (lower.includes("todo") || lower.includes("to-do")) return "todos";
        if (lower.includes("ids") || lower.includes("issue") || lower.includes("discuss")) return "ids";
        if (lower.includes("conclude")) return "conclude";
        return name.toLowerCase().replace(/[^a-z]/g, "");
      };
      
      // Find matching section timing by normalized key
      const timingKey = normalizeToKey(section.name);
      const timing = sectionTimings.find(t => t.sectionKey === timingKey || normalizeToKey(t.sectionKey) === timingKey);
      
      if (timing) {
        // Use timing status if available
        return {
          ...section,
          status: timing.status as "pending" | "in_progress" | "completed" | "skipped"
        };
      }
      
      return section;
    });
  }, [baseAgendaSections, sectionTimings]);

  // Normalize sections to remove logical duplicates - prefer latest status
  const normalizedSections = useMemo(() => {
    const statusRank = { completed: 3, in_progress: 2, pending: 1, skipped: 0 };
    const byKey = new Map<string, AgendaSection>();
    
    for (const section of agendaSections) {
      const logicalKey = String(section.order); // Use order as logical identifier
      const existing = byKey.get(logicalKey);
      
      // Keep the section with higher status rank (completed > in_progress > pending > skipped)
      if (!existing || statusRank[section.status] > statusRank[existing.status]) {
        byKey.set(logicalKey, section);
      }
    }
    
    return Array.from(byKey.values());
  }, [agendaSections]);

  // Sort sections for display - completed and skipped go to bottom
  const displaySections = useMemo(() => {
    const getStatusOrder = (status: string) => {
      switch (status) {
        case "in_progress": return 0;
        case "pending": return 1;
        case "completed": return 2;
        case "skipped": return 3;
        default: return 4;
      }
    };
    
    return [...normalizedSections].sort((a, b) => {
      // Sort by status first, then by original order
      const statusDiff = getStatusOrder(a.status) - getStatusOrder(b.status);
      if (statusDiff !== 0) return statusDiff;
      return a.order - b.order;
    });
  }, [normalizedSections]);

  // FIXED: Timer calculation using server state
  const calculateSectionElapsedTime = useCallback((session: any): number => {
    if (!session.startedAt) return 0;
    
    const startTime = new Date(session.startedAt).getTime();
    const totalPausedMs = session.totalPausedMs || 0;
    
    if (session.status === 'completed') {
      // Use actual duration if completed
      return session.actualDuration ? session.actualDuration * 60 * 1000 : 0;
    } else if (session.status === 'in_progress' && session.pausedAt) {
      // Session is paused - calculate up to pause time
      const pausedTime = new Date(session.pausedAt).getTime();
      return Math.max(0, (pausedTime - startTime) - totalPausedMs);
    } else if (session.status === 'in_progress') {
      // Session is running - calculate current elapsed time
      return Math.max(0, (Date.now() - startTime) - totalPausedMs);
    }
    
    return 0;
  }, []);

  // Timer effects for running sections using section timing data
  useEffect(() => {
    const intervals: Record<string, NodeJS.Timeout> = {};
    
    // Find sections that are actively running
    const runningSections = sectionTimings.filter(timing => timing.status === 'in_progress');
    
    console.log('🐛 TIMER DEBUG: All section timings:', sectionTimings);
    console.log('🐛 TIMER DEBUG: Running sections:', runningSections);
    console.log('🐛 TIMER DEBUG: Display sections:', displaySections);
    
    runningSections.forEach(timing => {
      // Map section keys to display section IDs
      const sectionIdMap: Record<string, string> = {
        "segue": "segue",
        "scorecard": "scorecard", 
        "goals": "goals",
        "headlines": "headlines",
        "todos": "todos",
        "ids": "ids",
        "conclude": "conclude"
      };
      
      const displaySectionId = sectionIdMap[timing.sectionKey];
      
      // Find corresponding display section (either from sessions or default agenda)
      const correspondingSection = displaySections.find(section => {
        // For default agenda items, use the mapped ID
        if (section.id === displaySectionId) return true;
        // For session items, check by name (matching the backend)
        const sectionNameMap: Record<string, string> = {
          "segue": "Segue",
          "scorecard": "Scorecard",  // Fixed from "Scorecard Review"
          "goals": "Goals",  // Fixed from "Goals Review"
          "headlines": "Headlines",
          "todos": "ToDos",  // Fixed from "To-Do List"
          "ids": "IDS (Issues)",  // Fixed from "IDS (Issues/Discussions)"
          "conclude": "Conclude"
        };
        return section.name === sectionNameMap[timing.sectionKey];
      });
      
      console.log('🐛 TIMER DEBUG: Processing timing:', {
        sectionKey: timing.sectionKey,
        status: timing.status,
        lastStartedAt: timing.lastStartedAt,
        displaySectionId,
        correspondingSection: correspondingSection ? correspondingSection.name : 'NOT FOUND'
      });

      if (correspondingSection && timing.lastStartedAt) {
        console.log('🐛 TIMER DEBUG: Setting up timer for section:', correspondingSection.name);
        intervals[correspondingSection.id] = setInterval(() => {
          const startTime = new Date(timing.lastStartedAt!).getTime();
          const baseTime = timing.totalMs || 0;
          const currentElapsed = baseTime + Math.max(0, Date.now() - startTime);
          
          console.log('🐛 TIMER DEBUG: Updating timer:', {
            section: correspondingSection.name,
            startTime: new Date(startTime),
            baseTime,
            currentElapsed,
            formattedTime: Math.floor(currentElapsed / 60000) + ':' + String(Math.floor((currentElapsed % 60000) / 1000)).padStart(2, '0')
          });
          
          setSectionTimers(prev => ({
            ...prev,
            [correspondingSection.id]: {
              ...prev[correspondingSection.id],
              isRunning: true,
              elapsedTime: currentElapsed
            }
          }));
        }, 1000);
      } else {
        console.log('🐛 TIMER DEBUG: Skipping timer setup:', {
          correspondingSection: !!correspondingSection,
          lastStartedAt: !!timing.lastStartedAt
        });
      }
    });
    
    return () => {
      Object.values(intervals).forEach(interval => clearInterval(interval));
    };
  }, [displaySections, sectionTimings]);

  // CRITICAL: Initialize section timers and notes from server state (STATE REHYDRATION)
  useEffect(() => {
    const timers: SectionTimers = {};
    const notes: Record<string, string> = {};
    
    // Initialize from sessions (for notes)
    sessions.forEach(session => {
      if (session.notes) {
        notes[session.id] = session.notes;
      }
    });
    
    // Initialize timers from section timing data
    sectionTimings.forEach(timing => {
      // Map section keys to display section IDs
      const sectionIdMap: Record<string, string> = {
        "segue": "segue",
        "scorecard": "scorecard",
        "goals": "goals",
        "headlines": "headlines",
        "todos": "todos",
        "ids": "ids",
        "conclude": "conclude"
      };
      
      const displaySectionId = sectionIdMap[timing.sectionKey];
      
      // Find corresponding display section
      const correspondingSection = displaySections.find(section => {
        // For default agenda items, use the mapped ID
        if (section.id === displaySectionId) return true;
        // For session items, check by name (matching the backend)
        const sectionNameMap: Record<string, string> = {
          "segue": "Segue",
          "scorecard": "Scorecard",  // Fixed from "Scorecard Review"
          "goals": "Goals",  // Fixed from "Goals Review"
          "headlines": "Headlines",
          "todos": "ToDos",  // Fixed from "To-Do List"
          "ids": "IDS (Issues)",  // Fixed from "IDS (Issues/Discussions)"
          "conclude": "Conclude"
        };
        return section.name === sectionNameMap[timing.sectionKey];
      });
      
      if (correspondingSection) {
        const isRunning = timing.status === 'in_progress';
        
        // Calculate elapsed time from section timing data
        let elapsedTime = timing.totalMs || 0;
        if (isRunning && timing.lastStartedAt) {
          const startTime = new Date(timing.lastStartedAt).getTime();
          elapsedTime += Math.max(0, Date.now() - startTime);
        }
        
        timers[correspondingSection.id] = {
          isRunning,
          elapsedTime
        };
        
        // Track active section
        if (isRunning) {
          setActiveSection(correspondingSection.id);
        }
      }
    });
    
    setSectionTimers(timers);
    setSectionNotes(notes);
  }, [displaySections, sectionTimings]);

  // Section control mutations
  const startSectionMutation = useMutation({
    mutationFn: (sectionId: string) => 
      apiRequest("POST", `/api/sessions/${sectionId}/start`),
    onSuccess: (_, sectionId) => {
      // Timer state will be updated via server state rehydration
      setActiveSection(sectionId);
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meeting.id, "sessions"] });
      toast({ title: "Section started" });
    }
  });

  const completeSectionMutation = useMutation({
    mutationFn: (sectionId: string) => 
      apiRequest("POST", `/api/sessions/${sectionId}/complete`),
    onSuccess: (_, sectionId) => {
      // FIXED: Remove automatic section advancement - user should control navigation
      // Only complete the current section without auto-starting the next one
      setActiveSection(null);
      toast({ title: "Section completed" });
      
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meeting.id, "sessions"] });
    }
  });

  const saveNotesMutation = useMutation({
    mutationFn: ({ sectionId, notes }: { sectionId: string; notes: string }) =>
      apiRequest("PATCH", `/api/sessions/${sectionId}/notes`, { notes }),
    onSuccess: () => {
      setEditingNotes(null);
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meeting.id, "sessions"] });
      toast({ title: "Notes saved" });
    }
  });

  // CRITICAL: Add missing pause/resume/skip session mutations
  const pauseSectionMutation = useMutation({
    mutationFn: (sectionId: string) => 
      apiRequest(`/api/sessions/${sectionId}/pause`, "POST"),
    onSuccess: (_, sectionId) => {
      // Timer state will be updated via server state rehydration
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meeting.id, "sessions"] });
      toast({ title: "Section paused" });
    },
    onError: () => {
      toast({ title: "Failed to pause section", variant: "destructive" });
    }
  });

  const resumeSectionMutation = useMutation({
    mutationFn: (sectionId: string) => 
      apiRequest(`/api/sessions/${sectionId}/resume`, "POST"),
    onSuccess: (_, sectionId) => {
      // Timer state will be updated via server state rehydration
      setActiveSection(sectionId);
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meeting.id, "sessions"] });
      toast({ title: "Section resumed" });
    },
    onError: () => {
      toast({ title: "Failed to resume section", variant: "destructive" });
    }
  });

  const skipSectionMutation = useMutation({
    mutationFn: (sectionId: string) => 
      apiRequest(`/api/sessions/${sectionId}/skip`, "POST"),
    onSuccess: (_, sectionId) => {
      // Timer state will be updated via server state rehydration
      setActiveSection(null);
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meeting.id, "sessions"] });
      toast({ title: "Section skipped" });
    },
    onError: () => {
      toast({ title: "Failed to skip section", variant: "destructive" });
    }
  });

  // Format timer display
  const formatSectionTimer = useCallback((milliseconds: number): string => {
    const duration = intervalToDuration({ start: 0, end: milliseconds });
    const minutes = duration.minutes || 0;
    const seconds = duration.seconds || 0;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }, []);

  // Calculate overall progress
  const calculateProgress = () => {
    const completed = displaySections.filter(s => s.status === "completed").length;
    const total = displaySections.length;
    return (completed / total) * 100;
  };

  // Get status color and icon
  const getStatusDisplay = (status: string, isActive: boolean = false) => {
    switch (status) {
      case "completed":
        return { 
          icon: <CheckCircle className="h-4 w-4 text-green-600" />, 
          color: "text-green-600",
          badge: "default" as const
        };
      case "in_progress":
        return { 
          icon: <Timer className="h-4 w-4 text-blue-600" />, 
          color: "text-blue-600",
          badge: "default" as const
        };
      case "skipped":
        return { 
          icon: <SkipForward className="h-4 w-4 text-gray-400" />, 
          color: "text-gray-400",
          badge: "secondary" as const
        };
      default:
        return { 
          icon: <Circle className="h-4 w-4 text-gray-400" />, 
          color: isActive ? "text-primary" : "text-gray-400",
          badge: "outline" as const
        };
    }
  };

  // Handle section start - now only handles navigation, not timing
  const handleStartSection = (section: AgendaSection) => {
    // Let the meeting room page handle section timing to avoid conflicts
    if (onSectionChange) {
      // Map section names to view sections (handles both default and database session names)
      const sectionNameToView: Record<string, string> = {
        "Segue": "overview",
        "Segue (Wins)": "overview",
        "Scorecard": "scorecard",
        "Scorecard Review": "scorecard",
        "Goals": "goals",
        "Goals Review": "goals",
        "Headlines": "headlines",
        "To-Do List": "todos",
        "ToDos": "todos",
        "Todos": "todos",
        "IDS": "issues",
        "IDS (Issues)": "issues",
        "IDS (Issues/Discussions)": "issues",
        "IDS (Identify, Discuss, Solve)": "issues",
        "Conclude": "conclude"
      };
      
      // Also support legacy ID-based lookup for hardcoded default agenda
      const idToView: Record<string, string> = {
        "segue": "overview",
        "scorecard": "scorecard",
        "goals": "goals",
        "headlines": "headlines", 
        "todos": "todos",
        "ids": "issues",
        "conclude": "conclude"
      };
      
      // Try name first, then ID, then default to overview
      const viewSection = sectionNameToView[section.name] || idToView[section.id] || "overview";
      onSectionChange(viewSection);
    }
  };

  const handleSaveNotes = (sectionId: string) => {
    const notes = sectionNotes[sectionId] || "";
    saveNotesMutation.mutate({ sectionId, notes });
  };

  // Complete section and automatically start next section with timer
  const handleCompleteSection = useCallback(async (currentSection: AgendaSection) => {
    console.log("🔄 Starting handleCompleteSection for:", currentSection);
    try {
      // Complete the current section
      console.log("✅ Completing current section:", currentSection.id);
      await completeSectionMutation.mutateAsync(currentSection.id);
      
      // FIXED: Use normalizedSections to maintain correct order (not displaySections which is sorted by status)
      const sortedSections = [...normalizedSections].sort((a, b) => a.order - b.order);
      const currentIndex = sortedSections.findIndex(s => s.id === currentSection.id);
      const nextSection = sortedSections[currentIndex + 1];
      console.log("🔍 Next section found:", nextSection);
      
      if (nextSection && onSectionChange) {
        // Find the actual session ID for the next section from the sessions data
        console.log("🔍 Available sessions:", sessions);
        console.log("🔍 Looking for next section:", nextSection);
        
        // Match by session ID (most reliable since nextSection is built from sessions)
        // or by section order (fallback)
        const nextSessionData = sessions.find(session => 
          session.id === nextSection.id || 
          session.sectionOrder === nextSection.order
        );
        
        console.log("🎯 Found next session data:", nextSessionData);
        
        // Automatically START the next section (puts it in "in_progress" status)
        if (nextSessionData) {
          try {
            console.log("🚀 Starting next session:", nextSessionData.id);
            await startSectionMutation.mutateAsync(nextSessionData.id);
            console.log("✅ Successfully started next session");
          } catch (startError) {
            console.warn("❌ Failed to auto-start next section:", startError);
          }
        } else {
          console.warn("❌ Could not find session data for next section:", nextSection);
        }
        
        // Don't manually trigger section change - let the auto-display logic in
        // meeting-room-page.tsx detect the "in_progress" status and show content automatically
        // This ensures the scorecard/goals/todos/etc display immediately when their section starts
        
        toast({
          title: "Section Completed",
          description: `${currentSection.name} completed. ${nextSection.name} started automatically.`,
        });
      } else {
        // No next section - meeting complete
        toast({
          title: "Section Completed",
          description: `${currentSection.name} completed. All sections finished!`,
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to complete section",
        variant: "destructive"
      });
    }
  }, [completeSectionMutation, startSectionMutation, normalizedSections, onSectionChange, toast]);

  return (
    <>
      {/* Desktop Sidebar */}
      <div className={`flex flex-col h-full bg-card ${className}`}>
      {/* Header */}
      <div className="p-3 border-b border-border">
        {/* Start Meeting Button for Scheduled Meetings */}
        {meeting.status === "scheduled" && onStart && (
          <div className="mb-3 p-2 bg-primary/5 rounded-lg border border-primary/20">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium text-muted-foreground">Ready to start</span>
              </div>
              <Badge variant="outline" className="text-xs">Scheduled</Badge>
            </div>
            <Button
              onClick={onStart}
              disabled={isControlLoading}
              size="sm"
              className="w-full h-8 bg-green-600 hover:bg-green-700 text-white"
              data-testid="sidebar-button-start"
            >
              <Play className="h-3 w-3 mr-1" />
              Start Meeting
            </Button>
          </div>
        )}
        
        {/* Meeting Timer Display */}
        {meeting.startedAt && (meeting.status === "in_progress" || meeting.status === "paused") && (
          <div className="mb-3 p-2 bg-primary/5 rounded-lg border border-primary/20">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" />
                <span className={`text-xl font-mono font-bold ${
                  meeting.status === "paused" ? "text-yellow-600 dark:text-yellow-400" : "text-green-600 dark:text-green-400"
                }`}>
                  {(() => {
                    const totalPausedMs = meeting.totalPausedMs || 0;
                    const startTime = new Date(meeting.startedAt!).getTime();
                    let elapsed = 0;
                    if (meeting.status === "paused" && meeting.pausedAt) {
                      elapsed = Math.max(0, new Date(meeting.pausedAt).getTime() - startTime - totalPausedMs);
                    } else {
                      elapsed = Math.max(0, Date.now() - startTime - totalPausedMs);
                    }
                    const duration = intervalToDuration({ start: 0, end: elapsed });
                    const hours = duration.hours || 0;
                    const minutes = duration.minutes || 0;
                    const seconds = duration.seconds || 0;
                    if (hours > 0) {
                      return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
                    }
                    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
                  })()}
                </span>
                {meeting.status === "in_progress" && (
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                )}
              </div>
              <Badge variant={meeting.status === "paused" ? "secondary" : "default"} className="text-xs">
                {meeting.status === "paused" ? "Paused" : "Live"}
              </Badge>
            </div>
            
            {/* Control Buttons */}
            <div className="flex gap-2">
              {meeting.status === "in_progress" && onPause && (
                <Button
                  onClick={onPause}
                  disabled={isControlLoading}
                  variant="secondary"
                  size="sm"
                  className="flex-1 h-8"
                  data-testid="sidebar-button-pause"
                >
                  <Pause className="h-3 w-3 mr-1" />
                  Pause
                </Button>
              )}
              {meeting.status === "paused" && onResume && (
                <Button
                  onClick={onResume}
                  disabled={isControlLoading}
                  size="sm"
                  className="flex-1 h-8 bg-green-600 hover:bg-green-700 text-white"
                  data-testid="sidebar-button-resume"
                >
                  <Play className="h-3 w-3 mr-1" />
                  Resume
                </Button>
              )}
              {onComplete && (
                <Button
                  onClick={onComplete}
                  disabled={isControlLoading}
                  variant="destructive"
                  size="sm"
                  className="flex-1 h-8"
                  data-testid="sidebar-button-end"
                >
                  <Square className="h-3 w-3 mr-1" />
                  End
                </Button>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between mb-2">
          <h3 className="font-semibold text-foreground text-sm">Agenda</h3>
          <Badge variant="outline" className="text-xs">
            {displaySections.filter(s => s.status === "completed").length}/{displaySections.length}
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

      {/* Agenda Sections */}
      <div className="flex-1 overflow-y-auto">
        <div className="p-2 space-y-1.5">
          {displaySections.map((section) => {
            const timer = sectionTimers[section.id];
            const statusDisplay = getStatusDisplay(section.status, activeSection === section.id);
            const isActive = activeSection === section.id;
            const isEditing = editingNotes === section.id;
            
            return (
              <Card 
                key={`section-${section.order}`} 
                className={`transition-all ${
                  isActive ? 'ring-2 ring-primary border-primary' : ''
                } ${
                  section.status === 'completed' ? 'opacity-60 bg-muted/30' : ''
                } ${
                  section.status === 'skipped' ? 'opacity-50 bg-muted/20' : ''
                }`}
                data-testid={`agenda-section-${section.id}`}
              >
                <CardHeader className="pb-1 pt-2 px-2">
                  <div className="flex items-center justify-between">
                    <button
                      onClick={async () => {
                        // Auto-start timer if section is pending
                        if (section.status === "pending" && sessions.length > 0) {
                          try {
                            await startSectionMutation.mutateAsync(section.id);
                          } catch (error) {
                            console.error("Failed to start section:", error);
                          }
                        }
                        
                        if (onSectionChange) {
                          // Normalize section name to get the proper key
                          // This handles both default agenda (where id is the key) and database sessions (where id is UUID)
                          const normalizeToKey = (section: AgendaSection): string | null => {
                            // First try using the ID if it matches our expected keys
                            const validKeys = ["segue", "scorecard", "goals", "headlines", "todos", "ids", "conclude"];
                            if (validKeys.includes(section.id)) {
                              return section.id;
                            }
                            
                            // Otherwise, normalize based on the section name
                            const nameMap: Record<string, string> = {
                              "Segue": "segue",
                              "Scorecard": "scorecard",
                              "Scorecard Review": "scorecard",
                              "Goals": "goals",
                              "Goals Review": "goals",
                              "Headlines": "headlines",
                              "To-Do List": "todos",
                              "ToDos": "todos",
                              "IDS (Issues/Discussions)": "ids",
                              "IDS (Issues)": "ids",
                              "Conclude": "conclude"
                            };
                            
                            return nameMap[section.name] || null; // Return null for custom sections
                          };
                          
                          const sectionKey = normalizeToKey(section);
                          
                          // Map agenda sections directly - let meeting room handle the overview display
                          const contentMap: Record<string, string> = {
                            "segue": "overview",
                            "scorecard": "scorecard",
                            "goals": "goals",
                            "headlines": "headlines",
                            "todos": "todos",
                            "ids": "issues",
                            "conclude": "conclude"
                          };
                          
                          // For custom sections, pass a special identifier with section name and notes
                          if (!sectionKey) {
                            // Encode custom section: "custom:SectionName:description"
                            const customId = `custom:${encodeURIComponent(section.name)}:${encodeURIComponent(section.notes || '')}`;
                            onSectionChange(customId);
                          } else {
                            const viewSection = contentMap[sectionKey] || "overview";
                            onSectionChange(viewSection);
                          }
                        }
                      }}
                      className={`flex items-center gap-3 text-left hover:bg-muted/50 rounded-md p-3 transition-all duration-200 cursor-pointer w-full min-w-0 ${
                        (() => {
                          // Determine if this section is currently active
                          const contentMap: Record<string, string> = {
                            "segue": "overview",
                            "scorecard": "scorecard",
                            "goals": "goals",
                            "headlines": "headlines",
                            "todos": "todos",
                            "ids": "issues",
                            "conclude": "overview"
                          };
                          const contentType = contentMap[section.id] || "overview";
                          const isActive = currentViewSection === contentType;
                          return isActive ? "bg-primary/10 border border-primary/20" : "hover:bg-muted/30";
                        })()
                      }`}
                      data-testid={`button-section-${section.id}`}
                    >
                      {statusDisplay.icon}
                      <div className="flex-1 min-w-0">
                        <h4 className="font-medium text-sm truncate">{section.name}</h4>
                        <p className="text-xs text-muted-foreground">
                          {section.plannedDuration} min planned
                        </p>
                      </div>
                    </button>
                    <Badge variant={statusDisplay.badge} className="text-xs ml-2 shrink-0">
                      {section.status.replace('_', ' ')}
                    </Badge>
                  </div>
                </CardHeader>
                
                <CardContent className="pt-0 px-2 pb-2 space-y-1.5">
                  {/* Timer Display */}
                  {timer && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between p-1.5 bg-muted/50 rounded-md">
                        <div className="flex items-center gap-2">
                          <Clock className="h-4 w-4 text-muted-foreground" />
                          <span className="text-sm font-mono">
                            {formatSectionTimer(timer.elapsedTime)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            / {section.plannedDuration}m
                          </span>
                        </div>
                        {timer.isRunning && (
                          <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                        )}
                      </div>
                      
                      {/* Section Progress Bar */}
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">Progress</span>
                          <span className={`font-medium ${
                            timer.elapsedTime > section.plannedDuration * 60 * 1000
                              ? 'text-red-600 dark:text-red-400' 
                              : 'text-muted-foreground'
                          }`}>
                            {Math.round((timer.elapsedTime / (section.plannedDuration * 60 * 1000)) * 100)}%
                          </span>
                        </div>
                        <Progress 
                          value={Math.min((timer.elapsedTime / (section.plannedDuration * 60 * 1000)) * 100, 100)}
                          className={`h-1 ${
                            timer.elapsedTime > section.plannedDuration * 60 * 1000
                              ? '[&>div]:bg-red-500' 
                              : ''
                          }`}
                        />
                        {/* Time Warning */}
                        {timer.elapsedTime > section.plannedDuration * 60 * 1000 && (
                          <p className="text-xs text-red-600 dark:text-red-400 font-medium">
                            ⚠️ Over planned time by {formatSectionTimer(timer.elapsedTime - (section.plannedDuration * 60 * 1000))}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                  
                  {/* Section Controls */}
                  <div className="flex gap-2">
                    {/* Always show Mark Complete button for pending/in_progress sections */}
                    {(section.status === "pending" || section.status === "in_progress") && (
                      <Button
                        onClick={() => handleCompleteSection(section)}
                        disabled={completeSectionMutation.isPending}
                        size="sm"
                        variant="default"
                        className="w-full"
                        data-testid={`button-mark-complete-${section.id}`}
                      >
                        <CheckCircle className="h-3 w-3 mr-2" />
                        {completeSectionMutation.isPending ? "Completing..." : "Mark Complete & Next"}
                      </Button>
                    )}
                    
                    {/* Show completed status */}
                    {section.status === "completed" && (
                      <Badge variant="default" className="flex-1 justify-center text-xs">
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Completed
                      </Badge>
                    )}
                    
                    {/* Show skipped status */}
                    {section.status === "skipped" && (
                      <Badge variant="secondary" className="flex-1 justify-center text-xs">
                        <SkipForward className="h-3 w-3 mr-1" />
                        Skipped
                      </Badge>
                    )}
                  </div>
                  
                  {/* Section Notes - Only show for active/in_progress sections */}
                  {(isActive || section.status === 'in_progress') && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-medium text-muted-foreground">Notes</label>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            if (isEditing) {
                              handleSaveNotes(section.id);
                            } else {
                              setEditingNotes(section.id);
                            }
                          }}
                          className="h-5 px-2 text-xs"
                          data-testid={`button-edit-notes-${section.id}`}
                        >
                          {isEditing ? (
                            <>
                              <Save className="h-3 w-3 mr-1" />
                              Save
                            </>
                          ) : (
                            <>
                              <Edit3 className="h-3 w-3 mr-1" />
                              Edit
                            </>
                          )}
                        </Button>
                      </div>
                      
                      {isEditing ? (
                        <Textarea
                          value={sectionNotes[section.id] || ""}
                          onChange={(e) => setSectionNotes(prev => ({
                            ...prev,
                            [section.id]: e.target.value
                          }))}
                          placeholder="Add notes for this section..."
                          className="text-xs min-h-[50px] resize-none"
                          data-testid={`textarea-notes-${section.id}`}
                        />
                      ) : (
                        <div className="p-2 bg-muted/20 rounded-md min-h-[40px]">
                          {sectionNotes[section.id] || section.notes ? (
                            <p className="text-xs text-muted-foreground whitespace-pre-wrap">
                              {sectionNotes[section.id] || section.notes}
                            </p>
                          ) : (
                            <p className="text-xs text-muted-foreground/60 italic">
                              No notes yet
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
      </div>

      {/* Mobile Overlay */}
      {isMobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/50" onClick={onMobileClose}>
          <div 
            className="fixed right-0 top-0 h-full w-80 max-w-[90vw] bg-card border-l border-border flex flex-col transform transition-transform duration-300 ease-in-out" 
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile Header with Close Button */}
            <div className="p-3 border-b border-border">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold text-foreground text-sm">Agenda</h3>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-xs">
                    {displaySections.filter(s => s.status === "completed").length}/{displaySections.length}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={onMobileClose}
                    data-testid="button-close-mobile-agenda"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              
              {/* Start Meeting Button for Scheduled Meetings - Mobile */}
              {meeting.status === "scheduled" && onStart && (
                <div className="mb-2 p-2 bg-primary/5 rounded-lg border border-primary/20">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-primary" />
                      <span className="text-sm font-medium text-muted-foreground">Ready to start</span>
                    </div>
                    <Badge variant="outline" className="text-xs">Scheduled</Badge>
                  </div>
                  <Button
                    onClick={onStart}
                    disabled={isControlLoading}
                    size="sm"
                    className="w-full h-8 bg-green-600 hover:bg-green-700 text-white"
                    data-testid="mobile-sidebar-button-start"
                  >
                    <Play className="h-3 w-3 mr-1" />
                    Start Meeting
                  </Button>
                </div>
              )}
              
              {/* Meeting Timer Display for Mobile */}
              {meeting.startedAt && (meeting.status === "in_progress" || meeting.status === "paused") && (
                <div className="mb-2 p-2 bg-primary/5 rounded-lg border border-primary/20">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-primary" />
                      <span className={`text-xl font-mono font-bold ${
                        meeting.status === "paused" ? "text-yellow-600 dark:text-yellow-400" : "text-green-600 dark:text-green-400"
                      }`}>
                        {(() => {
                          const totalPausedMs = meeting.totalPausedMs || 0;
                          const startTime = new Date(meeting.startedAt!).getTime();
                          let elapsed = 0;
                          if (meeting.status === "paused" && meeting.pausedAt) {
                            elapsed = Math.max(0, new Date(meeting.pausedAt).getTime() - startTime - totalPausedMs);
                          } else {
                            elapsed = Math.max(0, Date.now() - startTime - totalPausedMs);
                          }
                          const duration = intervalToDuration({ start: 0, end: elapsed });
                          const hours = duration.hours || 0;
                          const minutes = duration.minutes || 0;
                          const seconds = duration.seconds || 0;
                          if (hours > 0) {
                            return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
                          }
                          return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
                        })()}
                      </span>
                      {meeting.status === "in_progress" && (
                        <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                      )}
                    </div>
                    <Badge variant={meeting.status === "paused" ? "secondary" : "default"} className="text-xs">
                      {meeting.status === "paused" ? "Paused" : "Live"}
                    </Badge>
                  </div>
                  
                  {/* Control Buttons for Mobile */}
                  <div className="flex gap-2">
                    {meeting.status === "in_progress" && onPause && (
                      <Button
                        onClick={onPause}
                        disabled={isControlLoading}
                        variant="secondary"
                        size="sm"
                        className="flex-1 h-8"
                        data-testid="mobile-sidebar-button-pause"
                      >
                        <Pause className="h-3 w-3 mr-1" />
                        Pause
                      </Button>
                    )}
                    {meeting.status === "paused" && onResume && (
                      <Button
                        onClick={onResume}
                        disabled={isControlLoading}
                        size="sm"
                        className="flex-1 h-8 bg-green-600 hover:bg-green-700 text-white"
                        data-testid="mobile-sidebar-button-resume"
                      >
                        <Play className="h-3 w-3 mr-1" />
                        Resume
                      </Button>
                    )}
                    {onComplete && (
                      <Button
                        onClick={onComplete}
                        disabled={isControlLoading}
                        variant="destructive"
                        size="sm"
                        className="flex-1 h-8"
                        data-testid="mobile-sidebar-button-end"
                      >
                        <Square className="h-3 w-3 mr-1" />
                        End
                      </Button>
                    )}
                  </div>
                </div>
              )}
              
              {/* Overall Progress */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Progress</span>
                  <span className="text-muted-foreground">{Math.round(calculateProgress())}%</span>
                </div>
                <Progress value={calculateProgress()} className="h-1.5" />
              </div>
            </div>

            {/* Mobile Agenda Sections */}
            <ScrollArea className="flex-1">
              <div className="p-2 space-y-2">
                {displaySections.map((section) => {
                  const timer = sectionTimers[section.id];
                  const statusDisplay = getStatusDisplay(section.status, activeSection === section.id);
                  const isActive = activeSection === section.id;
                  const isEditing = editingNotes === section.id;
                  
                  return (
                    <Card 
                      key={`section-${section.order}`} 
                      className={`transition-all ${
                        isActive ? 'ring-2 ring-primary border-primary' : ''
                      } ${
                        section.status === 'completed' ? 'opacity-60 bg-muted/30' : ''
                      } ${
                        section.status === 'skipped' ? 'opacity-50 bg-muted/20' : ''
                      }`}
                      data-testid={`mobile-agenda-section-${section.id}`}
                    >
                      <CardHeader className="pb-1 pt-2 px-2">
                        <div className="flex items-center justify-between">
                          <button
                            onClick={async () => {
                              // Auto-start timer if section is pending
                              if (section.status === "pending" && sessions.length > 0) {
                                try {
                                  await startSectionMutation.mutateAsync(section.id);
                                } catch (error) {
                                  console.error("Failed to start section:", error);
                                }
                              }
                              
                              if (onSectionChange) {
                                // Normalize section name to get the proper key
                                // This handles both default agenda (where id is the key) and database sessions (where id is UUID)
                                const normalizeToKey = (section: AgendaSection): string | null => {
                                  // First try using the ID if it matches our expected keys
                                  const validKeys = ["segue", "scorecard", "goals", "headlines", "todos", "ids", "conclude"];
                                  if (validKeys.includes(section.id)) {
                                    return section.id;
                                  }
                                  
                                  // Otherwise, normalize based on the section name
                                  const nameMap: Record<string, string> = {
                                    "Segue": "segue",
                                    "Scorecard": "scorecard",
                                    "Scorecard Review": "scorecard",
                                    "Goals": "goals",
                                    "Goals Review": "goals",
                                    "Headlines": "headlines",
                                    "To-Do List": "todos",
                                    "ToDos": "todos",
                                    "IDS (Issues/Discussions)": "ids",
                                    "IDS (Issues)": "ids",
                                    "Conclude": "conclude"
                                  };
                                  
                                  return nameMap[section.name] || null; // Return null for custom sections
                                };
                                
                                const sectionKey = normalizeToKey(section);
                                
                                // Map agenda sections to view sections
                                const contentMap: Record<string, string> = {
                                  "segue": "overview",
                                  "scorecard": "scorecard",
                                  "goals": "goals",
                                  "headlines": "headlines",
                                  "todos": "todos",
                                  "ids": "issues",
                                  "conclude": "conclude"
                                };
                                
                                // For custom sections, pass a special identifier with section name and notes
                                if (!sectionKey) {
                                  // Encode custom section: "custom:SectionName:description"
                                  const customId = `custom:${encodeURIComponent(section.name)}:${encodeURIComponent(section.notes || '')}`;
                                  onSectionChange(customId);
                                } else {
                                  const viewSection = contentMap[sectionKey] || "overview";
                                  onSectionChange(viewSection);
                                }
                                // Close mobile agenda when navigating
                                onMobileClose?.();
                              }
                            }}
                            className={`flex items-center gap-3 text-left hover:bg-muted/50 rounded p-2 transition-colors ${
                              (() => {
                                const contentMap: Record<string, string> = {
                                  "segue": "overview",
                                  "scorecard": "scorecard",
                                  "goals": "goals",
                                  "headlines": "headlines",
                                  "todos": "todos",
                                  "ids": "issues",
                                  "conclude": "overview"
                                };
                                const contentType = contentMap[section.id] || "overview";
                                const isActive = currentViewSection === contentType;
                                return isActive ? "bg-primary/10" : "";
                              })()
                            }`}
                            data-testid={`button-mobile-section-${section.id}`}
                          >
                            {statusDisplay.icon}
                            <div>
                              <h4 className="font-medium text-sm">{section.name}</h4>
                              <p className="text-xs text-muted-foreground">
                                {section.plannedDuration} min planned
                              </p>
                            </div>
                          </button>
                          <Badge variant={statusDisplay.badge} className="text-xs">
                            {section.status.replace('_', ' ')}
                          </Badge>
                        </div>
                      </CardHeader>
                      
                      <CardContent className="pt-0 px-2 pb-2 space-y-1.5">
                        {/* Timer Display */}
                        {timer && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between p-1.5 bg-muted/50 rounded-md">
                              <div className="flex items-center gap-2">
                                <Clock className="h-4 w-4 text-muted-foreground" />
                                <span className="text-sm font-mono">
                                  {formatSectionTimer(timer.elapsedTime)}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  / {section.plannedDuration}m
                                </span>
                              </div>
                              {timer.isRunning && (
                                <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                              )}
                            </div>
                            
                            {/* Section Progress Bar */}
                            <div className="space-y-1">
                              <div className="flex justify-between text-xs">
                                <span className="text-muted-foreground">Progress</span>
                                <span className={`font-medium ${
                                  timer.elapsedTime > section.plannedDuration * 60 * 1000
                                    ? 'text-red-600 dark:text-red-400' 
                                    : 'text-muted-foreground'
                                }`}>
                                  {Math.round((timer.elapsedTime / (section.plannedDuration * 60 * 1000)) * 100)}%
                                </span>
                              </div>
                              <Progress 
                                value={Math.min((timer.elapsedTime / (section.plannedDuration * 60 * 1000)) * 100, 100)}
                                className={`h-1 ${
                                  timer.elapsedTime > section.plannedDuration * 60 * 1000
                                    ? '[&>div]:bg-red-500' 
                                    : ''
                                }`}
                              />
                              {/* Time Warning */}
                              {timer.elapsedTime > section.plannedDuration * 60 * 1000 && (
                                <p className="text-xs text-red-600 dark:text-red-400 font-medium">
                                  ⚠️ Over planned time by {formatSectionTimer(timer.elapsedTime - (section.plannedDuration * 60 * 1000))}
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                        
                        {/* Section Controls */}
                        <div className="flex gap-2">
                          {/* Always show Mark Complete button for pending/in_progress sections */}
                          {(section.status === "pending" || section.status === "in_progress") && (
                            <Button
                              onClick={() => handleCompleteSection(section)}
                              disabled={completeSectionMutation.isPending}
                              size="sm"
                              variant="default"
                              className="w-full"
                              data-testid={`button-mobile-mark-complete-${section.id}`}
                            >
                              <CheckCircle className="h-3 w-3 mr-2" />
                              {completeSectionMutation.isPending ? "Completing..." : "Mark Complete & Next"}
                            </Button>
                          )}
                          
                          {/* Show completed status */}
                          {section.status === "completed" && (
                            <Badge variant="default" className="flex-1 justify-center text-xs">
                              <CheckCircle className="h-3 w-3 mr-1" />
                              Completed
                            </Badge>
                          )}
                          
                          {/* Show skipped status */}
                          {section.status === "skipped" && (
                            <Badge variant="secondary" className="flex-1 justify-center text-xs">
                              <SkipForward className="h-3 w-3 mr-1" />
                              Skipped
                            </Badge>
                          )}
                        </div>
                        
                        {/* Section Notes */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-medium text-muted-foreground">Notes</label>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                if (isEditing) {
                                  handleSaveNotes(section.id);
                                } else {
                                  setEditingNotes(section.id);
                                }
                              }}
                              className="h-6 px-2 text-xs"
                              data-testid={`button-mobile-edit-notes-${section.id}`}
                            >
                              {isEditing ? (
                                <>
                                  <Save className="h-3 w-3 mr-1" />
                                  Save
                                </>
                              ) : (
                                <>
                                  <Edit3 className="h-3 w-3 mr-1" />
                                  Edit
                                </>
                              )}
                            </Button>
                          </div>
                          
                          {isEditing ? (
                            <Textarea
                              value={sectionNotes[section.id] || ""}
                              onChange={(e) => setSectionNotes(prev => ({
                                ...prev,
                                [section.id]: e.target.value
                              }))}
                              placeholder="Add notes for this section..."
                              className="text-xs min-h-[60px] resize-none"
                              data-testid={`textarea-mobile-notes-${section.id}`}
                            />
                          ) : (
                            <div className="p-2 bg-muted/20 rounded-md min-h-[60px]">
                              {sectionNotes[section.id] || section.notes ? (
                                <p className="text-xs text-muted-foreground whitespace-pre-wrap">
                                  {sectionNotes[section.id] || section.notes}
                                </p>
                              ) : (
                                <p className="text-xs text-muted-foreground/60 italic">
                                  No notes yet
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </ScrollArea>
          </div>
        </div>
      )}
    </>
  );
}
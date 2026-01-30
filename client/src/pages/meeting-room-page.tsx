import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Alert, AlertDescription } from "@/components/ui/alert";
import Header from "@/components/layout/header";
import { MeetingTimer } from "@/components/meeting-timer";
import { TimerChip } from "@/components/timer-chip";
import { AgendaSidebar } from "@/components/agenda-sidebar";
import { TeamDataSections } from "@/components/team-data-sections";
import { MeetingRatingModal } from "@/components/meetings/meeting-rating-modal";
import { MeetingRatingsPanel } from "@/components/meetings/meeting-ratings-panel";
import { useToast } from "@/hooks/use-toast";
import { 
  Play, 
  Pause, 
  Square, 
  Clock, 
  Users, 
  FileText, 
  CheckCircle, 
  Circle, 
  Timer,
  Target,
  BarChart3,
  Newspaper,
  CheckSquare,
  MessageSquare,
  ArrowLeft,
  Video,
  Edit3,
  Save,
  Menu,
  X,
  ClipboardList
} from "lucide-react";
import { format, formatDuration, intervalToDuration, formatDistanceToNow } from "date-fns";
import type { 
  Meeting, 
  MeetingSession, 
  MeetingAttendee, 
  User, 
  Goal, 
  Todo, 
  Scorecard,
  Headline 
} from "@shared/schema";

interface MeetingTimer {
  isRunning: boolean;
  startTime: Date | null;
  pausedTime: number; // accumulated paused time in milliseconds
  elapsedTime: number; // current elapsed time in milliseconds
}

interface TeamMeetingData {
  goals: Goal[];
  todos: Todo[];
  scorecards: Scorecard[];
  headlines: Headline[];
  stats: {
    totalGoals: number;
    completedGoals: number;
    activeTodos: number;
    overdueTodos: number;
    openIssues: number;
    completedIssues: number;
  };
}

interface SectionTiming {
  sectionKey: string;
  totalMs: number;
  plannedDurationMin: number | null;
  status: string;
  lastStartedAt: Date | null;
}

export default function MeetingRoomPage() {
  const { meetingId } = useParams<{ meetingId: string }>();
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const { toast } = useToast();

  // Timer state
  const [timer, setTimer] = useState<MeetingTimer>({
    isRunning: false,
    startTime: null,
    pausedTime: 0,
    elapsedTime: 0
  });

  // UI state
  const [meetingNotes, setMeetingNotes] = useState("");
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [sectionNotes, setSectionNotes] = useState<Record<string, string>>({});
  
  // Section timing state
  const [currentActiveSection, setCurrentActiveSection] = useState<string | null>("overview"); // Initialize to default tab
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [currentViewSection, setCurrentViewSection] = useState<string>("overview");
  const [activeAgendaItem, setActiveAgendaItem] = useState<string | null>(null); // Track active agenda item
  const previousAgendaItemRef = useRef<string | null>(null); // Track previous agenda item for timing
  const isManualNavigationRef = useRef<boolean>(false); // Track if navigation was manual (from handleCompleteSection)
  
  // Mobile agenda sidebar state
  const [isMobileAgendaOpen, setIsMobileAgendaOpen] = useState(false);
  
  // Rating modal state
  const [showRatingModal, setShowRatingModal] = useState(false);

  // Fetch meeting data
  const { data: meeting, isLoading: meetingLoading, error: meetingError } = useQuery<Meeting>({
    queryKey: ["/api/meetings", meetingId],
    enabled: !!meetingId && !!user // Wait for authentication to be ready
  });

  // Fetch meeting attendees
  const { data: attendees = [], isLoading: attendeesLoading } = useQuery<MeetingAttendee[]>({
    queryKey: ["/api/meetings", meetingId, "attendees"],
    enabled: !!meetingId && !!user // Wait for authentication to be ready
  });

  // Fetch team data for meeting context
  const { data: teamData, isLoading: teamDataLoading } = useQuery<TeamMeetingData>({
    queryKey: ["/api/teams", meeting?.teamId, "meeting-data"],
    enabled: !!meeting?.teamId
  });

  // Fetch section timing data
  const { data: sectionTimings = [], isLoading: sectionTimingsLoading } = useQuery<SectionTiming[]>({
    queryKey: ["/api/meetings", meetingId, "sections"],
    enabled: !!meetingId && !!user, // Always fetch to support auto-start logic
    refetchInterval: meeting?.status === "in_progress" ? 5000 : false, // Less frequent polling to prevent UI blocking
  });

  // Fetch meeting sessions to detect agenda changes
  const { data: sessions = [] } = useQuery<MeetingSession[]>({
    queryKey: ["/api/meetings", meetingId, "sessions"],
    enabled: !!meetingId && !!user,
    refetchInterval: meeting?.status === "in_progress" ? 5000 : false, // Poll for session status changes
  });

  // Auto-display content when agenda section changes to "in_progress"
  useEffect(() => {
    // FIXED: Don't override manual navigation from handleCompleteSection
    // Only auto-update if this wasn't a manual navigation
    if (isManualNavigationRef.current) {
      console.log("🚫 Skipping auto-display - manual navigation in progress");
      // Reset the flag after 6 seconds (longer than the 5-second poll interval)
      // This ensures the flag is still set when the next poll happens
      setTimeout(() => {
        isManualNavigationRef.current = false;
        console.log("✅ Manual navigation flag cleared after timeout");
      }, 6000); // 6 second buffer (> 5 second poll interval)
      return;
    }
    
    // Find the session that is currently in progress
    const activeSession = sessions.find(session => session.status === "in_progress");
    
    if (activeSession) {
      // Normalize section name to get the proper key
      const normalizeToKey = (sessionName: string): string | null => {
        const nameMap: Record<string, string> = {
          "Segue": "segue",
          "Segue (Wins)": "segue",
          "Scorecard": "scorecard",
          "Scorecard Review": "scorecard",
          "Goals": "goals",
          "Goals Review": "goals",
          "Headlines": "headlines",
          "To-Do List": "todos",
          "ToDos": "todos",
          "Todos": "todos",
          "IDS": "ids",
          "IDS (Issues/Discussions)": "ids",
          "IDS (Issues)": "ids",
          "IDS (Identify, Discuss, Solve)": "ids",
          "Conclude": "conclude"
        };
        
        return nameMap[sessionName] || null; // Return null for custom sections
      };
      
      const sectionKey = normalizeToKey(activeSession.sectionName);
      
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
      
      // Determine view section - handle custom sections with special identifier
      let viewSection: string;
      if (!sectionKey) {
        // Custom section - encode the name and notes
        const sessionNotes = activeSession.notes || "";
        viewSection = `custom:${encodeURIComponent(activeSession.sectionName)}:${encodeURIComponent(sessionNotes)}`;
      } else {
        viewSection = contentMap[sectionKey] || "overview";
      }
      
      // Only update if different from current state to avoid unnecessary re-renders
      if (viewSection !== activeAgendaItem) {
        console.log("🎯 Auto-displaying content for active session:", {
          sessionName: activeSession.sectionName,
          sectionKey,
          viewSection
        });
        setActiveAgendaItem(viewSection);
      }
    }
  }, [sessions, activeAgendaItem]);

  // Timer effect
  useEffect(() => {
    let interval: NodeJS.Timeout;
    
    if (timer.isRunning && timer.startTime) {
      interval = setInterval(() => {
        const now = Date.now();
        const elapsed = now - timer.startTime!.getTime() - timer.pausedTime;
        setTimer(prev => ({ ...prev, elapsedTime: elapsed }));
      }, 1000);
    }
    
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [timer.isRunning, timer.startTime, timer.pausedTime]);

  // Initialize meeting notes and timer state
  useEffect(() => {
    if (meeting) {
      setMeetingNotes(meeting.notes || "");
      
      // CRITICAL FIX: Initialize timer based on meeting status with proper pause tracking
      const totalPausedMs = meeting.totalPausedMs || 0;
      
      if (meeting.status === "in_progress" && meeting.startedAt) {
        const startTime = new Date(meeting.startedAt);
        // FIXED: Calculate elapsed time properly by subtracting accumulated paused time
        const rawElapsed = Date.now() - startTime.getTime();
        const elapsed = Math.max(0, rawElapsed - totalPausedMs);
        
        setTimer({
          isRunning: true,
          startTime,
          pausedTime: totalPausedMs, // CRITICAL: Use server's totalPausedMs
          elapsedTime: elapsed
        });
      } else if (meeting.status === "paused" && meeting.startedAt) {
        const startTime = new Date(meeting.startedAt);
        // CRITICAL: For paused meetings, calculate time up to when it was paused
        let elapsed = 0;
        if (meeting.pausedAt) {
          // Calculate elapsed time up to when meeting was paused
          const pausedAtTime = new Date(meeting.pausedAt).getTime();
          elapsed = Math.max(0, pausedAtTime - startTime.getTime() - totalPausedMs);
        }
        
        setTimer({
          isRunning: false,
          startTime,
          pausedTime: totalPausedMs, // CRITICAL: Use server's totalPausedMs  
          elapsedTime: elapsed
        });
      }
    }
  }, [meeting]);

  // Meeting control mutations
  const startMeetingMutation = useMutation({
    mutationFn: () => apiRequest("POST", `/api/meetings/${meetingId}/start`),
    onSuccess: () => {
      setTimer({
        isRunning: true,
        startTime: new Date(),
        pausedTime: 0, // Reset on fresh start
        elapsedTime: 0
      });
      
      // Invalidate queries to refresh all data
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meetingId] });
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meetingId, "sections"] });
      
      toast({ title: "Meeting started successfully" });
    },
    onError: (error: any) => {
      console.error("Failed to start meeting:", error);
      toast({ 
        title: "Failed to start meeting", 
        description: error?.message || "Please try again",
        variant: "destructive" 
      });
    }
  });

  const pauseMeetingMutation = useMutation({
    mutationFn: () => apiRequest("POST", `/api/meetings/${meetingId}/pause`),
    onSuccess: () => {
      // CRITICAL: On pause, preserve current elapsed time - server handles pausedAt timestamp
      setTimer(prev => ({
        ...prev,
        isRunning: false
      }));
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meetingId] });
      toast({ title: "Meeting paused" });
    },
    onError: (error: any) => {
      console.error("Failed to pause meeting:", error);
      toast({ 
        title: "Failed to pause meeting", 
        description: error?.message || "Please try again",
        variant: "destructive" 
      });
    }
  });

  const resumeMeetingMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", `/api/meetings/${meetingId}/resume`);
      return response.json();
    },
    onSuccess: (updatedMeeting) => {
      // CRITICAL: On resume, update pausedTime with server's totalPausedMs
      const totalPausedMs = Math.max(0, updatedMeeting?.totalPausedMs || 0); // DEFENSIVE: Ensure non-negative
      setTimer(prev => ({
        ...prev,
        isRunning: true,
        pausedTime: totalPausedMs // CRITICAL: Sync with server
      }));
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meetingId] });
      toast({ title: "Meeting resumed" });
    },
    onError: (error: any) => {
      console.error("Failed to resume meeting:", error);
      toast({ 
        title: "Failed to resume meeting", 
        description: error?.message || "Please try again",
        variant: "destructive" 
      });
    }
  });

  const completeMeetingMutation = useMutation({
    mutationFn: () => apiRequest("POST", `/api/meetings/${meetingId}/complete`),
    onSuccess: () => {
      setTimer(prev => ({
        ...prev,
        isRunning: false
      }));
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meetingId] });
      toast({ title: "Meeting completed successfully" });
    },
    onError: (error: any) => {
      console.error("Failed to complete meeting:", error);
      toast({ 
        title: "Failed to complete meeting", 
        description: error?.message || "Please try again",
        variant: "destructive" 
      });
    }
  });

  // Notes saving mutation
  const saveNotesMutation = useMutation({
    mutationFn: (notes: string) => 
      apiRequest("PATCH", `/api/meetings/${meetingId}`, { notes }),
    onSuccess: () => {
      setIsEditingNotes(false);
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meetingId] });
      toast({ title: "Notes saved successfully" });
    }
  });

  // Helper function to get section timing by key
  const getSectionTiming = useCallback((sectionKey: string): SectionTiming | undefined => {
    return sectionTimings.find(timing => timing.sectionKey === sectionKey);
  }, [sectionTimings]);

  // Section timing mutations
  const enterSectionMutation = useMutation({
    mutationFn: (sectionKey: string) => 
      apiRequest("POST", `/api/meetings/${meetingId}/sections/enter`, { sectionKey }),
    onSuccess: () => {
      // Invalidate section timings to get fresh data
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meetingId, "sections"] });
    },
    onError: (error: any) => {
      console.error("Failed to enter section:", error);
      // Don't show toast to avoid interrupting user flow
    }
  });

  const leaveSectionMutation = useMutation({
    mutationFn: (sectionKey: string) => 
      apiRequest("POST", `/api/meetings/${meetingId}/sections/leave`, { sectionKey }),
    onSuccess: () => {
      // Invalidate section timings to get fresh data
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meetingId, "sections"] });
    },
    onError: (error: any) => {
      console.error("Failed to leave section:", error);
      // Don't show toast to avoid interrupting user flow
    }
  });

  // Mapping between view sections and timing section keys
  const viewSectionToTimingKey: Record<string, string> = {
    "overview": "segue",
    "scorecard": "scorecard",
    "goals": "goals",
    "headlines": "headlines",
    "todos": "todos",
    "issues": "ids",  // Map issues view to ids timing key
    "ids": "ids",
    "conclude": "conclude"
  };

  // Map session name to timing key - handles various naming conventions
  const getTimingKeyFromSessionName = useCallback((sessionName: string): string => {
    const nameToKeyMap: Record<string, string> = {
      "Segue": "segue",
      "Segue (Wins)": "segue",
      "Scorecard": "scorecard",
      "Scorecard Review": "scorecard",
      "Goals": "goals",
      "Goals Review": "goals",
      "Headlines": "headlines",
      "ToDos": "todos",
      "To-Do List": "todos",
      "IDS (Issues)": "ids",
      "IDS (Issues/Discussions)": "ids",
      "IDS (Identify, Discuss, Solve)": "ids",
      "Conclude": "conclude"
    };
    return nameToKeyMap[sessionName] || "scorecard"; // Default to scorecard if unknown
  }, []);

  // Section change handler that manages both view and timing
  const handleSectionChange = useCallback((newViewSection: string, isManual: boolean = false) => {
    console.log("🎯 handleSectionChange called with:", newViewSection, "isManual:", isManual);
    
    // Set manual navigation flag if this is from handleCompleteSection
    if (isManual) {
      isManualNavigationRef.current = true;
      console.log("✅ Manual navigation flag set");
    }
    
    // For agenda items (scorecard, goals, headlines, todos, issues, conclude, custom), 
    // stay in overview mode but track what content to show
    let contentToShow: string | null = null;
    
    if (newViewSection === "overview") {
      // Plain overview, no specific content
      contentToShow = null;
    } else if (["scorecard", "goals", "headlines", "todos", "issues", "conclude"].includes(newViewSection)) {
      // Standard sections - show this content within the overview
      contentToShow = newViewSection;
    } else if (newViewSection.startsWith("custom:")) {
      // Custom section - pass the full token through to be rendered
      contentToShow = newViewSection;
      console.log("✅ Handling custom section:", newViewSection);
    } else {
      // Some other view - shouldn't happen but handle it
      contentToShow = newViewSection;
    }
    
    console.log("🐛 DEBUG: Section change", {
      newViewSection,
      contentToShow,
      isCustomSection: newViewSection.startsWith("custom:"),
      meetingStatus: meeting?.status,
      previousActiveAgendaItem: activeAgendaItem
    });
    
    // Force update active agenda item - use direct value instead of function
    setActiveAgendaItem(contentToShow);
    
    // Always stay in overview mode
    setCurrentViewSection("overview");
    setCurrentActiveSection("overview");
    
    // Log after state update to verify
    console.log("✅ State updated - activeAgendaItem will be:", contentToShow);
  }, [meeting?.status, activeAgendaItem]);

  // Track the last canonical (non-custom) section for timing resumption
  const lastCanonicalSectionRef = useRef<string | null>(null);
  
  // Handle section timing when activeAgendaItem changes
  useEffect(() => {
    // Handle initial load: don't trigger timing APIs on first render
    if (isInitialLoad) {
      console.log("🐛 DEBUG: Skipping timing due to initial load");
      return;
    }

    // Only trigger timing when meeting is in progress
    if (meeting?.status !== "in_progress") {
      console.log("🐛 DEBUG: Skipping timing - meeting not in progress:", meeting?.status);
      return;
    }
    
    // Helper to check if a value is a custom section token
    const isCustomSection = (value: string | null): boolean => {
      return value !== null && value.startsWith("custom:");
    };
    
    // Helper to get timing key from view section
    const getTimingKey = (viewSection: string | null): string | null => {
      if (!viewSection) return null;
      if (isCustomSection(viewSection)) return null; // Custom sections have no timing key
      return viewSectionToTimingKey[viewSection] || viewSection;
    };
    
    // Get the current and previous section keys
    const firstSession = sessions.sort((a, b) => a.sectionOrder - b.sectionOrder)[0];
    const fallbackKey = firstSession ? getTimingKeyFromSessionName(firstSession.sectionName) : "scorecard";
    
    const isCurrentCustom = isCustomSection(activeAgendaItem);
    const isPreviousCustom = isCustomSection(previousAgendaItemRef.current);
    
    console.log("🐛 DEBUG: Timing check", {
      activeAgendaItem,
      previousAgendaItem: previousAgendaItemRef.current,
      isCurrentCustom,
      isPreviousCustom,
      lastCanonicalSection: lastCanonicalSectionRef.current
    });
    
    // Case 1: Entering a custom section - don't make timing calls, just update ref
    if (isCurrentCustom) {
      console.log("🐛 DEBUG: Entering custom section, pausing timing");
      previousAgendaItemRef.current = activeAgendaItem;
      return;
    }
    
    // Case 2: Exiting custom section to canonical section OR overview
    if (isPreviousCustom && !isCurrentCustom) {
      console.log("🐛 DEBUG: Exiting custom section");
      
      // If going to overview (null), skip all timing - just show overview without changing timing
      if (!activeAgendaItem) {
        console.log("🐛 DEBUG: Going to overview from custom, skipping timing");
        previousAgendaItemRef.current = activeAgendaItem;
        return;
      }
      
      // Going to a canonical section - get the timing key
      const currentSectionKey = getTimingKey(activeAgendaItem);
      
      // If returning to the same canonical section, skip all timing calls
      // The section is already active on the backend
      if (currentSectionKey === lastCanonicalSectionRef.current) {
        console.log("🐛 DEBUG: Returning to same canonical section, skipping timing");
        previousAgendaItemRef.current = activeAgendaItem;
        return;
      }
      
      // Leave the last canonical section if we had one
      if (lastCanonicalSectionRef.current && !leaveSectionMutation.isPending) {
        console.log("🐛 DEBUG: Leaving last canonical section:", lastCanonicalSectionRef.current);
        leaveSectionMutation.mutate(lastCanonicalSectionRef.current);
      }
      
      // Enter the new canonical section
      if (currentSectionKey && !enterSectionMutation.isPending) {
        console.log("🐛 DEBUG: Entering section after custom:", currentSectionKey);
        enterSectionMutation.mutate(currentSectionKey);
      }
      
      previousAgendaItemRef.current = activeAgendaItem;
      lastCanonicalSectionRef.current = currentSectionKey;
      return;
    }
    
    // Case 3: Normal transition between canonical sections
    const currentSectionKey = activeAgendaItem 
      ? getTimingKey(activeAgendaItem)
      : fallbackKey;
    
    const previousSectionKey = previousAgendaItemRef.current
      ? getTimingKey(previousAgendaItemRef.current)
      : lastCanonicalSectionRef.current;

    // Prevent duplicate calls for the same section
    if (previousSectionKey === currentSectionKey) {
      console.log("🐛 DEBUG: Skipping - same section");
      return;
    }

    // Prevent calls if activeAgendaItem didn't actually change
    if (activeAgendaItem === previousAgendaItemRef.current) {
      console.log("🐛 DEBUG: Skipping - activeAgendaItem unchanged");
      return;
    }

    console.log("🐛 DEBUG: Making timing API calls", {
      leave: previousSectionKey,
      enter: currentSectionKey
    });
    
    // Leave previous section
    if (previousSectionKey && !leaveSectionMutation.isPending) {
      leaveSectionMutation.mutate(previousSectionKey);
    }
    
    // Enter new section
    if (currentSectionKey && !enterSectionMutation.isPending) {
      enterSectionMutation.mutate(currentSectionKey);
    }

    // Update refs for next time
    previousAgendaItemRef.current = activeAgendaItem;
    lastCanonicalSectionRef.current = currentSectionKey;
  }, [activeAgendaItem, isInitialLoad, meeting?.status, sessions, enterSectionMutation.isPending, leaveSectionMutation.isPending, getTimingKeyFromSessionName]);

  // Handle meeting status transitions to "in_progress"
  const [hasAutoEnteredSection, setHasAutoEnteredSection] = useState(false);
  
  useEffect(() => {
    // When meeting transitions to in_progress, auto-start first agenda section (ONLY ONCE)
    if (meeting?.status === "in_progress" && !isInitialLoad && !hasAutoEnteredSection) {
      // Check if any section is already in progress OR if user has already selected a view
      const activeSectionExists = sectionTimings.some((s: any) => s.status === "in_progress");
      const userHasSelectedView = currentViewSection !== "overview" || currentActiveSection !== "overview";
      
      if (!activeSectionExists && !userHasSelectedView) {
        // Mark that we've auto-entered to prevent duplicate calls
        setHasAutoEnteredSection(true);
        
        // Get the first section from the meeting's sessions
        const firstSession = sessions.sort((a, b) => a.sectionOrder - b.sectionOrder)[0];
        
        if (firstSession) {
          // Use the first session's name to determine the timing key
          const sectionKey = getTimingKeyFromSessionName(firstSession.sectionName);
          console.log(`🚀 Auto-entering first session: ${firstSession.sectionName} -> ${sectionKey}`);
          
          // Directly set the view state and make API call
          setCurrentViewSection("overview");
          setCurrentActiveSection("overview");
          enterSectionMutation.mutate(sectionKey);
        } else {
          // Fallback to overview if no sessions exist
          console.log("⚠️ No sessions found, entering overview");
          setCurrentViewSection("overview");
          setCurrentActiveSection("overview");
        }
      }
    }
    
    // Reset the flag when meeting is not in progress
    if (meeting?.status !== "in_progress") {
      setHasAutoEnteredSection(false);
    }
  }, [meeting?.status, isInitialLoad, hasAutoEnteredSection, currentViewSection, currentActiveSection, sessions]); // Added sessions dependency

  // Handle initial load state reset
  useEffect(() => {
    if (meeting && isInitialLoad) {
      // Reset initial load flag after first render
      const timer = setTimeout(() => {
        setIsInitialLoad(false);
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [meeting, isInitialLoad]);

  // Format timer display
  const formatTimer = useCallback((milliseconds: number): string => {
    const duration = intervalToDuration({ start: 0, end: milliseconds });
    const hours = duration.hours || 0;
    const minutes = duration.minutes || 0;
    const seconds = duration.seconds || 0;
    
    if (hours > 0) {
      return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }, []);

  // Get meeting status color
  const getStatusColor = (status: string | null) => {
    if (!status) return "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-300";
    
    switch (status) {
      case "in_progress": return "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300";
      case "paused": return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300";
      case "completed": return "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300";
      case "cancelled": return "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300";
      default: return "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-300";
    }
  };

  // Get attendee status badge
  const getAttendeeStatusBadge = (status: string) => {
    switch (status) {
      case "attended": return <Badge variant="default" className="bg-green-100 text-green-800">Present</Badge>;
      case "accepted": return <Badge variant="secondary">Accepted</Badge>;
      case "declined": return <Badge variant="destructive">Declined</Badge>;
      default: return <Badge variant="outline">Invited</Badge>;
    }
  };

  if (meetingLoading || teamsLoading) {
    return (
      <div className="flex h-screen overflow-hidden bg-background">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <Video className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-muted-foreground">Loading meeting...</h3>
          </div>
        </div>
      </div>
    );
  }

  if (meetingError || !meeting) {
    return (
      <div className="flex h-screen overflow-hidden bg-background">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <h3 className="text-lg font-medium text-destructive mb-4">Meeting not found</h3>
            <Button onClick={() => setLocation("/meetings")} data-testid="button-back-to-meetings">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Meetings
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background"
      // Cache buster: removed TabsList completely
    >
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          teams={teams || []}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
        />
        
        <main className="flex-1 overflow-hidden">
          <div className="h-full flex">
            {/* Main Content Area */}
            <div className="flex-1 flex flex-col overflow-hidden xl:mr-0">
              {/* Meeting Header - Matching reference design exactly */}
              <div className="border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 px-4 py-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <Button 
                      variant="ghost" 
                      size="sm"
                      onClick={() => setIsMobileAgendaOpen(true)}
                      data-testid="button-menu"
                      className="shrink-0 h-8 w-8 p-0 md:hidden"
                    >
                      <Menu className="h-5 w-5" />
                    </Button>
                    <Button 
                      variant="ghost" 
                      size="sm"
                      onClick={() => setLocation("/meetings")}
                      data-testid="button-back-nav"
                      className="shrink-0 h-8 w-8 p-0 hidden md:flex"
                    >
                      <Menu className="h-5 w-5" />
                    </Button>
                    <h1 className="text-sm font-semibold text-foreground truncate" data-testid="text-meeting-title">
                      {(() => {
                        // Get current section name from active agenda item
                        const sectionNames: Record<string, string> = {
                          "overview": "SEGUE",
                          "scorecard": "SCORECARD",
                          "goals": "ROCK REVIEW", 
                          "headlines": "CUSTOMER / EMPLOYEE HEADLINES",
                          "todos": "TO-DO LIST",
                          "issues": "IDS™",
                          "conclude": "CONCLUDE"
                        };
                        const currentSection = activeAgendaItem ? sectionNames[activeAgendaItem] || "SEGUE" : "SEGUE";
                        return `${currentSection} | ${meeting.title}`;
                      })()}
                    </h1>
                  </div>
                  <div className="flex items-center gap-2">
                    {user && (
                      <div className="w-8 h-8 rounded-full bg-orange-500 flex items-center justify-center text-white text-sm font-medium">
                        {user.firstName?.[0] || user.username?.[0] || "U"}
                      </div>
                    )}
                    <Button
                      size="sm"
                      className="h-7 px-3 text-xs bg-orange-500 hover:bg-orange-600 text-white"
                    >
                      Create
                    </Button>
                  </div>
                </div>
              </div>

              {/* Mobile Meeting Controls Bar - Only visible on mobile when meeting is active */}
              {(meeting.status === "scheduled" || meeting.status === "in_progress" || meeting.status === "paused") && (
                <div className="md:hidden border-b border-border bg-card px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    {/* Timer or Start Button */}
                    {meeting.status === "scheduled" ? (
                      <Button
                        onClick={() => startMeetingMutation.mutate()}
                        disabled={startMeetingMutation.isPending}
                        size="sm"
                        className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                        data-testid="mobile-button-start"
                      >
                        <Play className="h-4 w-4 mr-1" />
                        Start Meeting
                      </Button>
                    ) : (
                      <>
                        {/* Timer Display */}
                        <div className="flex items-center gap-2">
                          <div className={`w-2 h-2 rounded-full ${meeting.status === "in_progress" ? "bg-green-500 animate-pulse" : "bg-yellow-500"}`} />
                          <span className={`text-lg font-mono font-bold ${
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
                              const mins = Math.floor(elapsed / 60000);
                              const secs = Math.floor((elapsed % 60000) / 1000);
                              return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
                            })()}
                          </span>
                        </div>
                        
                        {/* Control Buttons */}
                        <div className="flex items-center gap-2">
                          {meeting.status === "in_progress" && (
                            <Button
                              onClick={() => pauseMeetingMutation.mutate()}
                              disabled={pauseMeetingMutation.isPending}
                              variant="secondary"
                              size="sm"
                              data-testid="mobile-button-pause"
                            >
                              <Pause className="h-4 w-4" />
                            </Button>
                          )}
                          {meeting.status === "paused" && (
                            <Button
                              onClick={() => resumeMeetingMutation.mutate()}
                              disabled={resumeMeetingMutation.isPending}
                              size="sm"
                              className="bg-green-600 hover:bg-green-700 text-white"
                              data-testid="mobile-button-resume"
                            >
                              <Play className="h-4 w-4" />
                            </Button>
                          )}
                          <Button
                            onClick={() => setShowRatingModal(true)}
                            disabled={completeMeetingMutation.isPending}
                            variant="destructive"
                            size="sm"
                            data-testid="mobile-button-end"
                          >
                            <Square className="h-4 w-4" />
                          </Button>
                          <Button
                            onClick={() => setIsMobileAgendaOpen(true)}
                            variant="outline"
                            size="sm"
                            data-testid="mobile-button-agenda"
                          >
                            <Menu className="h-4 w-4" />
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Content Sections */}
              <div className="flex-1 overflow-auto p-2 sm:p-4">
                <div className="h-full flex flex-col gap-3 sm:gap-4">
                  {/* Mobile Agenda Toggle Button - Only show when meeting not started */}
                  {meeting.status === "scheduled" && (
                    <div className="md:hidden">
                      <Button
                        variant="outline"
                        onClick={() => setIsMobileAgendaOpen(true)}
                        className="w-full flex items-center justify-center gap-2"
                        data-testid="button-open-mobile-agenda"
                      >
                        <Menu className="h-4 w-4" />
                        View Agenda
                      </Button>
                    </div>
                  )}

                  {/* Top Section - Agenda and Team Data */}
                  <div className="w-full flex-1 min-h-0 md:min-h-[500px]">
                    <Card className="h-full">
                      <CardContent className="p-0 h-full">
                        <div className="flex h-full flex-col md:flex-row">
                          {/* Agenda Sidebar - Hidden on mobile, visible on desktop */}
                          <div className="hidden md:block shrink-0 bg-white dark:bg-gray-950" style={{ width: '140px' }}>
                            <AgendaSidebar 
                              meeting={meeting} 
                              sectionTimings={sectionTimings}
                              currentViewSection={activeAgendaItem || currentViewSection}
                              onSectionChange={handleSectionChange}
                              isMobileOpen={false}
                              onMobileClose={() => {}}
                              onStart={() => startMeetingMutation.mutate()}
                              onPause={() => pauseMeetingMutation.mutate()}
                              onResume={() => resumeMeetingMutation.mutate()}
                              onComplete={() => setShowRatingModal(true)}
                              isControlLoading={startMeetingMutation.isPending || pauseMeetingMutation.isPending || resumeMeetingMutation.isPending || completeMeetingMutation.isPending}
                              className="h-full"
                            />
                          </div>
                          
                          {/* Mobile Agenda Bottom Sheet */}
                          <AgendaSidebar 
                            meeting={meeting} 
                            sectionTimings={sectionTimings}
                            currentViewSection={activeAgendaItem || currentViewSection}
                            onSectionChange={(section) => {
                              handleSectionChange(section);
                              setIsMobileAgendaOpen(false);
                            }}
                            isMobileOpen={isMobileAgendaOpen}
                            onMobileClose={() => setIsMobileAgendaOpen(false)}
                            onStart={() => startMeetingMutation.mutate()}
                            onPause={() => pauseMeetingMutation.mutate()}
                            onResume={() => resumeMeetingMutation.mutate()}
                            onComplete={() => setShowRatingModal(true)}
                            isControlLoading={startMeetingMutation.isPending || pauseMeetingMutation.isPending || resumeMeetingMutation.isPending || completeMeetingMutation.isPending}
                            className="md:hidden"
                          />
                          
                          {/* Team Data Section - Full width on mobile, flex-1 on desktop */}
                          <div className="w-full flex-1 p-3 md:p-4 overflow-auto">
                            {(() => {
                              // Add window debugging
                              if (typeof window !== 'undefined') {
                                (window as any).__debugAgenda = {
                                  activeAgendaItem,
                                  currentViewSection,
                                  meetingId: meeting?.id,
                                  meetingTeamId: meeting?.teamId,
                                  teamDataLoading,
                                  teamDataExists: !!teamData,
                                  shouldShow: activeAgendaItem && ["goals", "scorecard", "headlines", "todos", "issues"].includes(activeAgendaItem)
                                };
                              }
                              
                              console.log("🔍 Active Agenda Check:", {
                                activeAgendaItem,
                                currentViewSection,
                                meetingId: meeting?.id,
                                meetingTeamId: meeting?.teamId,
                                teamDataLoading,
                                teamDataExists: !!teamData,
                                shouldShow: activeAgendaItem && ["goals", "scorecard", "headlines", "todos", "issues"].includes(activeAgendaItem)
                              });
                              
                              // Display conclude/rating section when Conclude is active
                              if (activeAgendaItem === "conclude") {
                                console.log("✅ Rendering MeetingRatingsPanel for Conclude section");
                                return (
                                  <div key="meeting-ratings">
                                    <MeetingRatingsPanel 
                                      meetingId={meeting.id} 
                                      currentUserId={user!.id} 
                                    />
                                  </div>
                                );
                              }
                              
                              // Display custom section content
                              if (activeAgendaItem && activeAgendaItem.startsWith("custom:")) {
                                // Parse custom section data: "custom:SectionName:description"
                                const parts = activeAgendaItem.split(":");
                                const sectionName = parts[1] ? decodeURIComponent(parts[1]) : "Custom Section";
                                const sectionDescription = parts[2] ? decodeURIComponent(parts[2]) : "";
                                
                                console.log("✅ Rendering custom section:", { sectionName, sectionDescription });
                                
                                return (
                                  <div key={`custom-section-${sectionName}`} className="h-full flex flex-col">
                                    <div className="border-b pb-4 mb-4">
                                      <h2 className="text-xl font-semibold flex items-center gap-2">
                                        <ClipboardList className="h-5 w-5 text-primary" />
                                        {sectionName}
                                      </h2>
                                      {sectionDescription && (
                                        <p className="text-muted-foreground mt-2">{sectionDescription}</p>
                                      )}
                                    </div>
                                    <div className="flex-1 flex flex-col items-center justify-center text-center text-muted-foreground p-4">
                                      <MessageSquare className="h-12 w-12 mb-4 opacity-50" />
                                      <p className="mb-2">This is a custom agenda section.</p>
                                      <p className="text-sm">Use the meeting notes section below to capture discussion points.</p>
                                    </div>
                                  </div>
                                );
                              }
                              
                              // Display team data sections when an agenda item is active
                              if (activeAgendaItem && ["goals", "scorecard", "headlines", "todos", "issues"].includes(activeAgendaItem)) {
                                console.log("✅ Rendering TeamDataSections with section:", activeAgendaItem);
                                
                                // Show loading state while teamData is being fetched
                                if (teamDataLoading) {
                                  return (
                                    <div className="flex items-center justify-center h-full">
                                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                                    </div>
                                  );
                                }
                                
                                return (
                                  <div key={`team-data-${activeAgendaItem}`}>
                                    <TeamDataSections 
                                      meeting={meeting} 
                                      section={activeAgendaItem as "goals" | "scorecard" | "headlines" | "todos" | "issues"} 
                                    />
                                  </div>
                                );
                              } else if (activeAgendaItem === "overview" || !activeAgendaItem) {
                                // SEGUE section - Share Your Good News (matching reference design)
                                return (
                                  <div className="h-full flex flex-col p-4">
                                    <p className="text-sm text-gray-600 dark:text-gray-400">Share Your Good News</p>
                                  </div>
                                );
                              } else {
                                return (
                                  <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground p-4">
                                    <ClipboardList className="h-12 w-12 mb-4 opacity-50" />
                                    <p className="mb-3">Select an agenda item to view details</p>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => setIsMobileAgendaOpen(true)}
                                      className="md:hidden"
                                      data-testid="button-open-agenda-empty-state"
                                    >
                                      <Menu className="h-4 w-4 mr-2" />
                                      Open Agenda
                                    </Button>
                                  </div>
                                );
                              }
                            })()}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                  
                  {/* Bottom Section - Attendees and Notes */}
                  <div className="w-full">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {/* Attendees */}
                      <Card>
                          <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                              <Users className="h-5 w-5" />
                              Attendees ({attendees.length})
                            </CardTitle>
                          </CardHeader>
                          <CardContent>
                            <ScrollArea className="max-h-[400px]">
                              <div className="space-y-2 sm:space-y-3 pr-4">
                                {attendees.length === 0 ? (
                                  <div className="text-center py-8 text-muted-foreground">
                                    <Users className="h-12 w-12 mx-auto mb-2 opacity-50" />
                                    <p className="text-sm">No attendees yet</p>
                                  </div>
                                ) : (
                                  attendees.map((attendee) => (
                                    <div 
                                      key={attendee.id} 
                                      className="flex items-center justify-between p-3 sm:p-4 border rounded-lg hover:bg-muted/50 active:bg-muted transition-colors touch-manipulation"
                                      data-testid={`attendee-${attendee.userId}`}
                                    >
                                      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                                        <div className="w-10 h-10 sm:w-12 sm:h-12 bg-primary/10 rounded-full flex items-center justify-center shrink-0">
                                          <Users className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                          <div className="font-medium text-sm sm:text-base truncate">{attendee.userId || 'Unknown User'}</div>
                                          {attendee.joinedAt && (
                                            <div className="text-xs text-muted-foreground">
                                              Joined: {format(new Date(attendee.joinedAt), 'h:mm a')}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                      <div className="shrink-0 ml-2">
                                        {getAttendeeStatusBadge(attendee.status || 'invited')}
                                      </div>
                                    </div>
                                  ))
                                )}
                              </div>
                            </ScrollArea>
                          </CardContent>
                        </Card>

                        {/* Meeting Notes */}
                        <Card>
                          <CardHeader>
                            <CardTitle className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <MessageSquare className="h-5 w-5" />
                                Meeting Notes
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  if (isEditingNotes) {
                                    saveNotesMutation.mutate(meetingNotes);
                                  } else {
                                    setIsEditingNotes(true);
                                  }
                                }}
                                data-testid="button-edit-notes"
                              >
                                {isEditingNotes ? (
                                  <>
                                    <Save className="h-4 w-4 mr-2" />
                                    Save
                                  </>
                                ) : (
                                  <>
                                    <Edit3 className="h-4 w-4 mr-2" />
                                    Edit
                                  </>
                                )}
                              </Button>
                            </CardTitle>
                          </CardHeader>
                          <CardContent>
                            {isEditingNotes ? (
                              <Textarea
                                value={meetingNotes}
                                onChange={(e) => setMeetingNotes(e.target.value)}
                                placeholder="Add meeting notes, decisions, and key discussion points..."
                                className="min-h-[200px] resize-none"
                                data-testid="textarea-meeting-notes"
                              />
                            ) : (
                              <div className="min-h-[200px] p-3 border rounded-md bg-muted/20">
                                {meetingNotes ? (
                                  <div className="whitespace-pre-wrap" data-testid="text-meeting-notes">
                                    {meetingNotes}
                                  </div>
                                ) : (
                                  <div className="text-muted-foreground italic">
                                    No meeting notes yet. Click Edit to add notes.
                                  </div>
                                )}
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </main>
      </div>
      
      {/* Meeting Rating Modal - Required before completing meeting */}
      {user && meetingId && (
        <MeetingRatingModal
          meetingId={meetingId}
          currentUserId={user.id}
          isOpen={showRatingModal}
          onClose={() => setShowRatingModal(false)}
          onComplete={() => {
            setShowRatingModal(false);
            completeMeetingMutation.mutate();
          }}
          isCompleting={completeMeetingMutation.isPending}
        />
      )}
    </div>
  );
}
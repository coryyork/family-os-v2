import { useState, useEffect, useCallback } from "react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { MeetingTimer } from "@/components/meeting-timer";
import { TimerChip } from "@/components/timer-chip";
import { AgendaSidebar } from "@/components/agenda-sidebar";
import { TeamDataSections } from "@/components/team-data-sections";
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
  Save
} from "lucide-react";
import { format, formatDuration, intervalToDuration } from "date-fns";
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
    enabled: !!meetingId && !!user && meeting?.status === "in_progress",
    refetchInterval: meeting?.status === "in_progress" ? 1000 : false, // Real-time updates during active meetings
  });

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
    mutationFn: () => apiRequest(`/api/meetings/${meetingId}/start`, "POST"),
    onSuccess: () => {
      setTimer({
        isRunning: true,
        startTime: new Date(),
        pausedTime: 0, // Reset on fresh start
        elapsedTime: 0
      });
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meetingId] });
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
    mutationFn: () => apiRequest(`/api/meetings/${meetingId}/pause`, "POST"),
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
      const response = await apiRequest(`/api/meetings/${meetingId}/resume`, "POST");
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
    mutationFn: () => apiRequest(`/api/meetings/${meetingId}/complete`, "POST"),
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
      apiRequest(`/api/meetings/${meetingId}`, "PATCH", { notes }),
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
      apiRequest(`/api/meetings/${meetingId}/sections/enter`, "POST", { sectionKey }),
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
      apiRequest(`/api/meetings/${meetingId}/sections/leave`, "POST", { sectionKey }),
    onSuccess: () => {
      // Invalidate section timings to get fresh data
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meetingId, "sections"] });
    },
    onError: (error: any) => {
      console.error("Failed to leave section:", error);
      // Don't show toast to avoid interrupting user flow
    }
  });

  // Section change handler
  const handleSectionChange = useCallback((newSectionKey: string) => {
    const previousSection = currentActiveSection;
    
    // Update current section immediately for UI responsiveness
    setCurrentActiveSection(newSectionKey);
    
    // Handle initial load: don't trigger timing APIs on first render
    if (isInitialLoad) {
      setIsInitialLoad(false);
      return;
    }

    // Only trigger timing when meeting is in progress
    if (meeting?.status !== "in_progress") {
      return;
    }

    // Handle API calls for section timing
    if (previousSection && previousSection !== newSectionKey) {
      // Leave previous section
      leaveSectionMutation.mutate(previousSection);
    }
    
    // Enter new section (handle both first navigation and subsequent ones)
    if (previousSection !== newSectionKey) {
      enterSectionMutation.mutate(newSectionKey);
    }
  }, [
    isInitialLoad, 
    meeting?.status, 
    currentActiveSection, 
    leaveSectionMutation, 
    enterSectionMutation
  ]);

  // Handle meeting status transitions to "in_progress"
  useEffect(() => {
    // When meeting transitions to in_progress, auto-enter current section
    if (meeting?.status === "in_progress" && currentActiveSection && !isInitialLoad) {
      enterSectionMutation.mutate(currentActiveSection);
    }
  }, [meeting?.status, currentActiveSection, isInitialLoad, enterSectionMutation]);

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
        <Sidebar 
          user={user} 
          teams={teams || []} 
          selectedTeamId={selectedTeamId} 
          onTeamChange={handleTeamChange}
        />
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
        <Sidebar 
          user={user} 
          teams={teams || []} 
          selectedTeamId={selectedTeamId} 
          onTeamChange={handleTeamChange}
        />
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
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar 
        user={user} 
        teams={teams || []} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={handleTeamChange}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          onNewItem={() => {}} 
          teams={teams || []}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
        />
        
        <main className="flex-1 overflow-hidden">
          <div className="h-full flex">
            {/* Main Content Area */}
            <div className="flex-1 flex flex-col overflow-hidden xl:mr-0">
              {/* Meeting Header */}
              <div className="border-b border-border bg-card p-4">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-4">
                    <Button 
                      variant="ghost" 
                      size="sm"
                      onClick={() => setLocation("/meetings")}
                      data-testid="button-back-nav"
                    >
                      <ArrowLeft className="h-4 w-4 mr-2" />
                      Back
                    </Button>
                    <div>
                      <h1 className="text-2xl font-bold text-foreground" data-testid="text-meeting-title">
                        {meeting.title}
                      </h1>
                      <p className="text-muted-foreground text-sm">
                        {meeting.description}
                      </p>
                    </div>
                  </div>
                  <Badge className={getStatusColor(meeting.status)} data-testid="badge-meeting-status">
                    {meeting.status?.replace('_', ' ').toUpperCase() || 'UNKNOWN'}
                  </Badge>
                </div>

                {/* Meeting Timer */}
                <MeetingTimer
                  meeting={meeting}
                  onStart={() => startMeetingMutation.mutate()}
                  onPause={() => pauseMeetingMutation.mutate()}
                  onResume={() => resumeMeetingMutation.mutate()}
                  onComplete={() => completeMeetingMutation.mutate()}
                  isLoading={startMeetingMutation.isPending || pauseMeetingMutation.isPending || resumeMeetingMutation.isPending || completeMeetingMutation.isPending}
                />
              </div>

              {/* Content Tabs */}
              <div className="flex-1 overflow-hidden p-4">
                <Tabs defaultValue="overview" onValueChange={handleSectionChange} className="h-full flex flex-col">
                  <TabsList className="grid w-full grid-cols-5">
                    <TabsTrigger value="overview" data-testid="tab-overview" className="flex items-center justify-center">
                      <div className="flex items-center">
                        <FileText className="h-4 w-4 mr-2" />
                        Overview
                        <TimerChip 
                          totalMs={getSectionTiming("overview")?.totalMs || 0}
                          plannedDurationMin={getSectionTiming("overview")?.plannedDurationMin}
                          isActive={meeting?.status === "in_progress" && currentActiveSection === "overview"}
                          data-testid="timer-overview"
                        />
                      </div>
                    </TabsTrigger>
                    <TabsTrigger value="goals" data-testid="tab-goals" className="flex items-center justify-center">
                      <div className="flex items-center">
                        <Target className="h-4 w-4 mr-2" />
                        Goals
                        <TimerChip 
                          totalMs={getSectionTiming("goals")?.totalMs || 0}
                          plannedDurationMin={getSectionTiming("goals")?.plannedDurationMin}
                          isActive={meeting?.status === "in_progress" && currentActiveSection === "goals"}
                          data-testid="timer-goals"
                        />
                      </div>
                    </TabsTrigger>
                    <TabsTrigger value="scorecard" data-testid="tab-scorecard" className="flex items-center justify-center">
                      <div className="flex items-center">
                        <BarChart3 className="h-4 w-4 mr-2" />
                        Scorecard
                        <TimerChip 
                          totalMs={getSectionTiming("scorecard")?.totalMs || 0}
                          plannedDurationMin={getSectionTiming("scorecard")?.plannedDurationMin}
                          isActive={meeting?.status === "in_progress" && currentActiveSection === "scorecard"}
                          data-testid="timer-scorecard"
                        />
                      </div>
                    </TabsTrigger>
                    <TabsTrigger value="headlines" data-testid="tab-headlines" className="flex items-center justify-center">
                      <div className="flex items-center">
                        <Newspaper className="h-4 w-4 mr-2" />
                        Headlines
                        <TimerChip 
                          totalMs={getSectionTiming("headlines")?.totalMs || 0}
                          plannedDurationMin={getSectionTiming("headlines")?.plannedDurationMin}
                          isActive={meeting?.status === "in_progress" && currentActiveSection === "headlines"}
                          data-testid="timer-headlines"
                        />
                      </div>
                    </TabsTrigger>
                    <TabsTrigger value="todos" data-testid="tab-todos" className="flex items-center justify-center">
                      <div className="flex items-center">
                        <CheckSquare className="h-4 w-4 mr-2" />
                        Action Items
                        <TimerChip 
                          totalMs={getSectionTiming("todos")?.totalMs || 0}
                          plannedDurationMin={getSectionTiming("todos")?.plannedDurationMin}
                          isActive={meeting?.status === "in_progress" && currentActiveSection === "todos"}
                          data-testid="timer-todos"
                        />
                      </div>
                    </TabsTrigger>
                  </TabsList>

                  <div className="flex-1 overflow-hidden mt-4">
                    <TabsContent value="overview" className="h-full m-0">
                      <div className="h-full flex flex-col">
                        {/* Attendees */}
                        <Card className="mb-4">
                          <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                              <Users className="h-5 w-5" />
                              Attendees ({attendees.length})
                            </CardTitle>
                          </CardHeader>
                          <CardContent>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {attendees.map((attendee) => (
                                <div 
                                  key={attendee.id} 
                                  className="flex items-center justify-between p-3 border rounded-lg"
                                  data-testid={`attendee-${attendee.userId}`}
                                >
                                  <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center">
                                      <Users className="h-4 w-4 text-primary" />
                                    </div>
                                    <div>
                                      <div className="font-medium">{attendee.userId || 'Unknown User'}</div>
                                      {attendee.joinedAt && (
                                        <div className="text-xs text-muted-foreground">
                                          Joined: {format(new Date(attendee.joinedAt), 'h:mm a')}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  {getAttendeeStatusBadge(attendee.status || 'invited')}
                                </div>
                              ))}
                            </div>
                          </CardContent>
                        </Card>

                        {/* Meeting Notes */}
                        <Card className="flex-1">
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
                          <CardContent className="flex-1">
                            {isEditingNotes ? (
                              <Textarea
                                value={meetingNotes}
                                onChange={(e) => setMeetingNotes(e.target.value)}
                                placeholder="Add meeting notes, decisions, and key discussion points..."
                                className="h-full min-h-[300px] resize-none"
                                data-testid="textarea-meeting-notes"
                              />
                            ) : (
                              <div className="h-full min-h-[300px] p-3 border rounded-md bg-muted/20">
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
                    </TabsContent>

                    {/* Team Data Tabs with Real Integrations */}
                    <TabsContent value="goals" className="h-full m-0">
                      <TeamDataSections meeting={meeting} section="goals" />
                    </TabsContent>

                    <TabsContent value="scorecard" className="h-full m-0">
                      <TeamDataSections meeting={meeting} section="scorecard" />
                    </TabsContent>

                    <TabsContent value="headlines" className="h-full m-0">
                      <TeamDataSections meeting={meeting} section="headlines" />
                    </TabsContent>

                    <TabsContent value="todos" className="h-full m-0">
                      <TeamDataSections meeting={meeting} section="todos" />
                    </TabsContent>
                  </div>
                </Tabs>
              </div>
            </div>

            {/* Agenda Sidebar */}
            <AgendaSidebar meeting={meeting} />
          </div>
        </main>
      </div>
    </div>
  );
}
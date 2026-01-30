import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Video, Play, Calendar, Users, Clock, MoreHorizontal, Square, Settings2 } from "lucide-react";
import { AgendaManager } from "@/components/meetings/agenda-manager";
import { format, isValid } from "date-fns";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import type { User } from "@shared/schema";

// Interface for meeting agenda with sections
interface MeetingAgendaSection {
  id: string;
  agendaId: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  sortOrder: number;
}

interface MeetingAgenda {
  id: string;
  teamId: string;
  name: string;
  description: string | null;
  isDefault: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  sections: MeetingAgendaSection[];
}

// Mock past meetings data - this would come from an API in a real implementation
const mockPastMeetings = [
  {
    id: "1",
    title: "Daily Standup",
    type: "daily-standup",
    date: new Date(Date.now() - 86400000), // Yesterday
    duration: 15,
    attendees: 4,
    status: "completed"
  },
  {
    id: "2", 
    title: "Weekly Team Sync",
    type: "weekly-sync",
    date: new Date(Date.now() - 2 * 86400000), // 2 days ago
    duration: 30,
    attendees: 6,
    status: "completed"
  },
  {
    id: "3",
    title: "Product Planning",
    type: "custom",
    date: new Date(Date.now() - 7 * 86400000), // 1 week ago
    duration: 60,
    attendees: 8,
    status: "completed"
  }
];

export default function MeetingsPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const [selectedAgendaId, setSelectedAgendaId] = useState<string>("");
  const [showNewMeetingDialog, setShowNewMeetingDialog] = useState(false);
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  // Use "ALL" when no specific team is selected to get meetings across all teams
  const effectiveTeamId = selectedTeamId || "ALL";
  const isAllTeams = effectiveTeamId === "ALL";

  // Fetch meeting agendas for the selected team
  const { data: meetingAgendas = [], isLoading: agendasLoading } = useQuery<MeetingAgenda[]>({
    queryKey: ["/api/teams", selectedTeamId, "meeting-agendas"],
    enabled: !!selectedTeamId && !isAllTeams
  });

  // Track previous team to detect team changes
  const prevTeamIdRef = useRef(selectedTeamId);
  
  // Create a stable key based on agenda IDs and updatedAt to detect when agendas actually change
  const agendasKey = meetingAgendas.map(a => `${a.id}:${a.updatedAt}`).join(',');
  
  // Reset selected agenda when team changes and set default when agendas load
  useEffect(() => {
    // Only update if team changed
    const teamChanged = prevTeamIdRef.current !== selectedTeamId;
    if (teamChanged) {
      prevTeamIdRef.current = selectedTeamId;
      setSelectedAgendaId(""); // Reset on team change
      return; // Wait for new agendas to load
    }
    
    // Set default agenda only if we don't have one selected and agendas are available
    if (!selectedAgendaId && meetingAgendas.length > 0) {
      const defaultAgenda = meetingAgendas.find(a => a.isDefault) || meetingAgendas[0];
      if (defaultAgenda) {
        setSelectedAgendaId(defaultAgenda.id);
      }
    }
    
    // If selected agenda no longer exists in the list, reset to default
    if (selectedAgendaId && meetingAgendas.length > 0 && !meetingAgendas.find(a => a.id === selectedAgendaId)) {
      const defaultAgenda = meetingAgendas.find(a => a.isDefault) || meetingAgendas[0];
      if (defaultAgenda) {
        setSelectedAgendaId(defaultAgenda.id);
      }
    }
  }, [selectedTeamId, agendasKey, selectedAgendaId]);

  // Fetch team members for current team (only when specific team selected)
  const { data: teamMembers, isLoading: teamMembersLoading } = useQuery<User[]>({
    queryKey: ["/api/teams", selectedTeamId, "members"],
    enabled: !!selectedTeamId && !isAllTeams
  });

  // Fetch real meetings from API (wait for user and teams to load first)
  const { data: allMeetings = [], isLoading: meetingsLoading } = useQuery<any[]>({
    queryKey: ["/api/teams", effectiveTeamId, "meetings"],
    enabled: !!user && !teamsLoading
  });

  // Separate active and past meetings
  const activeMeetings = allMeetings.filter(meeting => 
    meeting.status === "scheduled" || meeting.status === "in_progress" || meeting.status === "paused"
  );
  
  const pastMeetings = allMeetings.filter(meeting => 
    meeting.status === "completed" || meeting.status === "cancelled"
  );

  // Create meeting mutation - creates and immediately starts the meeting
  const createMeetingMutation = useMutation({
    mutationFn: async ({ title, meetingTypeId }: { title: string; meetingTypeId: string }) => {
      // Step 1: Create the meeting
      console.log("[Meeting Create] Starting meeting creation...");
      const response = await apiRequest("POST", "/api/meetings", {
        title,
        meetingTypeId,
        teamId: selectedTeamId,
      });
      
      const newMeeting = await response.json();
      console.log("[Meeting Create] Meeting created:", newMeeting.id);
      
      // Step 2: Immediately start the meeting so it's in "in_progress" status
      console.log("[Meeting Create] Starting meeting...", `/api/meetings/${newMeeting.id}/start`);
      try {
        const startResponse = await apiRequest("POST", `/api/meetings/${newMeeting.id}/start`);
        const startedMeeting = await startResponse.json();
        console.log("[Meeting Create] Meeting started successfully:", startedMeeting);
        return startedMeeting; // Return the started meeting with updated status
      } catch (startError) {
        console.error("[Meeting Create] Failed to auto-start meeting:", startError);
        // Return the created meeting even if start fails
        return newMeeting;
      }
    },
    onSuccess: (newMeeting: any) => {
      console.log("Meeting created and started successfully:", newMeeting);
      console.log("Full meeting ID:", newMeeting.id);
      console.log("Redirecting to:", `/meetings/${newMeeting.id}`);
      toast({
        title: "Meeting started!",
        description: `${newMeeting.title} has been started successfully.`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", effectiveTeamId, "meetings"] });
      setLocation(`/meetings/${newMeeting.id}`);
    },
    onError: (error: any) => {
      console.error("Meeting creation failed:", error);
      toast({
        title: "Failed to start meeting",
        description: error.message || "Something went wrong. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Suspend meeting mutation - uses appropriate endpoint based on status
  const suspendMeetingMutation = useMutation({
    mutationFn: async ({ meetingId, status }: { meetingId: string; status: string }) => {
      // Use appropriate endpoint based on meeting status
      const endpoint = status === "scheduled" 
        ? `/api/meetings/${meetingId}/cancel`
        : `/api/meetings/${meetingId}/complete`;
      
      const body = status === "scheduled" 
        ? {} // Cancel doesn't need notes
        : { notes: "Meeting suspended from meetings page" }; // Complete needs notes
      
      const response = await apiRequest("POST", endpoint, body);
      
      if (!response.ok) {
        const errorData = await response.text();
        throw new Error(`Failed to suspend meeting: ${response.status} - ${errorData}`);
      }
      
      return response.json();
    },
    onSuccess: (suspendedMeeting: any) => {
      toast({
        title: "Meeting suspended",
        description: `${suspendedMeeting.title} has been suspended successfully.`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", effectiveTeamId, "meetings"] });
    },
    onError: (error: any) => {
      console.error("Meeting suspension failed:", error);
      toast({
        title: "Failed to suspend meeting",
        description: error.message || "Something went wrong. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Helper to calculate total duration of an agenda
  const getAgendaTotalDuration = (agenda: MeetingAgenda) => {
    return agenda.sections.reduce((sum, section) => sum + section.durationMinutes, 0);
  };

  // Get selected agenda info
  const getSelectedAgenda = () => {
    return meetingAgendas.find(a => a.id === selectedAgendaId);
  };

  const handleStartMeeting = async () => {
    if (!selectedTeamId || isAllTeams) {
      toast({
        title: "Select a specific team",
        description: "Please select a specific team to start a meeting.",
        variant: "destructive",
      });
      return;
    }

    const selectedAgenda = getSelectedAgenda();
    if (!selectedAgenda) {
      toast({
        title: "Select an agenda",
        description: "Please select a meeting agenda template.",
        variant: "destructive",
      });
      return;
    }

    try {
      // First, create or get the meeting type from the selected agenda
      console.log("Creating meeting type from agenda:", selectedAgenda.name);
      
      // Build the agenda template from the selected agenda's sections
      const agendaTemplate = selectedAgenda.sections
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map(section => ({
          name: section.name,
          description: section.description,
          durationMinutes: section.durationMinutes,
          sortOrder: section.sortOrder,
        }));
      
      // Use agenda ID in the meeting type name to ensure uniqueness per agenda
      // This prevents cross-team collisions and ensures each agenda has its own meeting type
      const meetingTypeName = `${selectedAgenda.name} [${selectedAgenda.id.slice(0, 8)}]`;
      
      const meetingTypeResponse = await apiRequest("POST", "/api/meeting-types", {
        name: meetingTypeName,
        description: selectedAgenda.description || `${selectedAgenda.name} meeting`,
        defaultDuration: getAgendaTotalDuration(selectedAgenda),
        agendaTemplate: agendaTemplate,
      });
      
      console.log("Meeting type response:", meetingTypeResponse.status, meetingTypeResponse.ok);
      
      if (!meetingTypeResponse.ok) {
        const errorText = await meetingTypeResponse.text();
        throw new Error(`Failed to create meeting type: ${meetingTypeResponse.status} - ${errorText}`);
      }
      
      const meetingType = await meetingTypeResponse.json();
      console.log("Meeting type created:", meetingType);

      // Then create the meeting with the meeting type ID
      createMeetingMutation.mutate({
        title: selectedAgenda.name,
        meetingTypeId: meetingType.id,
      });
    } catch (error: any) {
      console.error("Failed to create meeting type:", error);
      toast({
        title: "Failed to start meeting",
        description: error?.message || "Could not create meeting type. Please try again.",
        variant: "destructive",
      });
    }
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case "completed": return "default" as const;
      case "in-progress": return "secondary" as const;
      case "cancelled": return "destructive" as const;
      default: return "outline" as const;
    }
  };

  if (teamsLoading || !user) {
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
            <h3 className="text-lg font-medium text-muted-foreground">Loading meetings...</h3>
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
          teams={teams || []}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
        />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="w-full space-y-4 sm:space-y-6">
            {/* Page Title */}
            <div className="border-b border-border pb-4">
              <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-foreground flex items-center gap-2 sm:gap-3">
                <Video className="h-6 w-6 sm:h-8 sm:w-8 text-blue-500" />
                Meetings
              </h1>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mt-3 gap-2">
                <p className="text-muted-foreground text-sm sm:text-base">
                  {isAllTeams ? "Viewing meetings across all your teams" : "Start team meetings and view meeting history"}
                </p>
                {!isAllTeams && (
                  <div className="flex items-center space-x-2 text-muted-foreground">
                    <Users className="h-4 w-4 sm:h-5 sm:w-5" />
                    <span className="text-xs sm:text-sm font-medium">
                      {teamMembers?.length || 0} team member{(teamMembers?.length || 0) !== 1 ? 's' : ''}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Start New Meeting Section */}
            <Card className={`border-2 ${isAllTeams ? 'border-muted bg-muted/20' : 'border-blue-200 bg-blue-50/50 dark:border-blue-800 dark:bg-blue-950/20'}`}>
              <CardHeader>
                <CardTitle className={`flex items-center gap-2 ${isAllTeams ? 'text-muted-foreground' : 'text-blue-700 dark:text-blue-300'}`}>
                  <Play className="h-5 w-5" />
                  Start New Meeting
                  {isAllTeams && <Badge variant="outline" className="ml-2 text-xs">Select a team first</Badge>}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-foreground">
                      Meeting Agenda
                    </label>
                    <Select 
                      value={selectedAgendaId} 
                      onValueChange={setSelectedAgendaId}
                      disabled={agendasLoading || meetingAgendas.length === 0}
                      data-testid="select-meeting-type"
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder={agendasLoading ? "Loading agendas..." : meetingAgendas.length === 0 ? "No agendas available" : "Select meeting agenda"} />
                      </SelectTrigger>
                      <SelectContent>
                        {meetingAgendas.map((agenda) => (
                          <SelectItem 
                            key={agenda.id} 
                            value={agenda.id}
                            data-testid={`meeting-agenda-${agenda.id}`}
                          >
                            <div className="flex justify-between items-center w-full">
                              <span className="flex items-center gap-2">
                                {agenda.name}
                                {agenda.isDefault && (
                                  <Badge variant="secondary" className="text-xs">Default</Badge>
                                )}
                              </span>
                              <Badge variant="outline" className="ml-2 text-xs">
                                {getAgendaTotalDuration(agenda)} min
                              </Badge>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-foreground">
                      Quick Actions
                    </label>
                    <div className="flex gap-2">
                      <Button 
                        onClick={handleStartMeeting}
                        disabled={createMeetingMutation.isPending || isAllTeams || !selectedAgendaId || meetingAgendas.length === 0}
                        className="flex-1 touch-manipulation min-h-[44px]"
                        data-testid="button-quick-start-meeting"
                      >
                        <Video className="h-4 w-4 mr-2" />
                        <span className="text-sm">
                          {createMeetingMutation.isPending ? "Starting..." : 
                           meetingAgendas.length === 0 ? "No Agendas" : "Start Meeting"}
                        </span>
                      </Button>
                      <Button 
                        variant="outline"
                        onClick={() => setShowNewMeetingDialog(true)}
                        className="touch-manipulation min-h-[44px]"
                        data-testid="button-schedule-meeting"
                      >
                        <Calendar className="h-4 w-4 sm:mr-2" />
                        <span className="hidden sm:inline text-sm">Schedule</span>
                      </Button>
                      {!isAllTeams && selectedTeamId && (
                        <AgendaManager 
                          teamId={selectedTeamId}
                          trigger={
                            <Button 
                              variant="outline"
                              className="touch-manipulation min-h-[44px]"
                              data-testid="button-manage-agendas"
                            >
                              <Settings2 className="h-4 w-4 sm:mr-2" />
                              <span className="hidden sm:inline text-sm">Agendas</span>
                            </Button>
                          }
                        />
                      )}
                    </div>
                  </div>
                </div>
                
                {selectedAgendaId && getSelectedAgenda() && (
                  <div className="mt-4 p-3 bg-background rounded-md border">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-medium text-foreground">
                          {getSelectedAgenda()!.name}
                        </h4>
                        <p className="text-sm text-muted-foreground">
                          {getSelectedAgenda()!.sections.length} sections • Estimated duration: {getAgendaTotalDuration(getSelectedAgenda()!)} min
                        </p>
                      </div>
                      <Badge variant="secondary" data-testid="text-meeting-duration">
                        {getAgendaTotalDuration(getSelectedAgenda()!)} min
                      </Badge>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Active Meetings Section */}
            {activeMeetings.length > 0 && (
              <Card className="border-blue-200 dark:border-blue-800">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-green-500 rounded-full animate-pulse"></div>
                    Active Meetings
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {activeMeetings.map((meeting) => (
                      <div
                        key={meeting.id}
                        className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between p-3 sm:p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg gap-3"
                        data-testid={`active-meeting-${meeting.id}`}
                      >
                        <div className="flex items-center space-x-3 sm:space-x-4 min-w-0 flex-1">
                          <div className="w-10 h-10 sm:w-12 sm:h-12 bg-blue-100 dark:bg-blue-900 rounded-lg flex items-center justify-center shrink-0">
                            <Video className="h-5 w-5 sm:h-6 sm:w-6 text-blue-600 dark:text-blue-400" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="font-medium text-sm sm:text-base text-foreground truncate" data-testid={`meeting-title-${meeting.id}`}>
                              {meeting.title}
                            </h4>
                            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 text-xs sm:text-sm text-muted-foreground">
                              {isAllTeams && meeting.team?.name && (
                                <Badge variant="outline" className="text-xs w-fit">
                                  {meeting.team.name}
                                </Badge>
                              )}
                              <span className="truncate" data-testid={`meeting-date-${meeting.id}`}>
                                Created {meeting.createdAt && isValid(new Date(meeting.createdAt)) 
                                  ? format(new Date(meeting.createdAt), "MMM d, h:mm a")
                                  : "Date unavailable"
                                }
                              </span>
                              <span data-testid={`meeting-status-${meeting.id}`}>
                                {meeting.status === "in_progress" ? "In Progress" : 
                                 meeting.status === "paused" ? "Paused" : "Ready to Start"}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 justify-end sm:justify-start">
                          <Badge 
                            variant="default"
                            className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-400 text-xs"
                            data-testid={`meeting-status-badge-${meeting.id}`}
                          >
                            {meeting.status === "in_progress" ? "In Progress" : 
                             meeting.status === "paused" ? "Paused" : "Ready"}
                          </Badge>
                          <Button 
                            variant="default" 
                            size="sm" 
                            onClick={() => setLocation(`/meetings/${meeting.id}`)}
                            className="touch-manipulation min-h-[36px]"
                            data-testid={`button-join-meeting-${meeting.id}`}
                          >
                            <span className="text-xs sm:text-sm">{meeting.status === "in_progress" || meeting.status === "paused" ? "Rejoin" : "Start"}</span>
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button 
                                variant="destructive" 
                                size="sm" 
                                className="touch-manipulation min-h-[36px]"
                                data-testid={`button-suspend-meeting-${meeting.id}`}
                              >
                                <Square className="h-3 w-3 sm:h-4 sm:w-4 sm:mr-1" />
                                <span className="hidden sm:inline text-xs sm:text-sm">Suspend</span>
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Suspend Meeting</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Are you sure you want to suspend "{meeting.title}"? This will end the meeting and move it to the past meetings section.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel data-testid={`button-cancel-suspend-${meeting.id}`}>
                                  Cancel
                                </AlertDialogCancel>
                                <AlertDialogAction 
                                  onClick={() => suspendMeetingMutation.mutate({ meetingId: meeting.id, status: meeting.status })}
                                  data-testid={`button-confirm-suspend-${meeting.id}`}
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                >
                                  {suspendMeetingMutation.isPending ? "Suspending..." : "Suspend Meeting"}
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Past Meetings Section */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-5 w-5" />
                  Past Meetings
                </CardTitle>
              </CardHeader>
              <CardContent>
                {meetingsLoading ? (
                  <div className="text-center py-8">
                    <div className="text-muted-foreground">Loading meetings...</div>
                  </div>
                ) : pastMeetings.length === 0 ? (
                  <div className="text-center py-8">
                    <Video className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-muted-foreground">No meetings yet</h3>
                    <p className="text-sm text-muted-foreground">
                      Start your first team meeting to see history here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {pastMeetings.map((meeting) => (
                      <div
                        key={meeting.id}
                        className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between p-3 sm:p-4 border border-border rounded-lg hover:bg-muted/50 active:bg-muted transition-colors gap-3 touch-manipulation"
                        data-testid={`meeting-${meeting.id}`}
                      >
                        <div className="flex items-center space-x-3 sm:space-x-4 min-w-0 flex-1">
                          <div className="w-10 h-10 sm:w-12 sm:h-12 bg-blue-100 dark:bg-blue-900 rounded-lg flex items-center justify-center shrink-0">
                            <Video className="h-5 w-5 sm:h-6 sm:w-6 text-blue-600 dark:text-blue-400" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="font-medium text-sm sm:text-base text-foreground truncate" data-testid={`meeting-title-${meeting.id}`}>
                              {meeting.title}
                            </h4>
                            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 text-xs sm:text-sm text-muted-foreground">
                              {isAllTeams && meeting.team?.name && (
                                <Badge variant="outline" className="text-xs w-fit">
                                  {meeting.team.name}
                                </Badge>
                              )}
                              <span className="truncate" data-testid={`meeting-date-${meeting.id}`}>
                                {meeting.date && isValid(new Date(meeting.date)) 
                                  ? format(new Date(meeting.date), "MMM d, h:mm a")
                                  : "Date unavailable"
                                }
                              </span>
                              <span data-testid={`meeting-duration-${meeting.id}`}>
                                {meeting.duration} min
                              </span>
                              <span data-testid={`meeting-attendees-${meeting.id}`}>
                                {meeting.attendees} attendees
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 justify-end sm:justify-start">
                          <Badge 
                            variant={getStatusBadgeVariant(meeting.status)}
                            className="text-xs"
                            data-testid={`meeting-status-${meeting.id}`}
                          >
                            {meeting.status}
                          </Badge>
                          <Button 
                            variant="ghost" 
                            size="sm"
                            className="touch-manipulation min-h-[36px] w-9 h-9"
                            data-testid={`meeting-menu-${meeting.id}`}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    </div>
  );
}
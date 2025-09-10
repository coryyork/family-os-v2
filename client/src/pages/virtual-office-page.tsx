import { useState } from "react";
import VideoMeetingRoom from "@/components/video/video-meeting-room";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format } from "date-fns";
import { CalendarIcon, Video, Users, Clock, Plus, Play, UserPlus, X } from "lucide-react";
import { insertMeetingSchema, type Meeting } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useTeam } from "@/contexts/team-context";

const createMeetingSchema = insertMeetingSchema.omit({ channelName: true }).extend({
  scheduledStartTime: z.union([z.string(), z.date()]).transform(val => {
    return typeof val === 'string' ? new Date(val) : val;
  }),
  scheduledEndTime: z.union([z.string(), z.date()]).optional().nullable().transform(val => {
    if (!val) return null;
    return typeof val === 'string' ? new Date(val) : val;
  }),
});

type CreateMeetingData = z.infer<typeof createMeetingSchema>;

export default function VirtualOfficePage() {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [activeMeetingData, setActiveMeetingData] = useState<{
    meetingId: string;
    channelName: string;
    agoraToken: string;
    appId: string;
    uid: number;
  } | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  // Get current team context
  const { selectedTeamId, teams } = useTeam();
  
  // Get current user data
  const { data: user } = useQuery<any>({
    queryKey: ["/api/user"],
  });

  const form = useForm<CreateMeetingData>({
    resolver: zodResolver(createMeetingSchema),
    defaultValues: {
      title: "",
      description: "",
      teamId: selectedTeamId || "",
      scheduledStartTime: new Date(),
      scheduledEndTime: null,
      maxParticipants: 50,
      recordingEnabled: false,
    },
  });

  // Get all meetings for the company
  const { data: meetings, isLoading: meetingsLoading } = useQuery<(Meeting & { host: { id: string; name: string } })[]>({
    queryKey: ["/api/meetings"],
  });

  // Get active meetings
  const { data: activeMeetings, isLoading: activeMeetingsLoading } = useQuery<(Meeting & { host: { id: string; name: string } })[]>({
    queryKey: ["/api/meetings/active"],
    refetchInterval: 10000, // Refresh every 10 seconds
  });


  const createMeetingMutation = useMutation({
    mutationFn: async (data: CreateMeetingData) => {
      return await apiRequest("POST", "/api/meetings", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/meetings"] });
      queryClient.invalidateQueries({ queryKey: ["/api/meetings/active"] });
      setShowCreateForm(false);
      form.reset();
      toast({
        title: "Meeting Created",
        description: "Your meeting has been created successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create meeting",
        variant: "destructive",
      });
    },
  });

  const endMeetingMutation = useMutation({
    mutationFn: async (meetingId: string) => {
      await apiRequest("POST", `/api/meetings/${meetingId}/end`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/meetings"] });
      queryClient.invalidateQueries({ queryKey: ["/api/meetings/active"] });
      toast({
        title: "Meeting Ended",
        description: "The meeting has been shut down successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to end meeting",
        variant: "destructive",
      });
    },
  });

  const joinMeetingMutation = useMutation({
    mutationFn: async (meetingId: string) => {
      const response = await apiRequest("POST", `/api/meetings/${meetingId}/join`);
      return response.json();
    },
    onSuccess: (data) => {
      // Handle successful join - this will include Agora token
      console.log("Joined meeting:", data);
      queryClient.invalidateQueries({ queryKey: ["/api/meetings"] });
      queryClient.invalidateQueries({ queryKey: ["/api/meetings/active"] });
      
      // Set the active meeting data to show the video room
      if (data.agoraToken && data.channelName && data.appId && data.uid !== undefined) {
        setActiveMeetingData({
          meetingId: data.meeting.id,
          channelName: data.channelName,
          agoraToken: data.agoraToken,
          appId: data.appId,
          uid: data.uid,
        });
      } else {
        toast({
          title: "Error",
          description: "Failed to get meeting credentials",
          variant: "destructive",
        });
      }
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to join meeting",
        variant: "destructive",
      });
    },
  });

  const startMeetingMutation = useMutation({
    mutationFn: async (meetingId: string) => {
      return await apiRequest("POST", `/api/meetings/${meetingId}/start`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/meetings"] });
      queryClient.invalidateQueries({ queryKey: ["/api/meetings/active"] });
      toast({
        title: "Meeting Started",
        description: "The meeting has been started.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to start meeting",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: CreateMeetingData) => {
    createMeetingMutation.mutate(data);
  };

  const formatDateTime = (date: string | Date) => {
    return format(new Date(date), "PPP 'at' p");
  };

  const formatTime = (date: string | Date) => {
    return format(new Date(date), "p");
  };

  const handleLeaveMeeting = () => {
    setActiveMeetingData(null);
    queryClient.invalidateQueries({ queryKey: ["/api/meetings"] });
    queryClient.invalidateQueries({ queryKey: ["/api/meetings/active"] });
    toast({
      title: "Left Meeting",
      description: "You've left the meeting.",
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "active":
        return <Badge className="bg-green-500">Live</Badge>;
      case "scheduled":
        return <Badge variant="secondary">Scheduled</Badge>;
      case "ended":
        return <Badge variant="outline">Ended</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  // If user is in a meeting, show the video room
  if (activeMeetingData) {
    return (
      <VideoMeetingRoom
        meetingId={activeMeetingData.meetingId}
        channelName={activeMeetingData.channelName}
        agoraToken={activeMeetingData.agoraToken}
        appId={activeMeetingData.appId}
        uid={activeMeetingData.uid}
        userName={user?.name || "Anonymous"}
        onLeave={handleLeaveMeeting}
      />
    );
  }

  return (
    <div className="container mx-auto py-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Virtual Office</h1>
          <p className="text-muted-foreground">
            Connect with your team through video meetings and collaboration
          </p>
        </div>
        <Button 
          onClick={() => setShowCreateForm(true)}
          data-testid="button-create-meeting"
        >
          <Plus className="w-4 h-4 mr-2" />
          Create Meeting
        </Button>
      </div>

      {/* Active Meetings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <Video className="w-5 h-5 mr-2" />
            Active Meetings
          </CardTitle>
          <CardDescription>
            Join ongoing meetings or start scheduled ones
          </CardDescription>
        </CardHeader>
        <CardContent>
          {activeMeetingsLoading ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : activeMeetings && activeMeetings.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {activeMeetings.map((meeting) => (
                <Card key={meeting.id} className="border-green-200 bg-green-50/30">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <h3 className="font-semibold truncate" title={meeting.title}>
                        {meeting.title}
                      </h3>
                      {meeting.status && getStatusBadge(meeting.status)}
                    </div>
                    {meeting.description && (
                      <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                        {meeting.description}
                      </p>
                    )}
                    <div className="space-y-2 text-sm text-muted-foreground">
                      <div className="flex items-center">
                        <Users className="w-4 h-4 mr-2" />
                        Host: {meeting.host.name}
                      </div>
                      <div className="flex items-center">
                        <Users className="w-4 h-4 mr-2" />
                        {meeting.participantIds?.length || 0} participants
                      </div>
                      <div className="flex items-center">
                        <Clock className="w-4 h-4 mr-2" />
                        Started: {meeting.actualStartTime && formatTime(meeting.actualStartTime)}
                      </div>
                    </div>
                    <div className="flex gap-2 mt-4">
                      <Button
                        className="flex-1"
                        onClick={() => joinMeetingMutation.mutate(meeting.id)}
                        disabled={joinMeetingMutation.isPending}
                        data-testid={`button-join-meeting-${meeting.id}`}
                      >
                        <UserPlus className="w-4 h-4 mr-2" />
                        {joinMeetingMutation.isPending ? "Joining..." : "Join Meeting"}
                      </Button>
                      {user?.id === meeting.hostId && (
                        <Button
                          variant="destructive"
                          className="flex-1"
                          onClick={() => endMeetingMutation.mutate(meeting.id)}
                          disabled={endMeetingMutation.isPending}
                          data-testid={`button-end-meeting-${meeting.id}`}
                        >
                          <X className="w-4 h-4 mr-2" />
                          {endMeetingMutation.isPending ? "Ending..." : "End Meeting"}
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="text-center py-8">
              <Video className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">No active meetings at the moment</p>
              <p className="text-sm text-muted-foreground mt-1">Create a meeting to get started!</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* All Meetings */}
      <Card>
        <CardHeader>
          <CardTitle>All Meetings</CardTitle>
          <CardDescription>
            View and manage all scheduled and past meetings
          </CardDescription>
        </CardHeader>
        <CardContent>
          {meetingsLoading ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : meetings && meetings.length > 0 ? (
            <div className="space-y-4">
              {meetings.map((meeting) => (
                <Card key={meeting.id} className="border-l-4 border-l-primary">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="font-semibold">{meeting.title}</h3>
                          {meeting.status && getStatusBadge(meeting.status)}
                        </div>
                        {meeting.description && (
                          <p className="text-muted-foreground mb-3">{meeting.description}</p>
                        )}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm text-muted-foreground">
                          <div className="flex items-center">
                            <Users className="w-4 h-4 mr-2" />
                            Host: {meeting.host.name}
                          </div>
                          <div className="flex items-center">
                            <Clock className="w-4 h-4 mr-2" />
                            Scheduled: {formatDateTime(meeting.scheduledStartTime)}
                          </div>
                          <div className="flex items-center">
                            <Users className="w-4 h-4 mr-2" />
                            Max: {meeting.maxParticipants} participants
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-2 ml-4">
                        {meeting.status === "scheduled" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => startMeetingMutation.mutate(meeting.id)}
                            disabled={startMeetingMutation.isPending}
                            data-testid={`button-start-meeting-${meeting.id}`}
                          >
                            <Play className="w-4 h-4 mr-2" />
                            Start
                          </Button>
                        )}
                        {meeting.status === "active" && (
                          <Button
                            size="sm"
                            onClick={() => joinMeetingMutation.mutate(meeting.id)}
                            disabled={joinMeetingMutation.isPending}
                            data-testid={`button-join-meeting-${meeting.id}`}
                          >
                            <UserPlus className="w-4 h-4 mr-2" />
                            Join
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="text-center py-8">
              <Video className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">No meetings found</p>
              <p className="text-sm text-muted-foreground mt-1">Create your first meeting to get started!</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Meeting Form */}
      {showCreateForm && (
        <Card>
          <CardHeader>
            <CardTitle>Create New Meeting</CardTitle>
            <CardDescription>
              Schedule a new video meeting for your team
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Meeting Title</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="Team standup meeting" 
                            {...field} 
                            data-testid="input-meeting-title"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="teamId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Team</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-meeting-team">
                              <SelectValue placeholder="Select a team" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {teams?.map((team) => (
                              <SelectItem key={team.id} value={team.id}>
                                {team.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Description (Optional)</FormLabel>
                      <FormControl>
                        <Textarea 
                          placeholder="Meeting agenda and details..." 
                          {...field}
                          value={field.value || ""}
                          data-testid="textarea-meeting-description"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="scheduledStartTime"
                    render={({ field }) => (
                      <FormItem className="flex flex-col">
                        <FormLabel>Start Date & Time</FormLabel>
                        <Popover>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant={"outline"}
                                className={cn(
                                  "w-full pl-3 text-left font-normal",
                                  !field.value && "text-muted-foreground"
                                )}
                                data-testid="button-meeting-start-time"
                              >
                                {field.value ? (
                                  formatDateTime(field.value)
                                ) : (
                                  <span>Pick a date</span>
                                )}
                                <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={field.value}
                              onSelect={field.onChange}
                              disabled={(date) =>
                                date < new Date(new Date().setHours(0, 0, 0, 0))
                              }
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="maxParticipants"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Max Participants</FormLabel>
                        <FormControl>
                          <Input 
                            type="number" 
                            min="2" 
                            max="100" 
                            {...field}
                            value={field.value || 50}
                            onChange={(e) => field.onChange(parseInt(e.target.value) || 50)}
                            data-testid="input-max-participants"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="flex justify-end space-x-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowCreateForm(false)}
                    data-testid="button-cancel-create-meeting"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={createMeetingMutation.isPending}
                    data-testid="button-submit-create-meeting"
                  >
                    {createMeetingMutation.isPending ? "Creating..." : "Create Meeting"}
                  </Button>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
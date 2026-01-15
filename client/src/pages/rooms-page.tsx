import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTeam } from "@/contexts/team-context";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { Video, Plus, Trash2, X, Copy, ExternalLink, Circle, Square, Users } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest } from "@/lib/queryClient";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertRoomSchema } from "@shared/schema";
import { z } from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { formatDistanceToNow } from "date-fns";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { DailyVideoCall } from "@/components/daily-video-call";
import { ErrorBoundary } from "@/components/error-boundary";

type Room = {
  id: string;
  name: string;
  dailyRoomName: string;
  dailyRoomUrl: string;
  teamId: string | null;
  createdBy: string;
  isPersonal?: boolean;
  isActive: boolean;
  createdAt: string;
};

type Team = {
  id: string;
  name: string;
};

type RoomPresence = {
  roomId: string;
  isActive: boolean;
  participants: {
    id: string;
    userName: string | null;
    userId: string | null;
    profilePhotoPath: string | null;
  }[];
};

const createRoomFormSchema = insertRoomSchema.extend({
  name: z.string().min(1, "Room name is required"),
});

function RoomsPageContent() {
  const { user } = useAuth();
  const { selectedTeamId } = useTeam();
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showJoinDialog, setShowJoinDialog] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [roomToDelete, setRoomToDelete] = useState<Room | null>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Fetch teams
  const { data: teams = [] } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  // Fetch personal room
  const { 
    data: personalRoom, 
    isLoading: isLoadingPersonalRoom,
    isError: isPersonalRoomError,
    error: personalRoomError
  } = useQuery<Room>({
    queryKey: ["/api/rooms/personal"],
    retry: false, // Don't retry on error
  });

  // Fetch team rooms
  const { 
    data: rooms = [], 
    isLoading,
    isError: isRoomsError,
    error: roomsError
  } = useQuery<Room[]>({
    queryKey: ["/api/rooms"],
    retry: false, // Don't retry on error
  });

  // Fetch live room presence (poll every 10 seconds)
  const { data: roomPresence = [] } = useQuery<RoomPresence[]>({
    queryKey: ["/api/rooms/presence"],
    refetchInterval: 10000, // Poll every 10 seconds
    refetchIntervalInBackground: false, // Don't poll when tab is not visible
  });

  // Helper to get presence for a specific room
  const getRoomPresenceData = (roomId: string) => {
    return roomPresence.find(p => p.roomId === roomId);
  };

  // Create room form
  const form = useForm({
    resolver: zodResolver(createRoomFormSchema),
    defaultValues: {
      name: "",
      teamId: selectedTeamId || "",
    },
  });

  // Create room mutation
  const createRoomMutation = useMutation({
    mutationFn: async (data: z.infer<typeof createRoomFormSchema>) => {
      return apiRequest("POST", "/api/rooms", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/rooms"] });
      setShowCreateDialog(false);
      form.reset();
      toast({
        title: "Room created",
        description: "Video room has been created successfully.",
      });
    },
    onError: (error: any) => {
      const message = error?.message || "Failed to create room";
      const errorDetails = error?.details || error?.error || "";
      const status = error?.status || error?.response?.status;
      
      // Check for Daily.co authentication errors
      if (status === 401 && (message.includes("Daily.co") || errorDetails.includes("API"))) {
        toast({
          title: "Daily.co API Key Issue",
          description: "The Daily.co API key is invalid or not configured. Please contact your administrator to update the dailyco secret.",
          variant: "destructive",
        });
      } else if (status === 401 || message.includes("Authentication required")) {
        toast({
          title: "Session expired",
          description: "Your session has expired. Please refresh the page and log in again.",
          variant: "destructive",
        });
        // Optionally reload the page to trigger re-authentication
        setTimeout(() => {
          window.location.reload();
        }, 2000);
      } else if (message.includes("Invalid Daily.co API key") || errorDetails.includes("Invalid API Key")) {
        toast({
          title: "Invalid API Key",
          description: "The Daily.co API key is invalid. Please contact your administrator to update the dailyco secret.",
          variant: "destructive",
        });
      } else if (message.includes("503") || message.includes("temporarily unavailable")) {
        toast({
          title: "Service unavailable",
          description: errorDetails || "Video service is temporarily unavailable. Please try again later.",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Error",
          description: errorDetails || message,
          variant: "destructive",
        });
      }
    },
  });

  // Sync personal room mutation
  const syncPersonalRoomMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", "/api/rooms/personal/sync", {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/rooms/personal"] });
      toast({
        title: "Personal room synced",
        description: "Your personal room has been synced from Daily.co.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to sync room",
        description: error?.message || "Could not sync your personal room from Daily.co.",
        variant: "destructive",
      });
    },
  });

  // Recreate personal room mutation
  const recreatePersonalRoomMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", "/api/rooms/personal/recreate", {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/rooms/personal"] });
      toast({
        title: "Personal room recreated",
        description: "Your personal room has been recreated with recording enabled.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to recreate room",
        description: error?.message || "Could not recreate your personal room.",
        variant: "destructive",
      });
    },
  });

  // Update personal room team mutation
  const updatePersonalRoomTeamMutation = useMutation({
    mutationFn: async (teamId: string | null) => {
      return apiRequest("PATCH", "/api/rooms/personal", { teamId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/rooms/personal"] });
      toast({
        title: "Settings updated",
        description: "Your personal room's target team has been updated.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to update settings",
        description: error?.message || "Could not update personal room settings.",
        variant: "destructive",
      });
    },
  });

  // Delete room mutation
  const deleteRoomMutation = useMutation({
    mutationFn: async (roomId: string) => {
      return apiRequest("DELETE", `/api/rooms/${roomId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/rooms"] });
      setShowDeleteDialog(false);
      setRoomToDelete(null);
      toast({
        title: "Room deleted",
        description: "Video room has been deleted successfully.",
      });
    },
    onError: (error: any) => {
      const message = error?.message || "Failed to delete room";
      const status = error?.status || error?.response?.status;
      
      // Check for authentication issues
      if (status === 401 || message.includes("Authentication required")) {
        toast({
          title: "Session expired",
          description: "Your session has expired. Please refresh the page and log in again.",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.reload();
        }, 2000);
      } else {
        toast({
          title: "Error",
          description: message,
          variant: "destructive",
        });
      }
    },
  });

  const handleCreateRoom = (data: z.infer<typeof createRoomFormSchema>) => {
    createRoomMutation.mutate(data);
  };

  const handleJoinRoom = (room: Room) => {
    setSelectedRoom(room);
    setShowJoinDialog(true);
  };

  const handleDeleteRoom = (room: Room) => {
    setRoomToDelete(room);
    setShowDeleteDialog(true);
  };

  const confirmDelete = () => {
    if (roomToDelete) {
      deleteRoomMutation.mutate(roomToDelete.id);
    }
  };

  const getTeamName = (teamId: string) => {
    const team = teams.find(t => t.id === teamId);
    return team?.name || "Unknown Team";
  };

  const canDeleteRoom = (room: Room) => {
    return room.createdBy === user?.id || user?.role === "company_admin";
  };

  const handleCopyLink = (url: string) => {
    navigator.clipboard.writeText(url);
    toast({
      title: "Link copied",
      description: "Room link has been copied to clipboard",
    });
  };

  const handleTeamChange = (teamId: string) => {
    // Team change is handled by the useTeam context
  };

  const handleNewItem = () => {
    setShowCreateDialog(true);
  };

  const handleRecordingStateChange = (isRecording: boolean, recordingId?: string) => {
    // Invalidate recordings query when recording state changes
    if (!isRecording) {
      queryClient.invalidateQueries({ queryKey: ["/api/recordings"] });
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar 
        user={user} 
        teams={teams} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={handleTeamChange}
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
          user={user}
          hideTitle={true}
        />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-3xl font-bold text-foreground" data-testid="text-page-title">
                  Video Rooms
                </h1>
                <p className="text-muted-foreground mt-1">
                  Create and join video conference rooms for your teams
                </p>
              </div>
              <Button
                onClick={() => setShowCreateDialog(true)}
                data-testid="button-create-room"
                className="flex items-center gap-2"
              >
                <Plus className="h-4 w-4" />
                Create Room
              </Button>
            </div>
          </div>

        {/* Personal Room Section */}
        <div className="mb-8">
          <h2 className="text-xl font-semibold mb-4 text-foreground">My Personal Room</h2>
          {isLoadingPersonalRoom ? (
            <Card>
              <CardHeader>
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-4 w-1/2 mt-2" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-10 w-full" />
              </CardContent>
            </Card>
          ) : isPersonalRoomError ? (
            <Card className="border-destructive/50 bg-destructive/5">
              <CardHeader>
                <CardTitle className="text-destructive">Failed to load personal room</CardTitle>
                <CardDescription>
                  {(personalRoomError as any)?.message || "Could not load your personal room. It may need to be synced from Daily.co."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  onClick={() => syncPersonalRoomMutation.mutate()}
                  disabled={syncPersonalRoomMutation.isPending}
                  variant="outline"
                  data-testid="button-sync-personal-room"
                >
                  {syncPersonalRoomMutation.isPending ? "Syncing..." : "Sync from Daily.co"}
                </Button>
              </CardContent>
            </Card>
          ) : personalRoom ? (
            (() => {
              const personalPresence = getRoomPresenceData(personalRoom.id);
              const isActive = personalPresence?.isActive || false;
              const participants = personalPresence?.participants || [];
              return (
                <Card 
                  className={`bg-gradient-to-br from-primary/5 to-primary/10 border-primary/20 transition-all ${isActive ? 'ring-2 ring-green-500 ring-offset-2 ring-offset-background shadow-lg shadow-green-500/20' : ''}`} 
                  data-testid="card-personal-room"
                >
                  <CardHeader>
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <CardTitle className="text-xl" data-testid="text-personal-room-name">
                            {personalRoom.name}
                          </CardTitle>
                          {isActive && (
                            <Badge variant="default" className="bg-green-500 text-white animate-pulse">
                              <span className="inline-block w-2 h-2 bg-white rounded-full mr-1.5" />
                              LIVE
                            </Badge>
                          )}
                        </div>
                        <CardDescription className="mt-2">
                          <Badge variant="default" className="text-xs">
                            Personal • Publicly Accessible
                          </Badge>
                        </CardDescription>
                        {participants.length > 0 && (
                          <div className="flex items-center gap-2 mt-3">
                            <Users className="h-4 w-4 text-green-500" />
                            <TooltipProvider>
                              <div className="flex -space-x-2">
                                {participants.slice(0, 5).map((p) => (
                                  <Tooltip key={p.id}>
                                    <TooltipTrigger asChild>
                                      <Avatar className="w-7 h-7 border-2 border-white dark:border-gray-800 ring-2 ring-green-400">
                                        {p.profilePhotoPath ? (
                                          <AvatarImage src={p.profilePhotoPath} alt={p.userName || 'Guest'} />
                                        ) : null}
                                        <AvatarFallback className="text-xs bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300">
                                          {(p.userName || 'G').charAt(0).toUpperCase()}
                                        </AvatarFallback>
                                      </Avatar>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                      <p>{p.userName || 'Guest'}</p>
                                    </TooltipContent>
                                  </Tooltip>
                                ))}
                                {participants.length > 5 && (
                                  <div className="w-7 h-7 rounded-full bg-gray-200 dark:bg-gray-700 border-2 border-white dark:border-gray-800 flex items-center justify-center text-xs font-medium">
                                    +{participants.length - 5}
                                  </div>
                                )}
                              </div>
                            </TooltipProvider>
                            <span className="text-sm text-green-600 dark:text-green-400 font-medium">
                              {participants.length} in room
                            </span>
                          </div>
                        )}
                        <p className="text-sm text-muted-foreground mt-2">
                          Share this link with anyone - no login required
                        </p>
                      </div>
                    </div>
                  </CardHeader>
              <CardContent>
                <div className="flex flex-col gap-4">
                  {/* Target Team Selector */}
                  <div className="p-3 rounded-lg bg-background/50 border">
                    <div className="flex items-center gap-2 mb-2">
                      <Users className="h-4 w-4 text-muted-foreground" />
                      <Label className="text-sm font-medium">Store items in team:</Label>
                    </div>
                    <Select
                      value={personalRoom.teamId || "personal"}
                      onValueChange={(value) => {
                        const teamId = value === "personal" ? null : value;
                        updatePersonalRoomTeamMutation.mutate(teamId);
                      }}
                      disabled={updatePersonalRoomTeamMutation.isPending}
                    >
                      <SelectTrigger 
                        className="w-full" 
                        data-testid="select-personal-room-team"
                      >
                        <SelectValue placeholder="Select a team" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="personal" data-testid="select-item-personal-space">
                          My Personal Space
                        </SelectItem>
                        {teams.map((team) => (
                          <SelectItem 
                            key={team.id} 
                            value={team.id}
                            data-testid={`select-item-team-${team.id}`}
                          >
                            {team.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground mt-2">
                      Zero AI suggestions will be added to this team's todos and issues
                    </p>
                  </div>
                  
                  <div className="flex flex-col sm:flex-row gap-3">
                    <Button
                      onClick={() => handleJoinRoom(personalRoom)}
                      className="flex-1"
                      data-testid="button-join-personal-room"
                    >
                      <Video className="h-4 w-4 mr-2" />
                      Join Room
                    </Button>
                    <Button
                      onClick={() => handleCopyLink(personalRoom.dailyRoomUrl)}
                      variant="secondary"
                      className="flex-1"
                      data-testid="button-copy-personal-room-link"
                    >
                      <Copy className="h-4 w-4 mr-2" />
                      Copy Link
                    </Button>
                    <Button
                      onClick={() => window.open(personalRoom.dailyRoomUrl, '_blank')}
                      variant="outline"
                      className="flex-1"
                      data-testid="button-open-personal-room"
                    >
                      <ExternalLink className="h-4 w-4 mr-2" />
                      Open in New Tab
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground text-center">
                    Recording controls are available inside the meeting room
                  </p>
                </div>
              </CardContent>
            </Card>
              );
            })()
          ) : null}
        </div>

        {/* Team Rooms */}
        <div className="mb-4">
          <h2 className="text-xl font-semibold text-foreground">Team Rooms</h2>
        </div>

        {/* Rooms Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {[1, 2, 3].map((i) => (
              <Card key={i}>
                <CardHeader>
                  <Skeleton className="h-6 w-3/4" />
                  <Skeleton className="h-4 w-1/2 mt-2" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-10 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : isRoomsError ? (
          <Card className="border-destructive/50 bg-destructive/5">
            <CardContent className="flex flex-col items-center justify-center py-16">
              <Video className="h-16 w-16 text-destructive mb-4" />
              <h3 className="text-xl font-semibold mb-2 text-destructive">Failed to load team rooms</h3>
              <p className="text-muted-foreground mb-6">
                {(roomsError as any)?.message || "Could not load team rooms. Please try refreshing the page."}
              </p>
              <Button onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/rooms"] })}>
                Retry
              </Button>
            </CardContent>
          </Card>
        ) : rooms.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16">
              <Video className="h-16 w-16 text-muted-foreground mb-4" />
              <h3 className="text-xl font-semibold mb-2">No rooms yet</h3>
              <p className="text-muted-foreground mb-6">
                Create your first video room to get started
              </p>
              <Button
                onClick={() => setShowCreateDialog(true)}
                data-testid="button-create-first-room"
              >
                <Plus className="h-4 w-4 mr-2" />
                Create Room
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {rooms.map((room) => {
              const presence = getRoomPresenceData(room.id);
              const isActive = presence?.isActive || false;
              const participants = presence?.participants || [];
              return (
                <Card 
                  key={room.id} 
                  className={`transition-all ${isActive ? 'ring-2 ring-green-500 ring-offset-2 ring-offset-background shadow-lg shadow-green-500/20' : ''}`}
                  data-testid={`card-room-${room.id}`}
                >
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <CardTitle className="text-lg" data-testid={`text-room-name-${room.id}`}>
                            {room.name}
                          </CardTitle>
                          {isActive && (
                            <Badge variant="default" className="bg-green-500 text-white animate-pulse">
                              <span className="inline-block w-2 h-2 bg-white rounded-full mr-1.5" />
                              LIVE
                            </Badge>
                          )}
                        </div>
                        <CardDescription className="mt-1">
                          <Badge variant="secondary" className="text-xs">
                            {getTeamName(room.teamId)}
                          </Badge>
                        </CardDescription>
                        {participants.length > 0 && (
                          <div className="flex items-center gap-2 mt-3">
                            <Users className="h-4 w-4 text-green-500" />
                            <TooltipProvider>
                              <div className="flex -space-x-2">
                                {participants.slice(0, 4).map((p) => (
                                  <Tooltip key={p.id}>
                                    <TooltipTrigger asChild>
                                      <Avatar className="w-6 h-6 border-2 border-white dark:border-gray-800 ring-2 ring-green-400">
                                        {p.profilePhotoPath ? (
                                          <AvatarImage src={p.profilePhotoPath} alt={p.userName || 'Guest'} />
                                        ) : null}
                                        <AvatarFallback className="text-xs bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300">
                                          {(p.userName || 'G').charAt(0).toUpperCase()}
                                        </AvatarFallback>
                                      </Avatar>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                      <p>{p.userName || 'Guest'}</p>
                                    </TooltipContent>
                                  </Tooltip>
                                ))}
                                {participants.length > 4 && (
                                  <div className="w-6 h-6 rounded-full bg-gray-200 dark:bg-gray-700 border-2 border-white dark:border-gray-800 flex items-center justify-center text-xs font-medium">
                                    +{participants.length - 4}
                                  </div>
                                )}
                              </div>
                            </TooltipProvider>
                            <span className="text-xs text-green-600 dark:text-green-400 font-medium">
                              {participants.length} in room
                            </span>
                          </div>
                        )}
                      </div>
                      {canDeleteRoom(room) && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeleteRoom(room)}
                          data-testid={`button-delete-room-${room.id}`}
                          className="h-8 w-8"
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="text-sm text-muted-foreground mb-4">
                      Created {formatDistanceToNow(new Date(room.createdAt), { addSuffix: true })}
                    </div>
                    <Button
                      onClick={() => handleJoinRoom(room)}
                      className="w-full"
                    data-testid={`button-join-room-${room.id}`}
                  >
                    <Video className="h-4 w-4 mr-2" />
                    Join Room
                  </Button>
                </CardContent>
              </Card>
              );
            })}
          </div>
        )}

        {/* Create Room Dialog */}
        <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
          <DialogContent data-testid="dialog-create-room">
            <DialogHeader>
              <DialogTitle>Create Video Room</DialogTitle>
              <DialogDescription>
                Create a new video conference room for your team
              </DialogDescription>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(handleCreateRoom)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Room Name</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="e.g., Weekly Team Standup"
                          data-testid="input-room-name"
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
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-room-team">
                            <SelectValue placeholder="Select a team" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {teams.map((team) => (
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
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowCreateDialog(false)}
                    data-testid="button-cancel-create-room"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={createRoomMutation.isPending}
                    data-testid="button-submit-create-room"
                  >
                    {createRoomMutation.isPending ? "Creating..." : "Create Room"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>

        {/* Join Room Dialog (Full Screen) */}
        <Dialog open={showJoinDialog} onOpenChange={setShowJoinDialog}>
          <DialogContent 
            className="w-full max-w-full sm:max-w-screen-xl h-[100dvh] sm:h-[90vh] p-0 sm:p-6 rounded-none sm:rounded-lg" 
            data-testid="dialog-join-room"
          >
            <DialogHeader className="px-4 pt-4 sm:px-6 sm:pt-6 md:p-0 flex-shrink-0">
              <DialogTitle className="text-base sm:text-lg">{selectedRoom?.name}</DialogTitle>
            </DialogHeader>
            
            {/* Video Container */}
            <div className="h-[calc(100dvh-3rem)] sm:h-[calc(90vh-8rem)]">
              {selectedRoom && (
                <DailyVideoCall
                  roomUrl={selectedRoom.dailyRoomUrl}
                  roomId={selectedRoom.id}
                  onRecordingStateChange={handleRecordingStateChange}
                />
              )}
            </div>
          </DialogContent>
        </Dialog>

        {/* Delete Confirmation Dialog */}
        <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
          <AlertDialogContent data-testid="dialog-confirm-delete-room">
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Room?</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete "{roomToDelete?.name}"? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="button-cancel-delete-room">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={confirmDelete}
                disabled={deleteRoomMutation.isPending}
                data-testid="button-confirm-delete-room"
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleteRoomMutation.isPending ? "Deleting..." : "Delete"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        </main>
      </div>
    </div>
  );
}

export default function RoomsPage() {
  return (
    <ErrorBoundary>
      <RoomsPageContent />
    </ErrorBoundary>
  );
}

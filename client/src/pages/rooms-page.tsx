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
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { Video, Plus, Trash2, X, Copy, ExternalLink, Circle, Square } from "lucide-react";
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

const createRoomFormSchema = insertRoomSchema.extend({
  name: z.string().min(1, "Room name is required"),
});

export default function RoomsPage() {
  const { user } = useAuth();
  const { selectedTeamId } = useTeam();
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showJoinDialog, setShowJoinDialog] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [roomToDelete, setRoomToDelete] = useState<Room | null>(null);
  const [currentRecordingId, setCurrentRecordingId] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Fetch teams
  const { data: teams = [] } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  // Fetch personal room
  const { data: personalRoom, isLoading: isLoadingPersonalRoom } = useQuery<Room>({
    queryKey: ["/api/rooms/personal"],
  });

  // Fetch team rooms
  const { data: rooms = [], isLoading } = useQuery<Room[]>({
    queryKey: ["/api/rooms"],
  });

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

  // Start recording mutation
  const startRecordingMutation = useMutation({
    mutationFn: async (roomId: string) => {
      return apiRequest("POST", "/api/recordings/start", { roomId });
    },
    onSuccess: (data: any) => {
      setCurrentRecordingId(data.id);
      setIsRecording(true);
      toast({
        title: "Recording started",
        description: "Your video session is now being recorded.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to start recording",
        description: error?.message || "Could not start recording. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Stop recording mutation
  const stopRecordingMutation = useMutation({
    mutationFn: async (recordingId: string) => {
      return apiRequest("POST", `/api/recordings/${recordingId}/stop`, {});
    },
    onSuccess: () => {
      setCurrentRecordingId(null);
      setIsRecording(false);
      queryClient.invalidateQueries({ queryKey: ["/api/recordings"] });
      toast({
        title: "Recording stopped",
        description: "Your recording is being processed and will be available soon.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to stop recording",
        description: error?.message || "Could not stop recording. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleStartRecording = () => {
    if (selectedRoom) {
      startRecordingMutation.mutate(selectedRoom.id);
    }
  };

  const handleStopRecording = () => {
    if (currentRecordingId) {
      stopRecordingMutation.mutate(currentRecordingId);
    }
  };

  const handleTeamChange = (teamId: string) => {
    // Team change is handled by the useTeam context
  };

  const handleNewItem = () => {
    setShowCreateDialog(true);
  };

  return (
    <div className="min-h-screen bg-background">
      <Sidebar 
        user={user} 
        teams={teams} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={handleTeamChange}
      />
      <div className="md:ml-64">
        <Header 
          onNewItem={handleNewItem}
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
          user={user}
        />
        <div className="p-6">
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
          ) : personalRoom ? (
            <Card className="bg-gradient-to-br from-primary/5 to-primary/10 border-primary/20" data-testid="card-personal-room">
              <CardHeader>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <CardTitle className="text-xl" data-testid="text-personal-room-name">
                      {personalRoom.name}
                    </CardTitle>
                    <CardDescription className="mt-2">
                      <Badge variant="default" className="text-xs">
                        Personal • Publicly Accessible
                      </Badge>
                    </CardDescription>
                    <p className="text-sm text-muted-foreground mt-2">
                      Share this link with anyone - no login required
                    </p>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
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
              </CardContent>
            </Card>
          ) : null}
        </div>

        {/* Team Rooms */}
        <div className="mb-4">
          <h2 className="text-xl font-semibold text-foreground">Team Rooms</h2>
        </div>

        {/* Rooms Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {rooms.map((room) => (
              <Card key={room.id} data-testid={`card-room-${room.id}`}>
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <CardTitle className="text-lg" data-testid={`text-room-name-${room.id}`}>
                        {room.name}
                      </CardTitle>
                      <CardDescription className="mt-1">
                        <Badge variant="secondary" className="text-xs">
                          {getTeamName(room.teamId)}
                        </Badge>
                      </CardDescription>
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
            ))}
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
            className="max-w-screen-xl h-[90vh] md:h-[90vh] p-0 md:p-6 w-screen h-screen md:w-auto md:h-auto md:max-w-screen-xl md:h-[90vh]" 
            data-testid="dialog-join-room"
          >
            {/* Floating Header on Mobile, Normal on Desktop */}
            <div className="absolute top-0 left-0 right-0 z-50 bg-gradient-to-b from-black/80 to-transparent md:relative md:bg-transparent md:from-transparent md:to-transparent p-4 md:p-0">
              <DialogHeader className="space-y-0">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <DialogTitle className="text-white md:text-foreground text-lg md:text-base">
                      {selectedRoom?.name}
                    </DialogTitle>
                    {isRecording && (
                      <div className="flex items-center gap-2 bg-red-500/20 px-3 py-1 rounded-full" data-testid="recording-indicator">
                        <Circle className="h-3 w-3 fill-red-500 text-red-500 animate-pulse" />
                        <span className="text-sm font-medium text-white md:text-red-500">Recording</span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {/* Recording Controls */}
                    {!isRecording ? (
                      <Button
                        onClick={handleStartRecording}
                        disabled={startRecordingMutation.isPending}
                        variant="default"
                        size="sm"
                        data-testid="button-start-recording"
                        className="text-white md:text-foreground"
                      >
                        <Circle className="h-4 w-4 mr-2 fill-red-500 text-red-500" />
                        {startRecordingMutation.isPending ? "Starting..." : "Start Recording"}
                      </Button>
                    ) : (
                      <Button
                        onClick={handleStopRecording}
                        disabled={stopRecordingMutation.isPending}
                        variant="destructive"
                        size="sm"
                        data-testid="button-stop-recording"
                      >
                        <Square className="h-4 w-4 mr-2" />
                        {stopRecordingMutation.isPending ? "Stopping..." : "Stop Recording"}
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setShowJoinDialog(false)}
                      data-testid="button-close-join-room"
                      className="h-10 w-10 md:h-9 md:w-9 text-white md:text-foreground hover:bg-white/20 md:hover:bg-accent"
                    >
                      <X className="h-5 w-5 md:h-4 md:w-4" />
                    </Button>
                  </div>
                </div>
              </DialogHeader>
            </div>
            
            {/* Video Container - Fullscreen on mobile, aspect ratio on desktop */}
            <div className="h-full w-full md:flex-1">
              {selectedRoom && (
                <>
                  {/* Mobile: Full viewport height, no aspect ratio */}
                  <div className="md:hidden h-full w-full bg-muted">
                    <iframe
                      src={selectedRoom.dailyRoomUrl}
                      allow="camera; microphone; fullscreen; display-capture; autoplay"
                      className="w-full h-full"
                      data-testid="iframe-daily-room"
                    />
                  </div>
                  
                  {/* Desktop: Aspect ratio maintained */}
                  <div className="hidden md:block">
                    <AspectRatio ratio={16 / 9} className="bg-muted">
                      <iframe
                        src={selectedRoom.dailyRoomUrl}
                        allow="camera; microphone; fullscreen; display-capture; autoplay"
                        className="w-full h-full rounded-lg"
                        data-testid="iframe-daily-room"
                      />
                    </AspectRatio>
                  </div>
                </>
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
        </div>
      </div>
    </div>
  );
}

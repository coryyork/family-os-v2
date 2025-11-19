import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Video, Play, Clock } from "lucide-react";
import { format } from "date-fns";
import { Sidebar } from "@/components/layout/sidebar";
import { Header } from "@/components/layout/header";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";

type Recording = {
  id: string;
  roomId: string;
  ownerId: string;
  dailyRecordingId: string | null;
  dailyTranscriptId: string | null;
  status: "in_progress" | "processing" | "ready" | "failed";
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number | null;
  videoUrl: string | null;
  transcriptUrl: string | null;
  thumbnailUrl: string | null;
  createdAt: string;
  room?: {
    id: string;
    name: string;
    isPersonal: boolean;
  };
};

const getStatusBadge = (status: Recording["status"]) => {
  switch (status) {
    case "in_progress":
      return <Badge className="bg-yellow-500 text-white">In Progress</Badge>;
    case "processing":
      return <Badge className="bg-blue-500 text-white">Processing</Badge>;
    case "ready":
      return <Badge className="bg-green-500 text-white">Ready</Badge>;
    case "failed":
      return <Badge variant="destructive">Failed</Badge>;
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
};

const formatDuration = (seconds: number | null) => {
  if (!seconds) return "Processing...";
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes} min ${remainingSeconds} sec`;
};

function RecordingCard({ recording }: { recording: Recording }) {
  const handlePlay = () => {
    if (recording.videoUrl) {
      window.open(recording.videoUrl, "_blank");
    }
  };

  return (
    <Card data-testid={`card-recording-${recording.id}`}>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <CardTitle className="text-lg" data-testid={`text-recording-room-${recording.id}`}>
              {recording.room?.name || "Unknown Room"}
            </CardTitle>
            <CardDescription className="mt-2 flex items-center gap-2">
              <Clock className="h-4 w-4" />
              {format(new Date(recording.startedAt), "MMM dd, yyyy 'at' h:mm a")}
            </CardDescription>
          </div>
          {getStatusBadge(recording.status)}
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          <div className="text-sm text-muted-foreground">
            <span className="font-medium">Duration:</span> {formatDuration(recording.durationSeconds)}
          </div>
          {recording.status === "ready" && recording.videoUrl && (
            <Button
              onClick={handlePlay}
              className="w-full"
              data-testid={`button-play-recording-${recording.id}`}
            >
              <Play className="h-4 w-4 mr-2" />
              Play Recording
            </Button>
          )}
          {recording.status === "in_progress" && (
            <div className="text-sm text-yellow-600 dark:text-yellow-500">
              Recording is currently in progress...
            </div>
          )}
          {recording.status === "processing" && (
            <div className="text-sm text-blue-600 dark:text-blue-500">
              Your recording is being processed. This may take a few minutes.
            </div>
          )}
          {recording.status === "failed" && (
            <div className="text-sm text-destructive">
              Recording failed. Please try again.
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function RecordingsList({ recordings, isLoading, emptyMessage }: { 
  recordings: Recording[], 
  isLoading: boolean,
  emptyMessage: string 
}) {
  if (isLoading) {
    return (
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
    );
  }

  if (recordings.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-16">
          <Video className="h-16 w-16 text-muted-foreground mb-4" />
          <h3 className="text-xl font-semibold mb-2">No recordings yet</h3>
          <p className="text-muted-foreground text-center max-w-md">
            {emptyMessage}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {recordings.map((recording) => (
        <RecordingCard key={recording.id} recording={recording} />
      ))}
    </div>
  );
}

export default function RecordingsPage() {
  const { user } = useAuth();
  const { teams, selectedTeamId, handleTeamChange } = useTeam();
  const [activeTab, setActiveTab] = useState<"personal" | "team">("personal");

  // Fetch personal recordings
  const { data: personalRecordings = [], isLoading: isLoadingPersonal } = useQuery<Recording[]>({
    queryKey: ["/api/recordings", { type: "personal" }],
    queryFn: async () => {
      const response = await fetch("/api/recordings?type=personal");
      if (!response.ok) throw new Error("Failed to fetch personal recordings");
      return response.json();
    },
  });

  // Fetch team recordings
  const { data: teamRecordings = [], isLoading: isLoadingTeam } = useQuery<Recording[]>({
    queryKey: ["/api/recordings", { type: "team" }],
    queryFn: async () => {
      const response = await fetch("/api/recordings?type=team");
      if (!response.ok) throw new Error("Failed to fetch team recordings");
      return response.json();
    },
  });

  return (
    <div className="flex h-screen bg-background">
      <Sidebar 
        user={user}
        teams={teams}
        selectedTeamId={selectedTeamId}
        onTeamChange={handleTeamChange}
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          onNewItem={() => {}}
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
        />
        <main className="flex-1 overflow-auto">
          <div className="max-w-7xl mx-auto p-6">
            {/* Header */}
            <div className="mb-8">
              <h1 className="text-3xl font-bold text-foreground" data-testid="text-page-title">
                My Recordings
              </h1>
              <p className="text-muted-foreground mt-1">
                View and manage your video recordings
              </p>
            </div>

            {/* Tabs */}
            <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as "personal" | "team")}>
              <TabsList className="mb-6">
                <TabsTrigger value="personal" data-testid="tab-personal-recordings">
                  Personal Room Recordings
                </TabsTrigger>
                <TabsTrigger value="team" data-testid="tab-team-recordings">
                  Team Room Recordings
                </TabsTrigger>
              </TabsList>

              <TabsContent value="personal">
                <RecordingsList
                  recordings={personalRecordings}
                  isLoading={isLoadingPersonal}
                  emptyMessage="Start recording in your personal room to see recordings here."
                />
              </TabsContent>

              <TabsContent value="team">
                <RecordingsList
                  recordings={teamRecordings}
                  isLoading={isLoadingTeam}
                  emptyMessage="Team recordings will appear here when you or your team members start recording in team rooms."
                />
              </TabsContent>
            </Tabs>
          </div>
        </main>
      </div>
    </div>
  );
}

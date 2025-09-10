import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import VideoMeetingRoom from "./video-meeting-room";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Video } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface MeetingWrapperProps {
  meetingId: string;
  onBack: () => void;
}

interface MeetingJoinData {
  meeting: {
    id: string;
    title: string;
    description?: string;
    channelName: string;
    status: string;
  };
  agoraToken: string;
  channelName: string;
  appId: string;
}

export default function MeetingWrapper({ meetingId, onBack }: MeetingWrapperProps) {
  const [isInMeeting, setIsInMeeting] = useState(false);
  const [meetingData, setMeetingData] = useState<MeetingJoinData | null>(null);
  const { toast } = useToast();

  // Get current user data
  const { data: user } = useQuery<any>({
    queryKey: ["/api/user"],
  });

  // Get meeting data when joining
  const { data: joinData, isLoading, error } = useQuery<MeetingJoinData>({
    queryKey: [`/api/meetings/${meetingId}/join`],
    enabled: !isInMeeting,
    retry: false,
  });

  const handleJoinMeeting = () => {
    if (joinData) {
      setMeetingData(joinData);
      setIsInMeeting(true);
    }
  };

  const handleLeaveMeeting = () => {
    setIsInMeeting(false);
    setMeetingData(null);
    toast({
      title: "Left Meeting",
      description: "You've successfully left the meeting.",
    });
    onBack();
  };

  if (isInMeeting && meetingData) {
    return (
      <VideoMeetingRoom
        meetingId={meetingId}
        channelName={meetingData.channelName}
        agoraToken={meetingData.agoraToken}
        appId={meetingData.appId}
        userName={user?.name || "Anonymous"}
        onLeave={handleLeaveMeeting}
      />
    );
  }

  if (isLoading) {
    return (
      <div className="container mx-auto py-8">
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-muted-foreground">Preparing to join meeting...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto py-8">
        <Card className="max-w-md mx-auto">
          <CardHeader>
            <CardTitle className="text-destructive">Unable to Join Meeting</CardTitle>
            <CardDescription>
              There was an error joining the meeting. Please try again.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {error instanceof Error ? error.message : "Unknown error occurred"}
            </p>
            <div className="flex space-x-4">
              <Button variant="outline" onClick={onBack} className="flex-1">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Virtual Office
              </Button>
              <Button 
                onClick={() => window.location.reload()} 
                className="flex-1"
                data-testid="button-retry-join"
              >
                Try Again
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8">
      <Card className="max-w-md mx-auto">
        <CardHeader>
          <CardTitle className="flex items-center">
            <Video className="w-5 h-5 mr-2" />
            Join Meeting
          </CardTitle>
          <CardDescription>
            Ready to join "{joinData?.meeting.title}"?
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {joinData?.meeting.description && (
            <div>
              <h4 className="font-medium mb-2">Meeting Description</h4>
              <p className="text-sm text-muted-foreground">
                {joinData.meeting.description}
              </p>
            </div>
          )}
          
          <div className="bg-muted p-4 rounded-lg">
            <h4 className="font-medium mb-2">Before joining:</h4>
            <ul className="text-sm text-muted-foreground space-y-1">
              <li>• Make sure your camera and microphone are working</li>
              <li>• Check your internet connection</li>
              <li>• Use headphones to avoid echo</li>
            </ul>
          </div>

          <div className="flex space-x-4">
            <Button variant="outline" onClick={onBack} className="flex-1">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
            <Button 
              onClick={handleJoinMeeting} 
              className="flex-1"
              data-testid="button-confirm-join-meeting"
            >
              <Video className="w-4 h-4 mr-2" />
              Join Meeting
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
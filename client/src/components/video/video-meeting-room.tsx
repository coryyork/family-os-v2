import { useState, useEffect, useRef } from "react";
import AgoraRTC, { 
  IAgoraRTCClient, 
  IAgoraRTCRemoteUser, 
  ICameraVideoTrack, 
  IMicrophoneAudioTrack,
  IRemoteVideoTrack,
  IRemoteAudioTrack,
  UID
} from "agora-rtc-sdk-ng";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  Mic, 
  MicOff, 
  Video, 
  VideoOff, 
  PhoneOff, 
  Monitor, 
  MonitorOff,
  Users,
  Settings
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface VideoMeetingRoomProps {
  meetingId: string;
  channelName: string;
  agoraToken: string;
  appId: string;
  uid: number;
  userName: string;
  onLeave: () => void;
}

interface RemoteUser extends IAgoraRTCRemoteUser {
  videoTrack?: IRemoteVideoTrack;
  audioTrack?: IRemoteAudioTrack;
}

export default function VideoMeetingRoom({
  meetingId,
  channelName,
  agoraToken,
  appId,
  uid,
  userName,
  onLeave
}: VideoMeetingRoomProps) {
  const [client, setClient] = useState<IAgoraRTCClient | null>(null);
  const [localVideoTrack, setLocalVideoTrack] = useState<ICameraVideoTrack | null>(null);
  const [localAudioTrack, setLocalAudioTrack] = useState<IMicrophoneAudioTrack | null>(null);
  const [remoteUsers, setRemoteUsers] = useState<RemoteUser[]>([]);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isJoined, setIsJoined] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  
  const localVideoRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    initializeAgora();
    return () => {
      leaveChannel();
    };
  }, [uid]); // Add uid as dependency to ensure we have the right UID

  const initializeAgora = async () => {
    try {
      // Create Agora client
      const agoraClient = AgoraRTC.createClient({ 
        mode: "rtc", 
        codec: "vp8" 
      });

      // Set up event listeners
      agoraClient.on("user-published", handleUserPublished);
      agoraClient.on("user-unpublished", handleUserUnpublished);
      agoraClient.on("user-left", handleUserLeft);

      setClient(agoraClient);

      // Join channel with the numeric UID from server (use the uid prop)
      const joinedUid = await agoraClient.join(appId, channelName, agoraToken, uid);
      console.log("Joined channel with UID:", joinedUid);

      // Create and publish local tracks
      const [videoTrack, audioTrack] = await Promise.all([
        AgoraRTC.createCameraVideoTrack(),
        AgoraRTC.createMicrophoneAudioTrack()
      ]);

      setLocalVideoTrack(videoTrack);
      setLocalAudioTrack(audioTrack);

      // Ensure video and audio are enabled by default
      await videoTrack.setEnabled(true);
      await audioTrack.setEnabled(true);
      
      // Play local video
      if (localVideoRef.current) {
        videoTrack.play(localVideoRef.current);
      }

      // Publish local tracks
      await agoraClient.publish([videoTrack, audioTrack]);
      
      setIsJoined(true);
      setIsLoading(false);

      toast({
        title: "Connected",
        description: "Successfully joined the meeting",
      });

    } catch (error) {
      console.error("Failed to join channel:", error);
      setIsLoading(false);
      toast({
        title: "Connection Failed",
        description: "Failed to join the meeting. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleUserPublished = async (user: IAgoraRTCRemoteUser, mediaType: "video" | "audio") => {
    if (!client) return;

    await client.subscribe(user, mediaType);
    console.log("User published:", user.uid, mediaType);

    if (mediaType === "video") {
      setRemoteUsers(prev => {
        const existingUser = prev.find(u => u.uid === user.uid);
        if (existingUser) {
          return prev.map(u => u.uid === user.uid ? { ...u, videoTrack: user.videoTrack } : u);
        }
        return [...prev, { ...user, videoTrack: user.videoTrack }];
      });
    }

    if (mediaType === "audio") {
      setRemoteUsers(prev => {
        const existingUser = prev.find(u => u.uid === user.uid);
        if (existingUser) {
          return prev.map(u => u.uid === user.uid ? { ...u, audioTrack: user.audioTrack } : u);
        }
        return [...prev, { ...user, audioTrack: user.audioTrack }];
      });
      
      // Play remote audio
      if (user.audioTrack) {
        user.audioTrack.play();
      }
    }
  };

  const handleUserUnpublished = (user: IAgoraRTCRemoteUser, mediaType: "video" | "audio") => {
    console.log("User unpublished:", user.uid, mediaType);
    
    if (mediaType === "video") {
      setRemoteUsers(prev => 
        prev.map(u => u.uid === user.uid ? { ...u, videoTrack: undefined } : u)
      );
    }
    
    if (mediaType === "audio") {
      setRemoteUsers(prev => 
        prev.map(u => u.uid === user.uid ? { ...u, audioTrack: undefined } : u)
      );
    }
  };

  const handleUserLeft = (user: IAgoraRTCRemoteUser) => {
    console.log("User left:", user.uid);
    setRemoteUsers(prev => prev.filter(u => u.uid !== user.uid));
  };

  const toggleMute = async () => {
    if (localAudioTrack) {
      await localAudioTrack.setEnabled(!isMuted);
      setIsMuted(!isMuted);
    }
  };

  const toggleVideo = async () => {
    if (localVideoTrack) {
      await localVideoTrack.setEnabled(!isVideoOff);
      setIsVideoOff(!isVideoOff);
    }
  };

  const toggleScreenShare = async () => {
    if (!client || !localVideoTrack) return;

    try {
      if (!isScreenSharing) {
        // Start screen sharing
        const screenTracks = await AgoraRTC.createScreenVideoTrack({}, "auto");
        const screenTrack = Array.isArray(screenTracks) ? screenTracks[0] : screenTracks;
        
        // Unpublish camera video
        await client.unpublish(localVideoTrack);
        
        // Publish screen track
        await client.publish(screenTrack);
        
        // Play screen track locally
        if (localVideoRef.current) {
          screenTrack.play(localVideoRef.current);
        }
        
        setIsScreenSharing(true);
        
        // Handle screen sharing end
        screenTrack.on("track-ended", async () => {
          await stopScreenShare();
        });
        
      } else {
        await stopScreenShare();
      }
    } catch (error) {
      console.error("Screen sharing error:", error);
      toast({
        title: "Screen Share Error",
        description: "Failed to toggle screen sharing",
        variant: "destructive",
      });
    }
  };

  const stopScreenShare = async () => {
    if (!client || !localVideoTrack) return;

    try {
      // Stop current screen track and publish camera again
      await client.publish(localVideoTrack);
      
      // Play camera track locally
      if (localVideoRef.current) {
        localVideoTrack.play(localVideoRef.current);
      }
      
      setIsScreenSharing(false);
    } catch (error) {
      console.error("Error stopping screen share:", error);
    }
  };

  const leaveChannel = async () => {
    try {
      // Leave meeting on server
      await apiRequest("POST", `/api/meetings/${meetingId}/leave`, {});

      // Clean up local tracks
      if (localVideoTrack) {
        localVideoTrack.stop();
        localVideoTrack.close();
      }
      if (localAudioTrack) {
        localAudioTrack.stop();
        localAudioTrack.close();
      }

      // Leave channel
      if (client) {
        await client.leave();
      }

      onLeave();
    } catch (error) {
      console.error("Error leaving channel:", error);
      onLeave(); // Still call onLeave even if API call fails
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-black">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white mx-auto mb-4"></div>
          <p className="text-white">Connecting to meeting...</p>
        </div>
      </div>
    );
  }

  const totalParticipants = remoteUsers.length + (isJoined ? 1 : 0);

  return (
    <div className="h-screen bg-black flex flex-col">
      {/* Header */}
      <div className="bg-gray-900 p-4 flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <Badge variant="secondary" className="bg-green-600">
            <Users className="w-4 h-4 mr-2" />
            {totalParticipants} participant{totalParticipants !== 1 ? 's' : ''}
          </Badge>
          <span className="text-white font-medium">Meeting: {channelName}</span>
        </div>
        <div className="flex items-center space-x-2">
          <Button variant="ghost" size="sm" className="text-white hover:bg-gray-700">
            <Settings className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Video Grid */}
      <div className="flex-1 p-4">
        <div className={cn(
          "grid gap-4 h-full",
          remoteUsers.length === 0 ? "grid-cols-1" :
          remoteUsers.length <= 2 ? "grid-cols-1 md:grid-cols-2" :
          remoteUsers.length <= 4 ? "grid-cols-2" :
          "grid-cols-2 md:grid-cols-3"
        )}>
          {/* Local Video */}
          <Card className="relative overflow-hidden bg-gray-800 border-gray-700">
            <CardContent className="p-0 h-full">
              <div 
                ref={localVideoRef} 
                className="w-full h-full min-h-[200px] bg-gray-900 relative"
                data-testid="local-video-container"
              />
              <div className="absolute bottom-4 left-4 bg-black bg-opacity-75 text-white px-2 py-1 rounded text-sm">
                You {isMuted && <MicOff className="w-3 h-3 inline ml-1" />}
              </div>
              {isVideoOff && (
                <div className="absolute inset-0 bg-gray-900 flex items-center justify-center">
                  <div className="text-center text-white">
                    <VideoOff className="w-12 h-12 mx-auto mb-2" />
                    <p>Camera Off</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Remote Videos */}
          {remoteUsers.map((user) => (
            <RemoteVideoCard 
              key={user.uid} 
              user={user}
              data-testid={`remote-video-${user.uid}`}
            />
          ))}
        </div>
      </div>

      {/* Controls */}
      <div className="bg-gray-900 p-4">
        <div className="flex items-center justify-center space-x-4">
          <Button
            variant={isMuted ? "destructive" : "secondary"}
            size="lg"
            onClick={toggleMute}
            className="rounded-full w-12 h-12"
            data-testid="button-toggle-mute"
          >
            {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
          </Button>

          <Button
            variant={isVideoOff ? "destructive" : "secondary"}
            size="lg"
            onClick={toggleVideo}
            className="rounded-full w-12 h-12"
            data-testid="button-toggle-video"
          >
            {isVideoOff ? <VideoOff className="w-6 h-6" /> : <Video className="w-6 h-6" />}
          </Button>

          <Button
            variant={isScreenSharing ? "default" : "secondary"}
            size="lg"
            onClick={toggleScreenShare}
            className="rounded-full w-12 h-12"
            data-testid="button-toggle-screen-share"
          >
            {isScreenSharing ? <MonitorOff className="w-6 h-6" /> : <Monitor className="w-6 h-6" />}
          </Button>

          <Button
            variant="destructive"
            size="lg"
            onClick={leaveChannel}
            className="rounded-full w-12 h-12"
            data-testid="button-leave-meeting"
          >
            <PhoneOff className="w-6 h-6" />
          </Button>
        </div>
      </div>
    </div>
  );
}

function RemoteVideoCard({ user }: { user: RemoteUser }) {
  const videoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (user.videoTrack && videoRef.current) {
      user.videoTrack.play(videoRef.current);
    }
    
    return () => {
      if (user.videoTrack) {
        user.videoTrack.stop();
      }
    };
  }, [user.videoTrack]);

  return (
    <Card className="relative overflow-hidden bg-gray-800 border-gray-700">
      <CardContent className="p-0 h-full">
        <div 
          ref={videoRef} 
          className="w-full h-full min-h-[200px] bg-gray-900"
        />
        <div className="absolute bottom-4 left-4 bg-black bg-opacity-75 text-white px-2 py-1 rounded text-sm">
          User {user.uid}
          {!user.audioTrack && <MicOff className="w-3 h-3 inline ml-1" />}
        </div>
        {!user.videoTrack && (
          <div className="absolute inset-0 bg-gray-900 flex items-center justify-center">
            <div className="text-center text-white">
              <div className="w-16 h-16 bg-gray-700 rounded-full flex items-center justify-center mx-auto mb-2">
                <Users className="w-8 h-8" />
              </div>
              <p>User {user.uid}</p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
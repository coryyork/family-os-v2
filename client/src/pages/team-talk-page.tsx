import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { 
  Video, 
  Play, 
  Pause,
  Clock, 
  Mic, 
  MicOff, 
  Camera, 
  VideoOff, 
  Monitor, 
  Upload, 
  Trash2,
  Square,
  Circle,
  Link2,
  Send,
  Loader2,
  MessageSquare,
  X,
  Type,
  Headphones,
  AtSign,
  Check,
  Users
} from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";

type TeamTalkRecording = {
  id: string;
  companyId: string;
  creatorId: string;
  title: string;
  description: string | null;
  recordingType: "screen" | "camera" | "upload";
  status: "processing" | "ready" | "failed";
  durationSeconds: number | null;
  fileUrl: string | null;
  thumbnailUrl: string | null;
  fileSize: number | null;
  createdAt: string;
  creator: {
    id: string;
    name: string;
    profilePhotoPath: string | null;
  };
};

type TeamTalkComment = {
  id: string;
  recordingId: string;
  userId: string;
  commentType: "text" | "video";
  content: string | null;
  videoUrl: string | null;
  videoDurationSeconds: number | null;
  timestampSeconds: number;
  createdAt: string;
  user: {
    id: string;
    name: string;
    profilePhotoPath: string | null;
  };
};

const getStatusBadge = (status: TeamTalkRecording["status"]) => {
  switch (status) {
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

const formatDuration = (seconds: number | null, status?: string) => {
  if (!seconds) {
    if (status === "ready") return "Video ready";
    if (status === "failed") return "Failed";
    return "Processing...";
  }
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
};

const formatPlaybackTime = (seconds: number) => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

const formatFileSize = (bytes: number | null) => {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

function RecordingCard({ 
  recording, 
  onPlay, 
  onDelete 
}: { 
  recording: TeamTalkRecording; 
  onPlay: (recording: TeamTalkRecording) => void;
  onDelete: (recording: TeamTalkRecording) => void;
}) {
  return (
    <Card data-testid={`card-team-talk-recording-${recording.id}`} className="hover:shadow-md transition-shadow">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <Avatar className="h-10 w-10">
              <AvatarImage src={recording.creator.profilePhotoPath || undefined} />
              <AvatarFallback>
                {recording.creator.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1">
              <CardTitle className="text-base" data-testid={`text-recording-title-${recording.id}`}>
                {recording.title}
              </CardTitle>
              <CardDescription className="mt-1">
                {recording.creator.name} • {format(new Date(recording.createdAt), "MMM dd, yyyy 'at' h:mm a")}
              </CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="capitalize">
              {recording.recordingType === "screen" && <Monitor className="h-3 w-3 mr-1" />}
              {recording.recordingType === "camera" && <Camera className="h-3 w-3 mr-1" />}
              {recording.recordingType === "upload" && <Upload className="h-3 w-3 mr-1" />}
              {recording.recordingType}
            </Badge>
            {getStatusBadge(recording.status)}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {recording.description && (
            <p className="text-sm text-muted-foreground">{recording.description}</p>
          )}
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1">
                <Clock className="h-4 w-4" />
                {formatDuration(recording.durationSeconds, recording.status)}
              </span>
              {recording.fileSize && (
                <span>{formatFileSize(recording.fileSize)}</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {recording.status === "ready" && recording.fileUrl && (
                <Button
                  onClick={() => onPlay(recording)}
                  size="sm"
                  data-testid={`button-play-recording-${recording.id}`}
                >
                  <Play className="h-4 w-4 mr-1" />
                  Play
                </Button>
              )}
              <Button
                onClick={() => onDelete(recording)}
                size="sm"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                data-testid={`button-delete-recording-${recording.id}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
          {recording.status === "processing" && (
            <div className="text-sm text-blue-600 dark:text-blue-500">
              Your recording is being processed. This may take a few moments.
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

function RecordingModal({ 
  open, 
  onOpenChange,
  onRecordingCreated
}: { 
  open: boolean; 
  onOpenChange: (open: boolean) => void;
  onRecordingCreated: () => void;
}) {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<"screen" | "camera" | "upload">("screen");
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [micEnabled, setMicEnabled] = useState(true);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [mentionedUserIds, setMentionedUserIds] = useState<string[]>([]);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoDevice, setSelectedVideoDevice] = useState<string>("");
  const [selectedAudioDevice, setSelectedAudioDevice] = useState<string>("");
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedBlobUrl, setRecordedBlobUrl] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [finalRecordingDuration, setFinalRecordingDuration] = useState(0);
  
  const [mentionPopoverOpen, setMentionPopoverOpen] = useState(false);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const videoPreviewRef = useRef<HTMLVideoElement>(null);
  const recordedVideoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const screenVideoRef = useRef<HTMLVideoElement>(null);
  const pipCameraVideoRef = useRef<HTMLVideoElement>(null);
  const animationFrameRef = useRef<number | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const pipCameraStreamRef = useRef<MediaStream | null>(null);
  
  const [pipCameraActive, setPipCameraActive] = useState(false);
  const [pipPosition, setPipPosition] = useState<"bottom-right" | "bottom-left" | "top-right" | "top-left">("bottom-right");
  const [pipSize, setPipSize] = useState<"small" | "medium" | "large">("medium");

  type CompanyUser = {
    id: string;
    name: string;
    profilePhotoPath: string | null;
  };

  const { data: companyUsers = [] } = useQuery<CompanyUser[]>({
    queryKey: ["/api/company-users"],
    enabled: open,
  });

  useEffect(() => {
    if (open) {
      navigator.mediaDevices.enumerateDevices().then(devices => {
        setVideoDevices(devices.filter(d => d.kind === "videoinput"));
        setAudioDevices(devices.filter(d => d.kind === "audioinput"));
      });
    }
    return () => {
      stopPreview();
    };
  }, [open]);

  useEffect(() => {
    if (activeTab === "camera" && open && !isRecording) {
      startPreview();
    } else {
      stopPreview();
    }
  }, [activeTab, open, cameraEnabled, selectedVideoDevice]);

  const startPreview = async () => {
    try {
      stopPreview();
      const constraints: MediaStreamConstraints = {
        video: selectedVideoDevice ? { deviceId: selectedVideoDevice } : true,
        audio: false
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      setPreviewStream(stream);
      if (videoPreviewRef.current) {
        videoPreviewRef.current.srcObject = stream;
      }
    } catch (error) {
      console.error("Failed to start preview:", error);
    }
  };

  const stopPreview = () => {
    if (previewStream) {
      previewStream.getTracks().forEach(track => track.stop());
      setPreviewStream(null);
    }
    if (videoPreviewRef.current) {
      videoPreviewRef.current.srcObject = null;
    }
  };

  const resetState = () => {
    setIsRecording(false);
    setRecordingTime(0);
    setFinalRecordingDuration(0);
    setTitle("");
    setMessage("");
    setMentionedUserIds([]);
    setCameraEnabled(false);
    setMicEnabled(true);
    setRecordedBlob(null);
    if (recordedBlobUrl) {
      URL.revokeObjectURL(recordedBlobUrl);
    }
    setRecordedBlobUrl(null);
    setIsSending(false);
    chunksRef.current = [];
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    stopPreview();
    stopPipCamera();
    onOpenChange(false);
  };
  
  const discardRecording = () => {
    setRecordedBlob(null);
    if (recordedBlobUrl) {
      URL.revokeObjectURL(recordedBlobUrl);
    }
    setRecordedBlobUrl(null);
    setFinalRecordingDuration(0);
    setRecordingTime(0);
  };

  const stopPipCamera = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (pipCameraStreamRef.current) {
      pipCameraStreamRef.current.getTracks().forEach(track => track.stop());
      pipCameraStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(track => track.stop());
      screenStreamRef.current = null;
    }
    if (pipCameraVideoRef.current) {
      pipCameraVideoRef.current.srcObject = null;
    }
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    setPipCameraActive(false);
  };

  const drawCompositeFrame = () => {
    const canvas = canvasRef.current;
    const screenVideo = screenVideoRef.current;
    const pipVideo = pipCameraVideoRef.current;
    
    if (!canvas || !screenVideo) return;
    
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    
    ctx.drawImage(screenVideo, 0, 0, canvas.width, canvas.height);
    
    if (pipVideo && pipCameraStreamRef.current && pipVideo.readyState >= 2) {
      const pipSizeMap = { small: 0.15, medium: 0.2, large: 0.25 };
      const sizeRatio = pipSizeMap[pipSize];
      const pipWidth = canvas.width * sizeRatio;
      const pipHeight = (pipWidth * pipVideo.videoHeight) / pipVideo.videoWidth || pipWidth * 0.75;
      const margin = 20;
      
      let pipX = 0, pipY = 0;
      switch (pipPosition) {
        case "bottom-right":
          pipX = canvas.width - pipWidth - margin;
          pipY = canvas.height - pipHeight - margin;
          break;
        case "bottom-left":
          pipX = margin;
          pipY = canvas.height - pipHeight - margin;
          break;
        case "top-right":
          pipX = canvas.width - pipWidth - margin;
          pipY = margin;
          break;
        case "top-left":
          pipX = margin;
          pipY = margin;
          break;
      }
      
      ctx.save();
      ctx.beginPath();
      ctx.arc(pipX + pipWidth / 2, pipY + pipHeight / 2, Math.min(pipWidth, pipHeight) / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      
      const scale = Math.max(pipWidth, pipHeight) / Math.min(pipVideo.videoWidth, pipVideo.videoHeight);
      const scaledWidth = pipVideo.videoWidth * scale;
      const scaledHeight = pipVideo.videoHeight * scale;
      const offsetX = (pipWidth - scaledWidth) / 2;
      const offsetY = (pipHeight - scaledHeight) / 2;
      
      ctx.drawImage(pipVideo, pipX + offsetX, pipY + offsetY, scaledWidth, scaledHeight);
      ctx.restore();
      
      ctx.beginPath();
      ctx.arc(pipX + pipWidth / 2, pipY + pipHeight / 2, Math.min(pipWidth, pipHeight) / 2, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    
    animationFrameRef.current = requestAnimationFrame(drawCompositeFrame);
  };

  const startRecording = async () => {
    try {
      let stream: MediaStream;
      
      if (activeTab === "screen") {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: { width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: micEnabled
        });
        
        screenStreamRef.current = displayStream;
        
        if (cameraEnabled) {
          const cameraStream = await navigator.mediaDevices.getUserMedia({
            video: selectedVideoDevice ? { deviceId: selectedVideoDevice } : { width: { ideal: 640 }, height: { ideal: 480 } },
            audio: false
          });
          pipCameraStreamRef.current = cameraStream;
          
          if (screenVideoRef.current) {
            screenVideoRef.current.srcObject = displayStream;
            await screenVideoRef.current.play();
          }
          if (pipCameraVideoRef.current) {
            pipCameraVideoRef.current.srcObject = cameraStream;
            await pipCameraVideoRef.current.play();
          }
          
          const canvas = canvasRef.current;
          if (canvas && screenVideoRef.current) {
            const videoTrack = displayStream.getVideoTracks()[0];
            const settings = videoTrack.getSettings();
            canvas.width = settings.width || 1920;
            canvas.height = settings.height || 1080;
          }
          
          setPipCameraActive(true);
          drawCompositeFrame();
          
          const canvasStream = canvas!.captureStream(30);
          
          if (micEnabled) {
            const audioStream = await navigator.mediaDevices.getUserMedia({
              audio: selectedAudioDevice ? { deviceId: selectedAudioDevice } : true
            });
            audioStream.getAudioTracks().forEach(track => canvasStream.addTrack(track));
          }
          
          const displayAudioTracks = displayStream.getAudioTracks();
          displayAudioTracks.forEach(track => canvasStream.addTrack(track));
          
          stream = canvasStream;
        } else {
          stream = displayStream;
        }
      } else {
        stream = await navigator.mediaDevices.getUserMedia({
          video: selectedVideoDevice ? { deviceId: selectedVideoDevice } : true,
          audio: micEnabled && selectedAudioDevice ? { deviceId: selectedAudioDevice } : micEnabled
        });
      }

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9') 
          ? 'video/webm;codecs=vp9' 
          : 'video/webm'
      });
      
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        const blobUrl = URL.createObjectURL(blob);
        setRecordedBlob(blob);
        setRecordedBlobUrl(blobUrl);
        setFinalRecordingDuration(recordingTime);
        stream.getTracks().forEach(track => track.stop());
        stopPipCamera();
      };

      mediaRecorder.start(1000);
      setIsRecording(true);
      
      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);

    } catch (error) {
      console.error("Failed to start recording:", error);
      toast({ 
        title: "Failed to start recording", 
        description: "Please grant permission to access your screen/camera",
        variant: "destructive" 
      });
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    stopPipCamera();
    setIsRecording(false);
  };

  const sendRecording = async () => {
    if (!recordedBlob) return;
    
    setIsSending(true);
    try {
      // Step 1: Create the recording record first (with processing status)
      const createResponse = await fetch("/api/team-talk-recordings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: title || `Recording ${new Date().toLocaleDateString()}`,
          description: message || undefined,
          recordingType: activeTab,
          status: "processing",
          durationSeconds: finalRecordingDuration,
          fileSize: recordedBlob.size,
          mentionedUserIds: mentionedUserIds.length > 0 ? mentionedUserIds : undefined
        })
      });
      
      if (!createResponse.ok) {
        throw new Error("Failed to create recording");
      }
      
      const recording = await createResponse.json();
      
      // Step 2: Get pre-signed upload URL
      const urlResponse = await fetch("/api/team-talk-recordings/upload-url", {
        method: "POST",
        credentials: "include"
      });
      
      if (!urlResponse.ok) {
        throw new Error("Failed to get upload URL");
      }
      
      const { uploadURL } = await urlResponse.json();
      
      // Step 3: Upload the blob to the pre-signed URL
      const uploadResponse = await fetch(uploadURL, {
        method: "PUT",
        body: recordedBlob,
        headers: {
          "Content-Type": "video/webm"
        }
      });
      
      if (!uploadResponse.ok) {
        throw new Error("Failed to upload file");
      }
      
      // Extract file URL from the upload URL (strip query params)
      const fileUrl = uploadURL.split("?")[0];

      // Step 4: Finalize the recording (set ACLs and update status)
      const finalizeResponse = await fetch(`/api/team-talk-recordings/${recording.id}/finalize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          fileUrl,
          durationSeconds: finalRecordingDuration,
          fileSize: recordedBlob.size
        })
      });
      
      if (!finalizeResponse.ok) {
        throw new Error("Failed to finalize recording");
      }
      
      toast({ title: "Recording sent successfully!" });
      queryClient.invalidateQueries({ queryKey: ["/api/team-talk-recordings"] });
      onRecordingCreated();
      resetState();
    } catch (error) {
      console.error("Failed to send recording:", error);
      toast({ title: "Failed to send recording", variant: "destructive" });
      setIsSending(false);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      // Get video duration first
      const getDuration = (): Promise<number> => {
        return new Promise((resolve) => {
          const video = document.createElement("video");
          video.preload = "metadata";
          video.onloadedmetadata = () => {
            resolve(Math.floor(video.duration));
          };
          video.onerror = () => resolve(0);
          video.src = URL.createObjectURL(file);
        });
      };
      
      const duration = await getDuration();
      const blobUrl = URL.createObjectURL(file);
      
      // Set the file as a blob for preview
      setRecordedBlob(file);
      setRecordedBlobUrl(blobUrl);
      setFinalRecordingDuration(duration);
      if (!title) {
        setTitle(file.name.replace(/\.[^/.]+$/, ""));
      }
    } catch (error) {
      console.error("Failed to process file:", error);
      toast({ title: "Failed to process file", variant: "destructive" });
    }
  };
  
  const sendUploadedFile = async () => {
    if (!recordedBlob) return;
    
    setIsSending(true);
    try {
      // Step 1: Create the recording record first (with processing status)
      const createResponse = await fetch("/api/team-talk-recordings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: title || `Recording ${new Date().toLocaleDateString()}`,
          description: message || undefined,
          recordingType: "upload",
          status: "processing",
          durationSeconds: finalRecordingDuration,
          fileSize: recordedBlob.size,
          mentionedUserIds: mentionedUserIds.length > 0 ? mentionedUserIds : undefined
        })
      });
      
      if (!createResponse.ok) {
        throw new Error("Failed to create recording");
      }
      
      const recording = await createResponse.json();
      
      // Step 2: Get pre-signed upload URL
      const urlResponse = await fetch("/api/team-talk-recordings/upload-url", {
        method: "POST",
        credentials: "include"
      });
      
      if (!urlResponse.ok) {
        throw new Error("Failed to get upload URL");
      }
      
      const { uploadURL } = await urlResponse.json();
      
      // Step 3: Upload the file to the pre-signed URL
      const uploadResponse = await fetch(uploadURL, {
        method: "PUT",
        body: recordedBlob,
        headers: {
          "Content-Type": (recordedBlob as File).type || "video/mp4"
        }
      });
      
      if (!uploadResponse.ok) {
        throw new Error("Failed to upload file");
      }
      
      // Extract file URL from the upload URL (strip query params)
      const fileUrl = uploadURL.split("?")[0];

      // Step 4: Finalize the recording (set ACLs and update status)
      const finalizeResponse = await fetch(`/api/team-talk-recordings/${recording.id}/finalize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          fileUrl,
          durationSeconds: finalRecordingDuration,
          fileSize: recordedBlob.size
        })
      });
      
      if (!finalizeResponse.ok) {
        throw new Error("Failed to finalize recording");
      }
      
      toast({ title: "Recording sent successfully!" });
      queryClient.invalidateQueries({ queryKey: ["/api/team-talk-recordings"] });
      onRecordingCreated();
      resetState();
    } catch (error) {
      console.error("Failed to send file:", error);
      toast({ title: "Failed to send file", variant: "destructive" });
      setIsSending(false);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => {
      if (!isOpen && isRecording) {
        stopRecording();
      }
      if (!isOpen) {
        resetState();
      } else {
        onOpenChange(isOpen);
      }
    }}>
      <DialogContent className="sm:max-w-[600px]" data-testid="dialog-create-recording">
        {recordedBlobUrl ? (
          <>
            <DialogHeader>
              <div className="flex items-center justify-between">
                <DialogTitle className="text-xl font-semibold">Review your recording</DialogTitle>
              </div>
            </DialogHeader>
            
            <div className="space-y-4">
              <div>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Untitled recording"
                  className="text-lg font-medium border-0 border-b rounded-none px-0 focus-visible:ring-0"
                  data-testid="input-recording-title-preview"
                />
              </div>
              
              <div>
                <Input
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Type a message..."
                  className="border-0 border-b rounded-none px-0 focus-visible:ring-0 text-muted-foreground"
                  data-testid="input-recording-message"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Popover open={mentionPopoverOpen} onOpenChange={setMentionPopoverOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1"
                      data-testid="button-mention-users"
                    >
                      <AtSign className="h-4 w-4" />
                      Tag people
                      {mentionedUserIds.length > 0 && (
                        <Badge variant="secondary" className="ml-1 px-1.5 py-0">
                          {mentionedUserIds.length}
                        </Badge>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-64 p-0" align="start">
                    <Command>
                      <CommandInput placeholder="Search team members..." />
                      <CommandList>
                        <CommandEmpty>No team members found.</CommandEmpty>
                        <CommandGroup>
                          {companyUsers.map((user) => (
                            <CommandItem
                              key={user.id}
                              value={user.name}
                              onSelect={() => {
                                setMentionedUserIds((prev) =>
                                  prev.includes(user.id)
                                    ? prev.filter((id) => id !== user.id)
                                    : [...prev, user.id]
                                );
                              }}
                              data-testid={`mention-user-${user.id}`}
                            >
                              <div className="flex items-center gap-2 flex-1">
                                <Avatar className="h-6 w-6">
                                  <AvatarImage src={user.profilePhotoPath || undefined} />
                                  <AvatarFallback className="text-xs">
                                    {user.name?.charAt(0)?.toUpperCase() || "?"}
                                  </AvatarFallback>
                                </Avatar>
                                <span className="text-sm">{user.name}</span>
                              </div>
                              {mentionedUserIds.includes(user.id) && (
                                <Check className="h-4 w-4 text-primary" />
                              )}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                
                {mentionedUserIds.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {mentionedUserIds.map((userId) => {
                      const user = companyUsers.find((u) => u.id === userId);
                      if (!user) return null;
                      return (
                        <Badge
                          key={userId}
                          variant="secondary"
                          className="gap-1 pr-1"
                        >
                          <span className="text-xs">@{user.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setMentionedUserIds((prev) =>
                                prev.filter((id) => id !== userId)
                              )
                            }
                            className="ml-1 hover:bg-muted-foreground/20 rounded-full p-0.5"
                            data-testid={`remove-mention-${userId}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="relative aspect-video bg-black rounded-lg overflow-hidden">
                <video 
                  ref={recordedVideoRef}
                  src={recordedBlobUrl}
                  controls
                  className="w-full h-full"
                  data-testid="video-preview"
                />
                <div className="absolute bottom-2 left-2 flex items-center gap-2 bg-black/70 text-white px-2 py-1 rounded text-sm">
                  <Play className="h-3 w-3" />
                  <span>{formatTime(finalRecordingDuration)}</span>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    if (recordedBlobUrl) {
                      navigator.clipboard.writeText(window.location.origin + "/team-talk");
                      toast({ title: "Link copied!" });
                    }
                  }}
                  className="flex-1"
                  data-testid="button-copy-link"
                >
                  <Link2 className="h-4 w-4 mr-2" />
                  Copy link
                </Button>
                <Button
                  onClick={activeTab === "upload" ? sendUploadedFile : sendRecording}
                  disabled={isSending}
                  className="flex-1 bg-violet-600 hover:bg-violet-700 text-white"
                  data-testid="button-send-recording"
                >
                  {isSending ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4 mr-2" />
                      Send
                    </>
                  )}
                </Button>
              </div>
              
              <div className="flex justify-center">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={discardRecording}
                  className="text-muted-foreground hover:text-destructive"
                  data-testid="button-discard-recording"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Discard and re-record
                </Button>
              </div>
            </div>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="text-xl font-semibold">Create a recording</DialogTitle>
              <p className="text-sm text-muted-foreground">
                Record an update for your team using your screen or camera
              </p>
            </DialogHeader>
            
            <div className="space-y-4">
              <div>
                <Label htmlFor="recording-title">Title (optional)</Label>
                <Input
                  id="recording-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter a title for your recording"
                  data-testid="input-recording-title"
                />
              </div>

              <div className="bg-gray-800 dark:bg-gray-900 rounded-xl p-6">
                <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "screen" | "camera" | "upload")}>
                  <TabsList className="grid w-full grid-cols-3 bg-gray-700/50">
                    <TabsTrigger 
                      value="screen" 
                      className="data-[state=active]:bg-blue-500 data-[state=active]:text-white"
                      data-testid="tab-screen"
                      disabled={isRecording}
                    >
                      <Monitor className="h-4 w-4 mr-2" />
                      Screen
                    </TabsTrigger>
                    <TabsTrigger 
                      value="camera"
                      className="data-[state=active]:bg-blue-500 data-[state=active]:text-white"
                      data-testid="tab-camera"
                      disabled={isRecording}
                    >
                      <Camera className="h-4 w-4 mr-2" />
                      Camera
                    </TabsTrigger>
                    <TabsTrigger 
                      value="upload"
                      className="data-[state=active]:bg-blue-500 data-[state=active]:text-white"
                      data-testid="tab-upload"
                      disabled={isRecording}
                    >
                      <Upload className="h-4 w-4 mr-2" />
                      Upload
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="screen" className="mt-6 space-y-4">
                    {isRecording && (
                      <div className="relative">
                        <div className="flex items-center justify-center py-8">
                          <div className="text-center">
                            <div className="flex items-center justify-center gap-2 text-red-500 mb-2">
                              <Circle className="h-3 w-3 fill-current animate-pulse" />
                              <span className="font-mono text-2xl">{formatTime(recordingTime)}</span>
                            </div>
                            <p className="text-sm text-gray-400">Recording screen...</p>
                          </div>
                        </div>
                        
                        {pipCameraActive && (
                          <div className={`absolute rounded-full overflow-hidden border-4 border-white/80 shadow-lg bg-black
                            ${pipPosition === "bottom-right" ? "bottom-4 right-4" : ""}
                            ${pipPosition === "bottom-left" ? "bottom-4 left-4" : ""}
                            ${pipPosition === "top-right" ? "top-4 right-4" : ""}
                            ${pipPosition === "top-left" ? "top-4 left-4" : ""}
                            ${pipSize === "small" ? "w-20 h-20" : ""}
                            ${pipSize === "medium" ? "w-32 h-32" : ""}
                            ${pipSize === "large" ? "w-40 h-40" : ""}
                          `}>
                            <video 
                              ref={pipCameraVideoRef}
                              autoPlay 
                              muted 
                              playsInline
                              className="w-full h-full object-cover scale-x-[-1]"
                            />
                          </div>
                        )}
                      </div>
                    )}
                    
                    {!isRecording && (
                      <div className="flex flex-col items-center justify-center py-8 text-gray-400">
                        <Monitor className="h-16 w-16 mb-4 opacity-50" />
                        <p>Click "Start recording" to share your screen</p>
                        {cameraEnabled && (
                          <p className="text-sm text-blue-400 mt-2">Camera will appear as picture-in-picture</p>
                        )}
                      </div>
                    )}
                    
                    <video ref={screenVideoRef} autoPlay muted playsInline className="hidden" />
                    <canvas ref={canvasRef} className="hidden" />
                  </TabsContent>

                  <TabsContent value="camera" className="mt-6 space-y-4">
                    <div className="aspect-video bg-gray-900 rounded-lg overflow-hidden flex items-center justify-center relative">
                      <video 
                        ref={videoPreviewRef} 
                        autoPlay 
                        muted 
                        playsInline
                        className="w-full h-full object-cover"
                      />
                      {!previewStream && !isRecording && (
                        <div className="absolute text-gray-400 flex flex-col items-center">
                          <Camera className="h-16 w-16 mb-4 opacity-50" />
                          <p>Camera preview will appear here</p>
                        </div>
                      )}
                      {isRecording && (
                        <div className="absolute top-4 right-4 flex items-center gap-2 bg-red-500 text-white px-3 py-1 rounded-full">
                          <Circle className="h-3 w-3 fill-current animate-pulse" />
                          <span className="font-mono">{formatTime(recordingTime)}</span>
                        </div>
                      )}
                    </div>
                  </TabsContent>

                  <TabsContent value="upload" className="mt-6">
                    <div 
                      className="border-2 border-dashed border-gray-600 rounded-lg p-12 text-center cursor-pointer hover:border-blue-500 transition-colors"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload className="h-12 w-12 mx-auto mb-4 text-gray-400" />
                      <p className="text-gray-400 mb-2">Click to upload a video</p>
                      <p className="text-sm text-gray-500">MP4, WebM, MOV up to 100MB</p>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="video/*"
                      onChange={handleFileUpload}
                      className="hidden"
                      data-testid="input-file-upload"
                    />
                  </TabsContent>
                </Tabs>

                {activeTab !== "upload" && (
                  <div className="mt-6 space-y-4">
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-2 flex-1">
                        {cameraEnabled ? (
                          <Camera className="h-5 w-5 text-blue-400" />
                        ) : (
                          <VideoOff className="h-5 w-5 text-gray-400" />
                        )}
                        <Select 
                          value={cameraEnabled ? (selectedVideoDevice || "default") : "off"}
                          onValueChange={(v) => {
                            if (v === "off") {
                              setCameraEnabled(false);
                            } else {
                              setCameraEnabled(true);
                              setSelectedVideoDevice(v === "default" ? "" : v);
                            }
                          }}
                          disabled={isRecording}
                        >
                          <SelectTrigger className="bg-gray-700 border-gray-600" data-testid="select-camera">
                            <SelectValue placeholder="Camera off" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="off">Camera off</SelectItem>
                            <SelectItem value="default">Default camera</SelectItem>
                            {videoDevices.filter(d => d.deviceId).map(device => (
                              <SelectItem key={device.deviceId} value={device.deviceId}>
                                {device.label || `Camera ${device.deviceId.slice(0, 8)}`}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-2 flex-1">
                        {micEnabled ? (
                          <Mic className="h-5 w-5 text-blue-400" />
                        ) : (
                          <MicOff className="h-5 w-5 text-gray-400" />
                        )}
                        <Select 
                          value={micEnabled ? (selectedAudioDevice || "default") : "off"}
                          onValueChange={(v) => {
                            if (v === "off") {
                              setMicEnabled(false);
                            } else {
                              setMicEnabled(true);
                              setSelectedAudioDevice(v === "default" ? "" : v);
                            }
                          }}
                          disabled={isRecording}
                        >
                          <SelectTrigger className="bg-gray-700 border-gray-600" data-testid="select-microphone">
                            <SelectValue placeholder="Microphone off" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="off">Microphone off</SelectItem>
                            <SelectItem value="default">Default microphone</SelectItem>
                            {audioDevices.filter(d => d.deviceId).map(device => (
                              <SelectItem key={device.deviceId} value={device.deviceId}>
                                {device.label || `Microphone ${device.deviceId.slice(0, 8)}`}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    
                    {activeTab === "screen" && cameraEnabled && (
                      <div className="p-3 bg-gray-700/50 rounded-lg space-y-3">
                        <p className="text-sm text-gray-300 font-medium">Picture-in-Picture Settings</p>
                        <div className="flex items-center gap-4">
                          <Label className="text-sm text-gray-400 w-16">Position</Label>
                          <Select 
                            value={pipPosition}
                            onValueChange={(v) => setPipPosition(v as typeof pipPosition)}
                            disabled={isRecording}
                          >
                            <SelectTrigger className="bg-gray-700 border-gray-600 flex-1" data-testid="select-pip-position">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="bottom-right">Bottom Right</SelectItem>
                              <SelectItem value="bottom-left">Bottom Left</SelectItem>
                              <SelectItem value="top-right">Top Right</SelectItem>
                              <SelectItem value="top-left">Top Left</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="flex items-center gap-4">
                          <Label className="text-sm text-gray-400 w-16">Size</Label>
                          <Select 
                            value={pipSize}
                            onValueChange={(v) => setPipSize(v as typeof pipSize)}
                            disabled={isRecording}
                          >
                            <SelectTrigger className="bg-gray-700 border-gray-600 flex-1" data-testid="select-pip-size">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="small">Small</SelectItem>
                              <SelectItem value="medium">Medium</SelectItem>
                              <SelectItem value="large">Large</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeTab !== "upload" && (
                  <div className="mt-6">
                    {isRecording ? (
                      <Button 
                        onClick={stopRecording}
                        className="w-full bg-red-500 hover:bg-red-600 text-white"
                        size="lg"
                        data-testid="button-stop-recording"
                      >
                        <Square className="h-4 w-4 mr-2 fill-current" />
                        Stop recording
                      </Button>
                    ) : (
                      <Button 
                        onClick={startRecording}
                        className="w-full bg-red-500 hover:bg-red-600 text-white"
                        size="lg"
                        data-testid="button-start-recording"
                      >
                        <Circle className="h-4 w-4 mr-2" />
                        Start recording
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function VideoPlayerModal({
  recording,
  open,
  onOpenChange
}: {
  recording: TeamTalkRecording | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { toast } = useToast();
  const { user } = useAuth();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [showCommentDialog, setShowCommentDialog] = useState(false);
  const [commentTimestamp, setCommentTimestamp] = useState(0);
  const [commentType, setCommentType] = useState<"text" | "video">("text");
  const [commentText, setCommentText] = useState("");
  const [isRecordingReply, setIsRecordingReply] = useState(false);
  const [replyVideoBlob, setReplyVideoBlob] = useState<Blob | null>(null);
  const [replyVideoUrl, setReplyVideoUrl] = useState<string | null>(null);
  const replyMediaRecorderRef = useRef<MediaRecorder | null>(null);
  const replyChunksRef = useRef<Blob[]>([]);
  const replyVideoPreviewRef = useRef<HTMLVideoElement>(null);
  const replyStreamRef = useRef<MediaStream | null>(null);
  
  // Mention autocomplete state
  const [showMentions, setShowMentions] = useState(false);
  const [mentionSearch, setMentionSearch] = useState("");
  const commentInputRef = useRef<HTMLInputElement>(null);
  
  // Fetch company users for mentions
  const { data: companyUsers = [] } = useQuery<any[]>({
    queryKey: ['/api/company-users'],
    enabled: !!user?.companyId && open,
  });
  
  // Fetch company teams for team mentions
  const { data: companyTeams = [] } = useQuery<any[]>({
    queryKey: ['/api/teams'],
    enabled: !!user?.companyId && open,
  });
  
  const { data: comments = [], isLoading: commentsLoading } = useQuery<TeamTalkComment[]>({
    queryKey: ["/api/team-talk-recordings", recording?.id, "comments"],
    queryFn: async () => {
      if (!recording) return [];
      const res = await fetch(`/api/team-talk-recordings/${recording.id}/comments`);
      if (!res.ok) throw new Error("Failed to fetch comments");
      return res.json();
    },
    enabled: !!recording && open,
  });
  
  const createCommentMutation = useMutation({
    mutationFn: async (data: { commentType: "text" | "video"; content?: string; videoUrl?: string; videoDurationSeconds?: number; timestampSeconds: number }) => {
      const res = await apiRequest("POST", `/api/team-talk-recordings/${recording?.id}/comments`, data);
      return await res.json();
    },
    onSuccess: () => {
      toast({ title: "Comment added" });
      queryClient.invalidateQueries({ queryKey: ["/api/team-talk-recordings", recording?.id, "comments"] });
      setShowCommentDialog(false);
      setCommentText("");
      setReplyVideoBlob(null);
      setReplyVideoUrl(null);
    },
    onError: () => {
      toast({ title: "Failed to add comment", variant: "destructive" });
    }
  });
  
  useEffect(() => {
    if (!open) {
      setIsPlaying(false);
      setCurrentTime(0);
      setShowCommentDialog(false);
      setCommentText("");
      setReplyVideoBlob(null);
      setReplyVideoUrl(null);
    }
  }, [open]);
  
  const handleVideoClick = () => {
    if (!videoRef.current) return;
    
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
      setCommentTimestamp(Math.floor(videoRef.current.currentTime));
      setShowCommentDialog(true);
    } else {
      videoRef.current.play();
      setIsPlaying(true);
      setShowCommentDialog(false);
    }
  };
  
  const handleTimeUpdate = () => {
    if (videoRef.current) {
      setCurrentTime(videoRef.current.currentTime);
    }
  };
  
  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      setDuration(videoRef.current.duration);
    }
  };
  
  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!videoRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percent = x / rect.width;
    videoRef.current.currentTime = percent * duration;
    setCurrentTime(percent * duration);
  };
  
  const jumpToTimestamp = (seconds: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = seconds;
      setCurrentTime(seconds);
      videoRef.current.play();
      setIsPlaying(true);
    }
  };
  
  const startReplyRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      replyStreamRef.current = stream;
      
      if (replyVideoPreviewRef.current) {
        replyVideoPreviewRef.current.srcObject = stream;
      }
      
      const mediaRecorder = new MediaRecorder(stream, { mimeType: "video/webm" });
      replyMediaRecorderRef.current = mediaRecorder;
      replyChunksRef.current = [];
      
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          replyChunksRef.current.push(e.data);
        }
      };
      
      mediaRecorder.onstop = () => {
        const blob = new Blob(replyChunksRef.current, { type: "video/webm" });
        setReplyVideoBlob(blob);
        setReplyVideoUrl(URL.createObjectURL(blob));
        
        if (replyStreamRef.current) {
          replyStreamRef.current.getTracks().forEach(track => track.stop());
        }
      };
      
      mediaRecorder.start();
      setIsRecordingReply(true);
    } catch (error) {
      console.error("Error starting reply recording:", error);
      toast({ title: "Could not access camera", variant: "destructive" });
    }
  };
  
  const stopReplyRecording = () => {
    if (replyMediaRecorderRef.current && isRecordingReply) {
      replyMediaRecorderRef.current.stop();
      setIsRecordingReply(false);
    }
  };
  
  // Handle comment input change for @ mentions
  const handleCommentInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setCommentText(value);
    
    // Check for @ trigger
    const cursorPos = e.target.selectionStart || 0;
    const textBeforeCursor = value.slice(0, cursorPos);
    const atMatch = textBeforeCursor.match(/@(\w*)$/);
    
    if (atMatch) {
      setShowMentions(true);
      setMentionSearch(atMatch[1]);
    } else {
      setShowMentions(false);
      setMentionSearch("");
    }
  };
  
  // Handle selecting a mention from autocomplete
  const handleMentionSelect = (name: string) => {
    if (!commentInputRef.current) return;
    
    const cursorPos = commentInputRef.current.selectionStart || 0;
    const textBeforeCursor = commentText.slice(0, cursorPos);
    const textAfterCursor = commentText.slice(cursorPos);
    
    // Replace @partial with @name
    const newTextBefore = textBeforeCursor.replace(/@\w*$/, `@${name} `);
    const newText = newTextBefore + textAfterCursor;
    
    setCommentText(newText);
    setShowMentions(false);
    setMentionSearch("");
    
    // Focus back on input
    setTimeout(() => {
      commentInputRef.current?.focus();
    }, 0);
  };
  
  // Filter users and teams for mention suggestions
  const filteredUsers = companyUsers.filter((u: any) =>
    u.id !== user?.id &&
    (u.username?.toLowerCase().includes(mentionSearch.toLowerCase()) ||
     u.name?.toLowerCase().includes(mentionSearch.toLowerCase()) ||
     u.email?.toLowerCase().includes(mentionSearch.toLowerCase()))
  );
  
  const filteredTeams = companyTeams.filter((t: any) =>
    !t.isPersonalSpace &&
    t.name?.toLowerCase().includes(mentionSearch.toLowerCase())
  );
  
  const hasMentionSuggestions = filteredUsers.length > 0 || filteredTeams.length > 0;

  const handleSubmitComment = async () => {
    if (commentType === "text") {
      if (!commentText.trim()) {
        toast({ title: "Please enter a comment", variant: "destructive" });
        return;
      }
      createCommentMutation.mutate({
        commentType: "text",
        content: commentText,
        timestampSeconds: commentTimestamp
      });
    } else if (commentType === "video" && replyVideoBlob) {
      try {
        const uploadUrlRes = await fetch("/api/team-talk-comments/upload-url", { method: "POST" });
        const { uploadURL } = await uploadUrlRes.json();
        
        await fetch(uploadURL, {
          method: "PUT",
          body: replyVideoBlob,
          headers: { "Content-Type": "video/webm" }
        });
        
        const videoUrl = uploadURL.split("?")[0];
        
        createCommentMutation.mutate({
          commentType: "video",
          videoUrl,
          timestampSeconds: commentTimestamp
        });
      } catch (error) {
        console.error("Error uploading video reply:", error);
        toast({ title: "Failed to upload video reply", variant: "destructive" });
      }
    }
  };
  
  if (!recording) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] sm:max-w-[1200px] h-[95vh] sm:h-[90vh] p-0" data-testid="dialog-video-player">
        <div className="flex flex-col md:flex-row h-full overflow-hidden">
          <div className="flex-1 flex flex-col bg-black min-h-0">
            <DialogHeader className="p-2 sm:p-4 bg-background shrink-0">
              <DialogTitle className="flex items-center gap-2">
                <Avatar className="h-6 w-6 sm:h-8 sm:w-8">
                  <AvatarImage src={recording.creator.profilePhotoPath || undefined} />
                  <AvatarFallback className="text-xs sm:text-sm">
                    {recording.creator.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <span className="text-sm sm:text-base truncate block">{recording.title}</span>
                  <span className="text-xs sm:text-sm font-normal text-muted-foreground">
                    by {recording.creator.name}
                  </span>
                </div>
              </DialogTitle>
            </DialogHeader>
            
            <div className="flex-1 relative flex items-center justify-center min-h-0">
              {recording.fileUrl ? (
                <div className="relative w-full h-full">
                  <video 
                    ref={videoRef}
                    src={`/api/team-talk-recordings/${recording.id}/video`}
                    onClick={handleVideoClick}
                    onTimeUpdate={handleTimeUpdate}
                    onLoadedMetadata={handleLoadedMetadata}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    className="w-full h-full object-contain cursor-pointer"
                    data-testid="video-player"
                  />
                  
                  {!isPlaying && !showCommentDialog && (
                    <div 
                      className="absolute inset-0 flex items-center justify-center bg-black/30 cursor-pointer"
                      onClick={handleVideoClick}
                    >
                      <div className="bg-white/20 backdrop-blur-sm rounded-full p-4">
                        <Play className="h-12 w-12 text-white" />
                      </div>
                    </div>
                  )}
                  
                  <div className="absolute bottom-0 left-0 right-0 p-2 sm:p-4 bg-gradient-to-t from-black/80 to-transparent">
                    <div className="text-white text-xs sm:text-sm mb-1 sm:mb-2">
                      {formatPlaybackTime(currentTime)} / {formatPlaybackTime(duration)}
                    </div>
                    <div 
                      className="h-2 bg-white/30 rounded-full cursor-pointer relative"
                      onClick={handleSeek}
                      data-testid="video-progress-bar"
                    >
                      <div 
                        className="absolute top-0 left-0 h-full bg-blue-500 rounded-full"
                        style={{ width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%` }}
                      />
                      {comments.map(comment => (
                        <div 
                          key={comment.id}
                          className="absolute top-1/2 -translate-y-1/2 w-2 h-2 sm:w-3 sm:h-3 bg-yellow-400 rounded-full cursor-pointer hover:scale-125 transition-transform"
                          style={{ left: `${duration > 0 ? (comment.timestampSeconds / duration) * 100 : 0}%` }}
                          onClick={(e) => { e.stopPropagation(); jumpToTimestamp(comment.timestampSeconds); }}
                          title={`Comment at ${formatDuration(comment.timestampSeconds)}`}
                          data-testid={`comment-marker-${comment.id}`}
                        />
                      ))}
                    </div>
                    <p className="text-white/70 text-[10px] sm:text-xs mt-1 sm:mt-2">
                      Tap video to pause and comment
                    </p>
                  </div>
                </div>
              ) : (
                <div className="w-full h-full flex items-center justify-center text-gray-400">
                  Video not available
                </div>
              )}
            </div>
            
            {showCommentDialog && (
              <div className="absolute bottom-16 sm:bottom-20 left-2 right-2 sm:left-auto sm:right-4 bg-background rounded-lg shadow-xl p-3 sm:p-4 sm:w-80 border z-10" data-testid="comment-dialog">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant={commentType === "text" ? "default" : "ghost"}
                      onClick={() => setCommentType("text")}
                      data-testid="button-text-comment"
                    >
                      <Type className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant={commentType === "video" ? "default" : "ghost"}
                      onClick={() => setCommentType("video")}
                      data-testid="button-video-comment"
                    >
                      <Camera className="h-4 w-4" />
                    </Button>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => setShowCommentDialog(false)}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                
                {commentType === "text" ? (
                  <div className="space-y-3">
                    <div className="relative">
                      <Input
                        ref={commentInputRef}
                        placeholder="Type @ to mention anyone by name or email"
                        value={commentText}
                        onChange={handleCommentInputChange}
                        data-testid="input-comment-text"
                      />
                      
                      {/* Mention Autocomplete Dropdown */}
                      {showMentions && hasMentionSuggestions && (
                        <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-background border rounded-md shadow-lg max-h-48 overflow-y-auto">
                          {filteredTeams.length > 0 && (
                            <div>
                              <div className="px-2 py-1 text-xs font-medium text-muted-foreground bg-muted/50">Teams</div>
                              {filteredTeams.slice(0, 3).map((team: any) => (
                                <div
                                  key={`team-${team.id}`}
                                  className="flex items-center gap-2 px-2 py-1.5 hover:bg-muted cursor-pointer"
                                  onClick={() => handleMentionSelect(team.name)}
                                >
                                  <div className="h-6 w-6 bg-primary/10 rounded-full flex items-center justify-center">
                                    <Users className="h-3.5 w-3.5 text-primary" />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="text-sm font-medium truncate">{team.name}</div>
                                    <div className="text-xs text-muted-foreground">Notify all members</div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                          {filteredUsers.length > 0 && (
                            <div>
                              <div className="px-2 py-1 text-xs font-medium text-muted-foreground bg-muted/50">Users</div>
                              {filteredUsers.slice(0, 5).map((u: any) => (
                                <div
                                  key={`user-${u.id}`}
                                  className="flex items-center gap-2 px-2 py-1.5 hover:bg-muted cursor-pointer"
                                  onClick={() => handleMentionSelect(u.username || u.name)}
                                >
                                  <Avatar className="h-6 w-6">
                                    <AvatarImage src={u.profilePhotoPath || undefined} />
                                    <AvatarFallback className="text-xs">
                                      {u.name?.substring(0, 2).toUpperCase()}
                                    </AvatarFallback>
                                  </Avatar>
                                  <div className="flex-1 min-w-0">
                                    <div className="text-sm font-medium truncate">{u.name}</div>
                                    <div className="text-xs text-muted-foreground truncate">
                                      {u.username ? `@${u.username}` : u.email}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <input type="checkbox" checked className="rounded" readOnly />
                      <span>Insert at {formatDuration(commentTimestamp)}</span>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" onClick={() => setShowCommentDialog(false)}>
                        Cancel
                      </Button>
                      <Button 
                        onClick={handleSubmitComment}
                        disabled={createCommentMutation.isPending}
                        data-testid="button-post-comment"
                      >
                        {createCommentMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Post"}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="aspect-video bg-gray-900 rounded-lg overflow-hidden relative">
                      {replyVideoUrl ? (
                        <video src={replyVideoUrl} controls className="w-full h-full" />
                      ) : (
                        <video ref={replyVideoPreviewRef} autoPlay muted className="w-full h-full" />
                      )}
                      {isRecordingReply && (
                        <div className="absolute top-2 right-2 bg-red-500 text-white px-2 py-1 rounded text-xs flex items-center gap-1">
                          <Circle className="h-2 w-2 fill-current animate-pulse" />
                          Recording
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <input type="checkbox" checked className="rounded" readOnly />
                      <span>Insert at {formatDuration(commentTimestamp)}</span>
                    </div>
                    <div className="flex gap-2">
                      {!replyVideoUrl && !isRecordingReply && (
                        <Button onClick={startReplyRecording} className="flex-1 bg-red-500 hover:bg-red-600" data-testid="button-start-reply-recording">
                          <Circle className="h-4 w-4 mr-2" />
                          Start recording
                        </Button>
                      )}
                      {isRecordingReply && (
                        <Button onClick={stopReplyRecording} className="flex-1 bg-red-500 hover:bg-red-600" data-testid="button-stop-reply-recording">
                          <Square className="h-4 w-4 mr-2 fill-current" />
                          Stop recording
                        </Button>
                      )}
                      {replyVideoUrl && (
                        <>
                          <Button variant="outline" onClick={() => { setReplyVideoUrl(null); setReplyVideoBlob(null); }}>
                            Re-record
                          </Button>
                          <Button 
                            onClick={handleSubmitComment}
                            disabled={createCommentMutation.isPending}
                            data-testid="button-post-video-comment"
                          >
                            {createCommentMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Post"}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          
          <div className="w-full md:w-80 border-t md:border-t-0 md:border-l bg-background flex flex-col max-h-[40vh] md:max-h-none shrink-0 md:shrink">
            <Tabs defaultValue="conversation" className="flex-1 flex flex-col min-h-0">
              <TabsList className="w-full justify-start px-2 sm:px-4 py-2 border-b rounded-none shrink-0">
                <TabsTrigger value="conversation" className="text-sm">Conversation</TabsTrigger>
              </TabsList>
              
              <TabsContent value="conversation" className="flex-1 m-0">
                <ScrollArea className="h-full">
                  <div className="p-4 space-y-4">
                    {commentsLoading ? (
                      <div className="space-y-3">
                        {[1, 2, 3].map(i => (
                          <div key={i} className="flex gap-3">
                            <Skeleton className="h-8 w-8 rounded-full" />
                            <div className="flex-1 space-y-2">
                              <Skeleton className="h-4 w-24" />
                              <Skeleton className="h-4 w-full" />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : comments.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-50" />
                        <p>No comments yet</p>
                        <p className="text-sm">Click on the video to pause and leave a comment</p>
                      </div>
                    ) : (
                      comments.map(comment => (
                        <div 
                          key={comment.id} 
                          className="flex gap-3 p-2 rounded-lg hover:bg-muted/50 cursor-pointer"
                          onClick={() => jumpToTimestamp(comment.timestampSeconds)}
                          data-testid={`comment-item-${comment.id}`}
                        >
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={comment.user.profilePhotoPath || undefined} />
                            <AvatarFallback>
                              {comment.user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-sm">{comment.user.name}</span>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-5 px-1 text-xs text-blue-500"
                                onClick={(e) => { e.stopPropagation(); jumpToTimestamp(comment.timestampSeconds); }}
                              >
                                {formatDuration(comment.timestampSeconds)}
                              </Button>
                            </div>
                            {comment.commentType === "text" ? (
                              <p className="text-sm text-muted-foreground">{comment.content}</p>
                            ) : comment.videoUrl ? (
                              <div className="mt-1">
                                <video 
                                  src={comment.videoUrl} 
                                  controls 
                                  className="w-full rounded-lg"
                                  onClick={(e) => e.stopPropagation()}
                                />
                              </div>
                            ) : null}
                            <span className="text-xs text-muted-foreground">
                              {format(new Date(comment.createdAt), "MMM d 'at' h:mm a")}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </ScrollArea>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function TeamTalkPage() {
  const { user } = useAuth();
  const { teams, selectedTeamId, setSelectedTeamId } = useTeam();
  const { toast } = useToast();
  const [showRecordingModal, setShowRecordingModal] = useState(false);
  const [selectedRecording, setSelectedRecording] = useState<TeamTalkRecording | null>(null);
  const [showVideoPlayer, setShowVideoPlayer] = useState(false);

  const { data: recordings = [], isLoading } = useQuery<TeamTalkRecording[]>({
    queryKey: ["/api/team-talk-recordings"],
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/team-talk-recordings/${id}`);
    },
    onSuccess: () => {
      toast({ title: "Recording deleted" });
      queryClient.invalidateQueries({ queryKey: ["/api/team-talk-recordings"] });
    },
    onError: () => {
      toast({ title: "Failed to delete recording", variant: "destructive" });
    }
  });

  const handlePlay = (recording: TeamTalkRecording) => {
    setSelectedRecording(recording);
    setShowVideoPlayer(true);
  };

  const handleDelete = (recording: TeamTalkRecording) => {
    if (confirm("Are you sure you want to delete this recording?")) {
      deleteMutation.mutate(recording.id);
    }
  };

  return (
    <div className="flex h-screen bg-background">
      <Sidebar 
        user={user} 
        teams={teams} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={setSelectedTeamId}
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header title="Team Talk" user={user} />
        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-5xl mx-auto space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold" data-testid="text-page-title">Team Talk</h1>
                <p className="text-muted-foreground">
                  Record and share video updates with your team
                </p>
              </div>
              <Button 
                onClick={() => setShowRecordingModal(true)}
                size="lg"
                data-testid="button-new-recording"
              >
                <Video className="h-5 w-5 mr-2" />
                Record
              </Button>
            </div>

            {isLoading ? (
              <div className="space-y-4">
                {[1, 2, 3].map(i => (
                  <Card key={i}>
                    <CardHeader>
                      <Skeleton className="h-6 w-48" />
                      <Skeleton className="h-4 w-32" />
                    </CardHeader>
                    <CardContent>
                      <Skeleton className="h-4 w-full" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : recordings.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <Video className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                  <h3 className="text-lg font-medium mb-2">No recordings yet</h3>
                  <p className="text-muted-foreground mb-4">
                    Create your first team talk recording to share updates with your team.
                  </p>
                  <Button onClick={() => setShowRecordingModal(true)} data-testid="button-first-recording">
                    <Video className="h-4 w-4 mr-2" />
                    Create Recording
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {recordings.map(recording => (
                  <RecordingCard
                    key={recording.id}
                    recording={recording}
                    onPlay={handlePlay}
                    onDelete={handleDelete}
                  />
                ))}
              </div>
            )}
          </div>
        </main>
      </div>

      <RecordingModal
        open={showRecordingModal}
        onOpenChange={setShowRecordingModal}
        onRecordingCreated={() => setShowRecordingModal(false)}
      />

      <VideoPlayerModal
        recording={selectedRecording}
        open={showVideoPlayer}
        onOpenChange={setShowVideoPlayer}
      />
    </div>
  );
}

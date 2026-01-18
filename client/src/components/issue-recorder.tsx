import { useState, useRef, useEffect } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Video, 
  Play, 
  Trash2, 
  Loader2,
  Clock,
  X,
  Monitor,
  Camera,
  StopCircle,
  Smartphone
} from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import ScreenCapture from "@/components/screen-capture/ScreenCapture";
import type { IssueRecording, User } from "@shared/schema";

interface IssueRecordingWithCreator extends IssueRecording {
  creator: User;
}

interface IssueRecorderProps {
  issueId: string;
  issueTitle: string;
}

const formatDuration = (seconds: number | null) => {
  if (!seconds) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
};

const formatFileSize = (bytes: number | null) => {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

// Detect if screen capture is supported (not available on mobile)
const isScreenCaptureSupported = () => {
  return !!(navigator.mediaDevices && 'getDisplayMedia' in navigator.mediaDevices);
};

// Detect mobile device
const isMobileDevice = () => {
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
    (window.innerWidth <= 768);
};

export function IssueRecorder({ issueId, issueTitle }: IssueRecorderProps) {
  const { toast } = useToast();
  const [showRecorder, setShowRecorder] = useState(false);
  const [showCameraRecorder, setShowCameraRecorder] = useState(false);
  const [showMobileOptions, setShowMobileOptions] = useState(false);
  const [showTitleDialog, setShowTitleDialog] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingDuration, setPendingDuration] = useState<number>(0);
  const [pendingRecordingType, setPendingRecordingType] = useState<"screen" | "camera">("screen");
  const [recordingTitle, setRecordingTitle] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [playingRecordingId, setPlayingRecordingId] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [screenCaptureSupported, setScreenCaptureSupported] = useState(true);

  useEffect(() => {
    setIsMobile(isMobileDevice());
    setScreenCaptureSupported(isScreenCaptureSupported());
  }, []);

  const { data: recordings = [], isLoading } = useQuery<IssueRecordingWithCreator[]>({
    queryKey: ["/api/issues", issueId, "recordings"],
  });

  const deleteMutation = useMutation({
    mutationFn: async (recordingId: string) => {
      await apiRequest("DELETE", `/api/issues/${issueId}/recordings/${recordingId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId, "recordings"] });
      toast({
        title: "Recording deleted",
        description: "The recording has been removed.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete recording.",
        variant: "destructive",
      });
    },
  });

  const handleCapture = (file: File, type: 'video' | 'image') => {
    if (type === 'video') {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.onloadedmetadata = () => {
        window.URL.revokeObjectURL(video.src);
        setPendingDuration(Math.round(video.duration));
        setPendingFile(file);
        setPendingRecordingType("screen");
        setRecordingTitle(`Recording for ${issueTitle}`);
        setShowRecorder(false);
        setShowTitleDialog(true);
      };
      video.src = URL.createObjectURL(file);
    } else if (type === 'image') {
      setPendingDuration(0);
      setPendingFile(file);
      setPendingRecordingType("screen");
      setRecordingTitle(`Screenshot for ${issueTitle}`);
      setShowRecorder(false);
      setShowTitleDialog(true);
    }
  };

  const handleSaveRecording = async () => {
    if (!pendingFile || !recordingTitle.trim()) return;
    
    setIsUploading(true);
    try {
      // Step 1: Create recording record with processing status
      const recordingResponse = await apiRequest("POST", `/api/issues/${issueId}/recordings`, {
        title: recordingTitle.trim(),
        recordingType: pendingRecordingType,
        durationSeconds: pendingDuration,
        fileSize: pendingFile.size,
      });
      const recording = await recordingResponse.json();

      // Step 2: Get pre-signed upload URL (bound to this specific recording for security)
      const uploadUrlResponse = await apiRequest("POST", `/api/issues/${issueId}/recordings/${recording.id}/upload-url`);
      const { uploadURL } = await uploadUrlResponse.json();

      // Step 3: Upload blob to pre-signed URL (PUT, not POST multipart)
      const contentType = pendingFile.type || 'video/webm';
      const uploadResponse = await fetch(uploadURL, {
        method: 'PUT',
        body: pendingFile,
        headers: {
          'Content-Type': contentType,
        },
      });

      if (!uploadResponse.ok) {
        throw new Error('Failed to upload recording');
      }

      // Extract file URL from upload URL (strip query params)
      const fileUrl = uploadURL.split('?')[0];

      // Step 4: Finalize the recording (set ACLs and update status)
      await apiRequest("POST", `/api/issues/${issueId}/recordings/${recording.id}/finalize`, {
        fileUrl,
        durationSeconds: pendingDuration,
        fileSize: pendingFile.size,
      });

      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId, "recordings"] });
      
      toast({
        title: "Recording saved",
        description: "Your recording has been attached to this issue.",
      });
      
      setShowTitleDialog(false);
      setPendingFile(null);
      setRecordingTitle("");
    } catch (error) {
      console.error('Failed to save recording:', error);
      toast({
        title: "Upload failed",
        description: "Failed to save recording. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleRecordClick = () => {
    if (isMobile) {
      // On mobile, always show options - let user try screen sharing
      // Screen sharing might work on newer browsers (Android Chrome 94+, iOS Safari 17+)
      setShowMobileOptions(true);
    } else if (!screenCaptureSupported) {
      setShowCameraRecorder(true);
    } else {
      setShowRecorder(true);
    }
  };

  const handleMobileScreenRecord = async () => {
    setShowMobileOptions(false);
    
    // Try to detect screen sharing support with a test call
    try {
      // Check if getDisplayMedia exists
      if (!navigator.mediaDevices?.getDisplayMedia) {
        toast({
          title: "Screen sharing not available",
          description: "Your browser doesn't support screen sharing. Try using the camera instead, or update to a newer browser version.",
          variant: "destructive",
        });
        setShowCameraRecorder(true);
        return;
      }
      
      // On mobile, proceed to ScreenCapture which will handle the actual capture
      setShowRecorder(true);
    } catch (err) {
      console.error('Screen sharing check failed:', err);
      toast({
        title: "Screen sharing failed",
        description: "Unable to access screen sharing. Try using the camera instead.",
        variant: "destructive",
      });
      setShowCameraRecorder(true);
    }
  };

  const handleMobileCameraRecord = () => {
    setShowMobileOptions(false);
    setShowCameraRecorder(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Video className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">Recordings</span>
          {recordings.length > 0 && (
            <Badge variant="secondary" className="text-xs">
              {recordings.length}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          {!isMobile && screenCaptureSupported && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowCameraRecorder(true)}
              data-testid="button-camera-recording"
              className="hidden sm:flex"
            >
              <Camera className="h-4 w-4 mr-2" />
              Camera
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={handleRecordClick}
            data-testid="button-start-recording"
          >
            {isMobile || !screenCaptureSupported ? (
              <>
                <Camera className="h-4 w-4 mr-2" />
                Record
              </>
            ) : (
              <>
                <Monitor className="h-4 w-4 mr-2" />
                Screen
              </>
            )}
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-20 w-full" />
        </div>
      ) : recordings.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-4">
          No recordings yet. Click "Record" to capture your screen and share context about this issue.
        </p>
      ) : (
        <div className="space-y-3">
          {recordings.map((recording) => (
            <RecordingCard
              key={recording.id}
              recording={recording}
              isPlaying={playingRecordingId === recording.id}
              onPlay={() => setPlayingRecordingId(recording.id)}
              onClose={() => setPlayingRecordingId(null)}
              onDelete={() => deleteMutation.mutate(recording.id)}
              isDeleting={deleteMutation.isPending}
            />
          ))}
        </div>
      )}

      {/* Mobile Options Dialog */}
      <Dialog open={showMobileOptions} onOpenChange={setShowMobileOptions}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Smartphone className="h-5 w-5" />
              Choose Recording Type
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 py-4">
            <Button
              variant="outline"
              className="h-20 flex flex-col items-center justify-center gap-2"
              onClick={handleMobileScreenRecord}
              data-testid="button-mobile-screen-record"
            >
              <Monitor className="h-6 w-6" />
              <span className="font-medium">Share Screen</span>
              <span className="text-xs text-muted-foreground">Record your screen or app</span>
            </Button>
            <Button
              variant="outline"
              className="h-20 flex flex-col items-center justify-center gap-2"
              onClick={handleMobileCameraRecord}
              data-testid="button-mobile-camera-record"
            >
              <Camera className="h-6 w-6" />
              <span className="font-medium">Use Camera</span>
              <span className="text-xs text-muted-foreground">Record with your camera</span>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground text-center">
            Screen sharing requires a supported browser (Android Chrome 94+, iOS Safari 17+)
          </p>
        </DialogContent>
      </Dialog>

      <Dialog open={showRecorder} onOpenChange={setShowRecorder}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Record Screen for Issue</DialogTitle>
          </DialogHeader>
          <ScreenCapture
            onCapture={handleCapture}
            onCancel={() => setShowRecorder(false)}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={showCameraRecorder} onOpenChange={setShowCameraRecorder}>
        <DialogContent className="max-w-lg w-full max-h-[90vh] overflow-y-auto p-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Camera className="h-5 w-5" />
              Record Video
            </DialogTitle>
          </DialogHeader>
          <CameraRecorder 
            onCapture={(file) => {
              const video = document.createElement('video');
              video.preload = 'metadata';
              video.onloadedmetadata = () => {
                window.URL.revokeObjectURL(video.src);
                setPendingDuration(Math.round(video.duration));
                setPendingFile(file);
                setPendingRecordingType("camera");
                setRecordingTitle(`Recording for ${issueTitle}`);
                setShowCameraRecorder(false);
                setShowTitleDialog(true);
              };
              video.src = URL.createObjectURL(file);
            }}
            onCancel={() => setShowCameraRecorder(false)}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={showTitleDialog} onOpenChange={setShowTitleDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save Recording</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="recording-title">Recording Title</Label>
              <Input
                id="recording-title"
                value={recordingTitle}
                onChange={(e) => setRecordingTitle(e.target.value)}
                placeholder="Enter a title for your recording"
                data-testid="input-recording-title"
              />
            </div>
            {pendingDuration > 0 && (
              <p className="text-sm text-muted-foreground">
                Duration: {formatDuration(pendingDuration)}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setShowTitleDialog(false);
                setPendingFile(null);
              }}
              disabled={isUploading}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveRecording}
              disabled={!recordingTitle.trim() || isUploading}
              data-testid="button-save-recording"
            >
              {isUploading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Uploading...
                </>
              ) : (
                "Save Recording"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RecordingCard({
  recording,
  isPlaying,
  onPlay,
  onClose,
  onDelete,
  isDeleting,
}: {
  recording: IssueRecordingWithCreator;
  isPlaying: boolean;
  onPlay: () => void;
  onClose: () => void;
  onDelete: () => void;
  isDeleting: boolean;
}) {
  return (
    <>
      <Card data-testid={`card-recording-${recording.id}`}>
        <CardContent className="p-3">
          <div className="flex items-start gap-3">
            <Avatar className="h-8 w-8">
              <AvatarImage src={recording.creator?.profilePhotoPath || undefined} />
              <AvatarFallback>
                {recording.creator?.name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '??'}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium truncate" data-testid={`text-recording-title-${recording.id}`}>
                    {recording.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {recording.creator?.name} • {format(new Date(recording.createdAt!), "MMM dd, yyyy 'at' h:mm a")}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Badge variant="outline" className="text-xs">
                    {recording.recordingType === "camera" ? (
                      <>
                        <Camera className="h-3 w-3 mr-1" />
                        Camera
                      </>
                    ) : (
                      <>
                        <Monitor className="h-3 w-3 mr-1" />
                        Screen
                      </>
                    )}
                  </Badge>
                  {recording.status === "ready" ? (
                    <Badge className="bg-green-500 text-white text-xs">Ready</Badge>
                  ) : recording.status === "processing" ? (
                    <Badge className="bg-yellow-500 text-white text-xs flex items-center gap-1">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Processing
                    </Badge>
                  ) : recording.status === "failed" ? (
                    <Badge className="bg-red-500 text-white text-xs">Failed</Badge>
                  ) : null}
                </div>
              </div>
              <div className="flex items-center justify-between mt-2">
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatDuration(recording.durationSeconds)}
                  </span>
                  {recording.fileSize && (
                    <span>{formatFileSize(recording.fileSize)}</span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  {recording.fileUrl && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={onPlay}
                      data-testid={`button-play-${recording.id}`}
                      title={recording.status !== "ready" ? "Recording may still be processing" : "Play recording"}
                    >
                      <Play className="h-4 w-4" />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={onDelete}
                    disabled={isDeleting}
                    className="text-destructive hover:text-destructive"
                    data-testid={`button-delete-${recording.id}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Dialog open={isPlaying} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{recording.title}</DialogTitle>
          </DialogHeader>
          <div className="relative bg-black rounded-lg overflow-hidden">
            <video
              src={recording.fileUrl || undefined}
              controls
              autoPlay
              className="w-full max-h-[70vh]"
              data-testid={`video-player-${recording.id}`}
            />
          </div>
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              Recorded by {recording.creator?.name} on {format(new Date(recording.createdAt!), "MMM dd, yyyy 'at' h:mm a")}
            </span>
            <span>{formatDuration(recording.durationSeconds)}</span>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

// Camera-only recorder for mobile devices
function CameraRecorder({ 
  onCapture, 
  onCancel 
}: { 
  onCapture: (file: File) => void; 
  onCancel: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const detectedMimeTypeRef = useRef<string>('video/webm');
  
  const [isRecording, setIsRecording] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [cameraReady, setCameraReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Start camera preview
  useEffect(() => {
    const startCamera = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: true
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
        setCameraReady(true);
      } catch (err) {
        console.error('Camera access error:', err);
        setError('Unable to access camera. Please ensure camera permissions are granted.');
      }
    };
    startCamera();

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (recordedUrl) {
        URL.revokeObjectURL(recordedUrl);
      }
    };
  }, []);

  // Get the best supported MIME type for recording
  const getSupportedMimeType = (): { mimeType: string; extension: string } => {
    const types = [
      { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
      { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
      { mimeType: 'video/webm', extension: 'webm' },
      { mimeType: 'video/mp4;codecs=h264', extension: 'mp4' },
      { mimeType: 'video/mp4', extension: 'mp4' },
    ];
    
    for (const type of types) {
      if (MediaRecorder.isTypeSupported(type.mimeType)) {
        return type;
      }
    }
    
    // Fallback - let browser decide
    return { mimeType: '', extension: 'webm' };
  };

  const startRecording = () => {
    if (!streamRef.current) return;
    
    const { mimeType } = getSupportedMimeType();
    
    chunksRef.current = [];
    
    try {
      const options: MediaRecorderOptions = mimeType ? { mimeType } : {};
      const mediaRecorder = new MediaRecorder(streamRef.current, options);
      
      // Store the actual MIME type being used
      detectedMimeTypeRef.current = mediaRecorder.mimeType || mimeType || 'video/webm';

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
          // Update detected type from actual data if available
          if (event.data.type) {
            detectedMimeTypeRef.current = event.data.type;
          }
        }
      };

      mediaRecorder.onstop = () => {
        // Use the actual MIME type from the recorded data
        const actualType = detectedMimeTypeRef.current;
        const blob = new Blob(chunksRef.current, { type: actualType });
        setRecordedBlob(blob);
        const url = URL.createObjectURL(blob);
        setRecordedUrl(url);
        setIsRecording(false);
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start(1000);
      setIsRecording(true);
      setRecordingTime(0);
      
      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    } catch (err) {
      console.error('Failed to start MediaRecorder:', err);
      setError('Unable to start recording. Your browser may not support video recording.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }
  };

  const discardRecording = () => {
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
    }
    setRecordedBlob(null);
    setRecordedUrl(null);
    setRecordingTime(0);
  };

  const saveRecording = () => {
    if (recordedBlob) {
      // Use the blob's actual type and derive extension from it
      const blobType = recordedBlob.type || 'video/webm';
      const extension = blobType.includes('mp4') ? 'mp4' : 'webm';
      const file = new File([recordedBlob], `camera-recording-${Date.now()}.${extension}`, { type: blobType });
      onCapture(file);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (error) {
    return (
      <div className="flex flex-col items-center gap-4 p-6">
        <Smartphone className="h-12 w-12 text-muted-foreground" />
        <p className="text-center text-sm text-muted-foreground">{error}</p>
        <Button variant="outline" onClick={onCancel}>Close</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="relative aspect-video bg-black rounded-lg overflow-hidden">
        {recordedUrl ? (
          <video
            src={recordedUrl}
            controls
            className="w-full h-full object-contain"
            data-testid="video-preview"
          />
        ) : (
          <video
            ref={videoRef}
            muted
            playsInline
            className="w-full h-full object-cover"
            data-testid="camera-preview"
          />
        )}
        
        {isRecording && (
          <div className="absolute top-3 left-3 flex items-center gap-2 bg-red-600 text-white px-3 py-1 rounded-full text-sm font-medium">
            <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
            {formatTime(recordingTime)}
          </div>
        )}
      </div>

      <div className="flex items-center justify-center gap-3">
        {!recordedUrl ? (
          <>
            {!isRecording ? (
              <Button 
                onClick={startRecording} 
                disabled={!cameraReady}
                size="lg"
                className="gap-2"
                data-testid="button-start-camera-recording"
              >
                <Video className="h-5 w-5" />
                Start Recording
              </Button>
            ) : (
              <Button 
                onClick={stopRecording} 
                variant="destructive"
                size="lg"
                className="gap-2"
                data-testid="button-stop-camera-recording"
              >
                <StopCircle className="h-5 w-5" />
                Stop
              </Button>
            )}
          </>
        ) : (
          <>
            <Button 
              variant="outline" 
              onClick={discardRecording}
              data-testid="button-discard-camera-recording"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Discard
            </Button>
            <Button 
              onClick={saveRecording}
              data-testid="button-save-camera-recording"
            >
              Use Recording
            </Button>
          </>
        )}
      </div>

      {!recordedUrl && !isRecording && (
        <Button variant="ghost" onClick={onCancel} className="w-full">
          Cancel
        </Button>
      )}
    </div>
  );
}

export default IssueRecorder;

import { useState } from "react";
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
  Monitor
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

export function IssueRecorder({ issueId, issueTitle }: IssueRecorderProps) {
  const { toast } = useToast();
  const [showRecorder, setShowRecorder] = useState(false);
  const [showTitleDialog, setShowTitleDialog] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingDuration, setPendingDuration] = useState<number>(0);
  const [recordingTitle, setRecordingTitle] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [playingRecordingId, setPlayingRecordingId] = useState<string | null>(null);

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
        setRecordingTitle(`Recording for ${issueTitle}`);
        setShowRecorder(false);
        setShowTitleDialog(true);
      };
      video.src = URL.createObjectURL(file);
    }
  };

  const handleSaveRecording = async () => {
    if (!pendingFile || !recordingTitle.trim()) return;
    
    setIsUploading(true);
    try {
      // Step 1: Create recording record with processing status
      const recording = await apiRequest("POST", `/api/issues/${issueId}/recordings`, {
        title: recordingTitle.trim(),
        recordingType: "screen",
        durationSeconds: pendingDuration,
        fileSize: pendingFile.size,
      });

      // Step 2: Get pre-signed upload URL (bound to this specific recording for security)
      const { uploadURL } = await apiRequest("POST", `/api/issues/${issueId}/recordings/${recording.id}/upload-url`);

      // Step 3: Upload blob to pre-signed URL (PUT, not POST multipart)
      const uploadResponse = await fetch(uploadURL, {
        method: 'PUT',
        body: pendingFile,
        headers: {
          'Content-Type': 'video/webm',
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

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Video className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">Recordings</span>
          {recordings.length > 0 && (
            <Badge variant="secondary" className="text-xs">
              {recordings.length}
            </Badge>
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowRecorder(true)}
          data-testid="button-start-recording"
        >
          <Video className="h-4 w-4 mr-2" />
          Record
        </Button>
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
                    <Monitor className="h-3 w-3 mr-1" />
                    Screen
                  </Badge>
                  {recording.status === "ready" && (
                    <Badge className="bg-green-500 text-white text-xs">Ready</Badge>
                  )}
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
                  {recording.status === "ready" && recording.fileUrl && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={onPlay}
                      data-testid={`button-play-${recording.id}`}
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

export default IssueRecorder;

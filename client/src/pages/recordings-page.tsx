import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Video, Play, Clock, FileText, RefreshCw, CheckCircle2, Circle, VolumeX, AlertCircle } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useDeepLinkOrgSwitch } from "@/hooks/use-deep-link-org-switch";
import { useSearch } from "wouter";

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
  transcriptStatus: "pending" | "ready" | "no_audio" | "failed" | null;
  transcriptError: string | null;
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

function RecordingCard({ recording, onPlay }: { recording: Recording; onPlay: (recording: Recording) => void }) {
  const handlePlay = () => {
    if (recording.videoUrl) {
      onPlay(recording);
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
          {/* Processing status indicators */}
          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-1.5" data-testid={`status-video-${recording.id}`}>
              {recording.videoUrl ? (
                <CheckCircle2 className="h-4 w-4 text-green-500" />
              ) : (
                <Circle className="h-4 w-4 text-muted-foreground" />
              )}
              <span className={recording.videoUrl ? "text-foreground" : "text-muted-foreground"}>
                Video
              </span>
            </div>
            <div className="flex items-center gap-1.5" data-testid={`status-transcript-${recording.id}`}>
              {recording.transcriptStatus === 'ready' || recording.transcriptUrl ? (
                <CheckCircle2 className="h-4 w-4 text-green-500" />
              ) : recording.transcriptStatus === 'no_audio' ? (
                <VolumeX className="h-4 w-4 text-muted-foreground" />
              ) : recording.transcriptStatus === 'failed' ? (
                <AlertCircle className="h-4 w-4 text-destructive" />
              ) : (
                <Circle className="h-4 w-4 text-muted-foreground animate-pulse" />
              )}
              <span className={
                recording.transcriptStatus === 'ready' || recording.transcriptUrl 
                  ? "text-foreground" 
                  : recording.transcriptStatus === 'no_audio'
                    ? "text-muted-foreground"
                    : recording.transcriptStatus === 'failed'
                      ? "text-destructive"
                      : "text-muted-foreground"
              }>
                {recording.transcriptStatus === 'no_audio' 
                  ? "No Audio" 
                  : recording.transcriptStatus === 'failed' 
                    ? "Failed" 
                    : "Transcript"}
              </span>
            </div>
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

function RecordingsList({ recordings, isLoading, emptyMessage, onPlay }: { 
  recordings: Recording[], 
  isLoading: boolean,
  emptyMessage: string,
  onPlay: (recording: Recording) => void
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
        <RecordingCard key={recording.id} recording={recording} onPlay={onPlay} />
      ))}
    </div>
  );
}

type DeepgramWord = {
  word: string;
  start: number;
  end: number;
  confidence: number;
  punctuated_word?: string;
};

type DeepgramUtterance = {
  speaker: number;
  start: number;
  end: number;
  confidence: number;
  transcript: string;
  words?: DeepgramWord[];
};

type TranscriptSegment = {
  speaker: string;
  text: string;
  start: number;
  end: number;
  words?: DeepgramWord[];
};

function RecordingPlaybackDialog({ 
  recording: initialRecording, 
  open, 
  onClose 
}: { 
  recording: Recording | null; 
  open: boolean; 
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [transcript, setTranscript] = useState<TranscriptSegment[] | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isLoadingTranscript, setIsLoadingTranscript] = useState(false);
  const [freshVideoUrl, setFreshVideoUrl] = useState<string | null>(null);
  const [isLoadingVideo, setIsLoadingVideo] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [freshRecording, setFreshRecording] = useState<Recording | null>(null);

  // Use fresh recording data if available, otherwise use initial
  const recording = freshRecording || initialRecording;

  // Fetch fresh recording data and video URL when dialog opens
  useEffect(() => {
    if (open && initialRecording?.id) {
      setIsLoadingVideo(true);
      setVideoError(null);
      setFreshVideoUrl(null);
      setFreshRecording(null);
      
      // Fetch fresh recording data (includes updated transcript URL)
      fetch(`/api/recordings/${initialRecording.id}`)
        .then(res => {
          if (!res.ok) {
            throw new Error(`Failed to get recording: ${res.status}`);
          }
          return res.json();
        })
        .then(data => {
          // The API returns { recording, room } - transform to Recording type
          const updatedRecording: Recording = {
            ...data.recording,
            room: data.room,
          };
          setFreshRecording(updatedRecording);
        })
        .catch(err => {
          console.error('Failed to get fresh recording data:', err);
        });
      
      // Also fetch fresh video URL
      fetch(`/api/recordings/${initialRecording.id}/video-url`)
        .then(res => {
          if (!res.ok) {
            throw new Error(`Failed to get video URL: ${res.status}`);
          }
          return res.json();
        })
        .then(data => {
          setFreshVideoUrl(data.videoUrl);
          setIsLoadingVideo(false);
        })
        .catch(err => {
          console.error('Failed to get fresh video URL:', err);
          setVideoError('Could not load video. The recording may no longer be available.');
          setIsLoadingVideo(false);
        });
    } else {
      setFreshVideoUrl(null);
      setVideoError(null);
      setFreshRecording(null);
    }
  }, [open, initialRecording?.id]);

  // Parse VTT format transcript
  const parseVTT = (vttText: string): TranscriptSegment[] => {
    const segments: TranscriptSegment[] = [];
    const lines = vttText.split('\n');
    let currentSpeaker = 'Speaker';
    let currentText: string[] = [];
    let currentStart = 0;
    let currentEnd = 0;
    let inCue = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      
      // Check for timestamp line (format: 00:00:00.000 --> 00:00:05.000)
      if (line.includes('-->')) {
        const timestamps = line.split('-->').map(t => t.trim());
        currentStart = parseVTTTimestamp(timestamps[0]);
        currentEnd = parseVTTTimestamp(timestamps[1]);
        inCue = true;
      }
      // Check for speaker label (format: <v Speaker>text)
      else if (line.startsWith('<v ')) {
        const match = line.match(/<v\s+([^>]+)>(.+)/);
        if (match) {
          currentSpeaker = match[1];
          if (match[2]) {
            currentText.push(match[2]);
          }
        }
      }
      // Collect text content (accumulate all non-empty lines)
      else if (line && !line.startsWith('WEBVTT') && !line.match(/^\d+$/) && inCue) {
        // Check for inline speaker label (Speaker 0: text)
        if (line.includes(':') && currentText.length === 0) {
          const colonIndex = line.indexOf(':');
          const beforeColon = line.substring(0, colonIndex).trim();
          // Check if this looks like a speaker label (not a time or other format)
          if (beforeColon && !beforeColon.includes('.') && beforeColon.split(' ').length <= 3) {
            currentSpeaker = beforeColon;
            const afterColon = line.substring(colonIndex + 1).trim();
            if (afterColon) {
              currentText.push(afterColon);
            }
          } else {
            currentText.push(line);
          }
        } else {
          currentText.push(line);
        }
      }
      // Blank line = segment boundary
      else if (line === '' && currentText.length > 0) {
        segments.push({
          speaker: currentSpeaker,
          text: currentText.join(' '),
          start: currentStart,
          end: currentEnd,
        });
        currentText = [];
        currentSpeaker = 'Speaker';
        inCue = false;
      }
    }

    // Flush final segment if we have accumulated text
    if (currentText.length > 0) {
      segments.push({
        speaker: currentSpeaker,
        text: currentText.join(' '),
        start: currentStart,
        end: currentEnd,
      });
    }

    return segments;
  };

  // Convert VTT timestamp (HH:MM:SS.mmm) to seconds
  const parseVTTTimestamp = (timestamp: string): number => {
    const parts = timestamp.split(':');
    if (parts.length === 3) {
      const hours = parseInt(parts[0]);
      const minutes = parseInt(parts[1]);
      const seconds = parseFloat(parts[2]);
      return hours * 3600 + minutes * 60 + seconds;
    }
    return 0;
  };

  // Helper to parse transcript content (VTT or JSON format)
  const parseTranscriptContent = (content: string): TranscriptSegment[] => {
    let segments: TranscriptSegment[] = [];
    
    // Try to detect format - JSON starts with { or [
    const trimmedContent = content.trim();
    if (trimmedContent.startsWith('{') || trimmedContent.startsWith('[')) {
      // JSON format (Deepgram)
      try {
        const data = JSON.parse(content);
        
        // Check for utterances (speaker-segmented)
        if (data.utterances && Array.isArray(data.utterances)) {
          segments = data.utterances.map((utt: DeepgramUtterance, idx: number) => ({
            speaker: `Speaker ${utt.speaker ?? idx}`,
            text: utt.transcript,
            start: utt.start,
            end: utt.end,
            words: utt.words,
          }));
        }
        // Otherwise use words from alternatives
        else if (data.results?.channels?.[0]?.alternatives?.[0]?.words) {
          const words = data.results.channels[0].alternatives[0].words;
          
          // Group words into ~10 second segments for better UX
          const segmentDuration = 10;
          const tempSegments: TranscriptSegment[] = [];
          let currentSegment: DeepgramWord[] = [];
          let segmentStart = words[0]?.start || 0;
          
          words.forEach((word: DeepgramWord, idx: number) => {
            currentSegment.push(word);
            
            if (word.end - segmentStart >= segmentDuration || idx === words.length - 1) {
              tempSegments.push({
                speaker: 'Speaker',
                text: currentSegment.map((w: DeepgramWord) => w.punctuated_word || w.word).join(' '),
                start: currentSegment[0].start,
                end: currentSegment[currentSegment.length - 1].end,
                words: currentSegment,
              });
              currentSegment = [];
              segmentStart = words[idx + 1]?.start || 0;
            }
          });
          
          segments = tempSegments;
        }
      } catch (e) {
        console.error('Failed to parse JSON transcript:', e);
        // Fall back to VTT parsing
        segments = parseVTT(content);
      }
    } else {
      // VTT format
      segments = parseVTT(content);
    }
    
    return segments;
  };

  // Transcript status state for displaying appropriate messages
  const [transcriptStatus, setTranscriptStatus] = useState<'loading' | 'ready' | 'pending' | 'no_audio' | 'failed' | 'none'>('loading');
  const [transcriptMessage, setTranscriptMessage] = useState<string | null>(null);
  
  // Fetch transcript when dialog opens - prioritize locally stored content
  useEffect(() => {
    if (open && recording?.id) {
      setIsLoadingTranscript(true);
      setTranscriptStatus('loading');
      setTranscriptMessage(null);
      
      // Get transcript from API (may return content directly or URL)
      fetch(`/api/recordings/${recording.id}/transcript-url`)
        .then(res => {
          if (!res.ok) {
            if (res.status === 404) {
              return null;
            }
            throw new Error(`Failed to get transcript: ${res.status}`);
          }
          return res.json();
        })
        .then(async (data) => {
          if (!data) {
            // No transcript available yet
            setTranscript(null);
            setTranscriptStatus('none');
            setIsLoadingTranscript(false);
            return;
          }
          
          // Handle different status types
          if (data.status === 'no_audio') {
            setTranscript(null);
            setTranscriptStatus('no_audio');
            setTranscriptMessage(data.message || 'This recording has no audio to transcribe');
            setIsLoadingTranscript(false);
            return;
          }
          
          if (data.status === 'failed') {
            setTranscript(null);
            setTranscriptStatus('failed');
            setTranscriptMessage(data.message || 'Transcription failed');
            setIsLoadingTranscript(false);
            return;
          }
          
          if (data.status === 'pending') {
            setTranscript(null);
            setTranscriptStatus('pending');
            setTranscriptMessage(data.message || 'Transcript is being processed...');
            setIsLoadingTranscript(false);
            return;
          }
          
          let content: string | null = null;
          
          // Prefer locally stored content (never expires)
          if (data.transcriptContent) {
            content = data.transcriptContent;
          }
          // Fallback: fetch from URL if provided
          else if (data.transcriptUrl) {
            try {
              const res = await fetch(data.transcriptUrl);
              if (res.ok) {
                content = await res.text();
              }
            } catch (fetchError) {
              console.error('Failed to fetch transcript from URL:', fetchError);
            }
          }
          
          if (!content) {
            setTranscript(null);
            setTranscriptStatus('none');
            setIsLoadingTranscript(false);
            return;
          }
          
          // Parse the transcript content
          const segments = parseTranscriptContent(content);
          setTranscript(segments);
          setTranscriptStatus('ready');
          setIsLoadingTranscript(false);
        })
        .catch(err => {
          console.error('Failed to load transcript:', err);
          setTranscript(null);
          setTranscriptStatus('failed');
          setTranscriptMessage('Failed to load transcript');
          setIsLoadingTranscript(false);
        });
    } else {
      setTranscript(null);
      setTranscriptStatus('loading');
    }
  }, [open, recording?.id]);

  // Update current time as video plays
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handleTimeUpdate = () => {
      setCurrentTime(video.currentTime);
    };

    video.addEventListener('timeupdate', handleTimeUpdate);
    return () => video.removeEventListener('timeupdate', handleTimeUpdate);
  }, [open]);

  if (!recording) return null;

  const seekToTime = (time: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = time;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-6xl h-[90vh]">
        <DialogHeader>
          <DialogTitle>{recording.room?.name || "Recording"}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col lg:flex-row gap-4 h-full overflow-hidden">
          {/* Video Player */}
          <div className="lg:w-2/3 flex-shrink-0">
            {isLoadingVideo && (
              <div className="w-full h-[60vh] rounded-lg bg-black flex items-center justify-center">
                <div className="text-center text-white">
                  <RefreshCw className="h-8 w-8 animate-spin mx-auto mb-2" />
                  <p>Loading video...</p>
                </div>
              </div>
            )}
            {videoError && (
              <div className="w-full h-[60vh] rounded-lg bg-black flex items-center justify-center">
                <div className="text-center text-white">
                  <Video className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
                  <p className="text-red-400">{videoError}</p>
                </div>
              </div>
            )}
            {!isLoadingVideo && !videoError && freshVideoUrl && (
              <video
                ref={videoRef}
                src={freshVideoUrl}
                controls
                autoPlay
                className="w-full h-auto max-h-[60vh] rounded-lg bg-black"
                data-testid="video-player"
              >
                Your browser does not support the video tag.
              </video>
            )}
          </div>

          {/* Transcript Panel */}
          <div className="lg:w-1/3 flex flex-col border rounded-lg">
            <div className="p-4 border-b">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                <h3 className="font-semibold">Transcript</h3>
              </div>
            </div>
            <ScrollArea className="flex-1 p-4">
              {isLoadingTranscript && (
                <div className="space-y-3">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-5/6" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-4/5" />
                </div>
              )}
              {!isLoadingTranscript && transcriptStatus === 'no_audio' && (
                <div className="text-center py-8">
                  <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-3">
                    <VolumeX className="h-6 w-6 text-muted-foreground" />
                  </div>
                  <p className="text-sm font-medium text-muted-foreground mb-1">No Audio Detected</p>
                  <p className="text-xs text-muted-foreground">
                    {transcriptMessage || 'This recording has no voice content to transcribe.'}
                  </p>
                </div>
              )}
              {!isLoadingTranscript && transcriptStatus === 'failed' && (
                <div className="text-center py-8">
                  <div className="h-12 w-12 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-3">
                    <AlertCircle className="h-6 w-6 text-destructive" />
                  </div>
                  <p className="text-sm font-medium text-destructive mb-1">Transcription Failed</p>
                  <p className="text-xs text-muted-foreground">
                    {transcriptMessage || 'There was an error processing the transcript.'}
                  </p>
                </div>
              )}
              {!isLoadingTranscript && transcriptStatus === 'pending' && (
                <div className="text-center py-8">
                  <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-3">
                    <Clock className="h-6 w-6 text-primary animate-pulse" />
                  </div>
                  <p className="text-sm font-medium text-muted-foreground mb-1">Processing Transcript</p>
                  <p className="text-xs text-muted-foreground">
                    {transcriptMessage || 'The transcript is being generated. Please check back in a few minutes.'}
                  </p>
                </div>
              )}
              {!isLoadingTranscript && transcriptStatus === 'none' && (
                <div className="text-center py-8">
                  <p className="text-sm text-muted-foreground">
                    No transcript available for this recording.
                  </p>
                </div>
              )}
              {!isLoadingTranscript && transcriptStatus === 'ready' && transcript && transcript.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No transcript data found in the file.
                </p>
              )}
              {!isLoadingTranscript && transcript && transcript.length > 0 && (
                <div className="space-y-4">
                  {transcript.map((segment, idx) => {
                    const isActive = currentTime >= segment.start && currentTime <= segment.end;
                    return (
                      <div
                        key={idx}
                        className={`cursor-pointer p-2 rounded transition-colors ${
                          isActive ? 'bg-primary/10 border-l-2 border-primary' : 'hover:bg-muted/50'
                        }`}
                        onClick={() => seekToTime(segment.start)}
                        data-testid={`transcript-segment-${idx}`}
                      >
                        <div className="text-xs font-semibold text-muted-foreground mb-1">
                          {segment.speaker}
                        </div>
                        <div className="text-sm">
                          {segment.text}
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          {new Date(segment.start * 1000).toISOString().substr(11, 8)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </ScrollArea>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function RecordingsPage() {
  const { user } = useAuth();
  const { teams, selectedTeamId, handleTeamChange } = useTeam();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<"personal" | "team">("personal");
  const [selectedRecording, setSelectedRecording] = useState<Recording | null>(null);
  const [isPlaybackOpen, setIsPlaybackOpen] = useState(false);

  // Mutation to refresh recording status from Daily.co
  const refreshStatusMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/recordings/refresh-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) throw new Error("Failed to refresh status");
      return response.json();
    },
    onSuccess: (data) => {
      // Invalidate recordings queries to refresh the UI
      queryClient.invalidateQueries({ queryKey: ["/api/recordings"] });
      toast({
        title: "Status refreshed",
        description: data.message || "Recording statuses have been updated.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to refresh recording status. Please try again.",
        variant: "destructive",
      });
    },
  });

  // API returns { recording: Recording, room: Room }[] - we need to transform it
  type RecordingApiResponse = {
    recording: Omit<Recording, 'room'>;
    room: Recording['room'] | null;
  };

  // Fetch personal recordings
  const { data: personalRecordings = [], isLoading: isLoadingPersonal } = useQuery<Recording[]>({
    queryKey: ["/api/recordings", { type: "personal" }],
    queryFn: async () => {
      const response = await fetch("/api/recordings?type=personal");
      if (!response.ok) throw new Error("Failed to fetch personal recordings");
      const data: RecordingApiResponse[] = await response.json();
      // Transform the response to flatten recording with room
      return data.map(item => ({
        ...item.recording,
        room: item.room || undefined,
      }));
    },
  });

  // Fetch team recordings
  const { data: teamRecordings = [], isLoading: isLoadingTeam } = useQuery<Recording[]>({
    queryKey: ["/api/recordings", { type: "team" }],
    queryFn: async () => {
      const response = await fetch("/api/recordings?type=team");
      if (!response.ok) throw new Error("Failed to fetch team recordings");
      const data: RecordingApiResponse[] = await response.json();
      // Transform the response to flatten recording with room
      return data.map(item => ({
        ...item.recording,
        room: item.room || undefined,
      }));
    },
  });

  // Check if there are any processing recordings or recordings without transcripts
  const hasProcessingRecordings = [...personalRecordings, ...teamRecordings].some(
    r => r.status === 'processing'
  );
  const hasRecordingsWithoutTranscript = [...personalRecordings, ...teamRecordings].some(
    r => r.status === 'ready' && !r.transcriptUrl
  );
  const showRefreshButton = hasProcessingRecordings || hasRecordingsWithoutTranscript;

  const handlePlayRecording = (recording: Recording) => {
    setSelectedRecording(recording);
    setIsPlaybackOpen(true);
  };

  const handleClosePlayback = () => {
    setIsPlaybackOpen(false);
    setSelectedRecording(null);
  };

  // If a deep link points at a specific recording (?id=<id>) that lives in a
  // different org the user belongs to, auto-switch the active org so the list
  // can show it.
  const searchString = useSearch();
  const deepLinkRecordingId = new URLSearchParams(searchString).get('id');
  const recordingsLoaded = !isLoadingPersonal && !isLoadingTeam;
  const deepLinkRecordingMissing =
    !!deepLinkRecordingId &&
    recordingsLoaded &&
    !personalRecordings.some(r => r.id === deepLinkRecordingId) &&
    !teamRecordings.some(r => r.id === deepLinkRecordingId);
  useDeepLinkOrgSwitch({
    entityType: "recording",
    entityId: deepLinkRecordingId,
    hasError: deepLinkRecordingMissing,
  });

  return (
    <div className="flex h-screen bg-background">
      <Sidebar 
        user={user}
        teams={teams ?? []}
        selectedTeamId={selectedTeamId}
        onTeamChange={handleTeamChange}
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
        />
        <main className="flex-1 overflow-auto">
          <div className="max-w-7xl mx-auto p-6">
            {/* Header */}
            <div className="mb-8 flex items-start justify-between gap-4">
              <div>
                <h1 className="text-3xl font-bold text-foreground" data-testid="text-page-title">
                  My Recordings
                </h1>
                <p className="text-muted-foreground mt-1">
                  View and manage your video recordings
                </p>
              </div>
              {showRefreshButton && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => refreshStatusMutation.mutate()}
                  disabled={refreshStatusMutation.isPending}
                  data-testid="button-refresh-status"
                >
                  <RefreshCw className={`h-4 w-4 mr-2 ${refreshStatusMutation.isPending ? 'animate-spin' : ''}`} />
                  {refreshStatusMutation.isPending ? 'Checking...' : hasRecordingsWithoutTranscript && !hasProcessingRecordings ? 'Check Transcripts' : 'Check Status'}
                </Button>
              )}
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
                  onPlay={handlePlayRecording}
                />
              </TabsContent>

              <TabsContent value="team">
                <RecordingsList
                  recordings={teamRecordings}
                  isLoading={isLoadingTeam}
                  emptyMessage="Team recordings will appear here when you or your team members start recording in team rooms."
                  onPlay={handlePlayRecording}
                />
              </TabsContent>
            </Tabs>
          </div>
        </main>
      </div>

      {/* Playback Dialog */}
      <RecordingPlaybackDialog
        recording={selectedRecording}
        open={isPlaybackOpen}
        onClose={handleClosePlayback}
      />
    </div>
  );
}

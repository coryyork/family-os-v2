import { useEffect, useRef, useState } from "react";
import DailyIframe, { DailyCall, DailyEventObjectRecordingStarted, DailyEventObjectRecordingStopped } from "@daily-co/daily-js";
import { Button } from "@/components/ui/button";
import { Circle, Square } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface DailyVideoCallProps {
  roomUrl: string;
  roomId: string;
  onRecordingStateChange?: (isRecording: boolean, recordingId?: string) => void;
}

export function DailyVideoCall({ roomUrl, roomId, onRecordingStateChange }: DailyVideoCallProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const callObjectRef = useRef<DailyCall | null>(null);
  const currentRecordingIdRef = useRef<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isStartingRecording, setIsStartingRecording] = useState(false);
  const [isStoppingRecording, setIsStoppingRecording] = useState(false);
  const [currentRecordingId, setCurrentRecordingId] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (!containerRef.current) return;
    
    // Prevent duplicate instances
    if (callObjectRef.current) {
      console.log("Call object already exists, skipping creation");
      return;
    }

    console.log("Creating new Daily call object for room:", roomUrl);

    // Create Daily call object
    const callObject = DailyIframe.createFrame(containerRef.current, {
      iframeStyle: {
        width: "100%",
        height: "100%",
        border: "0",
      },
      showLeaveButton: true,
    });

    callObjectRef.current = callObject;

    // Join the room
    callObject.join({ url: roomUrl }).catch((error) => {
      console.error("Failed to join room:", error);
      toast({
        title: "Failed to join room",
        description: "Could not connect to the video call. Please try again.",
        variant: "destructive",
      });
    });

    // Listen for recording events - add detailed logging
    console.log("Setting up recording event listeners for room:", roomId);
    
    const handleRecordingStarted = async (event: DailyEventObjectRecordingStarted) => {
      console.log("🎬 Recording started event received:", JSON.stringify(event));
      setIsRecording(true);
      setIsStartingRecording(false);
      
      // Create recording record in database
      try {
        const response = await apiRequest("POST", "/api/recordings/create", {
          roomId,
          dailyRecordingId: event.recordingId || null,
        });
        currentRecordingIdRef.current = response.id;
        setCurrentRecordingId(response.id);
        onRecordingStateChange?.(true, response.id);
        
        toast({
          title: "Recording started",
          description: "The meeting is now being recorded.",
        });
      } catch (error) {
        console.error("Failed to create recording record:", error);
      }
    };

    const handleRecordingStopped = async (event: DailyEventObjectRecordingStopped) => {
      console.log("Recording stopped:", event);
      setIsRecording(false);
      setIsStoppingRecording(false);
      
      // Update recording record in database - use ref to get current value
      const recordingId = currentRecordingIdRef.current;
      if (recordingId) {
        try {
          await apiRequest("PATCH", `/api/recordings/${recordingId}/stop`, {});
          currentRecordingIdRef.current = null;
          setCurrentRecordingId(null);
          onRecordingStateChange?.(false);
          
          toast({
            title: "Recording stopped",
            description: "The recording has been saved.",
          });
        } catch (error) {
          console.error("Failed to update recording record:", error);
        }
      }
    };

    const handleRecordingError = (event: any) => {
      console.error("Recording error:", event);
      setIsRecording(false);
      setIsStartingRecording(false);
      setIsStoppingRecording(false);
      
      toast({
        title: "Recording error",
        description: event.errorMsg || "Failed to control recording",
        variant: "destructive",
      });
    };

    // Handle left-meeting to stop any in-progress recording
    const handleLeftMeeting = async () => {
      console.log("Left meeting - checking for in-progress recording");
      const recordingId = currentRecordingIdRef.current;
      if (recordingId) {
        console.log("Stopping recording on leave:", recordingId);
        try {
          await apiRequest("PATCH", `/api/recordings/${recordingId}/stop`, {});
          currentRecordingIdRef.current = null;
        } catch (error) {
          console.error("Failed to stop recording on leave:", error);
        }
      }
    };

    callObject.on("recording-started", handleRecordingStarted);
    callObject.on("recording-stopped", handleRecordingStopped);
    callObject.on("recording-error", handleRecordingError);
    callObject.on("left-meeting", handleLeftMeeting);

    // Cleanup
    return () => {
      console.log("Cleaning up Daily call object");
      // Stop any in-progress recording before cleanup
      const recordingId = currentRecordingIdRef.current;
      if (recordingId) {
        console.log("Stopping recording on cleanup:", recordingId);
        apiRequest("PATCH", `/api/recordings/${recordingId}/stop`, {}).catch(err => {
          console.error("Failed to stop recording on cleanup:", err);
        });
        currentRecordingIdRef.current = null;
      }
      callObject.off("recording-started", handleRecordingStarted);
      callObject.off("recording-stopped", handleRecordingStopped);
      callObject.off("recording-error", handleRecordingError);
      callObject.off("left-meeting", handleLeftMeeting);
      callObject.destroy();
      callObjectRef.current = null;
    };
  }, [roomUrl, roomId]);

  const handleStartRecording = async () => {
    if (!callObjectRef.current) return;
    
    setIsStartingRecording(true);
    console.log("🎬 Starting recording...");
    try {
      await callObjectRef.current.startRecording();
      console.log("🎬 startRecording() called successfully");
      
      // Also start transcription for the recording
      try {
        await callObjectRef.current.startTranscription();
        console.log("📝 startTranscription() called successfully");
      } catch (transcriptionError) {
        console.warn("⚠️ Could not start transcription:", transcriptionError);
      }
      
      // Create recording record immediately as a fallback
      // in case recording-started event doesn't fire
      setTimeout(async () => {
        if (!currentRecordingIdRef.current) {
          console.log("🎬 Recording-started event not received, creating record manually");
          try {
            const response = await apiRequest("POST", "/api/recordings/create", {
              roomId,
              dailyRecordingId: null,
            });
            currentRecordingIdRef.current = response.id;
            setCurrentRecordingId(response.id);
            setIsRecording(true);
            setIsStartingRecording(false);
            onRecordingStateChange?.(true, response.id);
            
            toast({
              title: "Recording started",
              description: "The meeting is now being recorded.",
            });
          } catch (error) {
            console.error("Failed to create recording record:", error);
          }
        }
      }, 3000);
    } catch (error) {
      console.error("Error starting recording:", error);
      setIsStartingRecording(false);
      toast({
        title: "Failed to start recording",
        description: "Could not start the recording. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleStopRecording = async () => {
    if (!callObjectRef.current) return;
    
    setIsStoppingRecording(true);
    try {
      // Stop transcription first
      try {
        await callObjectRef.current.stopTranscription();
        console.log("📝 stopTranscription() called successfully");
      } catch (transcriptionError) {
        console.warn("⚠️ Could not stop transcription:", transcriptionError);
      }
      
      await callObjectRef.current.stopRecording();
    } catch (error) {
      console.error("Error stopping recording:", error);
      setIsStoppingRecording(false);
      toast({
        title: "Failed to stop recording",
        description: "Could not stop the recording. Please try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" data-testid="daily-video-container" />
      
      {/* Recording Controls Overlay - Bottom on mobile, top-right on desktop */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 md:bottom-auto md:top-4 md:left-auto md:right-4 md:translate-x-0 z-10 flex items-center gap-2">
        {isRecording && (
          <div className="flex items-center gap-2 bg-red-500/90 px-3 py-2 rounded-lg shadow-lg" data-testid="recording-indicator">
            <Circle className="h-3 w-3 fill-white text-white animate-pulse" />
            <span className="text-sm font-medium text-white">Recording</span>
          </div>
        )}
        
        {!isRecording ? (
          <Button
            onClick={handleStartRecording}
            disabled={isStartingRecording}
            variant="default"
            size="sm"
            data-testid="button-start-recording"
            className="bg-white hover:bg-gray-100 text-gray-900 shadow-lg"
          >
            <Circle className="h-4 w-4 mr-2 fill-red-500 text-red-500" />
            {isStartingRecording ? "Starting..." : "Start Recording"}
          </Button>
        ) : (
          <Button
            onClick={handleStopRecording}
            disabled={isStoppingRecording}
            variant="destructive"
            size="sm"
            data-testid="button-stop-recording"
            className="shadow-lg"
          >
            <Square className="h-4 w-4 mr-2" />
            {isStoppingRecording ? "Stopping..." : "Stop Recording"}
          </Button>
        )}
      </div>
    </div>
  );
}

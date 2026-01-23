import { createContext, useContext, useState, useCallback, useRef, useEffect } from "react";
import DailyIframe, { DailyCall, DailyEventObjectRecordingStarted, DailyEventObjectRecordingStopped } from "@daily-co/daily-js";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface VideoCallState {
  isConnected: boolean;
  isConnecting: boolean;
  isMinimized: boolean;
  roomId: string | null;
  roomName: string | null;
  roomUrl: string | null;
  sessionId: string | null;
  userIdentity: { userId: string; userName: string } | null;
  participants: number;
  isRecording: boolean;
  isStartingRecording: boolean;
  isStoppingRecording: boolean;
  currentRecordingId: string | null;
  isZeroEnabled: boolean;
  isEnablingZero: boolean;
}

interface VideoCallContextType {
  state: VideoCallState;
  callObject: DailyCall | null;
  joinRoom: (roomId: string, roomUrl: string, roomName: string) => Promise<void>;
  leaveRoom: () => void;
  endMeeting: () => Promise<void>;
  minimize: () => void;
  maximize: () => void;
  toggleMinimize: () => void;
  setContainerRef: (ref: HTMLDivElement | null) => void;
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<void>;
  enableZeroAI: (enable: boolean) => Promise<void>;
}

const VideoCallContext = createContext<VideoCallContextType | null>(null);

export function VideoCallProvider({ children }: { children: React.ReactNode }) {
  const { toast } = useToast();
  const callObjectRef = useRef<DailyCall | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const floatingContainerRef = useRef<HTMLDivElement | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const joiningRoomIdRef = useRef<string | null>(null);
  const currentRoomIdRef = useRef<string | null>(null);
  const currentRecordingIdRef = useRef<string | null>(null);
  
  const [state, setState] = useState<VideoCallState>({
    isConnected: false,
    isConnecting: false,
    isMinimized: false,
    roomId: null,
    roomName: null,
    roomUrl: null,
    sessionId: null,
    userIdentity: null,
    participants: 0,
    isRecording: false,
    isStartingRecording: false,
    isStoppingRecording: false,
    currentRecordingId: null,
    isZeroEnabled: false,
    isEnablingZero: false,
  });

  const setContainerRef = useCallback((ref: HTMLDivElement | null) => {
    containerRef.current = ref;
  }, []);

  const cleanup = useCallback(() => {
    if (callObjectRef.current) {
      try {
        callObjectRef.current.destroy();
      } catch (err) {
        console.error("Error destroying call object:", err);
      }
      callObjectRef.current = null;
    }
    sessionIdRef.current = null;
    joiningRoomIdRef.current = null;
    currentRoomIdRef.current = null;
    currentRecordingIdRef.current = null;
    setState({
      isConnected: false,
      isConnecting: false,
      isMinimized: false,
      roomId: null,
      roomName: null,
      roomUrl: null,
      sessionId: null,
      userIdentity: null,
      participants: 0,
      isRecording: false,
      isStartingRecording: false,
      isStoppingRecording: false,
      currentRecordingId: null,
      isZeroEnabled: false,
      isEnablingZero: false,
    });
  }, []);

  const joinRoom = useCallback(async (roomId: string, roomUrl: string, roomName: string) => {
    // Guard against multiple join attempts - check if we're already joining any room
    if (joiningRoomIdRef.current) {
      console.log("Already joining a room, ignoring duplicate request");
      // If it's the same room, just maximize
      if (joiningRoomIdRef.current === roomId) {
        setState(prev => ({ ...prev, isMinimized: false }));
      }
      return;
    }
    
    // If we're already connected to this room, just maximize
    if (callObjectRef.current && currentRoomIdRef.current === roomId) {
      console.log("Already in this room, just maximizing");
      setState(prev => ({ ...prev, isMinimized: false }));
      return;
    }
    
    // If we have an active call to a different room, clean up first
    if (callObjectRef.current) {
      console.log("Switching rooms, cleaning up previous call");
      cleanup();
    }

    if (!containerRef.current) {
      toast({
        title: "Cannot start call",
        description: "Video container not ready. Please try again.",
        variant: "destructive",
      });
      return;
    }

    // Mark that we're joining this room
    joiningRoomIdRef.current = roomId;
    currentRoomIdRef.current = roomId;
    setState(prev => ({ ...prev, isConnecting: true, isMinimized: false, roomId, roomUrl, roomName }));

    // Wait for the next render cycle to ensure the container is properly sized/visible
    await new Promise(resolve => setTimeout(resolve, 100));

    try {
      const response = await apiRequest("POST", `/api/rooms/${roomId}/meeting-token`, {});
      const tokenResponse = await response.json();
      
      setState(prev => ({
        ...prev,
        userIdentity: {
          userId: tokenResponse.userId,
          userName: tokenResponse.userName,
        },
      }));

      // Log container info for debugging
      const container = containerRef.current;
      if (container) {
        const rect = container.getBoundingClientRect();
        console.log("Container dimensions:", { 
          width: rect.width, 
          height: rect.height, 
          top: rect.top, 
          left: rect.left,
          visible: rect.width > 0 && rect.height > 0
        });
      }

      const callObject = DailyIframe.createFrame(containerRef.current!, {
        iframeStyle: {
          position: "absolute",
          top: "0",
          left: "0",
          width: "100%",
          height: "100%",
          border: "0",
          zIndex: "1",
        },
        showLeaveButton: true,
        showFullscreenButton: true,
        showLocalVideo: true,
      });

      callObjectRef.current = callObject;

      // Note: We intentionally don't handle 'loaded' event to set isConnecting false
      // because 'loaded' fires when the iframe loads but BEFORE mic permissions are granted.
      // We wait for 'joined-meeting' to indicate the connection is complete.

      callObject.on('joined-meeting', async () => {
        // Clear the joining ref now that we've successfully joined
        joiningRoomIdRef.current = null;
        setState(prev => ({ ...prev, isConnected: true, isConnecting: false }));
        queryClient.invalidateQueries({ queryKey: ['/api/rooms/presence'] });

        try {
          const sessionResponse = await apiRequest("POST", `/api/rooms/${roomId}/start-session`, {});
          const sessionData = await sessionResponse.json();
          sessionIdRef.current = sessionData.sessionId;
          setState(prev => ({ ...prev, sessionId: sessionData.sessionId }));
        } catch (err) {
          console.error("Failed to start meeting session:", err);
        }
      });

      callObject.on('left-meeting', () => {
        queryClient.invalidateQueries({ queryKey: ['/api/rooms/presence'] });
        cleanup();
      });

      callObject.on('participant-joined', () => {
        const participants = Object.keys(callObject.participants() || {}).length;
        setState(prev => ({ ...prev, participants }));
      });

      callObject.on('participant-left', () => {
        const participants = Object.keys(callObject.participants() || {}).length;
        setState(prev => ({ ...prev, participants }));
      });

      // Recording event handlers
      callObject.on('recording-started', async (event: DailyEventObjectRecordingStarted) => {
        console.log("🎬 Recording started:", event);
        setState(prev => ({ ...prev, isRecording: true, isStartingRecording: false }));
        
        try {
          const recordingData = {
            roomId,
            dailyRecordingId: event.recordingId || null,
            startedAt: new Date().toISOString(),
          };
          const response = await apiRequest("POST", "/api/recordings/create", recordingData);
          const recording = await response.json();
          currentRecordingIdRef.current = recording.id;
          setState(prev => ({ ...prev, currentRecordingId: recording.id }));
          
          // Auto-enable Zero AI when recording starts (like the old DailyVideoCall component)
          const currentSessionId = sessionIdRef.current;
          const currentRoomId = currentRoomIdRef.current;
          if (currentSessionId) {
            console.log("🤖 Auto-enabling Zero AI for active recording...");
            try {
              await apiRequest("POST", `/api/meeting-sessions/${currentSessionId}/ai-assistant`, { enabled: true });
              // Force immediate refetch to update UI with AI enabled state (matches old behavior)
              if (currentRoomId) {
                await queryClient.refetchQueries({ queryKey: ['/api/rooms', currentRoomId, 'meeting-session'] });
              }
              setState(prev => ({ ...prev, isZeroEnabled: true }));
              console.log("✅ Zero AI auto-enabled for recording session");
            } catch (aiErr) {
              console.error("❌ Failed to auto-enable Zero AI:", aiErr);
            }
          }
          
          toast({
            title: "Recording started",
            description: "Your meeting is now being recorded. Zero AI is listening.",
          });
        } catch (error) {
          console.error("Failed to save recording:", error);
        }
      });

      callObject.on('recording-stopped', async (event: DailyEventObjectRecordingStopped) => {
        console.log("⏹️ Recording stopped:", event);
        setState(prev => ({ ...prev, isRecording: false, isStoppingRecording: false }));
        
        const recordingId = currentRecordingIdRef.current;
        if (recordingId) {
          try {
            await apiRequest("PATCH", `/api/recordings/${recordingId}/stop`, {});
            toast({
              title: "Recording stopped",
              description: "Your recording has been saved.",
            });
          } catch (error) {
            console.error("Failed to update recording:", error);
          }
        }
        currentRecordingIdRef.current = null;
        setState(prev => ({ ...prev, currentRecordingId: null }));
      });

      callObject.on('recording-error', (event: any) => {
        console.error("❌ Recording error:", event);
        setState(prev => ({ ...prev, isRecording: false, isStartingRecording: false, isStoppingRecording: false }));
        toast({
          title: "Recording error",
          description: event?.errorMsg || "There was an issue with the recording.",
          variant: "destructive",
        });
      });

      // Transcription event handlers for Zero AI
      callObject.on('transcription-message', async (event: any) => {
        const currentSessionId = sessionIdRef.current;
        if (!currentSessionId) {
          console.log("📝 No active session for transcript");
          return;
        }
        
        const { text, timestamp, rawResponse, participantId, is_final, user_name, user_id } = event;
        
        // Only process final transcripts
        if (!is_final && !text) {
          return;
        }
        
        const transcriptText = text || rawResponse?.text;
        if (!transcriptText || transcriptText.trim().length === 0) {
          return;
        }
        
        // Get speaker info from the event or fall back to current user
        const userIdentity = state.userIdentity;
        const speakerName = user_name || userIdentity?.userName || "Unknown";
        const speakerId = user_id || userIdentity?.userId;
        
        console.log(`📝 Received transcript [${speakerName}]:`, transcriptText.substring(0, 50) + "...");
        
        try {
          await apiRequest("POST", `/api/meeting-sessions/${currentSessionId}/transcript`, {
            text: transcriptText,
            timestamp: timestamp || Date.now(),
            userId: speakerId,
            userName: speakerName,
            participantId: participantId,
          });
        } catch (error) {
          console.error("❌ Failed to send transcript to backend:", error);
        }
      });

      callObject.on('transcription-started', (event: any) => {
        console.log("📝 Live transcription started - Zero AI will now process speech:", event);
        toast({
          title: "Live transcription active",
          description: "Zero AI is now listening to the conversation.",
        });
      });

      callObject.on('transcription-stopped', (event: any) => {
        console.log("📝 Transcription stopped:", event);
      });

      callObject.on('transcription-error', (event: any) => {
        console.error("❌ Transcription error:", event);
        console.warn("⚠️ Live transcription requires enabling in Daily.co dashboard. Zero AI will use batch transcription instead.");
      });

      // Handle app-message for transcription data from some providers
      callObject.on('app-message', async (event: any) => {
        if (event.data?.type === 'transcription' || event.data?.text) {
          const currentSessionId = sessionIdRef.current;
          if (!currentSessionId) return;
          
          const transcriptText = event.data.text || event.data.transcript;
          if (!transcriptText || transcriptText.trim().length === 0) return;
          
          // Get speaker info from the event or fall back to current user
          const userIdentity = state.userIdentity;
          const speakerName = event.data.user_name || userIdentity?.userName || "Unknown";
          const speakerId = event.data.user_id || userIdentity?.userId;
          
          try {
            await apiRequest("POST", `/api/meeting-sessions/${currentSessionId}/transcript`, {
              text: transcriptText,
              timestamp: event.data.timestamp || Date.now(),
              userId: speakerId,
              userName: speakerName,
              participantId: event.fromId,
            });
          } catch (error) {
            console.error("❌ Failed to send app-message transcript to backend:", error);
          }
        }
      });

      callObject.on('error', (event) => {
        console.error("Daily error:", event);
        toast({
          title: "Video call error",
          description: "There was an issue with the video call.",
          variant: "destructive",
        });
        cleanup();
      });

      // Add camera-error listener to catch permission issues
      callObject.on('camera-error', (event) => {
        console.error("Daily camera error:", event);
      });

      // Add access-state listener to track permission flow
      callObject.on('access-state', (event) => {
        console.log("Daily access state changed:", event);
      });

      // Add loading event
      callObject.on('loading', () => {
        console.log("Daily loading event fired");
      });

      // Add loaded event
      callObject.on('loaded', () => {
        console.log("Daily loaded event fired - iframe ready");
      });

      console.log("Calling join with URL:", roomUrl);
      await callObject.join({
        url: roomUrl,
        token: tokenResponse.token,
      });
      console.log("join() completed successfully");

    } catch (err) {
      console.error("Failed to join room:", err);
      toast({
        title: "Failed to join room",
        description: "Could not connect to the video call.",
        variant: "destructive",
      });
      cleanup();
    }
  }, [cleanup, toast]);

  const leaveRoom = useCallback(() => {
    if (callObjectRef.current) {
      callObjectRef.current.leave();
    }
    cleanup();
  }, [cleanup]);

  const endMeeting = useCallback(async () => {
    const roomId = currentRoomIdRef.current;
    if (!roomId) return;
    
    try {
      // Stop recording first if one is in progress
      if (callObjectRef.current && currentRecordingIdRef.current) {
        try {
          await callObjectRef.current.stopRecording();
          await apiRequest("PATCH", `/api/recordings/${currentRecordingIdRef.current}/stop`, {});
          setState(prev => ({ ...prev, isRecording: false, currentRecordingId: null }));
          currentRecordingIdRef.current = null;
        } catch (err) {
          console.error("Error stopping recording before ending meeting:", err);
        }
      }
      
      // End the meeting session
      await apiRequest("POST", `/api/rooms/${roomId}/end-session`);
      
      // Leave the call
      if (callObjectRef.current) {
        callObjectRef.current.leave();
      }
      
      toast({
        title: "Meeting ended",
        description: "The meeting has been ended and any active recording has been stopped.",
      });
      
      cleanup();
    } catch (error: any) {
      console.error("Failed to end meeting:", error);
      toast({
        title: "Failed to end meeting",
        description: error?.message || "Could not end the meeting. Please try again.",
        variant: "destructive",
      });
    }
  }, [cleanup, toast]);

  const minimize = useCallback(() => {
    setState(prev => ({ ...prev, isMinimized: true }));
  }, []);

  const maximize = useCallback(() => {
    setState(prev => ({ ...prev, isMinimized: false }));
  }, []);

  const toggleMinimize = useCallback(() => {
    setState(prev => ({ ...prev, isMinimized: !prev.isMinimized }));
  }, []);

  const startRecording = useCallback(async () => {
    if (!callObjectRef.current) return;
    
    setState(prev => ({ ...prev, isStartingRecording: true }));
    console.log("🎬 Starting recording...");
    try {
      await callObjectRef.current.startRecording();
      console.log("🎬 startRecording() called successfully");
      
      // Also try to start transcription for the recording
      try {
        await callObjectRef.current.startTranscription();
        console.log("📝 startTranscription() called successfully");
      } catch (transcriptionError) {
        console.warn("⚠️ Could not start transcription:", transcriptionError);
      }
    } catch (error) {
      console.error("Error starting recording:", error);
      setState(prev => ({ ...prev, isStartingRecording: false }));
      toast({
        title: "Failed to start recording",
        description: "Could not start the recording. Please try again.",
        variant: "destructive",
      });
    }
  }, [toast]);

  const stopRecording = useCallback(async () => {
    if (!callObjectRef.current) return;
    
    setState(prev => ({ ...prev, isStoppingRecording: true }));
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
      setState(prev => ({ ...prev, isStoppingRecording: false }));
      toast({
        title: "Failed to stop recording",
        description: "Could not stop the recording. Please try again.",
        variant: "destructive",
      });
    }
  }, [toast]);

  const enableZeroAI = useCallback(async (enable: boolean) => {
    const sessionId = sessionIdRef.current;
    if (!sessionId || !callObjectRef.current) {
      toast({
        title: "Cannot enable Zero AI",
        description: "You must be in an active meeting first.",
        variant: "destructive",
      });
      return;
    }

    setState(prev => ({ ...prev, isEnablingZero: true }));

    try {
      // Call backend to enable/disable AI assistant
      await apiRequest("POST", `/api/meeting-sessions/${sessionId}/ai-assistant`, {
        enabled: enable,
      });

      // Start or stop transcription based on enable state
      if (enable) {
        try {
          await callObjectRef.current.startTranscription();
          console.log("📝 Zero AI: startTranscription() called successfully");
        } catch (transcriptionError) {
          console.warn("⚠️ Could not start transcription for Zero AI:", transcriptionError);
          // Continue anyway - batch transcription may be available
        }
      } else {
        try {
          await callObjectRef.current.stopTranscription();
          console.log("📝 Zero AI: stopTranscription() called successfully");
        } catch (transcriptionError) {
          console.warn("⚠️ Could not stop transcription:", transcriptionError);
        }
      }

      setState(prev => ({ ...prev, isZeroEnabled: enable, isEnablingZero: false }));
      
      toast({
        title: enable ? "Zero AI enabled" : "Zero AI disabled",
        description: enable 
          ? "Zero is now listening to the conversation and will suggest action items."
          : "Zero has stopped listening.",
      });
    } catch (error) {
      console.error("Failed to toggle Zero AI:", error);
      setState(prev => ({ ...prev, isEnablingZero: false }));
      toast({
        title: "Failed to toggle Zero AI",
        description: "Could not change Zero AI state. Please try again.",
        variant: "destructive",
      });
    }
  }, [toast]);

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  return (
    <VideoCallContext.Provider
      value={{
        state,
        callObject: callObjectRef.current,
        joinRoom,
        leaveRoom,
        endMeeting,
        minimize,
        maximize,
        toggleMinimize,
        setContainerRef,
        startRecording,
        stopRecording,
        enableZeroAI,
      }}
    >
      {children}
    </VideoCallContext.Provider>
  );
}

export function useVideoCall() {
  const context = useContext(VideoCallContext);
  if (!context) {
    throw new Error("useVideoCall must be used within a VideoCallProvider");
  }
  return context;
}

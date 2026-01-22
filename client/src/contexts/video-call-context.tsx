import { createContext, useContext, useState, useCallback, useRef, useEffect } from "react";
import DailyIframe, { DailyCall } from "@daily-co/daily-js";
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
}

interface VideoCallContextType {
  state: VideoCallState;
  callObject: DailyCall | null;
  joinRoom: (roomId: string, roomUrl: string, roomName: string) => Promise<void>;
  leaveRoom: () => void;
  minimize: () => void;
  maximize: () => void;
  toggleMinimize: () => void;
  setContainerRef: (ref: HTMLDivElement | null) => void;
}

const VideoCallContext = createContext<VideoCallContextType | null>(null);

export function VideoCallProvider({ children }: { children: React.ReactNode }) {
  const { toast } = useToast();
  const callObjectRef = useRef<DailyCall | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const floatingContainerRef = useRef<HTMLDivElement | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  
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
    });
  }, []);

  const joinRoom = useCallback(async (roomId: string, roomUrl: string, roomName: string) => {
    if (callObjectRef.current) {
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

    setState(prev => ({ ...prev, isConnecting: true, roomId, roomUrl, roomName }));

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

      const callObject = DailyIframe.createFrame(containerRef.current, {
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

      callObject.on('loaded', () => {
        setState(prev => ({ ...prev, isConnecting: false }));
      });

      callObject.on('joined-meeting', async () => {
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

      callObject.on('error', (event) => {
        console.error("Daily error:", event);
        toast({
          title: "Video call error",
          description: "There was an issue with the video call.",
          variant: "destructive",
        });
        cleanup();
      });

      await callObject.preAuth({
        url: roomUrl,
        token: tokenResponse.token,
      });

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

  const minimize = useCallback(() => {
    setState(prev => ({ ...prev, isMinimized: true }));
  }, []);

  const maximize = useCallback(() => {
    setState(prev => ({ ...prev, isMinimized: false }));
  }, []);

  const toggleMinimize = useCallback(() => {
    setState(prev => ({ ...prev, isMinimized: !prev.isMinimized }));
  }, []);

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
        minimize,
        maximize,
        toggleMinimize,
        setContainerRef,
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

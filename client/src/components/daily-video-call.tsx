import { useEffect, useRef, useState, useCallback } from "react";
import DailyIframe, { DailyCall, DailyEventObjectRecordingStarted, DailyEventObjectRecordingStopped } from "@daily-co/daily-js";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Circle, Square, Bot, Loader2, Sparkles, Check, X, ChevronRight, AlertTriangle, Lightbulb, ListTodo, MessageSquare, Mic, MicOff, Brain, Zap, PhoneOff, Maximize, Minimize, User, CalendarIcon, Volume2 } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useQuery, useMutation } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { usePresence, ZeroPresenceState } from "@/hooks/use-presence";
import { format, addDays, addWeeks } from "date-fns";

interface TeamMember {
  id: string;
  name: string;
  email?: string;
}

type ZeroState = 'idle' | 'listening' | 'thinking' | 'suggesting';

function ZeroParticipantTile({ 
  isEnabled, 
  hasPendingSuggestions,
  onTogglePanel,
  wsState 
}: { 
  isEnabled: boolean;
  hasPendingSuggestions: boolean;
  onTogglePanel: () => void;
  wsState?: ZeroPresenceState;
}) {
  const [localState, setLocalState] = useState<ZeroState>('idle');
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; initialX: number; initialY: number } | null>(null);
  
  // Use WebSocket state if available, otherwise fall back to local state
  const zeroState: ZeroState = wsState?.state || localState;
  
  useEffect(() => {
    // Only run local state cycling if no WebSocket state is available
    if (wsState) return;
    
    if (!isEnabled) {
      setLocalState('idle');
      return;
    }
    
    if (hasPendingSuggestions) {
      setLocalState('suggesting');
      return;
    }
    
    const cycleInterval = setInterval(() => {
      setLocalState(prev => {
        if (prev === 'listening') return Math.random() > 0.7 ? 'thinking' : 'listening';
        if (prev === 'thinking') return 'listening';
        return 'listening';
      });
    }, 3000);
    
    setLocalState('listening');
    return () => clearInterval(cycleInterval);
  }, [isEnabled, hasPendingSuggestions, wsState]);

  const getStateConfig = () => {
    switch (zeroState) {
      case 'listening':
        return {
          icon: <Mic className="h-5 w-5" />,
          label: 'Listening',
          color: 'from-blue-500 to-cyan-500',
          pulse: true,
        };
      case 'thinking':
        return {
          icon: <Brain className="h-5 w-5" />,
          label: 'Thinking',
          color: 'from-purple-500 to-pink-500',
          pulse: true,
        };
      case 'suggesting':
        return {
          icon: <Zap className="h-5 w-5" />,
          label: 'New Suggestion!',
          color: 'from-amber-500 to-orange-500',
          pulse: true,
        };
      default:
        return {
          icon: <Bot className="h-5 w-5" />,
          label: 'Zero AI',
          color: 'from-gray-500 to-gray-600',
          pulse: false,
        };
    }
  };

  const config = getStateConfig();

  const handleDragStart = (clientX: number, clientY: number) => {
    dragRef.current = {
      startX: clientX,
      startY: clientY,
      initialX: position.x,
      initialY: position.y,
    };
    setIsDragging(true);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    handleDragStart(e.clientX, e.clientY);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    handleDragStart(touch.clientX, touch.clientY);
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      const deltaX = e.clientX - dragRef.current.startX;
      const deltaY = e.clientY - dragRef.current.startY;
      setPosition({
        x: dragRef.current.initialX + deltaX,
        y: dragRef.current.initialY + deltaY,
      });
    };

    const handleMouseUp = () => {
      if (dragRef.current) {
        const deltaX = Math.abs(position.x - dragRef.current.initialX);
        const deltaY = Math.abs(position.y - dragRef.current.initialY);
        if (deltaX < 5 && deltaY < 5) {
          onTogglePanel();
        }
        dragRef.current = null;
        setIsDragging(false);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!dragRef.current || !e.touches[0]) return;
      const deltaX = e.touches[0].clientX - dragRef.current.startX;
      const deltaY = e.touches[0].clientY - dragRef.current.startY;
      setPosition({
        x: dragRef.current.initialX + deltaX,
        y: dragRef.current.initialY + deltaY,
      });
    };

    const handleTouchEnd = () => {
      if (dragRef.current) {
        const deltaX = Math.abs(position.x - dragRef.current.initialX);
        const deltaY = Math.abs(position.y - dragRef.current.initialY);
        if (deltaX < 5 && deltaY < 5) {
          onTogglePanel();
        }
        dragRef.current = null;
        setIsDragging(false);
      }
    };

    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      window.addEventListener('touchmove', handleTouchMove);
      window.addEventListener('touchend', handleTouchEnd);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
    };
  }, [isDragging, position, onTogglePanel]);

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            style={{ transform: `translate(${position.x}px, ${position.y}px)` }}
            className={`absolute top-16 sm:top-20 right-2 sm:right-4 z-10 ${isDragging ? 'cursor-grabbing' : 'cursor-grab'} select-none touch-none`}
            onMouseDown={handleMouseDown}
            onTouchStart={handleTouchStart}
            data-testid="zero-participant-tile"
          >
            <div className={`relative w-12 h-12 sm:w-16 sm:h-16 rounded-xl bg-gradient-to-br ${config.color} shadow-lg flex items-center justify-center`}>
              {config.pulse && (
                <motion.div
                  className="absolute inset-0 rounded-xl bg-white"
                  initial={{ opacity: 0.3 }}
                  animate={{ opacity: 0, scale: 1.2 }}
                  transition={{ duration: 1.5, repeat: Infinity }}
                />
              )}
              <div className="relative z-10 text-white">
                {config.icon}
              </div>
              {hasPendingSuggestions && (
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  className="absolute -top-1 -right-1 w-4 h-4 sm:w-5 sm:h-5 bg-red-500 rounded-full flex items-center justify-center text-white text-[10px] sm:text-xs font-bold shadow-lg"
                >
                  !
                </motion.div>
              )}
            </div>
            <div className="mt-1 text-center">
              <p className="text-[10px] sm:text-xs font-medium text-white drop-shadow-lg">Zero</p>
              <p className="text-[8px] sm:text-[10px] text-white/80 drop-shadow-md hidden sm:block">{config.label}</p>
            </div>
          </motion.div>
        </TooltipTrigger>
        <TooltipContent side="left">
          <p>Click to open AI panel</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

interface DailyVideoCallProps {
  roomUrl: string;
  roomId: string;
  onRecordingStateChange?: (isRecording: boolean, recordingId?: string) => void;
}

interface MeetingTokenResponse {
  token: string;
  roomUrl: string;
  roomName: string;
  userName: string;
  userId: string;
  isOwner: boolean;
}

interface MeetingSession {
  id: string;
  roomId: string;
  dailyRoomName: string;
  isActive: boolean;
  aiAssistantEnabled: boolean;
  roomTeamId?: string | null;
}

interface AISuggestion {
  id: string;
  sessionId: string;
  type: 'todo' | 'issue' | 'insight' | 'follow_up' | 'decision';
  title: string;
  description?: string;
  suggestedAssigneeName?: string;
  status: 'pending' | 'accepted' | 'rejected' | 'modified';
  priority?: string;
  confidence: number;
  createdAt: string;
}

export function DailyVideoCall({ roomUrl, roomId, onRecordingStateChange }: DailyVideoCallProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const callObjectRef = useRef<DailyCall | null>(null);
  const currentRecordingIdRef = useRef<string | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const userIdentityRef = useRef<{ id: string; userName: string } | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isStartingRecording, setIsStartingRecording] = useState(false);
  const [isStoppingRecording, setIsStoppingRecording] = useState(false);
  const [currentRecordingId, setCurrentRecordingId] = useState<string | null>(null);
  const [isJoining, setIsJoining] = useState(true);
  const [userIdentity, setUserIdentity] = useState<{ userId: string; userName: string } | null>(null);
  const [showAIPanel, setShowAIPanel] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [editedTitles, setEditedTitles] = useState<Record<string, string>>({});
  const [selectedAssignees, setSelectedAssignees] = useState<Record<string, string>>({});
  const [selectedDueDates, setSelectedDueDates] = useState<Record<string, Date | undefined>>({});
  const [showEndMeetingDialog, setShowEndMeetingDialog] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [suggestionPanelPosition, setSuggestionPanelPosition] = useState({ x: 0, y: 0 });
  const [isSuggestionDragging, setIsSuggestionDragging] = useState(false);
  const [isNoiseCancellationEnabled, setIsNoiseCancellationEnabled] = useState(false);
  const [isTogglingNoiseCancellation, setIsTogglingNoiseCancellation] = useState(false);
  const suggestionDragRef = useRef<{ startX: number; startY: number; initialX: number; initialY: number } | null>(null);
  const mainContainerRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  const { zeroPresence } = usePresence();

  const { data: session } = useQuery<MeetingSession>({
    queryKey: ['/api/rooms', roomId, 'meeting-session'],
    enabled: !isJoining && !!roomId,
    refetchInterval: 10000,
  });

  useEffect(() => {
    if (session?.id) {
      setSessionId(session.id);
      sessionIdRef.current = session.id;
    }
  }, [session?.id]);

  const { data: suggestions = [] } = useQuery<AISuggestion[]>({
    queryKey: ['/api/meeting-sessions', sessionId, 'suggestions'],
    enabled: !!sessionId && session?.aiAssistantEnabled,
    refetchInterval: 5000,
  });

  // Fetch team members for the room's team (when available)
  // roomTeamId === null means personal room, roomTeamId === undefined means still loading
  const hasRoomTeamId = session?.roomTeamId !== undefined && session?.roomTeamId !== null;
  const isPersonalRoom = session?.roomTeamId === null;
  
  const { data: teamMembers = [], isLoading: teamMembersLoading } = useQuery<TeamMember[]>({
    queryKey: ['/api/teams', session?.roomTeamId, 'members'],
    enabled: showAIPanel && hasRoomTeamId,
  });

  // Fetch company users only for personal rooms (roomTeamId explicitly null)
  const { data: companyUsers = [], isLoading: companyUsersLoading } = useQuery<TeamMember[]>({
    queryKey: ['/api/companies/users'],
    enabled: showAIPanel && isPersonalRoom,
  });

  // Determine available assignees based on room type
  // If roomTeamId is undefined (not yet loaded), treat as loading
  const availableAssignees = hasRoomTeamId ? teamMembers : (isPersonalRoom ? companyUsers : []);
  const isAssigneesLoading = !session || session.roomTeamId === undefined || 
    (hasRoomTeamId ? teamMembersLoading : companyUsersLoading);

  const toggleAIMutation = useMutation({
    mutationFn: async (enabled: boolean) => {
      if (!sessionId) return { aiAssistantEnabled: enabled };
      return apiRequest("POST", `/api/meeting-sessions/${sessionId}/ai-assistant`, { enabled });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/rooms', roomId, 'meeting-session'] });
      const newState = (data as any)?.aiAssistantEnabled;
      toast({
        title: newState ? "Zero AI enabled" : "Zero AI disabled",
        description: newState 
          ? "Zero is now listening and will suggest action items" 
          : "AI assistant is now off",
      });
    }
  });

  const acceptSuggestionMutation = useMutation({
    mutationFn: async ({ suggestionId, modifiedTitle, assigneeId, dueDate }: { 
      suggestionId: string; 
      modifiedTitle?: string;
      assigneeId?: string;
      dueDate?: string;
    }) => {
      return apiRequest("POST", `/api/meeting-suggestions/${suggestionId}/accept`, { 
        modifiedTitle: modifiedTitle || undefined,
        assigneeId: assigneeId || undefined,
        dueDate: dueDate || undefined,
      });
    },
    onSuccess: (data: any, variables) => {
      queryClient.invalidateQueries({ queryKey: ['/api/meeting-sessions', sessionId, 'suggestions'] });
      // Clear the edited state after success
      setEditedTitles(prev => {
        const updated = { ...prev };
        delete updated[variables.suggestionId];
        return updated;
      });
      setSelectedAssignees(prev => {
        const updated = { ...prev };
        delete updated[variables.suggestionId];
        return updated;
      });
      setSelectedDueDates(prev => {
        const updated = { ...prev };
        delete updated[variables.suggestionId];
        return updated;
      });
      const itemType = data?.type === 'todo' ? 'to-do' : data?.type === 'issue' ? 'issue' : 'item';
      toast({
        title: `${itemType.charAt(0).toUpperCase() + itemType.slice(1)} created`,
        description: "Added to Family OS",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to create item",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const rejectSuggestionMutation = useMutation({
    mutationFn: async ({ suggestionId }: { suggestionId: string }) => {
      return apiRequest("POST", `/api/meeting-suggestions/${suggestionId}/reject`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/meeting-sessions', sessionId, 'suggestions'] });
    }
  });

  const endMeetingMutation = useMutation({
    mutationFn: async () => {
      // Stop recording first if one is in progress
      if (isRecording && callObjectRef.current && currentRecordingIdRef.current) {
        try {
          await callObjectRef.current.stopRecording();
          await apiRequest("POST", `/api/recordings/${currentRecordingIdRef.current}/stop`);
          setIsRecording(false);
          setCurrentRecordingId(null);
          currentRecordingIdRef.current = null;
          onRecordingStateChange?.(false);
        } catch (err) {
          console.error("Error stopping recording before ending meeting:", err);
        }
      }
      return apiRequest("POST", `/api/rooms/${roomId}/end-session`);
    },
    onSuccess: () => {
      // Clear local suggestions and close the panel
      queryClient.invalidateQueries({ queryKey: ['/api/meeting-sessions', sessionId, 'suggestions'] });
      setShowAIPanel(false);
      setShowEndMeetingDialog(false);
      
      // Leave the call
      if (callObjectRef.current) {
        callObjectRef.current.leave();
      }
      
      toast({
        title: "Meeting ended",
        description: "The meeting has been ended and any active recording has been stopped.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to end meeting",
        description: error?.message || "Could not end the meeting. Please try again.",
        variant: "destructive",
      });
    }
  });

  const pendingSuggestions = suggestions.filter(s => s.status === 'pending');
  const recentSuggestion = pendingSuggestions[0];

  const getSuggestionIcon = (type: AISuggestion['type']) => {
    switch (type) {
      case 'todo': return <ListTodo className="h-4 w-4" />;
      case 'issue': return <AlertTriangle className="h-4 w-4" />;
      case 'insight': return <Lightbulb className="h-4 w-4" />;
      case 'follow_up': return <MessageSquare className="h-4 w-4" />;
      case 'decision': return <Check className="h-4 w-4" />;
      default: return <Sparkles className="h-4 w-4" />;
    }
  };

  const getSuggestionColor = (type: AISuggestion['type']) => {
    switch (type) {
      case 'todo': return 'bg-blue-500';
      case 'issue': return 'bg-red-500';
      case 'insight': return 'bg-yellow-500';
      case 'follow_up': return 'bg-purple-500';
      case 'decision': return 'bg-green-500';
      default: return 'bg-gray-500';
    }
  };

  useEffect(() => {
    if (!containerRef.current) return;
    
    // Prevent duplicate instances
    if (callObjectRef.current) {
      console.log("Call object already exists, skipping creation");
      return;
    }

    console.log("Creating new Daily call object for room:", roomUrl);

    // Fetch meeting token first, then create frame with token in URL
    const initializeWithToken = async () => {
      try {
        setIsJoining(true);
        const response = await apiRequest("POST", `/api/rooms/${roomId}/meeting-token`, {});
        const tokenResponse: MeetingTokenResponse = await response.json();
        
        // Store user identity for AI features
        setUserIdentity({
          userId: tokenResponse.userId,
          userName: tokenResponse.userName,
        });
        userIdentityRef.current = {
          id: tokenResponse.userId,
          userName: tokenResponse.userName,
        };
        
        console.log(`🎫 Creating frame for ${tokenResponse.userName} (${tokenResponse.userId})`);
        
        console.log("🔗 Room URL:", roomUrl);
        console.log("🎫 Token length:", tokenResponse.token.length);
        
        // Create Daily prebuilt frame without URL first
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
        console.log("✅ Daily frame created");
        
        // Listen for events - keep isJoining true until iframe loads
        callObject.on('loaded', () => {
          console.log("📦 Daily iframe loaded - hiding loading overlay");
          setIsJoining(false);
        });
        
        callObject.on('joining-meeting', () => {
          console.log("🔄 User clicked join - connecting to meeting...");
        });
        
        callObject.on('joined-meeting', async () => {
          console.log("✅ User joined the meeting");
          setIsJoining(false);
          
          // Force immediate refresh of room presence data so the rooms page updates
          queryClient.invalidateQueries({ queryKey: ['/api/rooms/presence'] });
          
          // Reset noise cancellation state on join (it defaults to off)
          setIsNoiseCancellationEnabled(false);
          
          // Start/join a live meeting session for Zero AI
          try {
            console.log("🎬 Starting live meeting session for room:", roomId);
            const response = await apiRequest("POST", `/api/rooms/${roomId}/start-session`, {});
            const sessionData = await response.json();
            console.log("✅ Meeting session started:", sessionData.sessionId);
            setSessionId(sessionData.sessionId);
            sessionIdRef.current = sessionData.sessionId;
            
            // Force immediate refetch to get full session data with AI state
            await queryClient.refetchQueries({ queryKey: ['/api/rooms', roomId, 'meeting-session'] });
          } catch (err) {
            console.error("❌ Failed to start meeting session:", err);
          }
        });
        
        // Listen for input settings updates to sync noise cancellation state
        callObject.on('input-settings-updated', (event: any) => {
          console.log("🔊 Input settings updated:", event);
          const processorType = event?.audio?.processor?.type;
          setIsNoiseCancellationEnabled(processorType === 'noise-cancellation');
        });

        callObject.on('left-meeting', async () => {
          console.log("👋 Left meeting");
          
          // Reset noise cancellation state
          setIsNoiseCancellationEnabled(false);
          
          // Note: We don't end the session here because other participants may still be in the meeting.
          // The session stays active until explicitly ended (e.g., when recording stops or last participant leaves).
          // Just clear local session reference for this client.
          setSessionId(null);
          sessionIdRef.current = null;
          
          // Invalidate meeting session query for this client
          queryClient.invalidateQueries({ queryKey: ['/api/rooms', roomId, 'meeting-session'] });
          
          // Force immediate refresh of room presence data so the rooms page updates
          // This helps ensure the "LIVE" indicator disappears quickly when users leave
          queryClient.invalidateQueries({ queryKey: ['/api/rooms/presence'] });
          
          // Also refetch after a short delay to catch any Daily.co API lag
          setTimeout(() => {
            queryClient.invalidateQueries({ queryKey: ['/api/rooms/presence'] });
          }, 2000);
        });
        
        callObject.on('error', (event) => {
          console.error("❌ Daily error:", event);
          setIsJoining(false);
          toast({
            title: "Video call error",
            description: "There was an issue with the video call. Please try again.",
            variant: "destructive",
          });
        });
        
        // Setup recording event listeners
        setupRecordingListeners(callObject);
        
        // Now call preAuth to validate and load the prejoin UI
        console.log("🔐 Calling preAuth to load prejoin...");
        callObject.preAuth({
          url: roomUrl,
          token: tokenResponse.token,
        }).then(() => {
          console.log("✅ preAuth completed - prejoin UI should be visible");
        }).catch((err: Error) => {
          console.error("❌ preAuth failed:", err);
          // If preAuth fails, try direct join as fallback
          console.log("🔄 Trying direct join as fallback...");
          callObject.join({
            url: roomUrl,
            token: tokenResponse.token,
          }).catch((joinErr: Error) => {
            console.error("❌ Join also failed:", joinErr);
            setIsJoining(false);
          });
        });
        
      } catch (error) {
        console.error("Failed to initialize meeting:", error);
        setIsJoining(false);
        
        // Fallback: create frame without token
        try {
          const callObject = DailyIframe.createFrame(containerRef.current!, {
            iframeStyle: {
              width: "100%",
              height: "100%",
              border: "0",
            },
            showLeaveButton: true,
            url: roomUrl,
          });
          
          callObjectRef.current = callObject;
          setupRecordingListeners(callObject);
          
          console.log("✅ Created frame without token (fallback)");
        } catch (createError) {
          console.error("Failed to create frame:", createError);
          toast({
            title: "Failed to start video call",
            description: "Could not connect to the video call. Please try again.",
            variant: "destructive",
          });
        }
      }
    };
    
    // Define recording event handlers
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
        const recordingData = await response.json();
        currentRecordingIdRef.current = recordingData.id;
        setCurrentRecordingId(recordingData.id);
        onRecordingStateChange?.(true, recordingData.id);
        
        // Auto-enable Zero AI when recording starts (if we have a session)
        const currentSessionId = sessionIdRef.current;
        if (currentSessionId) {
          console.log("🤖 Auto-enabling Zero AI for active recording...");
          try {
            await apiRequest("POST", `/api/meeting-sessions/${currentSessionId}/ai-assistant`, { enabled: true });
            // Force immediate refetch to update UI with AI enabled state
            await queryClient.refetchQueries({ queryKey: ['/api/rooms', roomId, 'meeting-session'] });
            console.log("✅ Zero AI auto-enabled");
          } catch (aiErr) {
            console.error("❌ Failed to auto-enable Zero AI:", aiErr);
          }
        }
        
        toast({
          title: "Recording started",
          description: "The meeting is now being recorded. Zero AI is listening.",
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
    
    // Handler for live transcription messages from Daily.co
    const handleTranscriptionMessage = async (event: any) => {
      const currentSessionId = sessionIdRef.current;
      if (!currentSessionId) {
        return; // No active session
      }
      
      // Daily.co transcription-message event contains the transcript text
      const { text, timestamp, rawResponse, participantId, is_final } = event;
      
      // Only process final transcripts (not interim)
      if (!is_final && !text) {
        return;
      }
      
      const transcriptText = text || rawResponse?.text;
      if (!transcriptText || transcriptText.trim().length === 0) {
        return;
      }
      
      console.log("📝 Received transcript:", transcriptText.substring(0, 50) + "...");
      
      try {
        // Send transcript to backend for AI processing
        await apiRequest("POST", `/api/meeting-sessions/${currentSessionId}/transcript`, {
          text: transcriptText,
          timestamp: timestamp || Date.now(),
          userId: userIdentityRef.current?.id,
          userName: userIdentityRef.current?.userName || "Unknown",
          participantId: participantId,
        });
      } catch (error) {
        console.error("❌ Failed to send transcript to backend:", error);
      }
    };
    
    // Handler for app-message which may contain transcription data
    const handleAppMessage = async (event: any) => {
      // Some transcription providers send data via app-message
      if (event.data?.type === 'transcription' || event.data?.text) {
        await handleTranscriptionMessage({
          text: event.data.text || event.data.transcript,
          timestamp: event.data.timestamp || Date.now(),
          participantId: event.fromId,
          is_final: event.data.is_final ?? true,
        });
      }
    };
    
    const setupRecordingListeners = (callObject: DailyCall) => {
      // Listen for recording events - add detailed logging
      console.log("Setting up recording event listeners for room:", roomId);
      
      callObject.on('recording-started', handleRecordingStarted);
      callObject.on('recording-stopped', handleRecordingStopped);
      callObject.on('recording-error', handleRecordingError);
      
      // Listen for transcription events
      callObject.on('transcription-message', handleTranscriptionMessage);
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
        // Transcription may not be enabled on Daily.co domain
        console.warn("⚠️ Live transcription requires enabling in Daily.co dashboard. Zero AI will use batch transcription instead.");
      });
      
      // Also listen for app-message in case transcription comes that way
      callObject.on('app-message', handleAppMessage);
      
      // Handle left-meeting to stop any in-progress recording
      callObject.on('left-meeting', async () => {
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
        
        // Force refresh room presence when leaving (in case the first listener didn't fire)
        queryClient.invalidateQueries({ queryKey: ['/api/rooms/presence'] });
      });
    };

    initializeWithToken();

    // Cleanup
    return () => {
      console.log("Cleaning up Daily call object");
      const callObj = callObjectRef.current;
      if (callObj) {
        // Stop any in-progress recording before cleanup
        const recordingId = currentRecordingIdRef.current;
        if (recordingId) {
          console.log("Stopping recording on cleanup:", recordingId);
          apiRequest("PATCH", `/api/recordings/${recordingId}/stop`, {}).catch(err => {
            console.error("Failed to stop recording on cleanup:", err);
          });
          currentRecordingIdRef.current = null;
        }
        callObj.destroy();
        callObjectRef.current = null;
      }
    };
  }, [roomUrl, roomId]);

  const handleToggleNoiseCancellation = async () => {
    if (!callObjectRef.current || isJoining) {
      toast({
        title: "Please wait",
        description: "Join the call first before toggling noise cancellation",
      });
      return;
    }
    
    setIsTogglingNoiseCancellation(true);
    try {
      const newState = !isNoiseCancellationEnabled;
      
      // Daily.co Krisp noise cancellation API
      // https://docs.daily.co/reference/daily-js/instance-methods/update-input-settings
      await callObjectRef.current.updateInputSettings({
        audio: {
          processor: {
            type: newState ? "noise-cancellation" : "none"
          }
        }
      });
      
      setIsNoiseCancellationEnabled(newState);
      toast({
        title: newState ? "Noise cancellation enabled" : "Noise cancellation disabled",
        description: newState 
          ? "Background noise will be filtered from your microphone" 
          : "Audio processing returned to normal",
      });
    } catch (error: any) {
      console.error("Failed to toggle noise cancellation:", error);
      
      // Handle specific error cases
      const errorMessage = error?.message || error?.type || "Unknown error";
      if (errorMessage.includes("not-supported") || errorMessage.includes("unsupported")) {
        toast({
          title: "Not supported",
          description: "Noise cancellation is not available in your browser. Try using Chrome, Edge, or Firefox.",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Failed to toggle noise cancellation",
          description: "This feature may require a supported browser (Chrome, Edge, Firefox, Safari)",
          variant: "destructive",
        });
      }
    } finally {
      setIsTogglingNoiseCancellation(false);
    }
  };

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
      
      // Recording will be created when recording-started event fires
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

  // Fullscreen toggle handler
  const toggleFullscreen = useCallback(async () => {
    if (!mainContainerRef.current) return;

    try {
      if (!document.fullscreenElement) {
        await mainContainerRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (error) {
      console.error("Fullscreen error:", error);
      toast({
        title: "Fullscreen unavailable",
        description: "Your browser doesn't support fullscreen mode for this element.",
        variant: "destructive",
      });
    }
  }, [toast]);

  // Listen for fullscreen change events (e.g., user presses Escape)
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  // Suggestion panel drag handlers
  const handleSuggestionDragStart = (clientX: number, clientY: number) => {
    suggestionDragRef.current = {
      startX: clientX,
      startY: clientY,
      initialX: suggestionPanelPosition.x,
      initialY: suggestionPanelPosition.y,
    };
    setIsSuggestionDragging(true);
  };

  const handleSuggestionDragMove = (clientX: number, clientY: number) => {
    if (!suggestionDragRef.current) return;
    const deltaX = clientX - suggestionDragRef.current.startX;
    const deltaY = clientY - suggestionDragRef.current.startY;
    setSuggestionPanelPosition({
      x: suggestionDragRef.current.initialX + deltaX,
      y: suggestionDragRef.current.initialY + deltaY,
    });
  };

  const handleSuggestionDragEnd = () => {
    suggestionDragRef.current = null;
    setIsSuggestionDragging(false);
  };

  const handleSuggestionMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    handleSuggestionDragStart(e.clientX, e.clientY);
  };

  const handleSuggestionTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    handleSuggestionDragStart(touch.clientX, touch.clientY);
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isSuggestionDragging) {
        handleSuggestionDragMove(e.clientX, e.clientY);
      }
    };

    const handleMouseUp = () => {
      if (isSuggestionDragging) {
        handleSuggestionDragEnd();
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (isSuggestionDragging && e.touches[0]) {
        handleSuggestionDragMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const handleTouchEnd = () => {
      if (isSuggestionDragging) {
        handleSuggestionDragEnd();
      }
    };

    if (isSuggestionDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      window.addEventListener('touchmove', handleTouchMove);
      window.addEventListener('touchend', handleTouchEnd);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
    };
  }, [isSuggestionDragging, suggestionPanelPosition]);

  return (
    <div ref={mainContainerRef} className="relative w-full h-full bg-gray-900">
      <div ref={containerRef} className="absolute inset-0" data-testid="daily-video-container" />
      
      {/* Loading overlay when joining */}
      {isJoining && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/80 z-20">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <span className="text-sm text-muted-foreground">Connecting to meeting...</span>
          </div>
        </div>
      )}
      
      {/* User Identity Badge - Shows who you're joining as */}
      {userIdentity && !isJoining && (
        <div className="absolute top-2 sm:top-4 left-2 sm:left-4 z-10">
          <div className="flex items-center gap-1 sm:gap-2 bg-black/50 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full text-white text-[10px] sm:text-xs">
            <span className="hidden sm:inline">Joined as:</span>
            <span className="font-medium truncate max-w-[100px] sm:max-w-none">{userIdentity.userName}</span>
          </div>
        </div>
      )}

      {/* Fullscreen Toggle Button */}
      {!isJoining && (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleFullscreen}
                className="absolute top-2 sm:top-4 right-2 sm:right-4 z-10 bg-black/50 hover:bg-black/70 text-white h-8 w-8 sm:h-9 sm:w-9"
                data-testid="button-toggle-fullscreen"
              >
                {isFullscreen ? (
                  <Minimize className="h-4 w-4 sm:h-5 sm:w-5" />
                ) : (
                  <Maximize className="h-4 w-4 sm:h-5 sm:w-5" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              <p>{isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}

      {/* Zero AI Participant Tile - Shows when AI is enabled */}
      <AnimatePresence>
        {!isJoining && sessionId && session?.aiAssistantEnabled && !showAIPanel && (
          <ZeroParticipantTile
            isEnabled={session?.aiAssistantEnabled || false}
            hasPendingSuggestions={pendingSuggestions.length > 0}
            onTogglePanel={() => setShowAIPanel(true)}
            wsState={sessionId ? zeroPresence.get(sessionId) : undefined}
          />
        )}
      </AnimatePresence>

      {/* Zero AI Button - Summon the AI assistant */}
      {!isJoining && sessionId && !session?.aiAssistantEnabled && (
        <div className="absolute bottom-16 sm:bottom-20 right-2 sm:right-4 z-10">
          <Button
            onClick={() => setShowAIPanel(!showAIPanel)}
            variant={showAIPanel ? "default" : "outline"}
            size="sm"
            className={`shadow-lg text-xs sm:text-sm ${showAIPanel ? 'bg-primary' : 'bg-white hover:bg-gray-100 text-gray-900'}`}
            data-testid="button-toggle-ai"
          >
            <Bot className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
            <span className="hidden sm:inline">Zero AI</span>
            <span className="sm:hidden">AI</span>
            {pendingSuggestions.length > 0 && (
              <Badge variant="destructive" className="ml-1 sm:ml-2 h-4 w-4 sm:h-5 sm:w-5 p-0 flex items-center justify-center text-[10px] sm:text-xs">
                {pendingSuggestions.length}
              </Badge>
            )}
          </Button>
        </div>
      )}

      {/* AI Suggestions Panel */}
      <AnimatePresence>
        {showAIPanel && sessionId && (
          <motion.div
            initial={{ opacity: 0, y: '100%' }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: '100%' }}
            className="fixed sm:absolute inset-x-0 bottom-0 sm:inset-auto sm:top-16 sm:right-2 md:right-4 sm:bottom-24 w-full sm:w-72 md:w-80 max-h-[70vh] sm:max-h-none z-20 sm:z-10"
          >
            <Card className="h-full flex flex-col bg-background/95 backdrop-blur shadow-xl border-2 rounded-b-none sm:rounded-b-lg rounded-t-2xl sm:rounded-t-lg">
              <CardHeader className="pb-2 px-3 sm:px-6 pt-3 sm:pt-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-gradient-to-br ${session?.aiAssistantEnabled ? 'from-blue-500 to-cyan-500' : 'from-gray-400 to-gray-500'} flex items-center justify-center`}>
                      <Bot className="h-3 w-3 sm:h-4 sm:w-4 text-white" />
                    </div>
                    <div>
                      <CardTitle className="text-xs sm:text-sm">Zero</CardTitle>
                      <p className="text-[9px] sm:text-[10px] text-foreground/60">AI Assistant</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant={session?.aiAssistantEnabled ? "default" : "outline"}
                      size="sm"
                      onClick={() => toggleAIMutation.mutate(!session?.aiAssistantEnabled)}
                      disabled={toggleAIMutation.isPending}
                      className="h-6 sm:h-7 text-[10px] sm:text-xs px-2 sm:px-3"
                      data-testid="button-toggle-ai-listening"
                    >
                      {toggleAIMutation.isPending ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : session?.aiAssistantEnabled ? (
                        <>
                          <Sparkles className="h-3 w-3 mr-1" />
                          <span className="hidden sm:inline">Active</span>
                          <span className="sm:hidden">On</span>
                        </>
                      ) : (
                        "Enable"
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowAIPanel(false)}
                      className="h-6 w-6 sm:h-7 sm:w-7 p-0"
                      data-testid="button-close-ai-panel"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                {!session?.aiAssistantEnabled && (
                  <p className="text-[10px] sm:text-xs text-foreground/70 mt-1">
                    Enable Zero to listen and suggest action items during your meeting.
                  </p>
                )}
              </CardHeader>
              <CardContent className="flex-1 overflow-hidden pt-0 px-3 sm:px-6">
                {session?.aiAssistantEnabled ? (
                  <ScrollArea className="h-full">
                    <div className="space-y-2">
                      {suggestions.filter(s => s.status !== 'rejected').length === 0 ? (
                        <div className="text-center py-6 sm:py-8 text-foreground/70 text-xs sm:text-sm">
                          <Sparkles className="h-6 w-6 sm:h-8 sm:w-8 mx-auto mb-2 opacity-50" />
                          <p>Zero is listening...</p>
                          <p className="text-[10px] sm:text-xs mt-1">Suggestions will appear here</p>
                        </div>
                      ) : (
                        suggestions.filter(s => s.status !== 'rejected').map((suggestion) => (
                          <motion.div
                            key={suggestion.id}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, x: -100 }}
                            className={`rounded-xl border-2 shadow-sm overflow-hidden transition-all ${
                              suggestion.status === 'pending' 
                                ? 'bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-700 hover:border-primary/50' 
                                : 'bg-green-50 dark:bg-green-950/30 border-green-300 dark:border-green-700'
                            }`}
                          >
                            {/* Header with type icon and badges */}
                            <div className={`px-4 py-2.5 flex items-center justify-between ${getSuggestionColor(suggestion.type)}`}>
                              <div className="flex items-center gap-2">
                                <div className="text-white">
                                  {getSuggestionIcon(suggestion.type)}
                                </div>
                                <span className="text-white font-medium text-sm capitalize">
                                  {suggestion.type.replace('_', ' ')}
                                </span>
                              </div>
                              {suggestion.priority && (
                                <Badge variant="secondary" className="text-xs bg-white/20 text-white border-white/30">
                                  {suggestion.priority}
                                </Badge>
                              )}
                            </div>
                            
                            {/* Content */}
                            <div className="p-4">
                              {suggestion.status === 'pending' ? (
                                <input
                                  type="text"
                                  value={editedTitles[suggestion.id] ?? suggestion.title}
                                  onChange={(e) => setEditedTitles(prev => ({ ...prev, [suggestion.id]: e.target.value }))}
                                  className="font-semibold text-base w-full bg-transparent border-b-2 border-dashed border-gray-300 dark:border-zinc-600 focus:border-primary focus:outline-none py-1 text-foreground"
                                  data-testid={`input-suggestion-title-${suggestion.id}`}
                                />
                              ) : (
                                <p className="font-semibold text-base text-foreground">{suggestion.title}</p>
                              )}
                              
                              {suggestion.description && (
                                <p className="text-sm text-muted-foreground mt-2 leading-relaxed line-clamp-2">
                                  {suggestion.description}
                                </p>
                              )}
                              
                              {suggestion.suggestedAssigneeName && !selectedAssignees[suggestion.id] && (
                                <p className="text-xs text-muted-foreground mt-2 flex items-center gap-1">
                                  <User className="h-3 w-3" />
                                  Suggested for: <span className="font-medium">{suggestion.suggestedAssigneeName}</span>
                                </p>
                              )}
                              
                              {/* Assignment and Due Date Controls for Todos */}
                              {suggestion.status === 'pending' && suggestion.type === 'todo' && (
                                <div className="mt-4 pt-3 border-t border-gray-100 dark:border-zinc-800">
                                  <div className="grid grid-cols-2 gap-2">
                                    {/* Assignee Select */}
                                    <div>
                                      <label className="text-xs text-muted-foreground mb-1 block">Assign to</label>
                                      <Select
                                        value={selectedAssignees[suggestion.id] || ""}
                                        onValueChange={(value) => setSelectedAssignees(prev => ({ 
                                          ...prev, 
                                          [suggestion.id]: value === "unassigned" ? "" : value 
                                        }))}
                                        disabled={isAssigneesLoading}
                                      >
                                        <SelectTrigger className="h-8 text-xs">
                                          {isAssigneesLoading ? (
                                            <span className="text-muted-foreground">Loading...</span>
                                          ) : (
                                            <SelectValue placeholder="Select person" />
                                          )}
                                        </SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="unassigned">Unassigned</SelectItem>
                                          {availableAssignees.map((member) => (
                                            <SelectItem key={member.id} value={member.id}>
                                              {member.name}
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    </div>
                                    
                                    {/* Due Date Picker with Quick Options */}
                                    <div>
                                      <label className="text-xs text-muted-foreground mb-1 block">Due date</label>
                                      <Popover>
                                        <PopoverTrigger asChild>
                                          <Button
                                            variant="outline"
                                            className="h-8 w-full justify-start text-xs font-normal"
                                          >
                                            <CalendarIcon className="mr-1.5 h-3 w-3" />
                                            {selectedDueDates[suggestion.id] 
                                              ? format(selectedDueDates[suggestion.id]!, 'MMM d') 
                                              : "Set date"}
                                          </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-auto p-0" align="start">
                                          <div className="p-2 border-b space-y-1">
                                            <Button
                                              variant="ghost"
                                              size="sm"
                                              className="w-full justify-start text-xs h-7"
                                              onClick={() => setSelectedDueDates(prev => ({ 
                                                ...prev, 
                                                [suggestion.id]: new Date() 
                                              }))}
                                            >
                                              Today
                                            </Button>
                                            <Button
                                              variant="ghost"
                                              size="sm"
                                              className="w-full justify-start text-xs h-7"
                                              onClick={() => setSelectedDueDates(prev => ({ 
                                                ...prev, 
                                                [suggestion.id]: addDays(new Date(), 1) 
                                              }))}
                                            >
                                              Tomorrow
                                            </Button>
                                            <Button
                                              variant="ghost"
                                              size="sm"
                                              className="w-full justify-start text-xs h-7"
                                              onClick={() => setSelectedDueDates(prev => ({ 
                                                ...prev, 
                                                [suggestion.id]: addWeeks(new Date(), 1) 
                                              }))}
                                            >
                                              Next week
                                            </Button>
                                          </div>
                                          <Calendar
                                            mode="single"
                                            selected={selectedDueDates[suggestion.id]}
                                            onSelect={(date) => setSelectedDueDates(prev => ({ 
                                              ...prev, 
                                              [suggestion.id]: date 
                                            }))}
                                            initialFocus
                                          />
                                        </PopoverContent>
                                      </Popover>
                                    </div>
                                  </div>
                                </div>
                              )}
                              
                              {/* Assignee Select for Issues (no due date) */}
                              {suggestion.status === 'pending' && suggestion.type === 'issue' && (
                                <div className="mt-4 pt-3 border-t border-gray-100 dark:border-zinc-800">
                                  <div>
                                    <label className="text-xs text-muted-foreground mb-1 block">Assign to</label>
                                    <Select
                                      value={selectedAssignees[suggestion.id] || ""}
                                      onValueChange={(value) => setSelectedAssignees(prev => ({ 
                                        ...prev, 
                                        [suggestion.id]: value === "unassigned" ? "" : value 
                                      }))}
                                      disabled={isAssigneesLoading}
                                    >
                                      <SelectTrigger className="h-8 text-xs">
                                        {isAssigneesLoading ? (
                                          <span className="text-muted-foreground">Loading...</span>
                                        ) : (
                                          <SelectValue placeholder="Select person" />
                                        )}
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="unassigned">Unassigned</SelectItem>
                                        {availableAssignees.map((member) => (
                                          <SelectItem key={member.id} value={member.id}>
                                            {member.name}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                </div>
                              )}
                            </div>
                            
                            {/* Action Buttons */}
                            {suggestion.status === 'pending' && (
                              <div className="px-4 py-3 bg-gray-50 dark:bg-zinc-800/50 flex justify-between items-center border-t border-gray-100 dark:border-zinc-800">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 text-xs text-muted-foreground hover:text-destructive"
                                  onClick={() => rejectSuggestionMutation.mutate({ suggestionId: suggestion.id })}
                                  disabled={rejectSuggestionMutation.isPending || acceptSuggestionMutation.isPending}
                                  data-testid={`button-reject-suggestion-${suggestion.id}`}
                                >
                                  <X className="h-3.5 w-3.5 mr-1" />
                                  Dismiss
                                </Button>
                                <Button
                                  size="sm"
                                  className="h-8 text-xs bg-primary hover:bg-primary/90"
                                  onClick={() => acceptSuggestionMutation.mutate({ 
                                    suggestionId: suggestion.id,
                                    modifiedTitle: editedTitles[suggestion.id] || undefined,
                                    assigneeId: selectedAssignees[suggestion.id] || undefined,
                                    dueDate: selectedDueDates[suggestion.id]?.toISOString() || undefined,
                                  })}
                                  disabled={acceptSuggestionMutation.isPending || rejectSuggestionMutation.isPending}
                                  data-testid={`button-accept-suggestion-${suggestion.id}`}
                                >
                                  {acceptSuggestionMutation.isPending ? (
                                    <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                                  ) : (
                                    <Check className="h-3.5 w-3.5 mr-1" />
                                  )}
                                  Add to Family OS
                                </Button>
                              </div>
                            )}
                            
                            {suggestion.status === 'accepted' && (
                              <div className="px-4 py-3 bg-green-100 dark:bg-green-900/30 flex justify-center">
                                <Badge className="text-xs bg-green-600 text-white">
                                  <Check className="h-3 w-3 mr-1" />
                                  Added to Family OS
                                </Badge>
                              </div>
                            )}
                          </motion.div>
                        ))
                      )}
                    </div>
                  </ScrollArea>
                ) : (
                  <div className="text-center py-8 text-foreground/70 text-sm">
                    <Bot className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    <p>Click "Enable" to start</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pop-up notification for new suggestions - Draggable */}
      <AnimatePresence>
        {recentSuggestion && !showAIPanel && session?.aiAssistantEnabled && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 50, scale: 0.9 }}
            style={{ transform: `translate(${suggestionPanelPosition.x}px, ${suggestionPanelPosition.y}px)` }}
            className={`absolute bottom-36 sm:bottom-32 left-2 right-16 sm:left-4 sm:right-20 md:left-auto md:right-24 md:w-80 z-10 ${isSuggestionDragging ? 'cursor-grabbing' : 'cursor-grab'} select-none touch-none`}
            onMouseDown={handleSuggestionMouseDown}
            onTouchStart={handleSuggestionTouchStart}
          >
            <Card className="bg-white dark:bg-zinc-900 shadow-2xl border-2 border-orange-500 ring-2 ring-orange-500/30">
              <CardContent className="p-2 sm:p-4">
                <div className="flex items-start gap-2 sm:gap-3">
                  <div className={`p-1.5 sm:p-2 rounded-lg ${getSuggestionColor(recentSuggestion.type)} text-white flex-shrink-0 shadow-md`}>
                    {getSuggestionIcon(recentSuggestion.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1 sm:gap-1.5">
                      <Sparkles className="h-3 w-3 sm:h-4 sm:w-4 text-orange-500" />
                      <span className="text-xs sm:text-sm text-orange-600 dark:text-orange-400 font-semibold">Zero suggests</span>
                    </div>
                    <p className="font-medium text-sm sm:text-base mt-1 line-clamp-2 text-gray-900 dark:text-gray-100">{recentSuggestion.title}</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 w-7 sm:h-8 sm:w-8 p-0 flex-shrink-0 border-orange-500 text-orange-500 hover:bg-orange-50 dark:hover:bg-orange-950"
                    onClick={(e) => { e.stopPropagation(); setShowAIPanel(true); }}
                    onMouseDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    data-testid="button-view-suggestion"
                  >
                    <ChevronRight className="h-4 w-4 sm:h-5 sm:w-5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
      
      {/* Recording Controls Overlay - Above Daily.co controls on mobile, top-left on desktop */}
      <div className="absolute bottom-24 left-1/2 -translate-x-1/2 md:bottom-auto md:top-12 md:left-4 md:right-auto md:translate-x-0 z-10 flex items-center gap-2">
        {isRecording && (
          <div className="flex items-center gap-2 bg-red-500/90 px-3 py-2 rounded-lg shadow-lg" data-testid="recording-indicator">
            <Circle className="h-3 w-3 fill-white text-white animate-pulse" />
            <span className="text-sm font-medium text-white">Recording</span>
          </div>
        )}
        
        {!isRecording ? (
          <Button
            onClick={handleStartRecording}
            disabled={isStartingRecording || isJoining}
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
        
        {/* Noise Cancellation Toggle */}
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                onClick={handleToggleNoiseCancellation}
                disabled={isTogglingNoiseCancellation || isJoining}
                variant="outline"
                size="sm"
                data-testid="button-noise-cancellation"
                className={`shadow-lg ${
                  isNoiseCancellationEnabled 
                    ? "bg-blue-500 hover:bg-blue-600 text-white border-blue-500" 
                    : "bg-white hover:bg-gray-100 text-gray-900"
                }`}
              >
                {isTogglingNoiseCancellation ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Volume2 className="h-4 w-4 mr-2" />
                )}
                {isNoiseCancellationEnabled ? "Noise Off" : "Noise Cancel"}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>{isNoiseCancellationEnabled ? "Disable noise cancellation" : "Enable AI noise cancellation to filter background sounds"}</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
        
        {/* End Meeting Button */}
        <Button
          onClick={() => setShowEndMeetingDialog(true)}
          disabled={endMeetingMutation.isPending || isJoining}
          variant="outline"
          size="sm"
          data-testid="button-end-meeting"
          className="bg-white hover:bg-red-50 text-red-600 border-red-300 hover:border-red-400 shadow-lg"
        >
          <PhoneOff className="h-4 w-4 mr-2" />
          End Meeting
        </Button>
      </div>

      {/* End Meeting Confirmation Dialog */}
      <AlertDialog open={showEndMeetingDialog} onOpenChange={setShowEndMeetingDialog}>
        <AlertDialogContent data-testid="dialog-end-meeting">
          <AlertDialogHeader>
            <AlertDialogTitle>End this meeting?</AlertDialogTitle>
            <AlertDialogDescription>
              This will end the meeting for everyone and clear all pending AI suggestions. 
              Use "Leave" in the video controls if you just want to leave without ending the meeting.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-end-meeting">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => endMeetingMutation.mutate()}
              disabled={endMeetingMutation.isPending}
              className="bg-red-600 hover:bg-red-700"
              data-testid="button-confirm-end-meeting"
            >
              {endMeetingMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Ending...
                </>
              ) : (
                <>
                  <PhoneOff className="h-4 w-4 mr-2" />
                  End Meeting
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

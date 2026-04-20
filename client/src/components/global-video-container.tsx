import { useEffect, useRef, useState } from "react";
import { useVideoCall } from "@/contexts/video-call-context";
import { usePresence, ZeroPresenceState } from "@/hooks/use-presence";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { 
  Minimize2, 
  PhoneOff, 
  Video,
  Users,
  Maximize2,
  Circle,
  Square,
  Loader2,
  Bot,
  Mic,
  Brain,
  Zap,
  Sparkles,
  ChevronRight,
  AlertCircle,
  CheckCircle2,
  Target,
  Lightbulb
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { MeetingAIPanel } from "@/components/meeting-ai-panel";

interface AISuggestion {
  id: string;
  sessionId: string;
  type: 'todo' | 'issue' | 'insight' | 'follow_up' | 'decision';
  title: string;
  description?: string;
  suggestedAssigneeName?: string;
  status: 'pending' | 'accepted' | 'rejected' | 'modified';
  priority?: string;
  createdAt: string;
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
  
  const zeroState: ZeroState = wsState?.state || localState;
  
  useEffect(() => {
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

  const handleDragMove = (clientX: number, clientY: number) => {
    if (!dragRef.current) return;
    const deltaX = clientX - dragRef.current.startX;
    const deltaY = clientY - dragRef.current.startY;
    setPosition({
      x: dragRef.current.initialX + deltaX,
      y: dragRef.current.initialY + deltaY,
    });
  };

  const handleDragEnd = () => {
    if (dragRef.current) {
      const deltaX = Math.abs(position.x - dragRef.current.initialX);
      const deltaY = Math.abs(position.y - dragRef.current.initialY);
      if (deltaX < 5 && deltaY < 5) {
        onTogglePanel();
      }
    }
    dragRef.current = null;
    setIsDragging(false);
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
    const handleMouseMove = (e: MouseEvent) => handleDragMove(e.clientX, e.clientY);
    const handleMouseUp = () => handleDragEnd();
    const handleTouchMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      handleDragMove(touch.clientX, touch.clientY);
    };
    const handleTouchEnd = () => handleDragEnd();

    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.addEventListener('touchmove', handleTouchMove);
      document.addEventListener('touchend', handleTouchEnd);
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
    };
  }, [isDragging]);

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <motion.div
            className="absolute bottom-4 right-4 cursor-pointer select-none touch-none z-20"
            style={{
              transform: `translate(${position.x}px, ${position.y}px)`,
            }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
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

function getSuggestionIcon(type: string) {
  switch (type) {
    case 'todo':
      return <CheckCircle2 className="h-4 w-4" />;
    case 'issue':
      return <AlertCircle className="h-4 w-4" />;
    case 'insight':
      return <Lightbulb className="h-4 w-4" />;
    case 'follow_up':
      return <Target className="h-4 w-4" />;
    case 'decision':
      return <CheckCircle2 className="h-4 w-4" />;
    default:
      return <Sparkles className="h-4 w-4" />;
  }
}

function getSuggestionColor(type: string) {
  switch (type) {
    case 'todo':
      return 'bg-blue-500';
    case 'issue':
      return 'bg-red-500';
    case 'insight':
      return 'bg-yellow-500';
    case 'follow_up':
      return 'bg-purple-500';
    case 'decision':
      return 'bg-green-500';
    default:
      return 'bg-orange-500';
  }
}

export function GlobalVideoContainer() {
  const { state, setContainerRef, leaveRoom, endMeeting, minimize, maximize, startRecording, stopRecording, enableZeroAI } = useVideoCall();
  const { zeroPresence } = usePresence();
  const containerRef = useRef<HTMLDivElement>(null);
  const [showAIPanel, setShowAIPanel] = useState(false);
  const [dismissedSuggestionId, setDismissedSuggestionId] = useState<string | null>(null);

  // Extract Zero presence for current session from the Map
  const sessionZeroPresence = state.sessionId ? zeroPresence.get(state.sessionId) : undefined;
  
  // Check if Zero is active - either from local state or WebSocket presence
  const isZeroActive = state.isZeroEnabled || sessionZeroPresence?.isPresent === true;

  const { data: suggestions = [] } = useQuery<AISuggestion[]>({
    queryKey: ['/api/meeting-sessions', state.sessionId, 'suggestions'],
    enabled: !!state.sessionId && isZeroActive,
    refetchInterval: 5000,
  });

  const pendingSuggestions = suggestions.filter(s => s.status === 'pending');
  const hasPendingSuggestions = pendingSuggestions.length > 0;
  const recentSuggestion = pendingSuggestions.find(s => s.id !== dismissedSuggestionId);

  // Reset dismissed state when new suggestions arrive
  useEffect(() => {
    if (pendingSuggestions.length > 0) {
      const hasNewSuggestion = pendingSuggestions.some(s => s.id !== dismissedSuggestionId);
      if (!hasNewSuggestion && dismissedSuggestionId) {
        // All suggestions were dismissed, but if there's a new one that's different, show it
        const newestSuggestion = pendingSuggestions[0];
        if (newestSuggestion && newestSuggestion.id !== dismissedSuggestionId) {
          setDismissedSuggestionId(null);
        }
      }
    }
  }, [pendingSuggestions, dismissedSuggestionId]);

  useEffect(() => {
    if (containerRef.current) {
      setContainerRef(containerRef.current);
    }
  }, [setContainerRef]);

  const hasActiveCall = state.isConnecting || state.isConnected;
  const showFullScreen = hasActiveCall && !state.isMinimized;
  
  // Toggle the suggestions panel visibility (does NOT disable AI)
  const handleTogglePanel = () => {
    setShowAIPanel(prev => !prev);
  };
  
  // Separate function to enable/disable Zero AI
  const handleToggleZeroAI = (enable: boolean) => {
    enableZeroAI(enable);
  };

  return (
    <>
      <AnimatePresence>
        {showFullScreen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm" 
            onClick={() => minimize()} 
          />
        )}
      </AnimatePresence>
      
      <div
        className={`fixed z-50 transition-all duration-300 ease-in-out bg-gray-900 overflow-hidden rounded-xl shadow-2xl ${
          showFullScreen
            ? 'inset-4 sm:inset-8'
            : hasActiveCall && state.isMinimized
              ? 'bottom-4 right-4 w-80 h-60 sm:w-96 sm:h-72'
              : hasActiveCall
                ? 'bottom-4 right-4 w-80 h-60 sm:w-96 sm:h-72 opacity-0 pointer-events-none'
                : 'w-0 h-0 opacity-0'
        }`}
      >
        {showFullScreen && (
          <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-4 py-3 bg-gray-800/90 border-b border-gray-700 z-10 backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <Video className="h-5 w-5 text-white" />
              <span className="text-white font-medium">{state.roomName || "Video Call"}</span>
              {state.isConnected && (
                <Badge variant="secondary" className="bg-green-500/20 text-green-400 border-green-500/30">
                  <Users className="h-3 w-3 mr-1" />
                  {state.participants}
                </Badge>
              )}
              {state.isRecording && (
                <Badge variant="secondary" className="bg-red-500/20 text-red-400 border-red-500/30 animate-pulse">
                  <Circle className="h-2 w-2 mr-1 fill-current" />
                  REC
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              {state.isConnected && !state.isRecording && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={(e) => { e.stopPropagation(); startRecording(); }}
                  disabled={state.isStartingRecording}
                  className="text-white hover:bg-red-500/20 hover:text-red-400 gap-1"
                >
                  {state.isStartingRecording ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Circle className="h-4 w-4" />
                  )}
                  <span className="hidden sm:inline">{state.isStartingRecording ? 'Starting...' : 'Record'}</span>
                </Button>
              )}
              {state.isRecording && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={(e) => { e.stopPropagation(); stopRecording(); }}
                  disabled={state.isStoppingRecording}
                  className="text-red-400 hover:bg-red-500/20 gap-1"
                >
                  {state.isStoppingRecording ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Square className="h-4 w-4" />
                  )}
                  <span className="hidden sm:inline">{state.isStoppingRecording ? 'Stopping...' : 'Stop'}</span>
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => { e.stopPropagation(); minimize(); }}
                className="text-white hover:bg-white/10 gap-1"
              >
                <Minimize2 className="h-4 w-4" />
                <span className="hidden sm:inline">Minimize</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => { e.stopPropagation(); leaveRoom(); }}
                className="text-white hover:bg-white/10 gap-1"
              >
                <PhoneOff className="h-4 w-4" />
                <span className="hidden sm:inline">Leave</span>
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={(e) => { e.stopPropagation(); endMeeting(); }}
                className="gap-1"
              >
                <Square className="h-4 w-4" />
                <span className="hidden sm:inline">End Meeting</span>
              </Button>
            </div>
          </div>
        )}
        
        <div 
          ref={containerRef}
          className="absolute inset-0"
          style={{ 
            top: showFullScreen ? '56px' : (hasActiveCall && state.isMinimized ? '40px' : 0),
          }}
        />
        
        {/* Minimized header bar */}
        {hasActiveCall && state.isMinimized && (
          <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-2 py-1.5 bg-gray-800/95 border-b border-gray-700 z-10">
            <div className="flex items-center gap-2 min-w-0">
              <Video className="h-4 w-4 text-white flex-shrink-0" />
              <span className="text-white text-sm font-medium truncate">{state.roomName || "Video Call"}</span>
              {state.isRecording && (
                <Badge variant="secondary" className="bg-red-500/20 text-red-400 border-red-500/30 animate-pulse text-xs px-1.5 py-0.5">
                  <Circle className="h-2 w-2 mr-0.5 fill-current" />
                  REC
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0 text-white hover:bg-white/20 rounded"
                onClick={(e) => { e.stopPropagation(); maximize(); }}
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0 text-white hover:bg-red-500 rounded"
                onClick={(e) => { e.stopPropagation(); leaveRoom(); }}
              >
                <PhoneOff className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
        
        {/* Zero AI participant tile */}
        {showFullScreen && state.isConnected && !showAIPanel && (
          <ZeroParticipantTile
            isEnabled={isZeroActive}
            hasPendingSuggestions={hasPendingSuggestions}
            onTogglePanel={handleTogglePanel}
            wsState={sessionZeroPresence}
          />
        )}

        {/* Zero AI suggestions panel */}
        <AnimatePresence>
          {showFullScreen && state.isConnected && showAIPanel && state.sessionId && state.roomId && (
            <MeetingAIPanel
              sessionId={state.sessionId}
              roomId={state.roomId}
              isAIEnabled={isZeroActive}
              isTogglingAI={state.isEnablingZero}
              onToggleAI={(enable) => enableZeroAI(enable)}
              onClose={() => setShowAIPanel(false)}
            />
          )}
        </AnimatePresence>

      </div>
      
      {/* Floating suggestion popup - rendered outside container to avoid clipping on mobile */}
      <AnimatePresence>
        {hasActiveCall && state.isConnected && recentSuggestion && (
          <motion.div
            key={recentSuggestion.id}
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className={`fixed z-[60] ${
              showFullScreen 
                ? 'bottom-28 left-4 right-20 sm:left-8 sm:right-24 md:left-auto md:right-28 md:w-80'
                : 'bottom-72 right-4 w-80 sm:bottom-80 sm:w-96'
            }`}
          >
            <Card className="bg-white dark:bg-zinc-900 shadow-2xl border-2 border-orange-500 ring-2 ring-orange-500/30">
              <CardContent className="p-2 sm:p-3">
                <div className="flex items-start gap-2">
                  <div className={`p-1.5 rounded-lg ${getSuggestionColor(recentSuggestion.type)} text-white flex-shrink-0 shadow-md`}>
                    {getSuggestionIcon(recentSuggestion.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1">
                      <Sparkles className="h-3 w-3 text-orange-500" />
                      <span className="text-xs text-orange-600 dark:text-orange-400 font-semibold">Zero suggests</span>
                    </div>
                    <p className="font-medium text-sm mt-0.5 line-clamp-2 text-gray-900 dark:text-gray-100">{recentSuggestion.title}</p>
                  </div>
                  <div className="flex gap-1 flex-shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 w-7 p-0 border-orange-500 text-orange-500 hover:bg-orange-50 dark:hover:bg-orange-950"
                      onClick={() => {
                        if (!showFullScreen) maximize();
                        setDismissedSuggestionId(recentSuggestion.id);
                      }}
                      title="Dismiss suggestion"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

import { useEffect, useRef, useState } from "react";
import { useVideoCall } from "@/contexts/video-call-context";
import { usePresence, ZeroPresenceState } from "@/hooks/use-presence";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  Zap
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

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

export function GlobalVideoContainer() {
  const { state, setContainerRef, leaveRoom, minimize, maximize, startRecording, stopRecording } = useVideoCall();
  const { zeroPresence } = usePresence();
  const containerRef = useRef<HTMLDivElement>(null);
  const [showAIPanel, setShowAIPanel] = useState(false);

  useEffect(() => {
    if (containerRef.current) {
      setContainerRef(containerRef.current);
    }
  }, [setContainerRef]);

  const hasActiveCall = state.isConnecting || state.isConnected;
  const showFullScreen = hasActiveCall && !state.isMinimized;
  
  // For Zero AI tile, we'll show it as enabled when connected
  const isZeroEnabled = state.isConnected;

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
        className={`fixed z-50 transition-all duration-300 ease-in-out bg-gray-900 overflow-hidden ${
          showFullScreen
            ? 'inset-4 sm:inset-8 rounded-xl shadow-2xl'
            : hasActiveCall
              ? 'pointer-events-none'
              : 'w-0 h-0'
        }`}
        style={{
          left: hasActiveCall && !showFullScreen ? '-9999px' : undefined,
          top: hasActiveCall && !showFullScreen ? '-9999px' : undefined,
          width: hasActiveCall && !showFullScreen ? '320px' : undefined,
          height: hasActiveCall && !showFullScreen ? '240px' : undefined,
        }}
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
                variant="destructive"
                size="sm"
                onClick={(e) => { e.stopPropagation(); leaveRoom(); }}
                className="gap-1"
              >
                <PhoneOff className="h-4 w-4" />
                <span className="hidden sm:inline">Leave</span>
              </Button>
            </div>
          </div>
        )}
        
        <div 
          ref={containerRef}
          className="absolute inset-0"
          style={{ 
            top: showFullScreen ? '56px' : 0,
            minWidth: hasActiveCall ? '320px' : undefined,
            minHeight: hasActiveCall ? '240px' : undefined,
          }}
        />
        
        {/* Zero AI participant tile */}
        {showFullScreen && state.isConnected && (
          <ZeroParticipantTile
            isEnabled={isZeroEnabled}
            hasPendingSuggestions={false}
            onTogglePanel={() => setShowAIPanel(!showAIPanel)}
            wsState={zeroPresence}
          />
        )}
      </div>
      
      {/* Floating minimized call indicator - shows when call is active but minimized */}
      <AnimatePresence>
        {hasActiveCall && state.isMinimized && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 20 }}
            className="fixed bottom-20 right-4 z-50 flex items-center gap-2 bg-green-600 text-white px-3 py-2 rounded-full shadow-lg cursor-pointer hover:bg-green-700 transition-colors"
            onClick={() => maximize()}
          >
            <div className="relative flex items-center justify-center">
              <Video className="h-5 w-5" />
              <span className="absolute -top-1 -right-1 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-white"></span>
              </span>
            </div>
            <span className="text-sm font-medium max-w-[120px] truncate">
              {state.roomName || "In Call"}
            </span>
            {state.participants > 0 && (
              <Badge variant="secondary" className="bg-white/20 text-white text-xs px-1.5 py-0.5">
                <Users className="h-3 w-3 mr-0.5" />
                {state.participants}
              </Badge>
            )}
            <div className="flex items-center gap-1 ml-1">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0 text-white hover:bg-white/20 rounded-full"
                onClick={(e) => { e.stopPropagation(); maximize(); }}
              >
                <Maximize2 className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0 text-white hover:bg-red-500 rounded-full"
                onClick={(e) => { e.stopPropagation(); leaveRoom(); }}
              >
                <PhoneOff className="h-4 w-4" />
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

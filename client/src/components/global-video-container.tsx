import { useEffect, useRef } from "react";
import { useVideoCall } from "@/contexts/video-call-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Minimize2, 
  PhoneOff, 
  Video,
  Users,
  Maximize2
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export function GlobalVideoContainer() {
  const { state, setContainerRef, leaveRoom, minimize, maximize } = useVideoCall();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (containerRef.current) {
      setContainerRef(containerRef.current);
    }
  }, [setContainerRef]);

  const hasActiveCall = state.isConnecting || state.isConnected;
  const showFullScreen = hasActiveCall && !state.isMinimized;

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
            </div>
            <div className="flex items-center gap-2">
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
        
        {state.isConnecting && showFullScreen && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-900 z-20" style={{ top: '56px' }}>
            <div className="flex flex-col items-center gap-3">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <span className="text-sm text-white/70">Connecting to room...</span>
            </div>
          </div>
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

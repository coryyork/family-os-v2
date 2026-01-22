import { useEffect, useRef, useState } from "react";
import { useVideoCall } from "@/contexts/video-call-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Maximize2, 
  PhoneOff, 
  Video, 
  VideoOff, 
  Mic, 
  MicOff,
  Users
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export function FloatingVideoOverlay() {
  const { state, callObject, leaveRoom, maximize } = useVideoCall();
  const [position, setPosition] = useState({ x: 20, y: 20 });
  const [isDragging, setIsDragging] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; initialX: number; initialY: number } | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!callObject || !state.isMinimized) return;

    const updateLocalVideo = () => {
      const localParticipant = callObject.participants()?.local;
      if (localParticipant?.tracks?.video?.persistentTrack && videoRef.current) {
        const stream = new MediaStream([localParticipant.tracks.video.persistentTrack]);
        videoRef.current.srcObject = stream;
      }
    };

    updateLocalVideo();
    callObject.on('participant-updated', updateLocalVideo);

    return () => {
      callObject.off('participant-updated', updateLocalVideo);
    };
  }, [callObject, state.isMinimized]);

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
    
    const newX = Math.max(0, Math.min(window.innerWidth - 200, dragRef.current.initialX + deltaX));
    const newY = Math.max(0, Math.min(window.innerHeight - 180, dragRef.current.initialY + deltaY));
    
    setPosition({ x: newX, y: newY });
  };

  const handleDragEnd = () => {
    dragRef.current = null;
    setIsDragging(false);
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging) handleDragMove(e.clientX, e.clientY);
    };
    const handleMouseUp = () => {
      if (isDragging) handleDragEnd();
    };
    const handleTouchMove = (e: TouchEvent) => {
      if (isDragging && e.touches[0]) handleDragMove(e.touches[0].clientX, e.touches[0].clientY);
    };
    const handleTouchEnd = () => {
      if (isDragging) handleDragEnd();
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
  }, [isDragging]);

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (callObject) {
      const newMuted = !isMuted;
      callObject.setLocalAudio(!newMuted);
      setIsMuted(newMuted);
    }
  };

  const toggleVideo = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (callObject) {
      const newVideoOff = !isVideoOff;
      callObject.setLocalVideo(!newVideoOff);
      setIsVideoOff(newVideoOff);
    }
  };

  const handleMaximize = (e: React.MouseEvent) => {
    e.stopPropagation();
    maximize();
  };

  const handleLeave = (e: React.MouseEvent) => {
    e.stopPropagation();
    leaveRoom();
  };

  if (!state.isConnected || !state.isMinimized) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, scale: 0.8, y: 50 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.8, y: 50 }}
        className="fixed z-[100]"
        style={{ left: position.x, bottom: position.y }}
      >
        <div className="relative bg-gray-900 rounded-2xl shadow-2xl overflow-hidden border-2 border-primary/40 hover:border-primary/60 transition-colors">
          <div
            className={`w-48 h-36 bg-gray-800 ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
            onMouseDown={(e) => handleDragStart(e.clientX, e.clientY)}
            onTouchStart={(e) => handleDragStart(e.touches[0].clientX, e.touches[0].clientY)}
          >
            {isVideoOff ? (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-gray-700 to-gray-800">
                <div className="w-14 h-14 rounded-full bg-primary/20 flex items-center justify-center">
                  <span className="text-white text-xl font-semibold">
                    {state.userIdentity?.userName?.charAt(0).toUpperCase() || 'U'}
                  </span>
                </div>
              </div>
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            )}
            
            <div className="absolute top-2 left-2 right-2 flex items-center justify-between">
              <Badge variant="secondary" className="text-[10px] py-0.5 px-2 bg-black/70 text-white border-0">
                <Video className="h-2.5 w-2.5 mr-1" />
                {state.roomName}
              </Badge>
              <Badge variant="secondary" className="text-[10px] py-0.5 px-1.5 bg-green-500/80 text-white border-0">
                <Users className="h-2.5 w-2.5 mr-0.5" />
                {state.participants}
              </Badge>
            </div>
          </div>
          
          <div className="bg-gray-800/95 p-2 flex justify-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleMute}
              className={`h-8 w-8 rounded-full ${isMuted ? 'bg-red-500 hover:bg-red-600' : 'bg-gray-700 hover:bg-gray-600'}`}
            >
              {isMuted ? <MicOff className="h-4 w-4 text-white" /> : <Mic className="h-4 w-4 text-white" />}
            </Button>
            
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleVideo}
              className={`h-8 w-8 rounded-full ${isVideoOff ? 'bg-red-500 hover:bg-red-600' : 'bg-gray-700 hover:bg-gray-600'}`}
            >
              {isVideoOff ? <VideoOff className="h-4 w-4 text-white" /> : <Video className="h-4 w-4 text-white" />}
            </Button>
            
            <Button
              variant="ghost"
              size="icon"
              onClick={handleMaximize}
              className="h-8 w-8 rounded-full bg-primary hover:bg-primary/80"
            >
              <Maximize2 className="h-4 w-4 text-white" />
            </Button>
            
            <Button
              variant="ghost"
              size="icon"
              onClick={handleLeave}
              className="h-8 w-8 rounded-full bg-red-500 hover:bg-red-600"
            >
              <PhoneOff className="h-4 w-4 text-white" />
            </Button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

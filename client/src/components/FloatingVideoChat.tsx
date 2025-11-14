import { useState, useEffect, useRef } from 'react';
import DailyIframe from '@daily-co/daily-js';
import { X, Video, VideoOff, Mic, MicOff, Phone, PhoneOff, Minimize2, Maximize2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface FloatingVideoChatProps {
  userName: string;
  onClose: () => void;
}

export function FloatingVideoChat({ userName, onClose }: FloatingVideoChatProps) {
  const callObjectRef = useRef<any>(null);
  const [isJoined, setIsJoined] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(true);
  const [isMicOn, setIsMicOn] = useState(true);
  const [participantCount, setParticipantCount] = useState(0);
  const [position, setPosition] = useState({ x: window.innerWidth - 420, y: window.innerHeight - 520 });
  const [isDragging, setIsDragging] = useState(false);
  const dragOffset = useRef({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const iframeContainerRef = useRef<HTMLDivElement>(null);

  const cleanupCall = async () => {
    if (callObjectRef.current) {
      try {
        // Leave the meeting first
        await callObjectRef.current.leave();
        // Then destroy the call object
        callObjectRef.current.destroy();
        callObjectRef.current = null;
      } catch (error) {
        console.error('Error cleaning up call:', error);
        // Ensure we still destroy even if leave fails
        if (callObjectRef.current) {
          callObjectRef.current.destroy();
          callObjectRef.current = null;
        }
      }
    }
  };

  useEffect(() => {
    joinCall();
    return () => {
      cleanupCall();
    };
  }, []);

  const joinCall = async () => {
    try {
      // Get room info and join token
      const roomResponse = await fetch('/api/video/room', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      
      if (!roomResponse.ok) {
        throw new Error('Failed to create room');
      }
      
      const { roomUrl } = await roomResponse.json();
      
      const tokenResponse = await fetch('/api/video/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      
      if (!tokenResponse.ok) {
        throw new Error('Failed to get token');
      }
      
      const { token } = await tokenResponse.json();
      
      // Create Daily call object
      const daily = DailyIframe.createCallObject({
        url: roomUrl,
      });
      
      callObjectRef.current = daily;
      
      // Set up event listeners
      daily.on('joined-meeting', () => {
        setIsJoined(true);
        updateParticipantCount(daily);
      });
      
      daily.on('participant-joined', () => {
        updateParticipantCount(daily);
      });
      
      daily.on('participant-left', () => {
        updateParticipantCount(daily);
      });
      
      daily.on('left-meeting', () => {
        setIsJoined(false);
        // Don't call onClose here as it will be called after cleanup
      });
      
      daily.on('camera-error', (error) => {
        console.error('Camera error:', error);
      });
      
      // Join the call
      await daily.join({ 
        token,
        userName,
      });
      
      // Attach to iframe container
      if (iframeContainerRef.current) {
        iframeContainerRef.current.appendChild(daily.iframe() as HTMLElement);
      }
      
    } catch (error: any) {
      console.error('Failed to join call:', {
        error,
        message: error?.message,
        response: error?.response,
        stack: error?.stack
      });
      onClose();
    }
  };

  const updateParticipantCount = (daily: any) => {
    const participants = daily.participants();
    setParticipantCount(Object.keys(participants).length);
  };

  const toggleCamera = () => {
    if (callObjectRef.current) {
      callObjectRef.current.setLocalVideo(!isCameraOn);
      setIsCameraOn(!isCameraOn);
    }
  };

  const toggleMic = () => {
    if (callObjectRef.current) {
      callObjectRef.current.setLocalAudio(!isMicOn);
      setIsMicOn(!isMicOn);
    }
  };

  const leaveCall = async () => {
    await cleanupCall();
    onClose();
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.no-drag')) {
      return;
    }
    
    setIsDragging(true);
    dragOffset.current = {
      x: e.clientX - position.x,
      y: e.clientY - position.y,
    };
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging) {
        const newX = Math.max(0, Math.min(window.innerWidth - 400, e.clientX - dragOffset.current.x));
        const newY = Math.max(0, Math.min(window.innerHeight - 500, e.clientY - dragOffset.current.y));
        setPosition({ x: newX, y: newY });
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  return (
    <div
      ref={containerRef}
      className={cn(
        "fixed z-50 bg-background border rounded-lg shadow-2xl overflow-hidden transition-all",
        isDragging && "cursor-move",
        isMinimized ? "w-80 h-16" : "w-96 h-[500px]"
      )}
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
      }}
      onMouseDown={handleMouseDown}
      data-testid="floating-video-chat"
    >
      {/* Header */}
      <div className="flex items-center justify-between p-3 bg-muted border-b">
        <div className="flex items-center gap-2">
          <Video className="h-4 w-4 text-primary" />
          <span className="font-medium text-sm">Video Bridge</span>
          {participantCount > 0 && (
            <span className="text-xs text-muted-foreground">
              ({participantCount} {participantCount === 1 ? 'person' : 'people'})
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 no-drag">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsMinimized(!isMinimized)}
            className="h-7 w-7 p-0"
            data-testid="button-minimize-video"
          >
            {isMinimized ? <Maximize2 className="h-4 w-4" /> : <Minimize2 className="h-4 w-4" />}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={leaveCall}
            className="h-7 w-7 p-0"
            data-testid="button-close-video"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Video Container */}
      {!isMinimized && (
        <>
          <div 
            ref={iframeContainerRef} 
            className="w-full h-[380px] bg-black"
            data-testid="video-iframe-container"
          />

          {/* Controls */}
          <div className="flex items-center justify-center gap-2 p-3 bg-muted border-t no-drag">
            <Button
              variant={isMicOn ? "default" : "destructive"}
              size="sm"
              onClick={toggleMic}
              className="h-9 w-9 p-0 rounded-full"
              data-testid="button-toggle-mic"
            >
              {isMicOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            </Button>
            <Button
              variant={isCameraOn ? "default" : "destructive"}
              size="sm"
              onClick={toggleCamera}
              className="h-9 w-9 p-0 rounded-full"
              data-testid="button-toggle-camera"
            >
              {isCameraOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={leaveCall}
              className="h-9 w-9 p-0 rounded-full"
              data-testid="button-leave-call"
            >
              <PhoneOff className="h-4 w-4" />
            </Button>
          </div>
        </>
      )}

      {isMinimized && (
        <div className="flex items-center justify-between px-3 py-1">
          <span className="text-xs text-muted-foreground">
            Call in progress...
          </span>
        </div>
      )}
    </div>
  );
}

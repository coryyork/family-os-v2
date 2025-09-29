import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Mic, MicOff, Phone, PhoneOff, Loader2, MessageSquare, RefreshCw } from 'lucide-react';
import { useVoiceAssistant } from '@/hooks/use-voice-assistant';
import { cn } from '@/lib/utils';
import { useQuery } from '@tanstack/react-query';
import type { AISettings } from '@shared/schema';

interface VoiceAssistantSimpleProps {
  className?: string;
}

export function VoiceAssistantSimple({ className }: VoiceAssistantSimpleProps) {
  const {
    isConnected,
    isListening,
    isSpeaking,
    error,
    mode,
    connect,
    disconnect,
    startListening,
    stopListening,
    retryVoiceMode
  } = useVoiceAssistant();

  const [isConnecting, setIsConnecting] = useState(false);

  // Fetch AI settings
  const { data: settings } = useQuery<AISettings>({
    queryKey: ['/api/ai/settings']
  });

  const handleToggle = useCallback(async () => {
    if (isConnected) {
      // Disconnect
      if (isListening) {
        stopListening();
      }
      disconnect();
    } else {
      // Connect and auto-start listening
      setIsConnecting(true);
      await connect();
      setIsConnecting(false);
    }
  }, [isConnected, isListening, connect, disconnect, stopListening]);

  // Auto-start listening when connected
  useEffect(() => {
    if (isConnected && !isListening && !isSpeaking) {
      // Give a small delay for the connection to stabilize
      const timer = setTimeout(() => {
        startListening();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [isConnected, isListening, isSpeaking, startListening]);

  // Determine button state and appearance
  const getButtonVariant = () => {
    if (isConnecting) return 'outline';
    if (error) return 'destructive';
    if (isConnected) {
      if (isListening) return 'default'; // Active listening - primary color
      if (isSpeaking) return 'secondary'; // Speaking - secondary color
      return 'outline'; // Connected but idle
    }
    return 'ghost'; // Disconnected
  };

  const getButtonIcon = () => {
    if (isConnecting) return <Loader2 className="h-4 w-4 animate-spin" />;
    if (mode === 'text') return <MessageSquare className="h-4 w-4" />;
    if (isConnected) {
      if (isListening) return <Mic className="h-4 w-4" />;
      if (isSpeaking) return <Phone className="h-4 w-4" />;
      return <MicOff className="h-4 w-4" />;
    }
    return <PhoneOff className="h-4 w-4" />;
  };

  const getButtonTitle = () => {
    if (isConnecting) return 'Connecting...';
    if (mode === 'text') return 'Text mode - Voice unavailable. Click to retry voice mode.';
    if (error) return `Error: ${error}`;
    if (isConnected) {
      if (isListening) return `${settings?.customName || 'Assistant'} is listening...`;
      if (isSpeaking) return `${settings?.customName || 'Assistant'} is speaking...`;
      return 'Connected - Click to disconnect';
    }
    return 'Click to start voice assistant';
  };

  const handleClick = useCallback(async () => {
    if (mode === 'text') {
      await retryVoiceMode();
    } else {
      await handleToggle();
    }
  }, [mode, retryVoiceMode, handleToggle]);

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <Button
        onClick={handleClick}
        variant={getButtonVariant()}
        size="icon"
        className="relative transition-all duration-200"
        disabled={isConnecting}
        title={getButtonTitle()}
        data-testid="button-voice-assistant-simple"
      >
        {getButtonIcon()}
        {/* Mode indicator */}
        {mode === 'text' && (
          <div className="absolute -top-1 -right-1 w-3 h-3 bg-yellow-500 rounded-full flex items-center justify-center">
            <span className="text-xs text-white font-bold">!</span>
          </div>
        )}
      </Button>
      
      {/* Text mode indicator */}
      {mode === 'text' && (
        <div className="text-xs text-muted-foreground bg-yellow-100 dark:bg-yellow-900/20 px-2 py-1 rounded text-center">
          Text Mode
        </div>
      )}
    </div>
  );
}
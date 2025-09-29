import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Mic, MicOff, Phone, PhoneOff, Loader2 } from 'lucide-react';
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
    sessionReady,
    connect,
    disconnect,
    startListening,
    stopListening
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

  // Auto-start listening when connected AND session is ready
  useEffect(() => {
    console.log('🔄 Auto-start effect:', { isConnected, sessionReady, isListening, isSpeaking });
    if (isConnected && sessionReady && !isListening && !isSpeaking) {
      console.log('⏰ Setting timer to start listening in 1500ms (longer delay for OpenAI backend to stabilize)');
      // Give a longer delay for OpenAI's backend to fully initialize after session.updated
      const timer = setTimeout(() => {
        console.log('🚀 Timer fired - calling startListening()');
        startListening();
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [isConnected, sessionReady, isListening, isSpeaking, startListening]);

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
    if (isConnected) {
      if (isListening) return <Mic className="h-4 w-4" />;
      if (isSpeaking) return <Phone className="h-4 w-4" />;
      return <MicOff className="h-4 w-4" />;
    }
    return <PhoneOff className="h-4 w-4" />;
  };

  const getButtonTitle = () => {
    if (isConnecting) return 'Connecting...';
    if (error) return `Error: ${error}`;
    if (isConnected) {
      if (isListening) return `${settings?.customName || 'Assistant'} is listening...`;
      if (isSpeaking) return `${settings?.customName || 'Assistant'} is speaking...`;
      return 'Connected - Click to disconnect';
    }
    return 'Click to start voice assistant';
  };

  return (
    <Button
      onClick={handleToggle}
      variant={getButtonVariant()}
      size="icon"
      className={cn('relative transition-all duration-200', className)}
      disabled={isConnecting}
      title={getButtonTitle()}
      data-testid="button-voice-assistant-simple"
    >
      {getButtonIcon()}
      
      {/* Status indicator */}
      {isConnected && (
        <span className={cn(
          "absolute -top-1 -right-1 h-2 w-2 rounded-full",
          isListening && "bg-red-500 animate-pulse",
          isSpeaking && "bg-blue-500 animate-pulse",
          !isListening && !isSpeaking && "bg-green-500"
        )} />
      )}
    </Button>
  );
}
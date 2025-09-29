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
      if (sessionReady && !isListening) {
        // Session ready but not listening - start microphone
        console.log('Starting microphone from button click');
        startListening();
      } else if (isListening) {
        // Already listening - stop
        stopListening();
      } else {
        // Disconnect entirely
        disconnect();
      }
    } else {
      // Connect
      setIsConnecting(true);
      await connect();
      setIsConnecting(false);
    }
  }, [isConnected, isListening, sessionReady, connect, disconnect, startListening, stopListening]);

  // Handle microphone start when session is ready  
  useEffect(() => {
    console.log('🔄 Session ready effect:', { isConnected, sessionReady, isListening });
    // When session becomes ready and we're connected, show a prompt to click again
    if (isConnected && sessionReady && !isListening && !isSpeaking) {
      console.log('📢 Session ready - user should click button to start microphone');
      // Automatically start listening on next user interaction
    }
  }, [isConnected, sessionReady, isListening, isSpeaking]);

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
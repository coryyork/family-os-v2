import { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, Volume2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useToast } from '@/hooks/use-toast';
import { voiceAssistant } from '@/services/voice-assistant';
import { useQuery } from '@tanstack/react-query';
import { useTeam } from '@/contexts/team-context';

type VoiceState = 'idle' | 'listening' | 'processing' | 'speaking';

export function VoiceAssistantButton() {
  const [isActive, setIsActive] = useState(false);
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [showPopover, setShowPopover] = useState(false);
  const { toast } = useToast();
  const { selectedTeamId } = useTeam();
  const audioVisualizerRef = useRef<HTMLDivElement>(null);

  // Fetch user data and voice settings
  const { data: user } = useQuery<{ id: string; name?: string }>({
    queryKey: ['/api/user'],
  });

  const { data: voiceSettings } = useQuery<{ 
    voice?: string;
    assistantName?: string;
    introMessage?: string;
    speed?: number;
    language?: string;
  }>({
    queryKey: ['/api/user/voice-settings'],
    enabled: !!user,
  });

  // Initialize voice assistant when settings are loaded
  useEffect(() => {
    if (user && voiceSettings && selectedTeamId) {
      voiceAssistant.updateContext(user.id, selectedTeamId);
      voiceAssistant.setStateChangeHandler(setVoiceState);
    }
  }, [user, voiceSettings, selectedTeamId]);

  const toggleVoiceAssistant = async () => {
    if (!user || !selectedTeamId) {
      toast({
        title: "Not ready",
        description: "Please wait for the app to load",
        variant: "destructive",
      });
      return;
    }

    try {
      if (isActive) {
        // Stop voice assistant
        await voiceAssistant.stopListening();
        await voiceAssistant.disconnect();
        setIsActive(false);
        setShowPopover(false);
        toast({
          title: "Voice Assistant Off",
          description: "Voice assistant has been turned off",
        });
      } else {
        // Start voice assistant
        const settings = voiceSettings || {
          voice: 'alloy',
          assistantName: 'Assistant',
          introMessage: 'Hello! I can help you create todos, goals, issues, and manage your knowledge base. How can I assist you today?',
          speed: 1.0,
          language: 'en-US',
        };

        await voiceAssistant.initialize(settings, user.id, selectedTeamId);
        await voiceAssistant.startListening();
        setIsActive(true);
        setShowPopover(true);
        
        toast({
          title: "Voice Assistant Active",
          description: `${settings.assistantName || 'Assistant'} is now listening`,
        });
      }
    } catch (error) {
      console.error('Voice assistant error:', error);
      toast({
        title: "Voice Assistant Error",
        description: "Failed to toggle voice assistant. Please check your microphone permissions.",
        variant: "destructive",
      });
      setIsActive(false);
      setVoiceState('idle');
    }
  };

  const getStateIcon = () => {
    switch (voiceState) {
      case 'listening':
        return <Mic className="w-4 h-4 animate-pulse" />;
      case 'processing':
        return <Loader2 className="w-4 h-4 animate-spin" />;
      case 'speaking':
        return <Volume2 className="w-4 h-4 animate-pulse" />;
      default:
        return isActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />;
    }
  };

  const getStateColor = () => {
    if (!isActive) return '';
    
    switch (voiceState) {
      case 'listening':
        return 'bg-green-500 hover:bg-green-600';
      case 'processing':
        return 'bg-yellow-500 hover:bg-yellow-600';
      case 'speaking':
        return 'bg-blue-500 hover:bg-blue-600';
      default:
        return 'bg-primary hover:bg-primary/90';
    }
  };

  const getStateText = () => {
    switch (voiceState) {
      case 'listening':
        return 'Listening...';
      case 'processing':
        return 'Processing...';
      case 'speaking':
        return 'Speaking...';
      default:
        return isActive ? 'Ready' : 'Voice Off';
    }
  };

  return (
    <Popover open={showPopover && isActive} onOpenChange={setShowPopover}>
      <PopoverTrigger asChild>
        <Button
          variant={isActive ? "default" : "outline"}
          size="sm"
          onClick={toggleVoiceAssistant}
          className={`relative transition-all duration-300 ${getStateColor()}`}
          data-testid="button-voice-assistant"
        >
          {getStateIcon()}
          <span className="hidden sm:inline ml-2">
            {isActive ? getStateText() : 'Voice'}
          </span>
          
          {/* Animated ring when active */}
          {isActive && voiceState === 'listening' && (
            <span className="absolute -inset-1 rounded-md bg-green-400 opacity-75 animate-ping" />
          )}
        </Button>
      </PopoverTrigger>
      
      <PopoverContent className="w-80" align="end">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-sm">
              {voiceSettings?.assistantName || 'Voice Assistant'}
            </h4>
            <div className="flex items-center gap-2">
              {getStateIcon()}
              <span className="text-sm text-muted-foreground">
                {getStateText()}
              </span>
            </div>
          </div>
          
          {/* Audio visualizer */}
          {voiceState === 'listening' && (
            <div ref={audioVisualizerRef} className="h-12 bg-muted rounded-lg flex items-center justify-center gap-1">
              {[...Array(8)].map((_, i) => (
                <div
                  key={i}
                  className="w-1 bg-primary rounded-full animate-pulse"
                  style={{
                    height: `${Math.random() * 100}%`,
                    animationDelay: `${i * 0.1}s`,
                  }}
                />
              ))}
            </div>
          )}
          
          <div className="text-xs text-muted-foreground">
            <p className="mb-2">You can:</p>
            <ul className="space-y-1 ml-4 list-disc">
              <li>Create todos, goals, and issues</li>
              <li>Add knowledge items</li>
              <li>Search for existing items</li>
              <li>Ask questions about your projects</li>
            </ul>
          </div>
          
          <div className="pt-2 border-t">
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => {
                setShowPopover(false);
                window.location.href = '/settings#voice';
              }}
            >
              Voice Settings
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
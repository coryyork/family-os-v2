import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Mic, MicOff, Phone, PhoneOff, Volume2, Loader2, Settings } from 'lucide-react';
import { useVoiceAssistant } from '@/hooks/use-voice-assistant';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import type { AISettings } from '@shared/schema';

interface VoiceAssistantProps {
  className?: string;
  compact?: boolean;
}

const voiceOptions = [
  { value: 'alloy', label: 'Alloy', description: 'Neutral and balanced' },
  { value: 'echo', label: 'Echo', description: 'Warm and conversational' },
  { value: 'fable', label: 'Fable', description: 'Expressive and dynamic' },
  { value: 'onyx', label: 'Onyx', description: 'Deep and authoritative' },
  { value: 'nova', label: 'Nova', description: 'Energetic and bright' },
  { value: 'shimmer', label: 'Shimmer', description: 'Soft and gentle' }
];

const personalityKeywords = [
  'Professional', 'Friendly', 'Concise', 'Detailed', 
  'Encouraging', 'Direct', 'Patient', 'Energetic',
  'Analytical', 'Creative', 'Supportive', 'Efficient'
];

export function VoiceAssistant({ className, compact = false }: VoiceAssistantProps) {
  const {
    isConnected,
    isListening,
    isSpeaking,
    transcript,
    response,
    error,
    connect,
    disconnect,
    startListening,
    stopListening,
    sendMessage
  } = useVoiceAssistant();

  const [isExpanded, setIsExpanded] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [textInput, setTextInput] = useState('');
  const queryClient = useQueryClient();

  // Fetch AI settings
  const { data: settings } = useQuery<AISettings>({
    queryKey: ['/api/ai/settings']
  });

  // Update AI settings mutation
  const updateSettings = useMutation({
    mutationFn: (updates: Partial<AISettings>) =>
      apiRequest('/api/ai/settings', 'PATCH', updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/ai/settings'] });
    }
  });

  // Voice settings state
  const [voiceSettings, setVoiceSettings] = useState({
    voice: settings?.voiceSelection || 'alloy',
    name: settings?.customName || 'Zero',
    introLine: settings?.voiceIntroLine || '',
    instructions: settings?.voiceInstructions || '',
    personality: settings?.voicePersonality || []
  });

  // Update local state when settings load
  useEffect(() => {
    if (settings) {
      setVoiceSettings({
        voice: settings.voiceSelection || 'alloy',
        name: settings.customName || 'Zero',
        introLine: settings.voiceIntroLine || '',
        instructions: settings.voiceInstructions || '',
        personality: settings.voicePersonality || []
      });
    }
  }, [settings]);

  const handleConnect = () => {
    if (isConnected) {
      disconnect();
      setIsExpanded(false);
    } else {
      connect();
      setIsExpanded(true);
    }
  };

  const handleMicToggle = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (textInput.trim()) {
      sendMessage(textInput);
      setTextInput('');
    }
  };

  const handleSaveSettings = () => {
    updateSettings.mutate({
      voiceSelection: voiceSettings.voice,
      customName: voiceSettings.name,
      voiceIntroLine: voiceSettings.introLine,
      voiceInstructions: voiceSettings.instructions,
      voicePersonality: voiceSettings.personality,
      voiceEnabled: true
    });
    setShowSettings(false);
  };

  const togglePersonality = (keyword: string) => {
    setVoiceSettings(prev => ({
      ...prev,
      personality: prev.personality.includes(keyword)
        ? prev.personality.filter(k => k !== keyword)
        : [...prev.personality, keyword]
    }));
  };

  if (compact && !isExpanded) {
    return (
      <Button
        onClick={handleConnect}
        variant={isConnected ? 'default' : 'outline'}
        size="icon"
        className={cn('relative', className)}
        data-testid="button-voice-assistant"
      >
        {isConnected ? <Phone className="h-4 w-4" /> : <PhoneOff className="h-4 w-4" />}
        {isConnected && (
          <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-green-500 animate-pulse" />
        )}
      </Button>
    );
  }

  return (
    <>
      <AnimatePresence>
        {(isExpanded || !compact) && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.2 }}
          >
            <Card className={cn('p-4 w-80 shadow-lg', className)}>
              {/* Header */}
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold">{voiceSettings.name || 'Voice Assistant'}</h3>
                  {isConnected && (
                    <Badge variant="outline" className="text-xs">
                      <span className="h-1.5 w-1.5 rounded-full bg-green-500 mr-1" />
                      Connected
                    </Badge>
                  )}
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setShowSettings(true)}
                    className="h-8 w-8"
                    data-testid="button-voice-settings"
                  >
                    <Settings className="h-4 w-4" />
                  </Button>
                  {compact && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setIsExpanded(false);
                        if (isConnected) disconnect();
                      }}
                      className="h-8 w-8"
                      data-testid="button-minimize-voice"
                    >
                      ×
                    </Button>
                  )}
                </div>
              </div>

              {/* Status Indicators */}
              <div className="flex items-center justify-center gap-4 mb-4">
                {isSpeaking && (
                  <motion.div
                    animate={{ scale: [1, 1.2, 1] }}
                    transition={{ repeat: Infinity, duration: 1.5 }}
                    className="flex items-center gap-1 text-blue-600"
                  >
                    <Volume2 className="h-4 w-4" />
                    <span className="text-xs">Speaking...</span>
                  </motion.div>
                )}
                {isListening && (
                  <motion.div
                    animate={{ opacity: [0.5, 1, 0.5] }}
                    transition={{ repeat: Infinity, duration: 1.5 }}
                    className="flex items-center gap-1 text-red-600"
                  >
                    <Mic className="h-4 w-4" />
                    <span className="text-xs">Listening...</span>
                  </motion.div>
                )}
              </div>

              {/* Conversation Display */}
              {(transcript || response) && (
                <div className="mb-4 space-y-2 max-h-40 overflow-y-auto">
                  {transcript && (
                    <div className="text-sm">
                      <span className="font-medium">You:</span> {transcript}
                    </div>
                  )}
                  {response && (
                    <div className="text-sm">
                      <span className="font-medium">{voiceSettings.name}:</span> {response}
                    </div>
                  )}
                </div>
              )}

              {/* Error Display */}
              {error && (
                <div className="mb-4 p-2 bg-red-50 border border-red-200 rounded text-sm text-red-600">
                  {error}
                </div>
              )}

              {/* Controls */}
              <div className="space-y-3">
                {/* Connection Button */}
                <Button
                  onClick={handleConnect}
                  variant={isConnected ? 'destructive' : 'default'}
                  className="w-full"
                  disabled={isConnected && (isListening || isSpeaking)}
                  data-testid="button-connect-voice"
                >
                  {isConnected ? (
                    <>
                      <PhoneOff className="mr-2 h-4 w-4" />
                      Disconnect
                    </>
                  ) : (
                    <>
                      <Phone className="mr-2 h-4 w-4" />
                      Connect
                    </>
                  )}
                </Button>

                {/* Microphone Button */}
                {isConnected && (
                  <>
                    <Button
                      onClick={handleMicToggle}
                      variant={isListening ? 'default' : 'outline'}
                      className="w-full"
                      disabled={isSpeaking}
                      data-testid="button-toggle-mic"
                    >
                      {isListening ? (
                        <>
                          <MicOff className="mr-2 h-4 w-4" />
                          Stop Listening
                        </>
                      ) : (
                        <>
                          <Mic className="mr-2 h-4 w-4" />
                          Start Listening
                        </>
                      )}
                    </Button>

                    {/* Text Input */}
                    <form onSubmit={handleTextSubmit} className="flex gap-2">
                      <Input
                        value={textInput}
                        onChange={(e) => setTextInput(e.target.value)}
                        placeholder="Type a message..."
                        disabled={isListening || isSpeaking}
                        className="flex-1"
                        data-testid="input-voice-text"
                      />
                      <Button
                        type="submit"
                        size="icon"
                        disabled={!textInput.trim() || isListening || isSpeaking}
                        data-testid="button-send-voice-text"
                      >
                        →
                      </Button>
                    </form>
                  </>
                )}
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Settings Dialog */}
      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Voice Assistant Settings</DialogTitle>
            <DialogDescription>
              Customize your voice assistant's personality and behavior
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            {/* Voice Selection */}
            <div className="space-y-2">
              <Label htmlFor="voice">Voice</Label>
              <Select
                value={voiceSettings.voice}
                onValueChange={(value) => setVoiceSettings(prev => ({ ...prev, voice: value }))}
              >
                <SelectTrigger id="voice">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {voiceOptions.map(option => (
                    <SelectItem key={option.value} value={option.value}>
                      <div>
                        <div className="font-medium">{option.label}</div>
                        <div className="text-xs text-muted-foreground">{option.description}</div>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Assistant Name */}
            <div className="space-y-2">
              <Label htmlFor="name">Assistant Name</Label>
              <Input
                id="name"
                value={voiceSettings.name}
                onChange={(e) => setVoiceSettings(prev => ({ ...prev, name: e.target.value }))}
                placeholder="e.g., Zero, Assistant, Helper"
              />
            </div>

            {/* Intro Line */}
            <div className="space-y-2">
              <Label htmlFor="intro">Introduction Line</Label>
              <Input
                id="intro"
                value={voiceSettings.introLine}
                onChange={(e) => setVoiceSettings(prev => ({ ...prev, introLine: e.target.value }))}
                placeholder="e.g., Hi! I'm here to help with your tasks."
              />
            </div>

            {/* Custom Instructions */}
            <div className="space-y-2">
              <Label htmlFor="instructions">Custom Instructions</Label>
              <Textarea
                id="instructions"
                value={voiceSettings.instructions}
                onChange={(e) => setVoiceSettings(prev => ({ ...prev, instructions: e.target.value }))}
                placeholder="Add any specific instructions for how the assistant should behave..."
                rows={3}
              />
            </div>

            {/* Personality Keywords */}
            <div className="space-y-2">
              <Label>Personality Traits</Label>
              <div className="flex flex-wrap gap-2">
                {personalityKeywords.map(keyword => (
                  <Badge
                    key={keyword}
                    variant={voiceSettings.personality.includes(keyword) ? 'default' : 'outline'}
                    className="cursor-pointer"
                    onClick={() => togglePersonality(keyword)}
                  >
                    {keyword}
                  </Badge>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setShowSettings(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveSettings} disabled={updateSettings.isPending}>
              {updateSettings.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Settings
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
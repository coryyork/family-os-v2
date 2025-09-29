import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import { Mic, Volume2, Settings, Loader2, Save, RotateCcw } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

const voiceOptions = [
  { value: 'alloy', label: 'Alloy', description: 'Neutral and balanced' },
  { value: 'echo', label: 'Echo', description: 'Warm and engaging' },
  { value: 'fable', label: 'Fable', description: 'Authoritative British accent' },
  { value: 'onyx', label: 'Onyx', description: 'Deep and resonant' },
  { value: 'nova', label: 'Nova', description: 'Friendly and energetic' },
  { value: 'shimmer', label: 'Shimmer', description: 'Soft and expressive' }
];

export default function VoiceAssistantSettingsCard() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [localSettings, setLocalSettings] = useState({
    enabled: false,
    voice: 'alloy',
    assistantName: 'Assistant',
    introMessage: 'Hello! I can help you create todos, goals, issues, and manage your knowledge base. How can I assist you today?',
    speed: 1.0,
    language: 'en-US'
  });

  // Fetch voice settings from backend
  const { data: voiceSettings, isLoading } = useQuery({
    queryKey: ['/api/user/voice-settings'],
  });

  // Update local settings when backend data loads
  useEffect(() => {
    if (voiceSettings) {
      setLocalSettings(voiceSettings);
    }
  }, [voiceSettings]);

  // Mutation to save voice settings
  const saveSettingsMutation = useMutation({
    mutationFn: async (settings: typeof localSettings) => {
      const response = await fetch('/api/user/voice-settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(settings),
        credentials: 'include',
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to update voice settings');
      }

      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/user/voice-settings'] });
      toast({
        title: "Settings Saved",
        description: "Your voice assistant settings have been updated",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to save voice settings",
        variant: "destructive",
      });
    },
  });

  const handleSave = () => {
    saveSettingsMutation.mutate(localSettings);
  };

  const handleReset = () => {
    const defaults = {
      enabled: false,
      voice: 'alloy',
      assistantName: 'Assistant',
      introMessage: 'Hello! I can help you create todos, goals, issues, and manage your knowledge base. How can I assist you today?',
      speed: 1.0,
      language: 'en-US'
    };
    setLocalSettings(defaults);
  };

  const testVoice = () => {
    const utterance = new SpeechSynthesisUtterance(
      `Hello, I'm ${localSettings.assistantName}. ${localSettings.introMessage.substring(0, 100)}...`
    );
    utterance.rate = localSettings.speed;
    window.speechSynthesis.speak(utterance);
  };

  if (isLoading) {
    return (
      <Card id="voice">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mic className="h-5 w-5" />
            Voice Assistant Settings
          </CardTitle>
          <CardDescription>
            Loading voice settings...
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center p-8">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card id="voice" className="bg-gradient-to-br from-blue-900/20 to-purple-900/20 border-blue-700/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mic className="h-5 w-5" />
          Voice Assistant Settings
        </CardTitle>
        <CardDescription>
          Configure your AI voice assistant for hands-free task management
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Enable/Disable Toggle */}
        <div className="flex items-center justify-between">
          <Label htmlFor="voice-enabled" className="cursor-pointer">
            <div>
              <div className="font-medium">Enable Voice Assistant</div>
              <div className="text-sm text-muted-foreground">
                Allow voice commands and responses
              </div>
            </div>
          </Label>
          <Switch
            id="voice-enabled"
            checked={localSettings.enabled}
            onCheckedChange={(checked) => 
              setLocalSettings(prev => ({ ...prev, enabled: checked }))
            }
          />
        </div>

        {/* Assistant Name */}
        <div className="space-y-2">
          <Label htmlFor="assistant-name">Assistant Name</Label>
          <Input
            id="assistant-name"
            type="text"
            value={localSettings.assistantName}
            onChange={(e) => 
              setLocalSettings(prev => ({ ...prev, assistantName: e.target.value }))
            }
            placeholder="e.g., Jarvis, Assistant, Helper"
            maxLength={50}
            data-testid="input-assistant-name"
          />
          <p className="text-sm text-muted-foreground">
            What would you like to call your assistant?
          </p>
        </div>

        {/* Voice Selection */}
        <div className="space-y-2">
          <Label htmlFor="voice-select">Voice</Label>
          <Select 
            value={localSettings.voice}
            onValueChange={(value) => 
              setLocalSettings(prev => ({ ...prev, voice: value }))
            }
          >
            <SelectTrigger id="voice-select" data-testid="select-voice">
              <SelectValue placeholder="Select a voice" />
            </SelectTrigger>
            <SelectContent>
              {voiceOptions.map(option => (
                <SelectItem key={option.value} value={option.value}>
                  <div className="flex items-center gap-2">
                    <Volume2 className="h-4 w-4" />
                    <div>
                      <div className="font-medium">{option.label}</div>
                      <div className="text-xs text-muted-foreground">
                        {option.description}
                      </div>
                    </div>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Intro Message */}
        <div className="space-y-2">
          <Label htmlFor="intro-message">Introduction Message</Label>
          <Textarea
            id="intro-message"
            value={localSettings.introMessage}
            onChange={(e) => 
              setLocalSettings(prev => ({ ...prev, introMessage: e.target.value }))
            }
            placeholder="What should your assistant say when activated?"
            maxLength={500}
            rows={4}
            className="resize-none"
            data-testid="textarea-intro-message"
          />
          <p className="text-sm text-muted-foreground">
            {localSettings.introMessage.length}/500 characters
          </p>
        </div>

        {/* Speed Control */}
        <div className="space-y-2">
          <Label htmlFor="voice-speed">Speaking Speed</Label>
          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground min-w-[60px]">
              {localSettings.speed.toFixed(1)}x
            </span>
            <Slider
              id="voice-speed"
              min={0.5}
              max={2.0}
              step={0.1}
              value={[localSettings.speed]}
              onValueChange={(value) => 
                setLocalSettings(prev => ({ ...prev, speed: value[0] }))
              }
              className="flex-1"
              data-testid="slider-voice-speed"
            />
          </div>
          <p className="text-sm text-muted-foreground">
            Adjust how fast the assistant speaks
          </p>
        </div>

        {/* Language Selection */}
        <div className="space-y-2">
          <Label htmlFor="language-select">Language</Label>
          <Select 
            value={localSettings.language}
            onValueChange={(value) => 
              setLocalSettings(prev => ({ ...prev, language: value }))
            }
          >
            <SelectTrigger id="language-select" data-testid="select-language">
              <SelectValue placeholder="Select language" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="en-US">English (US)</SelectItem>
              <SelectItem value="en-GB">English (UK)</SelectItem>
              <SelectItem value="es-ES">Spanish</SelectItem>
              <SelectItem value="fr-FR">French</SelectItem>
              <SelectItem value="de-DE">German</SelectItem>
              <SelectItem value="it-IT">Italian</SelectItem>
              <SelectItem value="pt-BR">Portuguese (Brazil)</SelectItem>
              <SelectItem value="ja-JP">Japanese</SelectItem>
              <SelectItem value="zh-CN">Chinese (Simplified)</SelectItem>
              <SelectItem value="ko-KR">Korean</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={testVoice}
            variant="outline"
            className="flex items-center gap-2"
            data-testid="button-test-voice"
          >
            <Volume2 className="h-4 w-4" />
            Test Voice
          </Button>
          <Button
            onClick={handleReset}
            variant="outline"
            className="flex items-center gap-2"
            data-testid="button-reset-voice"
          >
            <RotateCcw className="h-4 w-4" />
            Reset to Defaults
          </Button>
          <Button
            onClick={handleSave}
            disabled={saveSettingsMutation.isPending}
            className="flex items-center gap-2 ml-auto"
            data-testid="button-save-voice"
          >
            {saveSettingsMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save Settings
          </Button>
        </div>

        {/* Information Box */}
        <div className="rounded-lg bg-muted/50 p-4 space-y-2">
          <h4 className="text-sm font-medium flex items-center gap-2">
            <Settings className="h-4 w-4" />
            Voice Assistant Capabilities
          </h4>
          <ul className="text-sm text-muted-foreground space-y-1 ml-6 list-disc">
            <li>Create and manage todos, goals, and issues</li>
            <li>Add items to your knowledge base</li>
            <li>Search across all your content</li>
            <li>Answer questions about your projects</li>
            <li>Hands-free navigation while multitasking</li>
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
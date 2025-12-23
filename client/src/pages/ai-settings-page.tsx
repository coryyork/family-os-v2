import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { 
  Bot, 
  MessageSquare,
  Settings,
  Mic,
  X,
  Plus
} from "lucide-react";
import type { AISettings } from "@shared/schema";

export default function AISettingsPage() {
  const { user } = useAuth();
  const { teams, selectedTeamId, setSelectedTeamId } = useTeam();
  const { toast } = useToast();
  
  // Local state for personality traits as tags
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  
  // Local state for textarea fields to enable debounced saving
  const [localCustomIntro, setLocalCustomIntro] = useState("");
  const [localGreeting, setLocalGreeting] = useState("");
  const [localSystemPrompt, setLocalSystemPrompt] = useState("");
  
  // Debounce timeout refs
  const customIntroTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const greetingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const systemPromptTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  // Fetch AI settings
  const { data: settings, isLoading: settingsLoading } = useQuery({
    queryKey: ["/api/ai/settings"],
  });
  
  // Sync tags and textarea fields when settings load
  useEffect(() => {
    if (settings) {
      const s = settings as AISettings;
      const traitsValue = (settings as any)?.personalityTraits;
      if (Array.isArray(traitsValue)) {
        setTags(traitsValue);
      } else if (typeof traitsValue === 'string' && traitsValue) {
        // Fallback for legacy string format
        setTags(traitsValue.split(',').map(t => t.trim()).filter(t => t.length > 0));
      } else {
        setTags([]);
      }
      // Sync textarea local state
      setLocalCustomIntro(s.customIntro || "");
      setLocalGreeting(s.greeting || "");
      setLocalSystemPrompt(s.systemPrompt || "");
    }
  }, [settings]);
  
  // Cleanup debounce timeouts on unmount
  useEffect(() => {
    return () => {
      if (customIntroTimeoutRef.current) clearTimeout(customIntroTimeoutRef.current);
      if (greetingTimeoutRef.current) clearTimeout(greetingTimeoutRef.current);
      if (systemPromptTimeoutRef.current) clearTimeout(systemPromptTimeoutRef.current);
    };
  }, []);
  
  // Debounced save handlers for textarea fields
  const handleCustomIntroChange = (value: string) => {
    setLocalCustomIntro(value);
    if (customIntroTimeoutRef.current) clearTimeout(customIntroTimeoutRef.current);
    customIntroTimeoutRef.current = setTimeout(() => {
      updateSettingsMutation.mutate({ updates: { customIntro: value }, silent: true });
    }, 500);
  };
  
  const handleGreetingChange = (value: string) => {
    setLocalGreeting(value);
    if (greetingTimeoutRef.current) clearTimeout(greetingTimeoutRef.current);
    greetingTimeoutRef.current = setTimeout(() => {
      updateSettingsMutation.mutate({ updates: { greeting: value }, silent: true });
    }, 500);
  };
  
  const handleSystemPromptChange = (value: string) => {
    setLocalSystemPrompt(value);
    if (systemPromptTimeoutRef.current) clearTimeout(systemPromptTimeoutRef.current);
    systemPromptTimeoutRef.current = setTimeout(() => {
      updateSettingsMutation.mutate({ updates: { systemPrompt: value }, silent: true });
    }, 500);
  };
  
  // Save on blur handlers (cancel any pending debounce and save immediately)
  const handleCustomIntroBlur = () => {
    if (customIntroTimeoutRef.current) clearTimeout(customIntroTimeoutRef.current);
    const currentValue = (settings as AISettings | null)?.customIntro || "";
    if (localCustomIntro !== currentValue) {
      updateSettingsMutation.mutate({ updates: { customIntro: localCustomIntro }, silent: true });
    }
  };
  
  const handleGreetingBlur = () => {
    if (greetingTimeoutRef.current) clearTimeout(greetingTimeoutRef.current);
    const currentValue = (settings as AISettings | null)?.greeting || "";
    if (localGreeting !== currentValue) {
      updateSettingsMutation.mutate({ updates: { greeting: localGreeting }, silent: true });
    }
  };
  
  const handleSystemPromptBlur = () => {
    if (systemPromptTimeoutRef.current) clearTimeout(systemPromptTimeoutRef.current);
    const currentValue = (settings as AISettings | null)?.systemPrompt || "";
    if (localSystemPrompt !== currentValue) {
      updateSettingsMutation.mutate({ updates: { systemPrompt: localSystemPrompt }, silent: true });
    }
  };
  
  // Add tag handler
  const handleAddTag = () => {
    const trimmed = tagInput.trim();
    if (!trimmed) return;
    
    // Validate: max 20 chars, alphanumeric + spaces/hyphens, no duplicates
    if (trimmed.length > 20) {
      toast({
        title: "Trait too long",
        description: "Personality traits must be 20 characters or less",
        variant: "destructive",
      });
      return;
    }
    
    if (!/^[a-z0-9\s\-]+$/i.test(trimmed)) {
      toast({
        title: "Invalid characters",
        description: "Use only letters, numbers, spaces, and hyphens",
        variant: "destructive",
      });
      return;
    }
    
    // Check for duplicates case-insensitively but preserve original casing
    if (tags.some(t => t.toLowerCase() === trimmed.toLowerCase())) {
      toast({
        title: "Duplicate trait",
        description: "This personality trait already exists",
        variant: "destructive",
      });
      return;
    }
    
    if (tags.length >= 10) {
      toast({
        title: "Too many traits",
        description: "Maximum 10 personality traits allowed",
        variant: "destructive",
      });
      return;
    }
    
    const newTags = [...tags, trimmed];
    setTags(newTags);
    setTagInput("");
    
    // Save immediately (silently for traits)
    updateSettingsMutation.mutate({ updates: { personalityTraits: newTags.join(', ') }, silent: true });
  };
  
  // Remove tag handler
  const handleRemoveTag = (index: number) => {
    const newTags = tags.filter((_, i) => i !== index);
    setTags(newTags);
    
    // Save immediately (silently for traits)
    updateSettingsMutation.mutate({ updates: { personalityTraits: newTags.join(', ') }, silent: true });
  };
  
  // Handle Enter key
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddTag();
    } else if (e.key === 'Backspace' && tagInput === '' && tags.length > 0) {
      // Remove last tag if backspace on empty input
      handleRemoveTag(tags.length - 1);
    }
  };
  
  // Update settings mutation with optimistic updates
  const updateSettingsMutation = useMutation({
    mutationFn: async ({ updates, silent }: { updates: Partial<AISettings>, silent?: boolean }) => {
      const res = await apiRequest("PUT", "/api/ai/settings", updates);
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || "Failed to update settings");
      }
      return { data: await res.json(), silent };
    },
    onMutate: async ({ updates, silent }) => {
      // Cancel outgoing refetches to avoid overwriting optimistic update
      await queryClient.cancelQueries({ queryKey: ["/api/ai/settings"] });
      
      // Snapshot previous value
      const previousSettings = queryClient.getQueryData(["/api/ai/settings"]);
      
      // Optimistically update cache
      queryClient.setQueryData(["/api/ai/settings"], (old: any) => ({
        ...old,
        ...updates
      }));
      
      return { previousSettings, silent };
    },
    onSuccess: (result, variables, context) => {
      // Always apply server-normalized response to cache
      queryClient.setQueryData(["/api/ai/settings"], result.data);
      
      // Show toast and refetch for non-silent updates
      if (!context?.silent) {
        queryClient.invalidateQueries({ queryKey: ["/api/ai/settings"] });
        toast({
          title: "Settings updated",
          description: "Your AI settings have been saved.",
        });
      }
    },
    onError: (error: Error, variables, context) => {
      // Rollback on error
      if (context?.previousSettings) {
        queryClient.setQueryData(["/api/ai/settings"], context.previousSettings);
      }
      toast({
        title: "Failed to update settings",
        description: error.message || "Please check your input and try again.",
        variant: "destructive",
      });
    },
  });
  
  
  const handleTeamChange = (teamId: string) => {
    setSelectedTeamId(teamId);
  };

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar 
        user={user} 
        teams={teams || []} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={handleTeamChange}
      />
      
      <div className="flex-1 flex flex-col">
        <Header 
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
          user={user || undefined}
        />
        
        <main className="flex-1 container max-w-6xl mx-auto py-8 px-4">
          <div className="mb-8">
            <h1 className="text-3xl font-bold flex items-center gap-2">
              <Bot className="h-8 w-8" />
              AI Assistant Settings
            </h1>
            <p className="text-muted-foreground mt-2">
              Configure Zero, your AI assistant, and manage the knowledge base.
            </p>
          </div>
          
          {/* Settings Card */}
          <Card className="mb-8">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Settings className="h-5 w-5" />
                Assistant Configuration
              </CardTitle>
              <CardDescription>
                Customize how Zero works for you
              </CardDescription>
            </CardHeader>
            <CardContent>
          {settingsLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <Label htmlFor="allow-write" className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4" />
                    Allow Zero to Modify Data
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    Let Zero create and update tasks, goals, and other items on your behalf
                  </p>
                </div>
                <Switch
                  id="allow-write"
                  checked={(settings as AISettings | null)?.allowZeroWrite ?? true}
                  onCheckedChange={(checked) =>
                    updateSettingsMutation.mutate({ updates: { allowZeroWrite: checked } })
                  }
                  data-testid="toggle-write-access"
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="custom-name">Assistant Name</Label>
                <Input
                  id="custom-name"
                  placeholder="Give your AI assistant a name (e.g., Alex, Jamie, Zero)..."
                  value={(settings as AISettings | null)?.customName || "Zero"}
                  onChange={(e) =>
                    updateSettingsMutation.mutate({ updates: { customName: e.target.value } })
                  }
                  data-testid="input-custom-name"
                />
                <p className="text-xs text-muted-foreground">
                  This is how your AI assistant will introduce itself in conversations
                </p>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="custom-intro">Custom Conversation Intro</Label>
                <Textarea
                  id="custom-intro"
                  placeholder={`Customize how ${(settings as AISettings | null)?.customName || "your AI assistant"} greets you at the start of each conversation...`}
                  value={localCustomIntro}
                  onChange={(e) => handleCustomIntroChange(e.target.value)}
                  onBlur={handleCustomIntroBlur}
                  className="min-h-[80px]"
                  data-testid="input-custom-intro"
                />
                <p className="text-xs text-muted-foreground">
                  This message will be used when Zero starts a new conversation with you
                </p>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="greeting" className="flex items-center gap-2">
                  <Mic className="h-4 w-4" />
                  Voice Greeting
                </Label>
                <Textarea
                  id="greeting"
                  placeholder={`What ${(settings as AISettings | null)?.customName || "your AI assistant"} should say when you start a voice session (e.g., "Hey! How can I help you today?")...`}
                  value={localGreeting}
                  onChange={(e) => handleGreetingChange(e.target.value)}
                  onBlur={handleGreetingBlur}
                  className="min-h-[80px]"
                  data-testid="input-greeting"
                />
                <p className="text-xs text-muted-foreground">
                  When you turn on voice mode, {(settings as AISettings | null)?.customName || "your AI assistant"} will automatically greet you with this message
                </p>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="system-prompt">Custom Instructions</Label>
                <Textarea
                  id="system-prompt"
                  placeholder="Add any specific instructions for how Zero should behave or respond..."
                  value={localSystemPrompt}
                  onChange={(e) => handleSystemPromptChange(e.target.value)}
                  onBlur={handleSystemPromptBlur}
                  className="min-h-[100px]"
                  data-testid="input-system-prompt"
                />
                <p className="text-xs text-muted-foreground">
                  These instructions will be included in every conversation with Zero
                </p>
              </div>
              
              <div className="space-y-3">
                <Label htmlFor="personality-traits">Personality Traits</Label>
                <div className="flex gap-2">
                  <Input
                    id="personality-traits"
                    placeholder="Add a trait (e.g., friendly, professional, concise)..."
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    data-testid="input-personality-traits"
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    onClick={handleAddTag}
                    size="sm"
                    data-testid="button-add-trait"
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    Add
                  </Button>
                </div>
                
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-2 p-3 bg-muted/50 rounded-md border">
                    {tags.map((tag, index) => (
                      <Badge
                        key={index}
                        variant="secondary"
                        className="flex items-center gap-1 px-3 py-1"
                        data-testid={`badge-trait-${index}`}
                      >
                        {tag}
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(index)}
                          className="ml-1 hover:bg-destructive/20 rounded-full p-0.5"
                          aria-label={`Remove trait ${tag}`}
                          data-testid={`button-remove-trait-${index}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
                
                <p className="text-xs text-muted-foreground">
                  Type a keyword and press Enter or click Add. Each trait appears as a tag below. Max 10 traits, 20 characters each.
                </p>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="voice" className="flex items-center gap-2">
                  <Mic className="h-4 w-4" />
                  Voice Selection
                </Label>
                <Select
                  value={(settings as AISettings | null)?.voice || "alloy"}
                  onValueChange={(value) =>
                    updateSettingsMutation.mutate({ updates: { voice: value as "alloy" | "ash" | "ballad" | "coral" | "echo" | "sage" | "shimmer" | "verse" | "marin" | "cedar" } })
                  }
                >
                  <SelectTrigger id="voice" data-testid="select-voice">
                    <SelectValue placeholder="Select a voice" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="alloy">Alloy (Neutral)</SelectItem>
                    <SelectItem value="ash">Ash (Smooth)</SelectItem>
                    <SelectItem value="ballad">Ballad (Melodic)</SelectItem>
                    <SelectItem value="coral">Coral (Warm)</SelectItem>
                    <SelectItem value="echo">Echo (Professional)</SelectItem>
                    <SelectItem value="sage">Sage (Wise)</SelectItem>
                    <SelectItem value="shimmer">Shimmer (Bright)</SelectItem>
                    <SelectItem value="verse">Verse (Poetic)</SelectItem>
                    <SelectItem value="marin">Marin (Fresh)</SelectItem>
                    <SelectItem value="cedar">Cedar (Grounded)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Choose the voice for your AI assistant when using voice mode
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
        </main>
      </div>
    </div>
  );
  
}
import { useState } from "react";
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
  Mic
} from "lucide-react";
import type { AISettings } from "@shared/schema";

export default function AISettingsPage() {
  const { user } = useAuth();
  const { teams, selectedTeamId, setSelectedTeamId } = useTeam();
  const { toast } = useToast();
  
  // Fetch AI settings
  const { data: settings, isLoading: settingsLoading } = useQuery({
    queryKey: ["/api/ai/settings"],
  });
  
  // Update settings mutation
  const updateSettingsMutation = useMutation({
    mutationFn: async (updates: Partial<AISettings>) => {
      const res = await apiRequest("PUT", "/api/ai/settings", updates);
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || "Failed to update settings");
      }
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ai/settings"] });
      toast({
        title: "Settings updated",
        description: "Your AI settings have been saved.",
      });
    },
    onError: (error: Error) => {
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
          onNewItem={() => {
            console.log("New item clicked from AI settings page");
          }} 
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
                    updateSettingsMutation.mutate({ allowZeroWrite: checked })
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
                    updateSettingsMutation.mutate({ customName: e.target.value })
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
                  value={(settings as AISettings | null)?.customIntro || ""}
                  onChange={(e) =>
                    updateSettingsMutation.mutate({ customIntro: e.target.value })
                  }
                  className="min-h-[80px]"
                  data-testid="input-custom-intro"
                />
                <p className="text-xs text-muted-foreground">
                  This message will be used when Zero starts a new conversation with you
                </p>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="system-prompt">Custom Instructions</Label>
                <Textarea
                  id="system-prompt"
                  placeholder="Add any specific instructions for how Zero should behave or respond..."
                  value={(settings as AISettings | null)?.systemPrompt || ""}
                  onChange={(e) =>
                    updateSettingsMutation.mutate({ systemPrompt: e.target.value })
                  }
                  className="min-h-[100px]"
                  data-testid="input-system-prompt"
                />
                <p className="text-xs text-muted-foreground">
                  These instructions will be included in every conversation with Zero
                </p>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="personality-traits">Personality Traits</Label>
                <Input
                  id="personality-traits"
                  placeholder="e.g., friendly, professional, concise, humorous, empathetic..."
                  value={(settings as AISettings | null)?.personalityTraits || ""}
                  onChange={(e) =>
                    updateSettingsMutation.mutate({ personalityTraits: e.target.value })
                  }
                  data-testid="input-personality-traits"
                />
                <p className="text-xs text-muted-foreground">
                  Enter keywords that describe how you want your AI assistant to behave (comma-separated)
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
                    updateSettingsMutation.mutate({ voice: value as "alloy" | "echo" | "fable" | "onyx" | "nova" | "shimmer" })
                  }
                >
                  <SelectTrigger id="voice" data-testid="select-voice">
                    <SelectValue placeholder="Select a voice" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="alloy">Alloy (Neutral)</SelectItem>
                    <SelectItem value="echo">Echo (Professional)</SelectItem>
                    <SelectItem value="fable">Fable (Warm)</SelectItem>
                    <SelectItem value="onyx">Onyx (Deep)</SelectItem>
                    <SelectItem value="nova">Nova (Energetic)</SelectItem>
                    <SelectItem value="shimmer">Shimmer (Bright)</SelectItem>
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
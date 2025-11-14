import { Button } from "@/components/ui/button";
import { Plus, Download, Mic, MicOff, RefreshCw, Video } from "lucide-react";
import { NotificationsCenter } from "@/components/notifications/notifications-center";
import { ThemeToggle } from "@/components/theme-toggle";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePWAInstall } from "@/hooks/use-pwa-install";
import { Link } from "wouter";
import { SuperSearch } from "@/components/search/super-search";
import { useAI } from "@/contexts/ai-context";
import { useVideo } from "@/contexts/VideoContext";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useState } from "react";
import type { User, Team } from "@shared/schema";

interface HeaderProps {
  onNewItem: () => void;
  teams?: Team[];
  selectedTeamId?: string;
  onTeamChange?: (teamId: string) => void;
  user?: User;
}

export default function Header({ onNewItem, teams = [], selectedTeamId, onTeamChange, user }: HeaderProps) {
  const pwa = usePWAInstall();
  const { isVoiceEnabled, isVoiceConnected, setVoiceEnabled } = useAI();
  const { isCallActive, startCall } = useVideo();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    
    // Invalidate all queries to refetch fresh data
    await queryClient.invalidateQueries();
    
    // Small delay for visual feedback
    setTimeout(() => {
      setIsRefreshing(false);
      toast({
        title: "Refreshed",
        description: "All data has been updated.",
      });
    }, 500);
  };

  const handleStartCall = () => {
    if (!selectedTeamId) {
      toast({
        title: "No team selected",
        description: "Please select a team first to start a video call.",
        variant: "destructive",
      });
      return;
    }
    
    if (isCallActive) {
      toast({
        title: "Call already active",
        description: "You're already in a video call.",
      });
      return;
    }
    
    startCall(selectedTeamId);
    toast({
      title: "Starting call...",
      description: "Connecting to team video room.",
    });
  };

  return (
    <header className="sticky top-0 z-50 bg-card border-b border-border">
      <div className="flex items-center px-4 sm:px-6 py-3 sm:py-4 gap-2 sm:gap-4">
        {/* Left section - Title and description */}
        <div className="hidden sm:flex flex-shrink-0 pl-12 md:pl-0">
          <div>
            <h1 className="text-lg sm:text-2xl font-bold text-card-foreground whitespace-nowrap">Team Dashboard</h1>
            <p className="text-sm text-muted-foreground hidden lg:block mt-0.5 whitespace-nowrap">
              Welcome back{user?.name ? `, ${user.name}` : ''}! Here's what's happening with your team.
            </p>
          </div>
        </div>

        {/* Mobile title - simplified with space for menu button */}
        <div className="sm:hidden flex-shrink-0 ml-8 lg:ml-0">
          <h1 className="text-lg font-bold text-card-foreground whitespace-nowrap">Dashboard</h1>
        </div>

        {/* Spacer to push right section */}
        <div className="flex-1"></div>
        
        {/* Right section - Actions */}
        <div className="flex items-center space-x-1 sm:space-x-3 flex-shrink-0">
          <SuperSearch variant="icon" />
          
          {/* Refresh Button */}
          <Button
            onClick={handleRefresh}
            variant="ghost"
            size="sm"
            disabled={isRefreshing}
            className="relative"
            data-testid="button-refresh"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </Button>
          
          {/* Video Call Button - only show when team is selected */}
          {selectedTeamId && (
            <Button
              onClick={handleStartCall}
              variant={isCallActive ? "default" : "outline"}
              size="sm"
              className={`relative ${
                isCallActive 
                  ? 'bg-primary text-primary-foreground hover:opacity-90' 
                  : 'border-primary/20 hover:border-primary/40'
              }`}
              data-testid="button-start-call"
            >
              <Video className="w-4 h-4" />
              {isCallActive && (
                <span 
                  className="absolute -top-1 -right-1 w-2 h-2 bg-green-500 rounded-full animate-pulse" 
                  data-testid="status-call-active"
                />
              )}
            </Button>
          )}
          
          <ThemeToggle />
          
          {/* Voice Assistant Toggle */}
          <Button
            onClick={() => setVoiceEnabled(!isVoiceEnabled)}
            variant={isVoiceEnabled ? "default" : "outline"}
            size="sm"
            className={`relative ${
              isVoiceEnabled 
                ? 'bg-primary text-primary-foreground hover:opacity-90' 
                : 'border-primary/20 hover:border-primary/40'
            }`}
            data-testid="button-voice-toggle"
          >
            {isVoiceEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            {isVoiceEnabled && isVoiceConnected && (
              <span 
                className="absolute -top-1 -right-1 w-2 h-2 bg-green-500 rounded-full animate-pulse" 
                data-testid="status-voice-connected"
              />
            )}
          </Button>
          
          {/* Install App Button - only show when PWA can be installed */}
          {pwa.canInstall && pwa.showPrompt && (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="border-primary/20 hover:border-primary/40"
              data-testid="button-install-header"
            >
              <Link href="/install">
                <Download className="w-4 h-4 sm:mr-2" />
                <span className="hidden sm:inline">Install App</span>
              </Link>
            </Button>
          )}
          <Button 
            onClick={onNewItem}
            className="bg-primary text-primary-foreground hover:opacity-90"
            size="sm"
            data-testid="button-new-item"
          >
            <Plus className="w-4 h-4 sm:mr-2" />
            <span className="hidden sm:inline">New Item</span>
          </Button>
          <NotificationsCenter />
        </div>
      </div>
      

      {/* Mobile Team Switcher - Separate row */}
      {teams && teams.length > 0 && onTeamChange && selectedTeamId && (
        <div className="md:hidden px-4 pb-3 bg-muted/30 border-t border-border">
          <div className="bg-background rounded-lg border border-border shadow-sm p-3">
            <Select value={selectedTeamId} onValueChange={onTeamChange}>
              <SelectTrigger className="w-full border-2 border-primary/20 hover:border-primary/40 focus:border-primary bg-background font-medium" data-testid="select-team-mobile">
                <SelectValue placeholder="Select a team" />
              </SelectTrigger>
              <SelectContent>
                {teams.map((team) => (
                  <SelectItem key={team.id} value={team.id} data-testid={`team-option-mobile-${team.id}`}>
                    {team.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}
    </header>
  );
}

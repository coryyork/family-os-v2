import { Button } from "@/components/ui/button";
import { Plus, Download, Mic, MicOff, RefreshCw, Pause, Play, Calendar, Home, Bot, Loader2 } from "lucide-react";
import { NotificationsCenter } from "@/components/notifications/notifications-center";
import { ThemeToggle } from "@/components/theme-toggle";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePWAInstall } from "@/hooks/use-pwa-install";
import { Link } from "wouter";
import { SuperSearch } from "@/components/search/super-search";
import { useAI } from "@/contexts/ai-context";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useState, useRef, useCallback } from "react";
import UniversalNewItemDialog from "@/components/forms/universal-new-item-dialog";
import CalendarDrawer from "@/components/layout/calendar-drawer";
import { useVoiceRecording } from "@/hooks/use-voice-recording";
import type { User, Team } from "@shared/schema";

export interface VoiceParsedData {
  type: "todo" | "issue" | "goal" | "headline";
  title: string;
  description: string;
  priority: string;
  dueDate: string | null;
}

interface HeaderProps {
  teams?: Team[];
  selectedTeamId?: string;
  onTeamChange?: (teamId: string) => void;
  user?: User;
  title?: string;
  subtitle?: string;
  hideTitle?: boolean;
  teamBarActions?: React.ReactNode;
}

export default function Header({ teams = [], selectedTeamId, onTeamChange, user, title, subtitle, hideTitle = false, teamBarActions }: HeaderProps) {
  const pwa = usePWAInstall();
  const { isVoiceEnabled, isVoiceConnected, setVoiceEnabled, isVoiceMuted, setVoiceMuted, setIsOpen: setAIChatOpen } = useAI();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showNewItemDialog, setShowNewItemDialog] = useState(false);
  const [showCalendarDrawer, setShowCalendarDrawer] = useState(false);
  const [voiceParsedData, setVoiceParsedData] = useState<VoiceParsedData | null>(null);
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);
  
  // Voice recording for New Item button
  const { state: voiceState, startRecording, stopRecording, cancelRecording } = useVoiceRecording();
  const holdTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isHoldingRef = useRef(false);
  const HOLD_THRESHOLD = 300; // 300ms to trigger recording

  const handleNewItemMouseDown = useCallback(() => {
    isHoldingRef.current = false;
    holdTimerRef.current = setTimeout(async () => {
      isHoldingRef.current = true;
      await startRecording();
      toast({
        title: "Recording...",
        description: "Speak your item. Release to process.",
      });
    }, HOLD_THRESHOLD);
  }, [startRecording, toast]);

  const handleNewItemMouseUp = useCallback(async () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    if (isHoldingRef.current && voiceState.isRecording) {
      // Was holding and recording - stop and process
      setIsProcessingVoice(true);
      const audioBlob = await stopRecording();
      
      if (audioBlob && audioBlob.size > 0) {
        try {
          const formData = new FormData();
          formData.append('audio', audioBlob, 'recording.webm');
          
          const response = await fetch('/api/voice/transcribe-and-parse', {
            method: 'POST',
            body: formData,
            credentials: 'include',
          });
          
          if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to process voice');
          }
          
          const result = await response.json();
          
          toast({
            title: "Voice processed",
            description: `"${result.transcription}"`,
          });
          
          // Set the parsed data and open the dialog
          setVoiceParsedData(result.parsedData);
          setShowNewItemDialog(true);
        } catch (error) {
          console.error('Voice processing error:', error);
          toast({
            title: "Voice processing failed",
            description: error instanceof Error ? error.message : "Please try again",
            variant: "destructive",
          });
        }
      }
      setIsProcessingVoice(false);
    } else if (!isHoldingRef.current) {
      // Was a quick click - just open dialog normally
      setShowNewItemDialog(true);
    }
    
    isHoldingRef.current = false;
  }, [voiceState.isRecording, stopRecording, toast]);

  const handleNewItemMouseLeave = useCallback(() => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (voiceState.isRecording) {
      cancelRecording();
      toast({
        title: "Recording cancelled",
        description: "Move back to button to continue",
      });
    }
    isHoldingRef.current = false;
  }, [voiceState.isRecording, cancelRecording, toast]);

  const handleDialogClose = useCallback(() => {
    setShowNewItemDialog(false);
    setVoiceParsedData(null);
  }, []);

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

  return (
    <header className="sticky top-0 z-50 bg-card border-b border-border">
      <div className="flex items-center px-4 sm:px-6 py-3 sm:py-4 gap-2 sm:gap-4">
        {/* Left section - Title and description */}
        {!hideTitle && (
          <>
            <div className="hidden sm:flex flex-shrink-0 pl-12 md:pl-0">
              <div>
                <h1 className="text-lg sm:text-2xl font-bold text-card-foreground whitespace-nowrap">
                  {title || "Team Dashboard"}
                </h1>
                <p className="text-sm text-muted-foreground hidden lg:block mt-0.5 whitespace-nowrap">
                  {subtitle || `Welcome back${user?.name ? `, ${user.name}` : ''}! Here's what's happening with your team.`}
                </p>
              </div>
            </div>

          </>
        )}

        {/* Spacer to push right section */}
        <div className={`flex-1 ${hideTitle ? 'pl-12 md:pl-0' : ''}`}></div>
        
        {/* Right section - Actions */}
        <div className="flex items-center space-x-1 sm:space-x-3 flex-shrink-0">
          {/* My Day Zero Button - visible on mobile */}
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="sm:hidden"
            data-testid="button-my-day-zero"
            title="My Day Zero"
          >
            <Link href="/dashboard">
              <Home className="w-4 h-4" />
            </Link>
          </Button>
          
          <SuperSearch variant="icon" />
          
          {/* Calendar Drawer Button */}
          <Button
            onClick={() => setShowCalendarDrawer(true)}
            variant="ghost"
            size="sm"
            className="relative"
            data-testid="button-calendar-drawer"
            title="View today's calendar"
          >
            <Calendar className="w-4 h-4" />
          </Button>
          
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
          
          {/* Mute Button replaces ThemeToggle when voice is active, otherwise show ThemeToggle */}
          {isVoiceEnabled && isVoiceConnected ? (
            <Button
              onClick={() => setVoiceMuted(!isVoiceMuted)}
              variant={isVoiceMuted ? "secondary" : "outline"}
              size="sm"
              className={isVoiceMuted ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400' : 'border-primary/20 hover:border-primary/40'}
              data-testid="button-voice-mute"
              title={isVoiceMuted ? "Resume listening" : "Pause listening"}
            >
              {isVoiceMuted ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </Button>
          ) : (
            <ThemeToggle />
          )}
          
          {/* Voice Assistant Toggle */}
          <Button
            onClick={() => setVoiceEnabled(!isVoiceEnabled)}
            variant={isVoiceEnabled ? "default" : "ghost"}
            size="sm"
            className={`relative ${
              isVoiceEnabled && isVoiceConnected
                ? 'bg-green-600 hover:bg-green-700 text-white' 
                : isVoiceEnabled
                ? 'bg-yellow-500 hover:bg-yellow-600 text-white'
                : ''
            }`}
            data-testid="button-voice-toggle"
          >
            <Mic className="w-4 h-4" />
          </Button>
          
          {/* AI Chat Button */}
          <Button
            onClick={() => setAIChatOpen(true)}
            variant="ghost"
            size="sm"
            data-testid="button-ai-chat"
            title="Open AI Assistant"
          >
            <Bot className="w-4 h-4" />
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
            onMouseDown={handleNewItemMouseDown}
            onMouseUp={handleNewItemMouseUp}
            onMouseLeave={handleNewItemMouseLeave}
            onTouchStart={handleNewItemMouseDown}
            onTouchEnd={handleNewItemMouseUp}
            className={`bg-primary text-primary-foreground hover:opacity-90 transition-all select-none ${
              voiceState.isRecording ? 'animate-pulse ring-2 ring-red-500 ring-offset-2' : ''
            } ${isProcessingVoice ? 'opacity-70' : ''}`}
            size="sm"
            disabled={isProcessingVoice}
            data-testid="button-new-item"
            title="Click to add item, or hold to record voice note"
          >
            {isProcessingVoice ? (
              <Loader2 className="w-4 h-4 sm:mr-2 animate-spin" />
            ) : voiceState.isRecording ? (
              <Mic className="w-4 h-4 sm:mr-2 text-red-200" />
            ) : (
              <Plus className="w-4 h-4 sm:mr-2" />
            )}
            <span className="hidden sm:inline">
              {isProcessingVoice ? 'Processing...' : voiceState.isRecording ? 'Recording...' : 'New Item'}
            </span>
          </Button>
          <NotificationsCenter />
        </div>
      </div>
      
      {/* Universal New Item Dialog - Always the same across all pages */}
      <UniversalNewItemDialog
        isOpen={showNewItemDialog}
        onClose={handleDialogClose}
        selectedTeamId={selectedTeamId !== "ALL" ? selectedTeamId : undefined}
        voiceParsedData={voiceParsedData}
      />
      
      {/* Calendar Drawer */}
      <CalendarDrawer
        isOpen={showCalendarDrawer}
        onClose={() => setShowCalendarDrawer(false)}
      />

      {/* Team Switcher Bar - Thin bar with dropdown */}
      {teams && teams.length > 0 && onTeamChange && (
        <div className="px-4 sm:px-6 py-1.5 bg-muted/30 border-t border-border flex items-center gap-2 flex-wrap">
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex-shrink-0">Team:</span>
          <Select value={selectedTeamId || "ALL"} onValueChange={onTeamChange}>
            <SelectTrigger className="h-7 w-auto min-w-[140px] max-w-[250px] border border-border hover:border-primary/40 focus:border-primary bg-background text-xs font-medium" data-testid="select-team">
              <SelectValue placeholder="Select a team">
                {selectedTeamId === "ALL" ? "🏢 All Teams" : teams.find(t => t.id === selectedTeamId)?.name || "Select a team"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL" data-testid="team-option-all">
                <span className="font-medium">🏢 All Teams</span>
              </SelectItem>
              {teams.map((team) => (
                <SelectItem key={team.id} value={team.id} data-testid={`team-option-${team.id}`}>
                  {team.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {teamBarActions && (
            <div className="flex items-center gap-3 ml-auto">
              {teamBarActions}
            </div>
          )}
        </div>
      )}
    </header>
  );
}

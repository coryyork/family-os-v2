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
import UniversalNewItemDialog, { type VoiceFormData } from "@/components/forms/universal-new-item-dialog";
import CalendarDrawer from "@/components/layout/calendar-drawer";
import { useVoiceRecording } from "@/hooks/use-voice-recording";
import type { User, Team } from "@shared/schema";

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
  
  // Voice recording state for long-press
  const { state: voiceState, startRecording, stopRecording, resetRecording } = useVoiceRecording();
  const [isVoiceRecordMode, setIsVoiceRecordMode] = useState(false);
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);
  const [voiceFormData, setVoiceFormData] = useState<VoiceFormData | undefined>(undefined);
  const longPressTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isLongPressRef = useRef(false);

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

  // Handle voice button press start (long-press detection)
  const handleVoiceButtonDown = useCallback(() => {
    isLongPressRef.current = false;
    
    // Start long-press timer (1 second)
    longPressTimeoutRef.current = setTimeout(async () => {
      isLongPressRef.current = true;
      setIsVoiceRecordMode(true);
      
      try {
        await startRecording();
        toast({
          title: "Recording...",
          description: "Speak now. Release to process.",
        });
      } catch (error: any) {
        toast({
          title: "Microphone Error",
          description: error.message || "Could not access microphone",
          variant: "destructive",
        });
        setIsVoiceRecordMode(false);
      }
    }, 1000);
  }, [startRecording, toast]);

  // Handle voice button release
  const handleVoiceButtonUp = useCallback(async () => {
    // Clear the long-press timer
    if (longPressTimeoutRef.current) {
      clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }

    // If it was a long press and we're recording, process the audio
    if (isLongPressRef.current && voiceState.isRecording) {
      setIsVoiceRecordMode(false);
      setIsProcessingVoice(true);
      
      try {
        const audioBlob = await stopRecording();
        
        if (!audioBlob) {
          toast({
            title: "Recording Error",
            description: "No audio was recorded",
            variant: "destructive",
          });
          setIsProcessingVoice(false);
          return;
        }

        // Send to backend for transcription and parsing
        const formData = new FormData();
        formData.append('audio', audioBlob, 'recording.webm');

        const response = await fetch('/api/ai/voice-transcribe', {
          method: 'POST',
          body: formData,
          credentials: 'include',
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || 'Failed to process voice');
        }

        const result = await response.json();
        
        toast({
          title: "Voice processed",
          description: `"${result.transcription.substring(0, 50)}${result.transcription.length > 50 ? '...' : ''}"`,
        });

        // Set form data and open dialog
        setVoiceFormData(result.formData);
        setShowNewItemDialog(true);
        
      } catch (error: any) {
        console.error('Voice processing error:', error);
        toast({
          title: "Processing Error",
          description: error.message || "Could not process voice recording",
          variant: "destructive",
        });
      } finally {
        setIsProcessingVoice(false);
        resetRecording();
      }
    } else if (!isLongPressRef.current) {
      // Short press - toggle voice assistant as before
      setVoiceEnabled(!isVoiceEnabled);
    }
    
    isLongPressRef.current = false;
  }, [voiceState.isRecording, stopRecording, resetRecording, toast, isVoiceEnabled, setVoiceEnabled]);

  // Handle closing the dialog - clear voice form data
  const handleCloseNewItemDialog = useCallback(() => {
    setShowNewItemDialog(false);
    setVoiceFormData(undefined);
  }, []);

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
          
          {/* Voice Assistant Toggle - Long press for voice recording */}
          <Button
            onMouseDown={handleVoiceButtonDown}
            onMouseUp={handleVoiceButtonUp}
            onMouseLeave={() => {
              if (longPressTimeoutRef.current) {
                clearTimeout(longPressTimeoutRef.current);
                longPressTimeoutRef.current = null;
              }
            }}
            onTouchStart={handleVoiceButtonDown}
            onTouchEnd={handleVoiceButtonUp}
            variant={isVoiceEnabled ? "default" : "ghost"}
            size="sm"
            disabled={isProcessingVoice}
            className={`relative ${
              isVoiceRecordMode || voiceState.isRecording
                ? 'bg-red-600 hover:bg-red-700 text-white animate-pulse'
                : isProcessingVoice
                ? 'bg-blue-500 text-white'
                : isVoiceEnabled && isVoiceConnected
                ? 'bg-green-600 hover:bg-green-700 text-white' 
                : isVoiceEnabled
                ? 'bg-yellow-500 hover:bg-yellow-600 text-white'
                : ''
            }`}
            data-testid="button-voice-toggle"
            title="Click to toggle voice assistant. Hold 1 sec to record voice note."
          >
            {isProcessingVoice ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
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
            onClick={() => {
              setVoiceFormData(undefined); // Clear any previous voice data
              setShowNewItemDialog(true);
            }}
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
      
      {/* Universal New Item Dialog - Always the same across all pages */}
      <UniversalNewItemDialog
        isOpen={showNewItemDialog}
        onClose={handleCloseNewItemDialog}
        selectedTeamId={selectedTeamId !== "ALL" ? selectedTeamId : undefined}
        initialFormData={voiceFormData}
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

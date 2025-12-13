import { Button } from "@/components/ui/button";
import { Plus, Download, Mic, MicOff, RefreshCw, Pause, Play, Calendar } from "lucide-react";
import { NotificationsCenter } from "@/components/notifications/notifications-center";
import { ThemeToggle } from "@/components/theme-toggle";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePWAInstall } from "@/hooks/use-pwa-install";
import { Link } from "wouter";
import { SuperSearch } from "@/components/search/super-search";
import { useAI } from "@/contexts/ai-context";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useState } from "react";
import UniversalNewItemDialog from "@/components/forms/universal-new-item-dialog";
import CalendarDrawer from "@/components/layout/calendar-drawer";
import type { User, Team } from "@shared/schema";

interface HeaderProps {
  teams?: Team[];
  selectedTeamId?: string;
  onTeamChange?: (teamId: string) => void;
  user?: User;
  title?: string;
  subtitle?: string;
  hideTitle?: boolean;
}

export default function Header({ teams = [], selectedTeamId, onTeamChange, user, title, subtitle, hideTitle = false }: HeaderProps) {
  const pwa = usePWAInstall();
  const { isVoiceEnabled, isVoiceConnected, setVoiceEnabled, isVoiceMuted, setVoiceMuted } = useAI();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showNewItemDialog, setShowNewItemDialog] = useState(false);
  const [showCalendarDrawer, setShowCalendarDrawer] = useState(false);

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

            {/* Mobile title - simplified with space for menu button */}
            <div className="sm:hidden flex-shrink-0 ml-8 lg:ml-0">
              <h1 className="text-lg font-bold text-card-foreground whitespace-nowrap">
                {title ? title.split(' ')[0] : "Dashboard"}
              </h1>
            </div>
          </>
        )}

        {/* Spacer to push right section */}
        <div className={`flex-1 ${hideTitle ? 'pl-12 md:pl-0' : ''}`}></div>
        
        {/* Right section - Actions */}
        <div className="flex items-center space-x-1 sm:space-x-3 flex-shrink-0">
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
            variant={isVoiceEnabled ? "default" : "outline"}
            size="sm"
            className={`relative ${
              isVoiceEnabled && isVoiceConnected
                ? 'bg-green-600 hover:bg-green-700 text-white' 
                : isVoiceEnabled
                ? 'bg-yellow-500 hover:bg-yellow-600 text-white'
                : 'border-primary/20 hover:border-primary/40'
            }`}
            data-testid="button-voice-toggle"
          >
            <Mic className="w-4 h-4" />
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
            onClick={() => setShowNewItemDialog(true)}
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
        onClose={() => setShowNewItemDialog(false)}
        selectedTeamId={selectedTeamId !== "ALL" ? selectedTeamId : undefined}
      />
      
      {/* Calendar Drawer */}
      <CalendarDrawer
        isOpen={showCalendarDrawer}
        onClose={() => setShowCalendarDrawer(false)}
      />

      {/* Team Switcher Bar - Desktop shows horizontal buttons, Mobile shows dropdown */}
      {teams && teams.length > 0 && onTeamChange && (
        <>
          {/* Desktop Team Bar - Horizontal button bar */}
          <div className="hidden md:flex px-4 sm:px-6 py-2 bg-muted/30 border-t border-border items-center gap-2 overflow-x-auto">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider mr-2 flex-shrink-0">Team:</span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <Button
                variant={selectedTeamId === "ALL" ? "default" : "outline"}
                size="sm"
                onClick={() => onTeamChange("ALL")}
                className={`h-7 px-3 text-xs font-medium ${
                  selectedTeamId === "ALL" 
                    ? "bg-primary text-primary-foreground" 
                    : "border-border hover:bg-accent hover:text-accent-foreground"
                }`}
                data-testid="team-bar-all"
              >
                🏢 All Teams
              </Button>
              {teams.map((team) => (
                <Button
                  key={team.id}
                  variant={selectedTeamId === team.id ? "default" : "outline"}
                  size="sm"
                  onClick={() => onTeamChange(team.id)}
                  className={`h-7 px-3 text-xs font-medium ${
                    selectedTeamId === team.id 
                      ? "bg-primary text-primary-foreground" 
                      : "border-border hover:bg-accent hover:text-accent-foreground"
                  }`}
                  data-testid={`team-bar-${team.id}`}
                >
                  {team.name}
                </Button>
              ))}
            </div>
          </div>
          
          {/* Mobile Team Switcher - Dropdown */}
          <div className="md:hidden px-4 pb-3 bg-muted/30 border-t border-border">
            <div className="bg-background rounded-lg border border-border shadow-sm p-3">
              <Select value={selectedTeamId || "ALL"} onValueChange={onTeamChange}>
                <SelectTrigger className="w-full border-2 border-primary/20 hover:border-primary/40 focus:border-primary bg-background font-medium" data-testid="select-team-mobile">
                  <SelectValue placeholder="Select a team">
                    {selectedTeamId === "ALL" ? "🏢 All Teams" : teams.find(t => t.id === selectedTeamId)?.name || "Select a team"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL" data-testid="team-option-mobile-all">
                    <span className="font-medium">🏢 All Teams</span>
                  </SelectItem>
                  {teams.map((team) => (
                    <SelectItem key={team.id} value={team.id} data-testid={`team-option-mobile-${team.id}`}>
                      {team.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </>
      )}
    </header>
  );
}

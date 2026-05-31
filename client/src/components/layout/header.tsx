import { Button } from "@/components/ui/button";
import { Plus, Download, Mic, RefreshCw, Pause, Play, Calendar, Home, Bot, ChevronDown } from "lucide-react";
import { NotificationsCenter } from "@/components/notifications/notifications-center";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePWAInstall } from "@/hooks/use-pwa-install";
import { Link, useLocation } from "wouter";
import { SuperSearch } from "@/components/search/super-search";
import { useAI } from "@/contexts/ai-context";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useState } from "react";
import UniversalNewItemDialog from "@/components/forms/universal-new-item-dialog";
import CalendarDrawer from "@/components/layout/calendar-drawer";
import type { User, Team } from "@shared/schema";

interface Company {
  id: string;
  name: string;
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
  const [, setLocation] = useLocation();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showNewItemDialog, setShowNewItemDialog] = useState(false);
  const [showCalendarDrawer, setShowCalendarDrawer] = useState(false);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | undefined>(undefined);

  const { data: companies = [] } = useQuery<Company[]>({
    queryKey: ["/api/companies"],
  });

  const handleRefresh = async () => {
    setIsRefreshing(true);
    
    await queryClient.invalidateQueries();
    
    setTimeout(() => {
      setIsRefreshing(false);
      toast({
        title: "Refreshed",
        description: "All data has been updated.",
      });
    }, 500);
  };

  const handleNewItemClick = () => {
    if (companies.length <= 1) {
      setSelectedCompanyId(undefined);
      setShowNewItemDialog(true);
    }
  };

  const handleOrgSelect = (companyId: string) => {
    setSelectedCompanyId(companyId);
    setShowNewItemDialog(true);
  };

  return (
    <header className="sticky top-0 z-50 bg-card border-b border-border">
      <div className="flex items-center px-4 sm:px-6 py-3 sm:py-4 gap-2 sm:gap-4">
        {/* Mobile brand - leaves room for the fixed hamburger button */}
        <Link
          href="/dashboard"
          className="flex items-center gap-2 lg:hidden pl-9 flex-shrink-0"
          data-testid="link-mobile-brand"
        >
          <div className="w-7 h-7 bg-foreground rounded flex items-center justify-center flex-shrink-0">
            <span className="text-background font-bold text-sm">0</span>
          </div>
          <span className="hidden sm:inline font-bold text-card-foreground text-base whitespace-nowrap">
            Family OS
          </span>
        </Link>

        {/* Left section - Title and description (desktop) */}
        {!hideTitle && (
          <div className="hidden lg:flex flex-shrink-0">
            <div>
              <h1 className="text-[17px] sm:text-[23px] font-bold text-card-foreground whitespace-nowrap">
                {title || "Team Dashboard"}
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5 whitespace-nowrap">
                {subtitle || `Welcome back${user?.name ? `, ${user.name}` : ''}! Here's what's happening with your team.`}
              </p>
            </div>
          </div>
        )}

        {/* Spacer to push right section */}
        <div className="flex-1"></div>
        
        {/* Right section - Actions */}
        <div className="flex items-center gap-1 sm:gap-3 flex-shrink-0">
          {/* My Day Zero Button - visible only on mobile */}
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

          {/* Desktop-only individual action buttons */}
          <Button
            onClick={() => setShowCalendarDrawer(true)}
            variant="ghost"
            size="sm"
            className="relative hidden sm:flex"
            data-testid="button-calendar-drawer"
            title="View today's calendar"
          >
            <Calendar className="w-4 h-4" />
          </Button>

          <Button
            onClick={handleRefresh}
            variant="ghost"
            size="sm"
            disabled={isRefreshing}
            className="relative hidden sm:flex"
            data-testid="button-refresh"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </Button>

          {isVoiceEnabled && isVoiceConnected && (
            <Button
              onClick={() => setVoiceMuted(!isVoiceMuted)}
              variant={isVoiceMuted ? "secondary" : "outline"}
              size="sm"
              className={`flex ${isVoiceMuted ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400' : 'border-primary/20 hover:border-primary/40'}`}
              data-testid="button-voice-mute"
              title={isVoiceMuted ? "Resume listening" : "Pause listening"}
            >
              {isVoiceMuted ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </Button>
          )}

          <Button
            onClick={() => setVoiceEnabled(!isVoiceEnabled)}
            variant={isVoiceEnabled ? "default" : "ghost"}
            size="sm"
            className={`relative flex ${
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

          <Button
            onClick={() => setAIChatOpen(true)}
            variant="ghost"
            size="sm"
            className="flex"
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

          {companies.length > 1 ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  className="bg-primary text-primary-foreground hover:opacity-90"
                  size="sm"
                  data-testid="button-new-item"
                >
                  <Plus className="w-4 h-4 sm:mr-2" />
                  <span className="hidden sm:inline">New Item</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Create item in...</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {companies.map((company) => (
                  <DropdownMenuItem
                    key={company.id}
                    onClick={() => handleOrgSelect(company.id)}
                    data-testid={`new-item-org-${company.id}`}
                  >
                    {company.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button 
              onClick={handleNewItemClick}
              className="bg-primary text-primary-foreground hover:opacity-90"
              size="sm"
              data-testid="button-new-item"
            >
              <Plus className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">New Item</span>
            </Button>
          )}
          <NotificationsCenter />
        </div>
      </div>
      
      <UniversalNewItemDialog
        isOpen={showNewItemDialog}
        onClose={() => {
          setShowNewItemDialog(false);
          setSelectedCompanyId(undefined);
        }}
        selectedTeamId={selectedCompanyId ? undefined : (selectedTeamId !== "ALL" ? selectedTeamId : undefined)}
        companyId={selectedCompanyId}
      />
      
      <CalendarDrawer
        isOpen={showCalendarDrawer}
        onClose={() => setShowCalendarDrawer(false)}
      />

      {/* Team Switcher Bar */}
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

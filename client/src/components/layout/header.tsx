import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { NotificationsCenter } from "@/components/notifications/notifications-center";
import { ThemeToggle } from "@/components/theme-toggle";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { User, Team } from "@shared/schema";

interface HeaderProps {
  onNewItem: () => void;
  teams?: Team[];
  selectedTeamId?: string;
  onTeamChange?: (teamId: string) => void;
}

export default function Header({ onNewItem, teams = [], selectedTeamId, onTeamChange }: HeaderProps) {
  return (
    <header className="bg-card border-b border-border">
      <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4">
        {/* Left section - Title and description */}
        <div className="flex-1 min-w-0 pl-10 md:pl-0">
          <div className="flex items-center gap-3">
            <h1 className="text-lg sm:text-2xl font-bold text-card-foreground truncate">Team Dashboard</h1>
            {selectedTeamId && (
              <div className="bg-primary/10 text-primary px-3 py-1 rounded-full text-sm font-medium">
                {teams.find(team => team.id === selectedTeamId)?.name || 'Unknown Team'}
              </div>
            )}
          </div>
          <p className="text-sm text-muted-foreground hidden sm:block mt-0.5">Welcome back! Here's what's happening with your team.</p>
        </div>
        
        {/* Right section - Actions */}
        <div className="flex items-center space-x-1 sm:space-x-3 flex-shrink-0">
          <ThemeToggle />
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
      {teams.length > 0 && onTeamChange && (
        <div className="md:hidden px-4 pb-3 border-t border-border/50">
          <Select value={selectedTeamId || ""} onValueChange={onTeamChange}>
            <SelectTrigger className="w-full" data-testid="select-team-mobile">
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
      )}
    </header>
  );
}

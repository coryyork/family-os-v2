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
    <header className="bg-card border-b border-border px-4 sm:px-6 py-3 sm:py-4">
      <div className="flex items-center justify-between">
        <div className="flex-1 min-w-0 ml-12 md:ml-0">
          <h1 className="text-lg sm:text-2xl font-bold text-card-foreground truncate">Team Dashboard</h1>
          <p className="text-sm text-muted-foreground hidden sm:block">Welcome back! Here's what's happening with your team.</p>
          
          {/* Mobile Team Switcher */}
          {teams.length > 0 && onTeamChange && (
            <div className="mt-2 md:hidden">
              <Select value={selectedTeamId} onValueChange={onTeamChange}>
                <SelectTrigger className="w-full max-w-xs" data-testid="select-team-mobile">
                  <SelectValue placeholder="Select a team" />
                </SelectTrigger>
                <SelectContent>
                  {teams.map((team) => (
                    <SelectItem key={team.id} value={team.id}>
                      {team.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
        <div className="flex items-center space-x-2 sm:space-x-4 flex-shrink-0">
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
    </header>
  );
}

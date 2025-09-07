import { Button } from "@/components/ui/button";
import { Plus, CheckSquare, AlertTriangle, Target } from "lucide-react";
import { NotificationsCenter } from "@/components/notifications/notifications-center";
import { ThemeToggle } from "@/components/theme-toggle";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useLocation } from "wouter";
import type { User, Team } from "@shared/schema";

interface HeaderProps {
  teams?: Team[];
  selectedTeamId?: string;
  onTeamChange?: (teamId: string) => void;
}

export default function Header({ teams = [], selectedTeamId, onTeamChange }: HeaderProps) {
  const [, setLocation] = useLocation();
  return (
    <header className="sticky top-0 z-50 bg-card border-b border-border">
      <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4">
        {/* Left section - Title and description */}
        <div className="flex-1 min-w-0 pl-12 md:pl-0">
          <h1 className="text-lg sm:text-2xl font-bold text-card-foreground truncate">Team Dashboard</h1>
          <p className="text-sm text-muted-foreground hidden sm:block mt-0.5">Welcome back! Here's what's happening with your team.</p>
        </div>
        
        {/* Right section - Actions */}
        <div className="flex items-center space-x-1 sm:space-x-3 flex-shrink-0">
          <ThemeToggle />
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
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem 
                onClick={() => setLocation('/todos')}
                className="cursor-pointer"
                data-testid="menu-create-todo"
              >
                <CheckSquare className="mr-2 h-4 w-4" />
                Create Todo
              </DropdownMenuItem>
              <DropdownMenuItem 
                onClick={() => setLocation('/issues')}
                className="cursor-pointer"
                data-testid="menu-create-issue"
              >
                <AlertTriangle className="mr-2 h-4 w-4" />
                Create Issue
              </DropdownMenuItem>
              <DropdownMenuItem 
                onClick={() => setLocation('/goals')}
                className="cursor-pointer"
                data-testid="menu-create-goal"
              >
                <Target className="mr-2 h-4 w-4" />
                Create Goal
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <NotificationsCenter />
        </div>
      </div>
      
      {/* Mobile Team Switcher - Separate row */}
      {teams && teams.length > 0 && onTeamChange && selectedTeamId && (
        <div className="md:hidden px-4 pb-3 border-t border-border/50">
          <Select value={selectedTeamId} onValueChange={onTeamChange}>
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

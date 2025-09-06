import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import StatsCards from "@/components/dashboard/stats-cards";
import WorldClocks from "@/components/dashboard/world-clocks";
import RecentGoals from "@/components/dashboard/recent-goals";
import TeamActivity from "@/components/dashboard/team-activity";
import UrgentTodos from "@/components/dashboard/urgent-todos";
import CriticalIssues from "@/components/dashboard/critical-issues";
import TeamMemberTodos from "@/components/dashboard/team-member-todos";
import { PhoneNumberPrompt } from "@/components/phone-number-prompt";
import { PWAInstallPrompt } from "@/components/pwa-install-prompt";
import { Loader2 } from "lucide-react";
import { Team, User } from "@shared/schema";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function HomePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedTeamId, setSelectedTeamId] = useState<string>(() => {
    // Initialize from localStorage if available
    const storedTeamId = localStorage.getItem('selectedTeamId') || "";
    console.log("Home page INIT - Reading from localStorage:", storedTeamId);
    return storedTeamId;
  });
  
  // Sync with localStorage changes
  useEffect(() => {
    const handleStorageChange = () => {
      const newTeamId = localStorage.getItem('selectedTeamId') || "";
      console.log("Home page - Storage event detected, new team:", newTeamId);
      if (newTeamId !== selectedTeamId) {
        setSelectedTeamId(newTeamId);
      }
    };
    
    // Check localStorage on mount in case it changed
    const currentStored = localStorage.getItem('selectedTeamId') || "";
    if (currentStored !== selectedTeamId) {
      console.log("Home page - Syncing with localStorage on mount:", currentStored);
      setSelectedTeamId(currentStored);
    }
    
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [selectedTeamId]);
  const [showPhonePrompt, setShowPhonePrompt] = useState(false);

  const { data: teams, isLoading: teamsLoading } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  const { data: currentUser } = useQuery<User>({
    queryKey: ["/api/user"],
  });

  const { data: dashboardStats, isLoading: statsLoading } = useQuery<{
    activeGoals: number;
    openTodos: number;
    openIssues: number;
    criticalIssues: number;
  }>({
    queryKey: ["/api/dashboard/stats", selectedTeamId],
    enabled: !!selectedTeamId,
  });

  // Handle team selection with persistence
  const handleTeamChange = (teamId: string) => {
    console.log("Team changed to:", teamId, "Team name:", teams?.find(t => t.id === teamId)?.name);
    
    // Save to localStorage FIRST (synchronously)
    try {
      localStorage.setItem('selectedTeamId', teamId);
      console.log("Saved to localStorage:", localStorage.getItem('selectedTeamId'));
    } catch (e) {
      console.error("Failed to save team selection:", e);
    }
    
    // Then update state
    setSelectedTeamId(teamId);
    
    // Force refresh all team-dependent queries
    queryClient.invalidateQueries({ queryKey: ['/api/teams', teamId] });
    queryClient.invalidateQueries({ queryKey: ['/api/dashboard/stats', teamId] });
    queryClient.invalidateQueries({ queryKey: ['/api/dashboard/team-todos'] });
    queryClient.invalidateQueries({ queryKey: ['/api/dashboard/teammates'] });
  };

  // Show phone number prompt if user doesn't have one
  useEffect(() => {
    if (currentUser && !currentUser.phoneNumber) {
      // Delay showing the prompt to let the UI load first
      const timer = setTimeout(() => {
        setShowPhonePrompt(true);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [currentUser]);

  // Validate stored team on app load (but don't auto-select)
  useEffect(() => {
    console.log("Validation running - Teams:", teams?.length, "Loading:", teamsLoading, "Selected:", selectedTeamId);
    // Only validate if teams are fully loaded and we have a selected team
    if (!teamsLoading && teams?.length && selectedTeamId) {
      // Check if stored team still exists in user's teams
      const teamExists = teams.some(team => team.id === selectedTeamId);
      console.log("Team exists check:", teamExists, "for team:", selectedTeamId);
      if (!teamExists) {
        console.log("Clearing invalid team selection:", selectedTeamId, "Available teams:", teams.map(t => ({id: t.id, name: t.name})));
        // Clear invalid selection but don't auto-select
        setSelectedTeamId("");
        localStorage.removeItem('selectedTeamId');
      }
    }
  }, [teams?.length, teamsLoading]); // Add teamsLoading to prevent validation during loading

  if (teamsLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!teams?.length) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-foreground mb-2">No Teams Found</h2>
          <p className="text-muted-foreground">You need to be assigned to a team to access the dashboard.</p>
        </div>
      </div>
    );
  }

  // Show team selection prompt if no team is selected
  if (!selectedTeamId && teams?.length > 0) {
    return (
      <div className="flex h-screen overflow-hidden bg-background">
        <Sidebar 
          user={user} 
          teams={teams} 
          selectedTeamId={selectedTeamId} 
          onTeamChange={handleTeamChange}
        />
        
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header 
            onNewItem={() => console.log("New item clicked")} 
            teams={teams}
            selectedTeamId={selectedTeamId}
            onTeamChange={handleTeamChange}
          />
          
          <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
            <div className="text-center">
              <h2 className="text-2xl font-semibold text-foreground mb-3">Select a Team</h2>
              <p className="text-muted-foreground mb-6">Please select a team from the sidebar to view your dashboard.</p>
              <Select value={selectedTeamId || ""} onValueChange={handleTeamChange}>
                <SelectTrigger className="w-64 mx-auto" data-testid="select-team-prompt">
                  <SelectValue placeholder="Choose a team" />
                </SelectTrigger>
                <SelectContent>
                  {teams.map((team) => (
                    <SelectItem key={team.id} value={team.id} data-testid={`team-prompt-option-${team.id}`}>
                      {team.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar 
        user={user} 
        teams={teams} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={handleTeamChange}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          onNewItem={() => console.log("New item clicked")} 
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
        />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-6">
          <WorldClocks />
          
          <TeamMemberTodos teamId={selectedTeamId} />
          
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <RecentGoals teamId={selectedTeamId} />
            </div>
            <TeamActivity teamId={selectedTeamId} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <UrgentTodos teamId={selectedTeamId} />
            <CriticalIssues teamId={selectedTeamId} />
          </div>
        </main>
      </div>

      {/* Phone Number Prompt */}
      <PhoneNumberPrompt
        isOpen={showPhonePrompt}
        onClose={() => setShowPhonePrompt(false)}
      />

      {/* PWA Install Prompt */}
      <PWAInstallPrompt />
    </div>
  );
}

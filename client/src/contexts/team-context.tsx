import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Team } from '@shared/schema';
import { useAuth } from '@/hooks/use-auth';

interface TeamContextType {
  selectedTeamId: string;
  setSelectedTeamId: (teamId: string) => void;
  teams: Team[] | undefined;
  teamsLoading: boolean;
  handleTeamChange: (teamId: string) => void;
}

const TeamContext = createContext<TeamContextType | undefined>(undefined);

export function useTeam() {
  const context = useContext(TeamContext);
  if (context === undefined) {
    throw new Error('useTeam must be used within a TeamProvider');
  }
  return context;
}

interface TeamProviderProps {
  children: ReactNode;
}

export function TeamProvider({ children }: TeamProviderProps) {
  const { user } = useAuth(); // Import useAuth hook
  const queryClient = useQueryClient();
  const [selectedTeamId, setSelectedTeamIdState] = useState<string>(() => {
    // Initialize from localStorage if available
    const storedTeamId = localStorage.getItem('selectedTeamId') || "";
    console.log("TeamContext INIT - Reading from localStorage:", storedTeamId);
    return storedTeamId;
  });

  // Fetch user's teams only when authenticated
  const { data: teams, isLoading: teamsLoading } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
    enabled: !!user?.id, // Only fetch when user is authenticated
  });

  // Centralized team change handler
  const handleTeamChange = (teamId: string) => {
    console.log("TeamContext - Team changed to:", teamId, "Team name:", teams?.find(t => t.id === teamId)?.name);
    
    // Save to localStorage FIRST (synchronously)
    try {
      localStorage.setItem('selectedTeamId', teamId);
      console.log("TeamContext - Saved to localStorage:", localStorage.getItem('selectedTeamId'));
    } catch (e) {
      console.error("TeamContext - Failed to save team selection:", e);
    }
    
    // Then update state
    setSelectedTeamIdState(teamId);
    
    // Force refresh all team-dependent queries
    queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId] });
    queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats", teamId] });
    queryClient.invalidateQueries({ queryKey: ["/api/dashboard/team-todos"] });
    queryClient.invalidateQueries({ queryKey: ["/api/dashboard/teammates"] });
  };

  // Centralized team validation - only runs once in the context
  useEffect(() => {
    console.log("TeamContext validation - Teams:", teams?.length, "Loading:", teamsLoading, "Selected:", selectedTeamId);
    // Only validate if teams are fully loaded and we have a selected team
    if (!teamsLoading && teams?.length && selectedTeamId) {
      // Check if stored team still exists in user's teams or is the special "ALL" option
      const teamExists = selectedTeamId === "ALL" || teams.some(team => team.id === selectedTeamId);
      console.log("TeamContext - Team exists check:", teamExists, "for team:", selectedTeamId);
      if (!teamExists) {
        console.log("TeamContext - Clearing invalid team selection:", selectedTeamId, "Available teams:", teams.map(t => ({id: t.id, name: t.name})));
        // Clear invalid selection but don't auto-select
        setSelectedTeamIdState("");
        localStorage.removeItem('selectedTeamId');
      }
    }
  }, [teams?.length, teamsLoading, selectedTeamId]);

  // Provide a safe setter that also updates localStorage
  const setSelectedTeamId = (teamId: string) => {
    if (teamId !== selectedTeamId) {
      handleTeamChange(teamId);
    }
  };

  const value: TeamContextType = {
    selectedTeamId,
    setSelectedTeamId,
    teams,
    teamsLoading,
    handleTeamChange,
  };

  return (
    <TeamContext.Provider value={value}>
      {children}
    </TeamContext.Provider>
  );
}
import { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Team, User } from '@shared/schema';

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

const LEGACY_KEY = 'selectedTeamId';
const perCompanyKey = (companyId: string) => `selectedTeamId:${companyId}`;

function readStoredTeamId(companyId: string | null | undefined): string {
  if (!companyId) return "";
  try {
    const scoped = localStorage.getItem(perCompanyKey(companyId));
    if (scoped !== null) return scoped;
    // One-time migration of legacy global key to the active company on first read
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      localStorage.setItem(perCompanyKey(companyId), legacy);
      localStorage.removeItem(LEGACY_KEY);
      return legacy;
    }
  } catch {
    // ignore storage failures
  }
  return "";
}

export function TeamProvider({ children }: TeamProviderProps) {
  const queryClient = useQueryClient();

  // Track which company we are currently scoped to so we can react to switches
  const { data: user } = useQuery<User | undefined>({ queryKey: ["/api/user"] });
  const companyId = user?.companyId ?? null;
  const prevCompanyIdRef = useRef<string | null>(companyId);

  const [selectedTeamId, setSelectedTeamIdState] = useState<string>(() =>
    readStoredTeamId(companyId)
  );

  // Fetch user's teams (scoped to the active company on the server)
  const { data: teams, isLoading: teamsLoading } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  // When the active company changes, clear team selection BEFORE any team-scoped
  // queries can refetch with a stale id from the previous org, then restore the
  // per-company saved selection if one exists.
  useEffect(() => {
    if (prevCompanyIdRef.current === companyId) return;
    prevCompanyIdRef.current = companyId;

    const restored = readStoredTeamId(companyId);
    setSelectedTeamIdState(restored);
  }, [companyId]);

  // Centralized team change handler
  const handleTeamChange = (teamId: string) => {
    // Persist per-company so switching back to a prior org restores its team
    try {
      if (companyId) {
        localStorage.setItem(perCompanyKey(companyId), teamId);
      }
      // Keep legacy key in sync for any older code paths still reading it
      localStorage.setItem(LEGACY_KEY, teamId);
    } catch (e) {
      console.error("TeamContext - Failed to save team selection:", e);
    }

    setSelectedTeamIdState(teamId);

    // Force refresh team-dependent queries for the new selection
    queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId] });
    queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats", teamId] });
    queryClient.invalidateQueries({ queryKey: ["/api/dashboard/team-todos"] });
    queryClient.invalidateQueries({ queryKey: ["/api/dashboard/teammates"] });
  };

  // Centralized team validation - clears a selection that doesn't belong to the
  // user's currently-active company.
  useEffect(() => {
    if (!teamsLoading && teams && selectedTeamId) {
      const teamExists = selectedTeamId === "ALL" || teams.some(team => team.id === selectedTeamId);
      if (!teamExists) {
        setSelectedTeamIdState("");
        try {
          if (companyId) localStorage.removeItem(perCompanyKey(companyId));
          localStorage.removeItem(LEGACY_KEY);
        } catch {
          // ignore
        }
      }
    }
  }, [teams, teamsLoading, selectedTeamId, companyId]);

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

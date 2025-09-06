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

export default function HomePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedTeamId, setSelectedTeamId] = useState<string>(() => {
    // Initialize from localStorage if available
    return localStorage.getItem('selectedTeamId') || "";
  });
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
    console.log('🔄 TEAM CHANGE TRIGGERED:', { 
      oldTeam: selectedTeamId, 
      newTeam: teamId,
      teamName: teams?.find(t => t.id === teamId)?.name 
    });
    
    setSelectedTeamId(teamId);
    localStorage.setItem('selectedTeamId', teamId);
    
    // Force refresh all team-dependent queries
    queryClient.invalidateQueries({ queryKey: ['/api/teams', teamId] });
    queryClient.invalidateQueries({ queryKey: ['/api/dashboard/stats', teamId] });
    queryClient.invalidateQueries({ queryKey: ['/api/dashboard/team-todos'] });
    queryClient.invalidateQueries({ queryKey: ['/api/dashboard/teammates'] });
    
    console.log('✅ Team change completed, queries invalidated');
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

  // Auto-select team on app load
  useEffect(() => {
    if (teams?.length && !selectedTeamId) {
      const storedTeamId = localStorage.getItem('selectedTeamId');
      
      // Check if stored team still exists in user's teams
      if (storedTeamId && teams.some(team => team.id === storedTeamId)) {
        setSelectedTeamId(storedTeamId);
      } else {
        // Fall back to first team if no valid stored selection
        const firstTeamId = teams[0].id;
        setSelectedTeamId(firstTeamId);
        localStorage.setItem('selectedTeamId', firstTeamId);
      }
    }
  }, [teams]);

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

  // Debug logging
  console.log('🐛 HomePage Debug:', { 
    selectedTeamId, 
    teamsCount: teams?.length,
    teamNames: teams?.map(t => ({ id: t.id.slice(-8), name: t.name }))
  });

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

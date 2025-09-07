import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@tanstack/react-query";
import { useTeam } from "@/contexts/team-context";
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
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const [showPhonePrompt, setShowPhonePrompt] = useState(false);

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

  // Auto-select first team if none is selected
  useEffect(() => {
    if (!selectedTeamId && teams && teams.length > 0) {
      console.log("Auto-selecting first team:", teams[0].name);
      handleTeamChange(teams[0].id);
    }
  }, [selectedTeamId, teams, handleTeamChange]);

  // ALL HOOKS MUST BE CALLED BEFORE ANY CONDITIONAL RETURNS
  
  // Show loading while teams are being fetched OR if teams data is undefined
  if (teamsLoading || teams === undefined) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Only show "No Teams Found" if teams is explicitly an empty array and loading is complete
  if (teams.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-foreground mb-2">No Teams Found</h2>
          <p className="text-muted-foreground">You need to be assigned to a team to access the dashboard.</p>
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
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
        />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="max-w-7xl mx-auto">
            {/* Welcome Section */}
            <div className="mb-8">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h1 className="text-2xl lg:text-3xl font-bold text-foreground mb-2">
                    Welcome back{currentUser?.name ? `, ${currentUser.name.split(' ')[0]}` : ''}!
                  </h1>
                  <p className="text-muted-foreground">
                    Here's what's happening with your team today
                  </p>
                </div>
                <div className="hidden sm:block">
                  <WorldClocks />
                </div>
              </div>
            </div>
            
            {/* Main Grid Layout - Team Activity as Central Feed */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 lg:gap-8">
              {/* Left Sidebar - Quick Stats and Actions */}
              <div className="lg:col-span-1 space-y-6">
                <TeamMemberTodos teamId={selectedTeamId} />
                <UrgentTodos teamId={selectedTeamId} />
              </div>
              
              {/* Center Feed - Team Activity (Social Feed Style) */}
              <div className="lg:col-span-2">
                <TeamActivity teamId={selectedTeamId} />
              </div>
              
              {/* Right Sidebar - Goals and Issues */}
              <div className="lg:col-span-1 space-y-6">
                <RecentGoals teamId={selectedTeamId} />
                <CriticalIssues teamId={selectedTeamId} />
              </div>
            </div>
            
            {/* Mobile World Clocks - Show on smaller screens */}
            <div className="sm:hidden mt-8">
              <WorldClocks />
            </div>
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

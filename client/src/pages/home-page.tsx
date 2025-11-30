import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTeam } from "@/contexts/team-context";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import WorldClocks from "@/components/dashboard/world-clocks";
import ActiveTimers from "@/components/dashboard/active-timers";
import RecentGoals from "@/components/dashboard/recent-goals";
import TeamActivity from "@/components/dashboard/team-activity";
import MyTodos from "@/components/dashboard/my-todos";
import MyAssignedIssues from "@/components/dashboard/critical-issues";
import TeamMemberTodos from "@/components/dashboard/team-member-todos";
import UserCalendarWidget from "@/components/dashboard/user-calendar-widget";
import { TimeBoxing } from "@/components/dashboard/time-boxing";
import { ActivityRingChallenge } from "@/components/dashboard/activity-ring-challenge";
import { PhoneNumberPrompt } from "@/components/phone-number-prompt";
import { PWAInstallPrompt } from "@/components/pwa-install-prompt";
import UniversalNewItemDialog from "@/components/forms/universal-new-item-dialog";
import ScorecardMetricsDashboard from "@/components/scorecard-metrics-dashboard";
import TrophyShelf from "@/components/dashboard/trophy-shelf";
import { Loader2 } from "lucide-react";
import { Team, User } from "@shared/schema";

export default function HomePage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const [showPhonePrompt, setShowPhonePrompt] = useState(false);
  const [showNewItemDialog, setShowNewItemDialog] = useState(false);
  const queryClient = useQueryClient();

  const { data: currentUser } = useQuery<User>({
    queryKey: ["/api/user"],
  });

  // My Day Zero always shows ALL teams data, independent of team selector
  const { data: dashboardStats, isLoading: statsLoading } = useQuery<{
    activeGoals: number;
    openTodos: number;
    openIssues: number;
    criticalIssues: number;
  }>({
    queryKey: ["/api/dashboard/stats", "ALL"],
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

  // Refresh active timers when visiting My Day Zero page
  useEffect(() => {
    if (user?.id) {
      // Invalidate active timers to ensure fresh data when visiting the page
      queryClient.invalidateQueries({ 
        queryKey: [`/api/users/${user.id}/active-timers`] 
      });
    }
  }, [user?.id, queryClient]);


  // ALL HOOKS MUST BE CALLED BEFORE ANY CONDITIONAL RETURNS
  
  // Show loading while teams are being fetched OR if teams data is not available
  if (teamsLoading || !teams) {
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
          onNewItem={() => setShowNewItemDialog(true)} 
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
          user={user || undefined}
        />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-6">
          <WorldClocks />
          
          <TrophyShelf />
          
          <ActiveTimers />
          
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {/* Left column - wider */}
            <div className="md:col-span-1 xl:col-span-2 space-y-6">
              <TeamActivity teamId="ALL" />
              <TeamMemberTodos teamId="ALL" />
            </div>
            
            {/* Right column - narrower */}
            <div className="md:col-span-1 xl:col-span-1 flex flex-col gap-6">
              <div className="order-1">
                <TimeBoxing />
              </div>
              <div className="order-2">
                <ActivityRingChallenge />
              </div>
              <div className="order-3">
                <MyTodos teamId="ALL" />
              </div>
              <div className="order-4">
                <UserCalendarWidget />
              </div>
            </div>
          </div>

          {/* Full-width 4-column scorecard */}
          <ScorecardMetricsDashboard />
          
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <RecentGoals teamId="ALL" />
            <MyAssignedIssues teamId="ALL" />
          </div>
        </main>
      </div>

      {/* Phone Number Prompt */}
      <PhoneNumberPrompt
        isOpen={showPhonePrompt}
        onClose={() => setShowPhonePrompt(false)}
      />

      {/* Universal New Item Dialog */}
      <UniversalNewItemDialog
        isOpen={showNewItemDialog}
        onClose={() => setShowNewItemDialog(false)}
        onSuccess={(type: string, item: any) => {
          // Invalidate relevant queries based on item type
          if (type === 'todo') {
            queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/todos`] });
            queryClient.invalidateQueries({ queryKey: ['/api/dashboard/team-todos'] });
          } else if (type === 'issue') {
            queryClient.invalidateQueries({ queryKey: ['/api/teams', 'ALL', 'issues'] });
          } else if (type === 'headline') {
            queryClient.invalidateQueries({ queryKey: ['/api/headlines'] });
          }
          
          // Refresh dashboard stats for My Day Zero (always uses ALL)
          queryClient.invalidateQueries({ queryKey: ['/api/dashboard/stats', 'ALL'] });
        }}
        selectedTeamId={selectedTeamId}
      />

      {/* PWA Install Prompt */}
      <PWAInstallPrompt />
    </div>
  );
}

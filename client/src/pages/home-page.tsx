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
import { PhoneNumberPrompt } from "@/components/phone-number-prompt";
import { PWAInstallPrompt } from "@/components/pwa-install-prompt";
import UniversalNewItemDialog from "@/components/forms/universal-new-item-dialog";
import ScorecardMetricsDashboard from "@/components/scorecard-metrics-dashboard";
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
          onNewItem={() => setShowNewItemDialog(true)} 
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
          user={user || undefined}
        />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-6">
          <WorldClocks />
          
          <ActiveTimers />
          
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            <div className="md:col-span-1 xl:col-span-2">
              <TeamActivity teamId={selectedTeamId} />
            </div>
            <div className="md:col-span-1 xl:col-span-1">
              <MyTodos teamId={selectedTeamId} />
            </div>
          </div>

          {/* Team Members - 2 columns */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="lg:col-span-2">
              <TeamMemberTodos teamId={selectedTeamId} />
            </div>
          </div>

          {/* Calendar widget - full width on mobile, takes one column on larger screens */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            <div className="md:col-span-1 xl:col-span-1">
              <UserCalendarWidget />
            </div>
            <div className="md:col-span-1 xl:col-span-2">
              {/* This can hold other widgets in the future */}
            </div>
          </div>

          {/* Full-width 4-column scorecard */}
          <ScorecardMetricsDashboard />
          
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <RecentGoals teamId={selectedTeamId} />
            <MyAssignedIssues teamId={selectedTeamId} />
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
            queryClient.invalidateQueries({ queryKey: ['/api/teams', selectedTeamId, 'issues'] });
          } else if (type === 'headline') {
            queryClient.invalidateQueries({ queryKey: ['/api/headlines'] });
          }
          
          // Refresh dashboard stats
          queryClient.invalidateQueries({ queryKey: ['/api/dashboard/stats', selectedTeamId] });
        }}
        selectedTeamId={selectedTeamId}
      />

      {/* PWA Install Prompt */}
      <PWAInstallPrompt />
    </div>
  );
}

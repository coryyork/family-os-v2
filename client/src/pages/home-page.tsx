import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useTeam } from "@/contexts/team-context";
import { useLocation } from "wouter";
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
import { GameLaunchAnnouncement } from "@/components/game-launch-announcement";
import { WarGameAnnouncement } from "@/components/war-game-announcement";
import ScorecardMetricsDashboard from "@/components/scorecard-metrics-dashboard";
import TrophyShelf from "@/components/dashboard/trophy-shelf";
import { OnboardingCard, OnboardingWizard } from "@/components/onboarding";
import { Loader2 } from "lucide-react";
import { Team, User } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";

interface OnboardingStatus {
  steps: any[];
  progress: { completed: number; total: number; percent: number };
  isFullyCompleted: boolean;
  isDismissed: boolean;
  isCompanyAdmin: boolean;
}

export default function HomePage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const [showPhonePrompt, setShowPhonePrompt] = useState(false);
  const [showOnboardingWizard, setShowOnboardingWizard] = useState(false);
  const queryClientInstance = useQueryClient();
  const [location] = useLocation();

  const { data: currentUser } = useQuery<User>({
    queryKey: ["/api/user"],
  });

  const { data: onboardingStatus } = useQuery<OnboardingStatus>({
    queryKey: ["/api/onboarding/status"],
    staleTime: 30000,
  });

  const dismissOnboardingMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/onboarding/dismiss");
    },
    onSuccess: () => {
      queryClientInstance.invalidateQueries({ queryKey: ["/api/onboarding/status"] });
    },
  });

  const handleDismissOnboarding = () => {
    dismissOnboardingMutation.mutate();
    setShowOnboardingWizard(false);
  };

  useEffect(() => {
    if (
      onboardingStatus &&
      onboardingStatus.isCompanyAdmin &&
      !onboardingStatus.isFullyCompleted &&
      !onboardingStatus.isDismissed &&
      onboardingStatus.progress.completed === 0
    ) {
      const timer = setTimeout(() => {
        setShowOnboardingWizard(true);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [onboardingStatus]);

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
      queryClientInstance.invalidateQueries({ 
        queryKey: [`/api/users/${user.id}/active-timers`] 
      });
    }
  }, [user?.id, queryClientInstance]);

  // Handle hash navigation (e.g., #scorecard from notifications)
  // React to both initial load and navigation while on the page
  const scrollToHash = (hash: string) => {
    if (hash) {
      const timer = setTimeout(() => {
        const element = document.querySelector(hash);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'start' });
          // Clear the hash after scrolling to prevent re-scrolling on re-renders
          if (window.history.replaceState) {
            window.history.replaceState(null, '', window.location.pathname);
          }
        }
      }, 150);
      return timer;
    }
    return null;
  };

  // Handle initial load and route changes
  useEffect(() => {
    const timer = scrollToHash(window.location.hash);
    return () => { if (timer) clearTimeout(timer); };
  }, [location]);

  // Listen for hash changes (when already on /dashboard and clicking notification)
  useEffect(() => {
    const handleHashChange = () => {
      scrollToHash(window.location.hash);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);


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
              {onboardingStatus && 
               onboardingStatus.isCompanyAdmin && 
               !onboardingStatus.isFullyCompleted && 
               !onboardingStatus.isDismissed && (
                <div className="order-0">
                  <OnboardingCard 
                    onOpenWizard={() => setShowOnboardingWizard(true)}
                    onDismiss={handleDismissOnboarding}
                  />
                </div>
              )}
              <div className="order-1">
                <MyTodos teamId="ALL" />
              </div>
              <div className="order-2">
                <ActivityRingChallenge />
              </div>
              <div className="order-3">
                <TimeBoxing />
              </div>
              <div className="order-4">
                <UserCalendarWidget />
              </div>
            </div>
          </div>

          {/* Full-width 4-column scorecard */}
          <div id="scorecard" className="scroll-mt-4">
            <ScorecardMetricsDashboard />
          </div>
          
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

      {/* PWA Install Prompt */}
      <PWAInstallPrompt />

      {/* Smart Goals Feature Announcement */}
      <GameLaunchAnnouncement />

      {/* War Game Announcement - only shows if user hasn't claimed territory */}
      <WarGameAnnouncement />

      {/* Onboarding Wizard for new company admins */}
      <OnboardingWizard
        open={showOnboardingWizard}
        onOpenChange={setShowOnboardingWizard}
        onDismiss={handleDismissOnboarding}
      />
    </div>
  );
}

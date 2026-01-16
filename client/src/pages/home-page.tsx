import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useTeam } from "@/contexts/team-context";
import { useLocation } from "wouter";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { DraggableDashboard } from "@/components/dashboard/draggable-dashboard";
import { PhoneNumberPrompt } from "@/components/phone-number-prompt";
import { PWAInstallPrompt } from "@/components/pwa-install-prompt";
import { GameLaunchAnnouncement } from "@/components/game-launch-announcement";
import { WarGameAnnouncement } from "@/components/war-game-announcement";
import { OnboardingCard, OnboardingWizard } from "@/components/onboarding";
import { DashboardProvider, useDashboard } from "@/contexts/dashboard-context";
import { Button } from "@/components/ui/button";
import { Loader2, GripVertical } from "lucide-react";
import { Team, User } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";

interface OnboardingStatus {
  steps: any[];
  progress: { completed: number; total: number; percent: number };
  isFullyCompleted: boolean;
  isDismissed: boolean;
  isCompanyAdmin: boolean;
}

function CustomizeButton() {
  const { isEditMode, setIsEditMode } = useDashboard();
  
  if (isEditMode) {
    return null;
  }
  
  return (
    <Button 
      variant="outline" 
      size="sm" 
      onClick={() => setIsEditMode(true)}
      className="gap-2"
    >
      <GripVertical className="h-4 w-4" />
      Customize
    </Button>
  );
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
    <DashboardProvider>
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
            teamBarActions={<CustomizeButton />}
          />
          
          <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-6">
            {onboardingStatus && 
             onboardingStatus.isCompanyAdmin && 
             !onboardingStatus.isFullyCompleted && 
             !onboardingStatus.isDismissed && (
              <OnboardingCard 
                onOpenWizard={() => setShowOnboardingWizard(true)}
                onDismiss={handleDismissOnboarding}
              />
            )}
            
            <DraggableDashboard teamId="ALL" />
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
    </DashboardProvider>
  );
}

import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { ProtectedRoute } from "./lib/protected-route";
import { ThemeProvider } from "@/components/theme-provider";
import { TeamProvider } from "@/contexts/team-context";
import { AIProvider } from "@/contexts/ai-context";
import { UIInteractionProvider } from "@/contexts/ui-interaction-context";
import { VideoCallProvider } from "@/contexts/video-call-context";
import { AIChatWidget } from "@/components/ai-chat-widget";
import { VoiceAssistant } from "@/components/voice-assistant";
import { GlobalVideoContainer } from "@/components/global-video-container";
import { PWAInstallPrompt } from "@/components/pwa-install-prompt";
import { useAI } from "@/contexts/ai-context";
import { useEffect } from "react";
import { HelmetProvider } from 'react-helmet-async';
import { useVersionCheck } from "@/hooks/use-version-check";
import { ErrorBoundary } from "@/components/error-boundary";
import NotFound from "@/pages/not-found";
import AuthPage from "@/pages/auth-page";
import HomePage from "@/pages/home-page";
import LandingPage from "@/pages/landing-page";
import FeaturesPage from "@/pages/features-page";
import TeamsPage from "@/pages/teams-page";
import DirectoryPage from "@/pages/directory-page";
import IssuesPage from "@/pages/issues-page";
import IssueDetailsPage from "@/pages/issue-details-page";
import TodosPage from "@/pages/todos-page";
import TodoDetailsPage from "@/pages/todo-details-page";
import GoalsPage from "@/pages/goals-page";
import GoalDetailsPage from "@/pages/goal-details-page";
import VisionMapPage from "@/pages/vision-map-page";
import ProcessMapsPage from "@/pages/process-maps-page";
import ProcessMapDetailPage from "@/pages/process-map-detail-page";
import TeamInvitePage from "@/pages/team-invite-page";
import SettingsPage from "@/pages/settings-page";
import ProfilePage from "@/pages/profile-page";
import TimesheetsPage from "@/pages/timesheets-page";
import AllTrackersPage from "@/pages/all-trackers-page";
import ScorecardsPage from "@/pages/scorecards-page";
import ScorecardLineItemsPage from "@/pages/scorecard-line-items-page";
import ScorecardEditPage from "@/pages/scorecard-edit-page";
import HeadlinesPage from "@/pages/headlines-page";
import AccountabilityChartPage from "@/pages/accountability-chart-page";
import AccountabilityChartDraftsPage from "@/pages/accountability-chart-drafts-page";
import AccountabilityChartDraftPage from "@/pages/accountability-chart-draft-page";
import SharedAccountabilityDraftPage from "@/pages/shared-accountability-draft-page";
import CalendarPage from "@/pages/calendar-page";
import MeetingsPage from "@/pages/meetings-page";
import MeetingRoomPage from "@/pages/meeting-room-page";
import RoomsPage from "@/pages/rooms-page";
import RecordingsPage from "@/pages/recordings-page";
import AISettingsPage from "@/pages/ai-settings-page";
import KnowledgeBasePage from "@/pages/knowledge-base-page";
import KnowledgeItemDetailPage from "@/pages/knowledge-item-detail-page";
import InstallPage from "@/pages/install-page";
import DailyPulsePage from "@/pages/daily-pulse-page";
import InsightsPage from "@/pages/insights-page";
import LimitlessPage from "@/pages/limitless-page";
import LimitlessChatsPage from "@/pages/limitless-chats-page";
import AdminAccountsPage from "@/pages/admin-accounts-page";
import AdminUsersDashboardPage from "@/pages/admin-users-dashboard-page";
import TrophyCasePage from "@/pages/trophy-case-page";
import PublicVotePage from "@/pages/public-vote-page";
import PublicQuizPage from "@/pages/public-quiz-page";
import PublicGoalPage from "@/pages/public-goal-page";
import MissionVisionValuesPage from "@/pages/mission-vision-values-page";
import PeopleAnalyzerPage from "@/pages/people-analyzer-page";
import QuarterlyDiscussionPage from "@/pages/quarterly-discussion-page";
import BadgesPage from "@/pages/badges-page";
import WeeklyPlanningPage from "@/pages/weekly-planning-page";
import PreloadedYearPage from "@/pages/preloaded-year-page";
import WarGamePage from "@/pages/war-game-page";
import GamesPage from "@/pages/games-page";
import StockMarketPage from "@/pages/stock-market-page";
import TeamTalkPage from "@/pages/team-talk-page";
import AccountsPage from "@/pages/accounts-page";
import MyAccountsPage from "@/pages/my-accounts-page";
import AccountsSettingsPage from "@/pages/accounts-settings-page";
import IntegratorPage from "@/pages/integrator-page";
import ApiKeysPage from "@/pages/api-keys-page";
import ApiDocsPage from "@/pages/api-docs-page";
import NotificationsPage from "@/pages/notifications-page";

function Router() {
  const { user } = useAuth();
  const { isVoiceEnabled } = useAI();
  
  return (
    <>
      <Switch>
        <Route path="/" component={LandingPage} />
        <Route path="/features" component={FeaturesPage} />
        <Route path="/login" component={AuthPage} />
        <ProtectedRoute path="/dashboard" component={HomePage} />
        <ProtectedRoute path="/teams" component={TeamsPage} />
        <ProtectedRoute path="/directory" component={DirectoryPage} />
        <ProtectedRoute path="/issues" component={IssuesPage} />
        <ProtectedRoute path="/issues/:issueId" component={IssueDetailsPage} />
        <ProtectedRoute path="/teams/:teamId/issues/:issueId" component={IssueDetailsPage} />
        <ProtectedRoute path="/todos/:id" component={TodoDetailsPage} />
        <ProtectedRoute path="/todos" component={TodosPage} />
        <ProtectedRoute path="/goals" component={GoalsPage} />
        <ProtectedRoute path="/goals/:goalId" component={GoalDetailsPage} />
        <ProtectedRoute path="/vision-map" component={VisionMapPage} />
        <ProtectedRoute path="/process-maps" component={ProcessMapsPage} />
        <ProtectedRoute path="/process-maps/:id" component={ProcessMapDetailPage} />
        <ProtectedRoute path="/scorecards" component={ScorecardsPage} />
        <ProtectedRoute path="/scorecards/line-items" component={ScorecardLineItemsPage} />
        <ProtectedRoute path="/scorecards/:id/edit" component={ScorecardEditPage} />
        <ProtectedRoute path="/headlines" component={HeadlinesPage} />
        <ProtectedRoute path="/accountability-chart" component={AccountabilityChartPage} />
        <ProtectedRoute path="/accountability-chart/drafts" component={AccountabilityChartDraftsPage} />
        <ProtectedRoute path="/accountability-chart/draft/:draftId" component={AccountabilityChartDraftPage} />
        <ProtectedRoute path="/mission-vision-values" component={MissionVisionValuesPage} />
        <ProtectedRoute path="/people-analyzer" component={PeopleAnalyzerPage} />
        <ProtectedRoute path="/quarterly-discussion/:discussionId" component={QuarterlyDiscussionPage} />
        <ProtectedRoute path="/badges" component={BadgesPage} />
        <ProtectedRoute path="/calendar" component={CalendarPage} />
        <ProtectedRoute path="/weekly-planning" component={WeeklyPlanningPage} />
        <ProtectedRoute path="/preloaded-year" component={PreloadedYearPage} />
        <ProtectedRoute path="/meetings" component={MeetingsPage} />
        <ProtectedRoute path="/meetings/:meetingId" component={MeetingRoomPage} />
        <ProtectedRoute path="/rooms" component={RoomsPage} />
        <ProtectedRoute path="/recordings" component={RecordingsPage} />
        <ProtectedRoute path="/knowledge-base" component={KnowledgeBasePage} />
        <ProtectedRoute path="/knowledge-base/:id" component={KnowledgeItemDetailPage} />
        <ProtectedRoute path="/timesheets/all-trackers" component={AllTrackersPage} />
        <ProtectedRoute path="/timesheets" component={TimesheetsPage} />
        <ProtectedRoute path="/daily-pulse" component={DailyPulsePage} />
        <ProtectedRoute path="/insights" component={InsightsPage} />
        <ProtectedRoute path="/limitless" component={LimitlessPage} />
        <ProtectedRoute path="/limitless/chats" component={LimitlessChatsPage} />
        <ProtectedRoute path="/admin/accounts" component={AdminAccountsPage} />
        <ProtectedRoute path="/admin/users-dashboard" component={AdminUsersDashboardPage} />
        <ProtectedRoute path="/settings" component={SettingsPage} />
        <ProtectedRoute path="/settings/ai" component={AISettingsPage} />
        <ProtectedRoute path="/trophy-case" component={TrophyCasePage} />
        <ProtectedRoute path="/games" component={GamesPage} />
        <ProtectedRoute path="/games/stock-market" component={StockMarketPage} />
        <ProtectedRoute path="/war-game" component={WarGamePage} />
        <ProtectedRoute path="/team-talk" component={TeamTalkPage} />
        <ProtectedRoute path="/accounts/my" component={MyAccountsPage} />
        <ProtectedRoute path="/accounts/settings" component={AccountsSettingsPage} />
        <ProtectedRoute path="/accounts" component={AccountsPage} />
        <ProtectedRoute path="/integrator" component={IntegratorPage} />
        <ProtectedRoute path="/api-keys" component={ApiKeysPage} />
        <ProtectedRoute path="/api-docs" component={ApiDocsPage} />
        <ProtectedRoute path="/notifications" component={NotificationsPage} />
        <ProtectedRoute path="/profile/:userId" component={ProfilePage} />
        <Route path="/install" component={InstallPage} />
        <Route path="/team-invite/:teamId" component={TeamInvitePage} />
        <Route path="/vote/:token" component={PublicVotePage} />
        <Route path="/quiz/:token" component={PublicQuizPage} />
        <Route path="/public/goal/:token" component={PublicGoalPage} />
        <Route path="/share/accountability/:token" component={SharedAccountabilityDraftPage} />
        <Route path="/auth" component={AuthPage} />
        <Route component={NotFound} />
      </Switch>
      {/* AI Chat Widget - only show when authenticated */}
      {user && <AIChatWidget />}
      {/* Voice Assistant - mounted when enabled, handles auth check internally to prevent unmount during user refetch */}
      {isVoiceEnabled && <VoiceAssistant />}
      {/* Global Video Container - persistent video call dialog */}
      {user && <GlobalVideoContainer />}
      {/* PWA Install Prompt - show globally when needed */}
      <PWAInstallPrompt />
    </>
  );
}

function App() {
  useVersionCheck();

  useEffect(() => {
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      console.error('Unhandled promise rejection:', event.reason);
      // Prevent the default behavior (logging to console as error)
      event.preventDefault();
    };

    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    
    return () => {
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, []);

  return (
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider defaultTheme="light" storageKey="dayzero-ui-theme">
          <TooltipProvider>
            <AuthProvider>
              <TeamProvider>
                <AIProvider>
                  <VideoCallProvider>
                    <UIInteractionProvider>
                      <Toaster />
                      <ErrorBoundary>
                        <Router />
                      </ErrorBoundary>
                    </UIInteractionProvider>
                  </VideoCallProvider>
                </AIProvider>
              </TeamProvider>
            </AuthProvider>
          </TooltipProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </HelmetProvider>
  );
}

export default App;

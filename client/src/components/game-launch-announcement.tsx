import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Target, Brain, Lightbulb, TrendingUp, Zap, ArrowRight, X, CheckCircle2 } from "lucide-react";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import type { Goal } from "@shared/schema";

const STORAGE_KEY = "smart_goals_feedback_announcement_seen";

interface FeatureAnnouncementProps {
  onNavigateToFeature?: () => void;
}

export function GameLaunchAnnouncement({ onNavigateToFeature }: FeatureAnnouncementProps) {
  const [, navigate] = useLocation();
  const [isOpen, setIsOpen] = useState(false);

  // Fetch user's goals to find their #1 priority goal
  const { data: goals } = useQuery<Goal[]>({
    queryKey: ["/api/goals"],
  });

  // Find the #1 priority goal (lowest displayOrder, or first goal if no displayOrder)
  const topPriorityGoal = goals?.length 
    ? [...goals].sort((a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999))[0]
    : null;

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const hasSeenAnnouncement = localStorage.getItem(STORAGE_KEY);
      if (!hasSeenAnnouncement) {
        const timer = setTimeout(() => {
          setIsOpen(true);
        }, 1500);
        return () => clearTimeout(timer);
      }
    }
  }, []);

  const handleDismiss = () => {
    localStorage.setItem(STORAGE_KEY, "true");
    setIsOpen(false);
  };

  const handleExploreFeature = () => {
    localStorage.setItem(STORAGE_KEY, "true");
    setIsOpen(false);
    setTimeout(() => {
      if (onNavigateToFeature) {
        onNavigateToFeature();
      } else if (topPriorityGoal) {
        // Navigate to user's #1 priority goal details page
        navigate(`/goals/${topPriorityGoal.id}`);
      } else {
        // Fallback to goals list if no goals exist
        navigate("/goals");
      }
    }, 100);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => {
      if (!open) handleDismiss();
    }}>
      <DialogContent 
        className="sm:max-w-lg p-0 overflow-hidden border-2 border-emerald-500/50 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900"
        data-testid="smart-goals-announcement-dialog"
      >
        <VisuallyHidden>
          <DialogTitle>Smart Goals Feedback - New Feature Launch</DialogTitle>
        </VisuallyHidden>
        <button
          onClick={handleDismiss}
          className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none z-10"
          data-testid="button-close-announcement"
        >
          <X className="h-5 w-5 text-emerald-300" />
          <span className="sr-only">Close</span>
        </button>

        <div className="relative">
          <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHZpZXdCb3g9IjAgMCA0MCA0MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxjaXJjbGUgY3g9IjIwIiBjeT0iMjAiIHI9IjEiIGZpbGw9IiMxMGI5ODEiIGZpbGwtb3BhY2l0eT0iMC4xIi8+PC9nPjwvc3ZnPg==')] opacity-50 pointer-events-none" />
          
          <div className="relative px-6 pt-8 pb-6 text-center">
            <div className="flex justify-center mb-4">
              <div className="relative">
                <div className="absolute -inset-3 bg-emerald-500/20 rounded-full blur-xl animate-pulse" />
                <div className="relative bg-gradient-to-br from-emerald-500 to-teal-600 rounded-full p-4 shadow-lg shadow-emerald-500/30">
                  <Target className="h-12 w-12 text-white" />
                </div>
              </div>
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-semibold uppercase tracking-wider mb-3">
              <Zap className="h-3 w-3" />
              New Feature Launch
            </div>

            <h2 className="text-2xl font-bold text-white mb-2">
              Smart Goals Feedback
            </h2>
            <p className="text-emerald-200/80 text-lg font-medium mb-4">
              AI-powered SMART goal analysis
            </p>

            <p className="text-slate-300 text-sm leading-relaxed mb-6">
              Get instant feedback on your goals! Our AI analyzes whether your goals 
              meet SMART criteria (Specific, Measurable, Achievable, Relevant, Time-bound) 
              and provides actionable suggestions to improve them.
            </p>

            <div className="grid grid-cols-3 gap-3 mb-6">
              <div className="bg-slate-800/50 rounded-lg p-3 border border-slate-700">
                <Brain className="h-5 w-5 text-purple-400 mx-auto mb-1" />
                <div className="text-xs text-slate-400">AI-Powered</div>
                <div className="text-xs font-semibold text-white">Analysis</div>
              </div>
              <div className="bg-slate-800/50 rounded-lg p-3 border border-slate-700">
                <Lightbulb className="h-5 w-5 text-amber-400 mx-auto mb-1" />
                <div className="text-xs text-slate-400">Smart</div>
                <div className="text-xs font-semibold text-white">Suggestions</div>
              </div>
              <div className="bg-slate-800/50 rounded-lg p-3 border border-slate-700">
                <TrendingUp className="h-5 w-5 text-emerald-400 mx-auto mb-1" />
                <div className="text-xs text-slate-400">Better</div>
                <div className="text-xs font-semibold text-white">Goals</div>
              </div>
            </div>

            <div className="flex items-center justify-center gap-2 text-sm text-emerald-300 mb-2">
              <CheckCircle2 className="h-4 w-4" />
              <span>Available on every goal detail page</span>
            </div>
          </div>

          <div className="px-6 pb-6 flex flex-col gap-3">
            <Button
              onClick={handleExploreFeature}
              className="w-full bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-semibold py-3 px-4 rounded-md shadow-lg shadow-emerald-500/25 h-auto"
              data-testid="button-explore-feature"
            >
              Try Smart Goals
              <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
            <Button
              variant="ghost"
              onClick={handleDismiss}
              className="w-full text-slate-400 hover:text-white hover:bg-slate-800"
              data-testid="button-maybe-later"
            >
              Maybe Later
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

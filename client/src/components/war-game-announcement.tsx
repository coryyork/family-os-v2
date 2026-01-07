import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Globe, Swords, Trophy, Crown, Zap, ArrowRight, X } from "lucide-react";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";

const DISMISSED_KEY = "wargame_announcement_dismissed";

export function WarGameAnnouncement() {
  const [, navigate] = useLocation();
  const [isOpen, setIsOpen] = useState(false);

  const { data: territoryStatus } = useQuery<{ hasTerritories: boolean }>({
    queryKey: ["/api/war-game/has-territory"],
  });

  useEffect(() => {
    if (typeof window !== 'undefined' && territoryStatus) {
      const wasDismissed = localStorage.getItem(DISMISSED_KEY);
      
      if (!territoryStatus.hasTerritories && !wasDismissed) {
        const timer = setTimeout(() => {
          setIsOpen(true);
        }, 2000);
        return () => clearTimeout(timer);
      }
    }
  }, [territoryStatus]);

  const handleDismiss = () => {
    localStorage.setItem(DISMISSED_KEY, "true");
    setIsOpen(false);
  };

  const handleExploreGame = () => {
    localStorage.setItem(DISMISSED_KEY, "true");
    setIsOpen(false);
    setTimeout(() => {
      navigate("/war-game");
    }, 100);
  };

  if (territoryStatus?.hasTerritories) {
    return null;
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => {
      if (!open) handleDismiss();
    }}>
      <DialogContent 
        className="sm:max-w-lg p-0 overflow-hidden border-2 border-amber-500/50 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900"
        data-testid="war-game-announcement-dialog"
      >
        <VisuallyHidden>
          <DialogTitle>World at Work - New Feature Launch</DialogTitle>
        </VisuallyHidden>
        <button
          onClick={handleDismiss}
          className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none z-10"
          data-testid="button-close-wargame-announcement"
        >
          <X className="h-5 w-5 text-amber-300" />
          <span className="sr-only">Close</span>
        </button>

        <div className="relative">
          <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHZpZXdCb3g9IjAgMCA0MCA0MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxjaXJjbGUgY3g9IjIwIiBjeT0iMjAiIHI9IjEiIGZpbGw9IiNmYmJmMjQiIGZpbGwtb3BhY2l0eT0iMC4xIi8+PC9nPjwvc3ZnPg==')] opacity-50 pointer-events-none" />
          
          <div className="relative px-6 pt-8 pb-6 text-center">
            <div className="flex justify-center mb-4">
              <div className="relative">
                <div className="absolute -inset-3 bg-amber-500/20 rounded-full blur-xl animate-pulse" />
                <div className="relative bg-gradient-to-br from-amber-500 to-orange-600 rounded-full p-4 shadow-lg shadow-amber-500/30">
                  <Globe className="h-12 w-12 text-white" />
                </div>
              </div>
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 text-amber-400 text-xs font-semibold uppercase tracking-wider mb-3">
              <Zap className="h-3 w-3" />
              Claim Your Territory
            </div>

            <h2 className="text-2xl font-bold text-white mb-2">
              World at Work
            </h2>
            <p className="text-amber-200/80 text-lg font-medium mb-4">
              Conquer territories. Build your empire.
            </p>

            <p className="text-slate-300 text-sm leading-relaxed mb-6">
              Turn your productivity into power! Complete tasks, hit your goals, 
              and watch your empire grow across a strategic world map. 
              Compete with teammates for territorial dominance.
            </p>

            <div className="grid grid-cols-3 gap-3 mb-6">
              <div className="bg-slate-800/50 rounded-lg p-3 border border-slate-700">
                <Swords className="h-5 w-5 text-red-400 mx-auto mb-1" />
                <div className="text-xs text-slate-400">Strategic</div>
                <div className="text-xs font-semibold text-white">Combat</div>
              </div>
              <div className="bg-slate-800/50 rounded-lg p-3 border border-slate-700">
                <Trophy className="h-5 w-5 text-amber-400 mx-auto mb-1" />
                <div className="text-xs text-slate-400">Leaderboard</div>
                <div className="text-xs font-semibold text-white">Rankings</div>
              </div>
              <div className="bg-slate-800/50 rounded-lg p-3 border border-slate-700">
                <Crown className="h-5 w-5 text-purple-400 mx-auto mb-1" />
                <div className="text-xs text-slate-400">Earn</div>
                <div className="text-xs font-semibold text-white">Rewards</div>
              </div>
            </div>
          </div>

          <div className="px-6 pb-6 flex flex-col gap-3">
            <Button
              onClick={handleExploreGame}
              className="w-full bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-semibold py-3 px-4 rounded-md shadow-lg shadow-amber-500/25 h-auto"
              data-testid="button-explore-wargame"
            >
              Claim Your First Territory
              <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
            <Button
              variant="ghost"
              onClick={handleDismiss}
              className="w-full text-slate-400 hover:text-white hover:bg-slate-800"
              data-testid="button-maybe-later-wargame"
            >
              Maybe Later
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

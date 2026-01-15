import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Globe, Sword, Shield, Flag, Trophy, ChevronDown, ChevronUp, Crown, Zap } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useState } from "react";
import { useLocation } from "wouter";

interface PlayerCountry {
  id: string;
  seasonId: string;
  userId: string;
  countryName: string | null;
  troops: number;
  orders: number;
  influence: number;
  troopsEarnedToday: number;
  ordersEarnedToday: number;
  totalTroopsEarned: number;
  totalOrdersSpent: number;
  territoriesConquered: number;
  battlesWon: number;
  battlesLost: number;
}

interface LeaderboardEntry {
  userId: string;
  userName: string;
  countryName: string | null;
  troops: number;
  orders: number;
  influence: number;
  territoriesOwned: number;
  battlesWon: number;
  score: number;
}

interface WarGameSeason {
  id: string;
  companyId: string;
  year: number;
  quarter: number;
  status: "upcoming" | "active" | "completed";
  startDate: string;
  endDate: string;
}

export default function WorldAtWork() {
  const [isOpen, setIsOpen] = useState(true);
  const [, navigate] = useLocation();

  const { data: hasTerritory } = useQuery<{ hasTerritory: boolean }>({
    queryKey: ["/api/war-game/has-territory"],
  });

  const { data: player } = useQuery<PlayerCountry>({
    queryKey: ["/api/war-game/player"],
    enabled: hasTerritory?.hasTerritory === true,
  });

  const { data: leaderboard = [] } = useQuery<LeaderboardEntry[]>({
    queryKey: ["/api/war-game/leaderboard"],
    enabled: hasTerritory?.hasTerritory === true,
  });

  const { data: season } = useQuery<WarGameSeason>({
    queryKey: ["/api/war-game/season"],
  });

  const userRank = leaderboard.findIndex((entry) => entry.userId === player?.userId) + 1;
  const isTopThree = userRank > 0 && userRank <= 3;

  const handleNavigate = () => {
    navigate("/war-game");
  };

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <Card className="overflow-hidden">
        <CollapsibleTrigger asChild>
          <CardHeader className="cursor-pointer hover:bg-muted/50 transition-colors pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe className="h-5 w-5 text-primary" />
                <CardTitle className="text-lg">World at Work</CardTitle>
                {season?.status === "active" && (
                  <Badge variant="secondary" className="ml-2 bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                    Q{season.quarter} Active
                  </Badge>
                )}
              </div>
              {isOpen ? (
                <ChevronUp className="h-4 w-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              )}
            </div>
          </CardHeader>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="pt-0">
            {!hasTerritory?.hasTerritory ? (
              <div className="text-center py-6">
                <Globe className="h-12 w-12 mx-auto mb-3 text-muted-foreground/40" />
                <p className="text-sm text-muted-foreground mb-3">
                  Join the conquest! Claim your first territory.
                </p>
                <Button onClick={handleNavigate} size="sm">
                  <Flag className="h-4 w-4 mr-2" />
                  Enter the Game
                </Button>
              </div>
            ) : player ? (
              <div className="space-y-4">
                {player.countryName && (
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{player.countryName}</span>
                    {isTopThree && (
                      <Badge className="bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400">
                        <Crown className="h-3 w-3 mr-1" />
                        Rank #{userRank}
                      </Badge>
                    )}
                    {userRank > 3 && userRank > 0 && (
                      <Badge variant="outline">Rank #{userRank}</Badge>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-muted/50 text-center">
                    <Sword className="h-5 w-5 mx-auto mb-1 text-red-500" />
                    <div className="text-xl font-bold">{player.troops}</div>
                    <div className="text-xs text-muted-foreground">Troops</div>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/50 text-center">
                    <Zap className="h-5 w-5 mx-auto mb-1 text-yellow-500" />
                    <div className="text-xl font-bold">{player.orders}</div>
                    <div className="text-xs text-muted-foreground">Orders</div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div>
                    <div className="text-lg font-semibold">{player.territoriesConquered}</div>
                    <div className="text-xs text-muted-foreground">Territories</div>
                  </div>
                  <div>
                    <div className="text-lg font-semibold text-green-600">{player.battlesWon}</div>
                    <div className="text-xs text-muted-foreground">Victories</div>
                  </div>
                  <div>
                    <div className="text-lg font-semibold">{player.influence}</div>
                    <div className="text-xs text-muted-foreground">Influence</div>
                  </div>
                </div>

                {player.troopsEarnedToday > 0 && (
                  <div className="text-xs text-muted-foreground text-center border-t pt-2">
                    Today: +{player.troopsEarnedToday} troops, +{player.ordersEarnedToday} orders
                  </div>
                )}

                <Button onClick={handleNavigate} variant="outline" size="sm" className="w-full">
                  <Globe className="h-4 w-4 mr-2" />
                  View Map
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
              </div>
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}

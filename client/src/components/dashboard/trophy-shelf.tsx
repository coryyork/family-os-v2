import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Trophy, Crown, Users, ChevronDown, ChevronUp, Loader2, ExternalLink } from "lucide-react";
import { format } from "date-fns";
import { useLocation } from "wouter";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";

interface Challenge {
  id: string;
  challengerScore: number | null;
  challengeeScore: number | null;
  startDate: string | null;
  endDate: string | null;
}

interface User {
  id: string;
  name: string;
  profilePhotoPath?: string;
}

interface TrophyData {
  id: string;
  ownerUserId: string;
  challengeId: string;
  opponentUserId: string;
  opponentName: string;
  trophyType: string;
  awardedAt: string;
  opponent: User;
  challenge: Challenge;
}

const STORAGE_KEY = "trophy-shelf-expanded";

function MiniTrophyCard({ trophy }: { trophy: TrophyData }) {
  const isSharedVictory = trophy.trophyType === 'shared_victory';
  const opponentFirstName = trophy.opponentName ? trophy.opponentName.split(' ')[0] : 'Unknown';
  
  return (
    <div 
      className="flex-shrink-0 w-32 p-3 rounded-lg border bg-card hover:shadow-md transition-shadow cursor-pointer"
      data-testid={`mini-trophy-${trophy.id}`}
    >
      <div className="relative flex justify-center mb-2">
        <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
          isSharedVictory 
            ? 'bg-gradient-to-br from-purple-100 to-pink-100 dark:from-purple-900/30 dark:to-pink-900/30' 
            : 'bg-gradient-to-br from-yellow-100 to-amber-100 dark:from-yellow-900/30 dark:to-amber-900/30'
        }`}>
          {isSharedVictory ? (
            <Users className="h-6 w-6 text-purple-600" />
          ) : (
            <Trophy className="h-6 w-6 text-yellow-600" />
          )}
        </div>
        <div className="absolute -top-1 right-4">
          <Crown className={`h-4 w-4 ${isSharedVictory ? 'text-purple-500' : 'text-yellow-500'}`} />
        </div>
      </div>
      
      <div className="text-center">
        <p className="text-xs font-medium truncate">
          vs {opponentFirstName}
        </p>
        <p className="text-[10px] text-muted-foreground">
          {format(new Date(trophy.awardedAt), 'MMM d')}
        </p>
      </div>
    </div>
  );
}

export default function TrophyShelf() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  
  const [isExpanded, setIsExpanded] = useState(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored === 'true';
    }
    return false;
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, String(isExpanded));
  }, [isExpanded]);

  const { data: trophies = [], isLoading } = useQuery<TrophyData[]>({
    queryKey: ['/api/activity-trophies'],
    enabled: !!user?.id,
  });

  if (!user) return null;
  
  const soloWins = trophies.filter(t => t.trophyType === 'win').length;
  const sharedVictories = trophies.filter(t => t.trophyType === 'shared_victory').length;

  return (
    <Card data-testid="trophy-shelf">
      <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
        <CollapsibleTrigger asChild>
          <CardHeader className="py-3 sm:py-4 px-4 cursor-pointer hover:bg-accent/50 active:bg-accent/70 transition-colors min-h-[56px]" data-testid="trophy-shelf-trigger">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-yellow-600" />
                <CardTitle className="text-base sm:text-lg">Trophy Shelf</CardTitle>
                <Badge variant="secondary" className="text-xs" data-testid="trophy-count-badge">
                  {trophies.length}
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                {!isExpanded && (
                  <div className="flex gap-2 mr-2">
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Trophy className="h-3 w-3 text-yellow-600" />
                      <span>{soloWins}</span>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Users className="h-3 w-3 text-purple-600" />
                      <span>{sharedVictories}</span>
                    </div>
                  </div>
                )}
                <div className="flex items-center justify-center h-8 w-8 rounded-full bg-muted/50">
                  {isExpanded ? (
                    <ChevronUp className="h-5 w-5 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-muted-foreground" />
                  )}
                </div>
              </div>
            </div>
          </CardHeader>
        </CollapsibleTrigger>
        
        <CollapsibleContent>
          <CardContent className="pt-0 pb-3 px-4">
            {isLoading ? (
              <div className="flex items-center justify-center py-4">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : trophies.length === 0 ? (
              <div className="text-center py-4" data-testid="trophy-shelf-empty">
                <p className="text-sm text-muted-foreground">
                  Win an Activity Ring Challenge to earn your first trophy!
                </p>
                <Button
                  variant="link"
                  size="sm"
                  onClick={() => setLocation('/trophy-case')}
                  className="text-xs mt-1"
                  data-testid="view-trophy-case-empty"
                >
                  View Trophy Case
                </Button>
              </div>
            ) : (
              <>
                <ScrollArea className="w-full whitespace-nowrap">
                  <div className="flex gap-3 pb-2" data-testid="trophy-shelf-items">
                    {trophies.map(trophy => (
                      <MiniTrophyCard key={trophy.id} trophy={trophy} />
                    ))}
                  </div>
                  <ScrollBar orientation="horizontal" />
                </ScrollArea>
                
                <div className="flex justify-end mt-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setLocation('/trophy-case')}
                    className="text-xs"
                    data-testid="view-all-trophies"
                  >
                    View All
                    <ExternalLink className="h-3 w-3 ml-1" />
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}

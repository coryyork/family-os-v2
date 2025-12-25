import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Trophy, Crown, Users, ChevronDown, ChevronUp, Loader2, ExternalLink, Award, Star, Medal, Zap, Heart, Target, Flame, Rocket, Mountain } from "lucide-react";
import { format } from "date-fns";
import { useLocation } from "wouter";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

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

interface BadgeData {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  companyId: string;
  imagePath: string | null;
}

interface UserBadgeData {
  id: string;
  userId: string;
  badgeId: string;
  awardedAt: string | null;
  note: string | null;
  badge: BadgeData;
}

const STORAGE_KEY = "trophy-shelf-expanded";

function getBadgeIcon(icon: string | null) {
  switch (icon) {
    case 'star': return Star;
    case 'trophy': return Trophy;
    case 'medal': return Medal;
    case 'crown': return Crown;
    case 'zap': return Zap;
    case 'heart': return Heart;
    case 'target': return Target;
    case 'flame': return Flame;
    case 'rocket': return Rocket;
    case 'mountain': return Mountain;
    default: return Award;
  }
}

function MiniBadgeCard({ userBadge }: { userBadge: UserBadgeData }) {
  const Icon = getBadgeIcon(userBadge.badge.icon);
  const color = userBadge.badge.color || "#FFD700";
  const hasCustomImage = !!userBadge.badge.imagePath;
  
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div 
            className="flex-shrink-0 w-32 p-3 rounded-lg border bg-card hover:shadow-md transition-shadow cursor-pointer"
            data-testid={`mini-badge-${userBadge.id}`}
          >
            <div className="relative flex justify-center mb-2">
              <div 
                className="w-12 h-12 rounded-full flex items-center justify-center overflow-hidden"
                style={{ backgroundColor: `${color}20` }}
              >
                {hasCustomImage ? (
                  <img 
                    src={`/api/badges/${userBadge.badge.id}/image`} 
                    alt={userBadge.badge.name} 
                    className="w-10 h-10 object-cover rounded-full"
                  />
                ) : (
                  <Icon className="h-6 w-6" style={{ color }} />
                )}
              </div>
            </div>
            
            <div className="text-center">
              <p className="text-xs font-medium truncate">{userBadge.badge.name}</p>
              {userBadge.awardedAt && (
                <p className="text-[10px] text-muted-foreground">
                  {format(new Date(userBadge.awardedAt), 'MMM d, yyyy')}
                </p>
              )}
            </div>
          </div>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs">
          <p className="font-medium">{userBadge.badge.name}</p>
          {userBadge.badge.description && (
            <p className="text-sm text-muted-foreground">{userBadge.badge.description}</p>
          )}
          {userBadge.note && (
            <p className="text-sm italic mt-1">"{userBadge.note}"</p>
          )}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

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
          {format(new Date(trophy.awardedAt), 'MMM d, yyyy')}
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

  const { data: trophies = [], isLoading: trophiesLoading } = useQuery<TrophyData[]>({
    queryKey: ['/api/activity-trophies'],
    enabled: !!user?.id,
  });

  const { data: userBadges = [], isLoading: badgesLoading } = useQuery<UserBadgeData[]>({
    queryKey: ['/api/users', user?.id, 'badges'],
    enabled: !!user?.id,
  });

  const isLoading = trophiesLoading || badgesLoading;

  if (!user) return null;
  
  const soloWins = trophies.filter(t => t.trophyType === 'win').length;
  const sharedVictories = trophies.filter(t => t.trophyType === 'shared_victory').length;
  const totalItems = trophies.length + userBadges.length;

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
                  {totalItems}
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
                    {userBadges.length > 0 && (
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Award className="h-3 w-3 text-amber-500" />
                        <span>{userBadges.length}</span>
                      </div>
                    )}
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
            ) : totalItems === 0 ? (
              <div className="text-center py-4" data-testid="trophy-shelf-empty">
                <p className="text-sm text-muted-foreground">
                  Win challenges and earn badges to fill your trophy shelf!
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
                    {userBadges.map(userBadge => (
                      <MiniBadgeCard key={`badge-${userBadge.id}`} userBadge={userBadge} />
                    ))}
                    {trophies.map(trophy => (
                      <MiniTrophyCard key={`trophy-${trophy.id}`} trophy={trophy} />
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

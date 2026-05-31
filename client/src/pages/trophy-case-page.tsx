import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { useTeam } from "@/contexts/team-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Trophy, Crown, Users, Loader2, Swords, ChevronLeft, Award, Star, Medal, Zap, Heart, Target, Flame, Rocket, Mountain } from "lucide-react";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { useLocation } from "wouter";
import { Helmet } from "react-helmet-async";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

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
  opponentNameSnapshot: string;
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

function BadgeCard({ userBadge }: { userBadge: UserBadgeData }) {
  const Icon = getBadgeIcon(userBadge.badge.icon);
  const color = userBadge.badge.color || "#FFD700";
  const hasCustomImage = !!userBadge.badge.imagePath;
  
  return (
    <Card className="overflow-hidden hover:shadow-lg transition-shadow" data-testid={`badge-card-${userBadge.id}`}>
      <div className="h-2" style={{ background: `linear-gradient(to right, ${color}, ${color}CC)` }} />
      <CardContent className="pt-6 text-center">
        <div className="relative inline-block mb-4">
          <div 
            className="w-24 h-24 rounded-full flex items-center justify-center overflow-hidden"
            style={{ backgroundColor: `${color}20` }}
          >
            {hasCustomImage ? (
              <img 
                src={`/api/badges/${userBadge.badge.id}/image`} 
                alt={userBadge.badge.name} 
                className="w-20 h-20 object-cover rounded-full"
              />
            ) : (
              <Icon className="h-12 w-12" style={{ color }} />
            )}
          </div>
        </div>
        
        <h3 className="font-bold text-lg mb-1">{userBadge.badge.name}</h3>
        
        {userBadge.badge.description && (
          <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
            {userBadge.badge.description}
          </p>
        )}
        
        {userBadge.note && (
          <Badge variant="secondary" className="mb-3">
            "{userBadge.note}"
          </Badge>
        )}
        
        {userBadge.awardedAt && (
          <div className="mt-4 text-xs text-muted-foreground">
            Earned {format(new Date(userBadge.awardedAt), 'MMMM d, yyyy')}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TrophyCard({ trophy }: { trophy: TrophyData }) {
  const isSharedVictory = trophy.trophyType === 'shared_victory';
  
  return (
    <Card className="overflow-hidden hover:shadow-lg transition-shadow" data-testid={`trophy-card-${trophy.id}`}>
      <div className={`h-2 ${isSharedVictory ? 'bg-gradient-to-r from-purple-500 to-pink-500' : 'bg-gradient-to-r from-yellow-400 to-amber-500'}`} />
      <CardContent className="pt-6 text-center">
        <div className="relative inline-block mb-4">
          <div className={`w-24 h-24 rounded-full flex items-center justify-center ${
            isSharedVictory 
              ? 'bg-gradient-to-br from-purple-100 to-pink-100 dark:from-purple-900/30 dark:to-pink-900/30' 
              : 'bg-gradient-to-br from-yellow-100 to-amber-100 dark:from-yellow-900/30 dark:to-amber-900/30'
          }`}>
            {isSharedVictory ? (
              <Users className={`h-12 w-12 text-purple-600`} />
            ) : (
              <Trophy className={`h-12 w-12 text-yellow-600`} />
            )}
          </div>
          <div className="absolute -top-1 -right-1">
            <Crown className={`h-8 w-8 ${isSharedVictory ? 'text-purple-500' : 'text-yellow-500'}`} />
          </div>
        </div>
        
        <h3 className="font-bold text-lg mb-1">
          {isSharedVictory ? 'Shared Victory' : 'Champion'}
        </h3>
        
        <Badge variant="secondary" className="mb-4">
          {isSharedVictory ? 'Both Completed All Rings!' : 'Solo Win'}
        </Badge>
        
        <div className="flex items-center justify-center gap-2 mb-3">
          <span className="text-muted-foreground">vs</span>
          <Avatar className="h-8 w-8">
            <AvatarImage src={trophy.opponent?.profilePhotoPath || undefined} />
            <AvatarFallback>{trophy.opponentNameSnapshot.charAt(0)}</AvatarFallback>
          </Avatar>
          <span className="font-medium">{trophy.opponentNameSnapshot}</span>
        </div>
        
        {trophy.challenge && (
          <div className="text-sm text-muted-foreground space-y-1">
            {trophy.challenge.startDate && trophy.challenge.endDate && (
              <p>
                {format(new Date(trophy.challenge.startDate), 'MMM d')} - {format(new Date(trophy.challenge.endDate), 'MMM d, yyyy')}
              </p>
            )}
            {!isSharedVictory && trophy.challenge.challengerScore !== null && trophy.challenge.challengeeScore !== null && (
              <p className="font-medium">
                Final Score: {Math.max(trophy.challenge.challengerScore || 0, trophy.challenge.challengeeScore || 0)} - {Math.min(trophy.challenge.challengerScore || 0, trophy.challenge.challengeeScore || 0)}
              </p>
            )}
          </div>
        )}
        
        <div className="mt-4 text-xs text-muted-foreground">
          Earned {format(new Date(trophy.awardedAt), 'MMMM d, yyyy')}
        </div>
      </CardContent>
    </Card>
  );
}

export default function TrophyCasePage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const [, setLocation] = useLocation();
  
  const { data: trophies = [], isLoading: trophiesLoading } = useQuery<TrophyData[]>({
    queryKey: ['/api/activity-trophies'],
    enabled: !!user?.id,
  });

  const { data: userBadges = [], isLoading: badgesLoading } = useQuery<UserBadgeData[]>({
    queryKey: ['/api/users', user?.id, 'badges'],
    enabled: !!user?.id,
  });

  const isLoading = trophiesLoading || badgesLoading;
  
  if (teamsLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }
  
  const soloWins = trophies.filter(t => t.trophyType === 'win');
  const sharedVictories = trophies.filter(t => t.trophyType === 'shared_victory');
  
  return (
    <>
      <Helmet>
        <title>Trophy Case | Family OS</title>
        <meta name="description" content="View your Activity Ring Challenge trophies and achievements" />
      </Helmet>
      
      <div className="flex h-screen overflow-hidden bg-background">
        <Sidebar 
          user={user} 
          teams={teams || []} 
          selectedTeamId={selectedTeamId} 
          onTeamChange={handleTeamChange}
        />
        
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header 
            teams={teams || []}
            selectedTeamId={selectedTeamId}
            onTeamChange={handleTeamChange}
            user={user || undefined}
          />
          
          <main className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="max-w-6xl mx-auto space-y-6">
              <div className="flex items-center gap-4">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => setLocation('/')}
                  data-testid="back-to-dashboard"
                >
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  Back to Dashboard
                </Button>
              </div>
              
              <div className="text-center">
                <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-gradient-to-br from-yellow-100 to-amber-100 dark:from-yellow-900/30 dark:to-amber-900/30 mb-4">
                  <Trophy className="h-10 w-10 text-yellow-600" />
                </div>
                <h1 className="text-3xl font-bold" data-testid="trophy-case-title">Trophy Case</h1>
                <p className="text-muted-foreground mt-2">
                  Your achievements and badges
                </p>
              </div>
              
              <div className="flex justify-center gap-6 sm:gap-8 py-4 flex-wrap">
                <div className="text-center">
                  <div className="text-3xl sm:text-4xl font-bold text-yellow-600">{soloWins.length}</div>
                  <div className="text-xs sm:text-sm text-muted-foreground">Solo Wins</div>
                </div>
                <div className="text-center">
                  <div className="text-3xl sm:text-4xl font-bold text-purple-600">{sharedVictories.length}</div>
                  <div className="text-xs sm:text-sm text-muted-foreground">Shared Victories</div>
                </div>
                <div className="text-center">
                  <div className="text-3xl sm:text-4xl font-bold text-amber-500">{userBadges.length}</div>
                  <div className="text-xs sm:text-sm text-muted-foreground">Badges</div>
                </div>
                <div className="text-center">
                  <div className="text-3xl sm:text-4xl font-bold">{trophies.length + userBadges.length}</div>
                  <div className="text-xs sm:text-sm text-muted-foreground">Total</div>
                </div>
              </div>
              
              {isLoading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              ) : trophies.length === 0 && userBadges.length === 0 ? (
                <Card>
                  <CardContent className="text-center py-12">
                    <Swords className="h-16 w-16 mx-auto mb-4 text-muted-foreground opacity-50" />
                    <h2 className="text-xl font-semibold mb-2">No Achievements Yet</h2>
                    <p className="text-muted-foreground mb-4">
                      Win challenges and earn badges to fill your trophy case!
                    </p>
                    <Button onClick={() => setLocation('/')} data-testid="start-first-challenge">
                      Get Started
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <Tabs defaultValue="all" className="w-full">
                  <TabsList className="grid w-full max-w-md mx-auto grid-cols-3 mb-6">
                    <TabsTrigger value="all" data-testid="tab-all">All ({trophies.length + userBadges.length})</TabsTrigger>
                    <TabsTrigger value="trophies" data-testid="tab-trophies">Trophies ({trophies.length})</TabsTrigger>
                    <TabsTrigger value="badges" data-testid="tab-badges">Badges ({userBadges.length})</TabsTrigger>
                  </TabsList>
                  
                  <TabsContent value="all">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                      {userBadges.map(userBadge => (
                        <BadgeCard key={`badge-${userBadge.id}`} userBadge={userBadge} />
                      ))}
                      {trophies.map(trophy => (
                        <TrophyCard key={`trophy-${trophy.id}`} trophy={trophy} />
                      ))}
                    </div>
                  </TabsContent>
                  
                  <TabsContent value="trophies">
                    {trophies.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        <Trophy className="h-12 w-12 mx-auto mb-2 opacity-50" />
                        <p>No trophies yet. Win a challenge to earn one!</p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                        {trophies.map(trophy => (
                          <TrophyCard key={trophy.id} trophy={trophy} />
                        ))}
                      </div>
                    )}
                  </TabsContent>
                  
                  <TabsContent value="badges">
                    {userBadges.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        <Award className="h-12 w-12 mx-auto mb-2 opacity-50" />
                        <p>No badges yet. Keep up the great work!</p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                        {userBadges.map(userBadge => (
                          <BadgeCard key={userBadge.id} userBadge={userBadge} />
                        ))}
                      </div>
                    )}
                  </TabsContent>
                </Tabs>
              )}
            </div>
          </main>
        </div>
      </div>
    </>
  );
}

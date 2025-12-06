import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Trophy, Swords, Check, X, ChevronRight, ChevronDown, ChevronUp, Crown, Users, Flag, RefreshCw } from "lucide-react";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { useLocation } from "wouter";

interface User {
  id: string;
  name: string;
  profilePhotoPath?: string;
}

interface ChallengeDay {
  id: string;
  dayNumber: number;
  challengeDate: string | null;
  challengerOuterRingPct: number | null;
  challengerMiddleRingPct: number | null;
  challengerInnerRingPct: number | null;
  challengerRingsCompleted: number | null;
  challengeeOuterRingPct: number | null;
  challengeeMiddleRingPct: number | null;
  challengeeInnerRingPct: number | null;
  challengeeRingsCompleted: number | null;
  dayWinnerUserId: string | null;
  isTie: boolean | null;
  isEvaluated: boolean | null;
}

interface Challenge {
  id: string;
  companyId: string;
  challengerId: string;
  challengeeId: string;
  status: string;
  startDate: string | null;
  endDate: string | null;
  currentDay: number | null;
  message: string | null;
  challengerScore: number | null;
  challengeeScore: number | null;
  winnerUserId: string | null;
  isTie: boolean | null;
  challenger: User;
  challengee: User;
  winner: User | null;
  days: ChallengeDay[];
}

interface Trophy {
  id: string;
  ownerUserId: string;
  challengeId: string;
  opponentUserId: string;
  opponentNameSnapshot: string;
  trophyType: string;
  awardedAt: string;
}

function MiniRings({ outerPct, middlePct, innerPct, size = 32 }: { 
  outerPct: number; 
  middlePct: number; 
  innerPct: number;
  size?: number;
}) {
  const centerX = size / 2;
  const centerY = size / 2;
  const strokeWidth = 3;
  
  const outerRadius = (size / 2) - (strokeWidth / 2) - 1;
  const middleRadius = outerRadius - strokeWidth - 1;
  const innerRadius = middleRadius - strokeWidth - 1;
  
  const outerCirc = 2 * Math.PI * outerRadius;
  const middleCirc = 2 * Math.PI * middleRadius;
  const innerCirc = 2 * Math.PI * innerRadius;
  
  const getColor = (pct: number) => {
    if (pct >= 100) return '#7ED321';
    if (pct >= 75) return '#FFD23F';
    return '#D0021B';
  };
  
  return (
    <svg width={size} height={size} className="transform -rotate-90">
      <circle cx={centerX} cy={centerY} r={outerRadius} fill="none" stroke="#333" strokeWidth={strokeWidth} opacity={0.3} />
      <circle 
        cx={centerX} cy={centerY} r={outerRadius} fill="none" 
        stroke={getColor(outerPct)} strokeWidth={strokeWidth} 
        strokeDasharray={outerCirc} strokeDashoffset={outerCirc - (Math.min(outerPct, 100) / 100) * outerCirc} 
        strokeLinecap="round" 
      />
      <circle cx={centerX} cy={centerY} r={middleRadius} fill="none" stroke="#333" strokeWidth={strokeWidth} opacity={0.3} />
      <circle 
        cx={centerX} cy={centerY} r={middleRadius} fill="none" 
        stroke={getColor(middlePct)} strokeWidth={strokeWidth} 
        strokeDasharray={middleCirc} strokeDashoffset={middleCirc - (Math.min(middlePct, 100) / 100) * middleCirc} 
        strokeLinecap="round" 
      />
      <circle cx={centerX} cy={centerY} r={innerRadius} fill="none" stroke="#333" strokeWidth={strokeWidth} opacity={0.3} />
      <circle 
        cx={centerX} cy={centerY} r={innerRadius} fill="none" 
        stroke={getColor(innerPct)} strokeWidth={strokeWidth} 
        strokeDasharray={innerCirc} strokeDashoffset={innerCirc - (Math.min(innerPct, 100) / 100) * innerCirc} 
        strokeLinecap="round" 
      />
    </svg>
  );
}

function CreateChallengeDialog({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [message, setMessage] = useState("");
  
  const { data: companyUsers = [] } = useQuery<User[]>({
    queryKey: ['/api/companies/users'],
    enabled: !!user?.companyId,
  });
  
  const availableUsers = companyUsers.filter(u => u.id !== user?.id);
  
  const createMutation = useMutation({
    mutationFn: async (data: { challengeeId: string; message?: string }) => {
      return await apiRequest("POST", "/api/activity-challenges", data);
    },
    onSuccess: () => {
      toast({ title: "Challenge sent!", description: "Your opponent will be notified." });
      queryClient.invalidateQueries({ queryKey: ['/api/activity-challenges'] });
      queryClient.invalidateQueries({ queryKey: ['/api/activity-challenges/sent'] });
      queryClient.invalidateQueries({ queryKey: ['/api/activity-challenges/pending'] });
      queryClient.invalidateQueries({ queryKey: ['/api/activity-challenges/active'] });
      onClose();
    },
    onError: (error: any) => {
      toast({ 
        title: "Could not send challenge", 
        description: error.message || "An error occurred",
        variant: "destructive"
      });
    }
  });
  
  return (
    <DialogContent className="sm:max-w-md" data-testid="create-challenge-dialog">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Swords className="h-5 w-5" />
          Challenge a Colleague
        </DialogTitle>
        <DialogDescription>
          Start a 5-day Activity Ring Challenge. You'll compete to see who can close their rings more often!
        </DialogDescription>
      </DialogHeader>
      
      <div className="space-y-4 py-4">
        <div className="space-y-2">
          <label className="text-sm font-medium">Select opponent</label>
          <Select value={selectedUserId} onValueChange={setSelectedUserId}>
            <SelectTrigger data-testid="select-opponent">
              <SelectValue placeholder="Choose a colleague to challenge" />
            </SelectTrigger>
            <SelectContent>
              {availableUsers.map(u => (
                <SelectItem key={u.id} value={u.id} data-testid={`opponent-${u.id}`}>
                  <div className="flex items-center gap-2">
                    <Avatar className="h-6 w-6">
                      <AvatarImage src={u.profilePhotoPath || undefined} />
                      <AvatarFallback>{u.name.charAt(0)}</AvatarFallback>
                    </Avatar>
                    {u.name}
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        
        <div className="space-y-2">
          <label className="text-sm font-medium">Message (optional)</label>
          <Textarea 
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Add a friendly message..."
            data-testid="challenge-message"
          />
        </div>
      </div>
      
      <DialogFooter>
        <Button variant="outline" onClick={onClose} data-testid="cancel-challenge">Cancel</Button>
        <Button 
          onClick={() => createMutation.mutate({ challengeeId: selectedUserId, message: message || undefined })}
          disabled={!selectedUserId || createMutation.isPending}
          data-testid="send-challenge"
        >
          <Swords className="h-4 w-4 mr-2" />
          Send Challenge
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function PendingChallengeBanner({ challenge }: { challenge: Challenge }) {
  const { toast } = useToast();
  
  // Calculate when the challenge will start (mirrors backend logic)
  const getStartDateMessage = () => {
    const now = new Date();
    const dayOfWeek = now.getDay();
    if (dayOfWeek === 6) {
      return "Starting Monday (weekends are skipped)";
    } else if (dayOfWeek === 0) {
      return "Starting Monday (weekends are skipped)";
    }
    return "Starting today!";
  };
  
  const respondMutation = useMutation({
    mutationFn: async (accept: boolean) => {
      return await apiRequest("POST", `/api/activity-challenges/${challenge.id}/respond`, { accept });
    },
    onSuccess: (_, accept) => {
      const startMessage = getStartDateMessage();
      toast({ 
        title: accept ? "Challenge accepted!" : "Challenge declined",
        description: accept ? startMessage + " Good luck!" : "You've declined the challenge."
      });
      queryClient.invalidateQueries({ queryKey: ['/api/activity-challenges'] });
      queryClient.invalidateQueries({ queryKey: ['/api/activity-challenges/pending'] });
      queryClient.invalidateQueries({ queryKey: ['/api/activity-challenges/active'] });
    },
    onError: (error: any) => {
      toast({ 
        title: "Error", 
        description: error.message || "An error occurred",
        variant: "destructive"
      });
    }
  });
  
  // Check if today is a weekend to show note
  const isWeekend = () => {
    const dayOfWeek = new Date().getDay();
    return dayOfWeek === 0 || dayOfWeek === 6;
  };
  
  return (
    <Alert className="border-orange-500 bg-orange-50 dark:bg-orange-950/30" data-testid="pending-challenge-banner">
      <Swords className="h-4 w-4 text-orange-600" />
      <div className="flex items-center justify-between w-full">
        <div className="flex items-center gap-3">
          <Avatar className="h-10 w-10">
            <AvatarImage src={challenge.challenger.profilePhotoPath || undefined} />
            <AvatarFallback>{challenge.challenger.name.charAt(0)}</AvatarFallback>
          </Avatar>
          <div>
            <AlertDescription className="font-medium">
              {challenge.challenger.name} has challenged you!
            </AlertDescription>
            {challenge.message && (
              <p className="text-sm text-muted-foreground mt-1">"{challenge.message}"</p>
            )}
            {isWeekend() && (
              <p className="text-xs text-orange-600 dark:text-orange-400 mt-1">Challenge will start Monday (weekends are skipped)</p>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          <Button 
            size="sm" 
            variant="outline" 
            onClick={() => respondMutation.mutate(false)}
            disabled={respondMutation.isPending}
            data-testid="decline-challenge"
          >
            <X className="h-4 w-4 mr-1" />
            Decline
          </Button>
          <Button 
            size="sm" 
            onClick={() => respondMutation.mutate(true)}
            disabled={respondMutation.isPending}
            data-testid="accept-challenge"
          >
            <Check className="h-4 w-4 mr-1" />
            Accept
          </Button>
        </div>
      </div>
    </Alert>
  );
}

function SentChallengeBanner({ challenge }: { challenge: Challenge }) {
  const { toast } = useToast();
  
  const cancelMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest("POST", `/api/activity-challenges/${challenge.id}/forfeit`, {});
    },
    onSuccess: () => {
      toast({ 
        title: "Challenge cancelled",
        description: "Your challenge request has been cancelled."
      });
      queryClient.invalidateQueries({ queryKey: ['/api/activity-challenges'] });
      queryClient.invalidateQueries({ queryKey: ['/api/activity-challenges/sent'] });
    },
    onError: (error: any) => {
      toast({ 
        title: "Error", 
        description: error.message || "An error occurred",
        variant: "destructive"
      });
    }
  });
  
  return (
    <div className="flex items-center justify-between p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800" data-testid="sent-challenge-banner">
      <div className="flex items-center gap-3">
        <div className="h-8 w-8 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center">
          <Swords className="h-4 w-4 text-blue-600 dark:text-blue-400" />
        </div>
        <div>
          <p className="font-medium text-sm">Challenge sent to {challenge.challengee.name}</p>
          <p className="text-xs text-muted-foreground">Waiting for acceptance...</p>
        </div>
      </div>
      <Button 
        size="sm" 
        variant="ghost"
        onClick={() => cancelMutation.mutate()}
        disabled={cancelMutation.isPending}
        data-testid="cancel-sent-challenge"
      >
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}

function ActiveChallengeTracker({ challenge }: { challenge: Challenge }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const isChallenger = challenge.challengerId === user?.id;
  const opponent = isChallenger ? challenge.challengee : challenge.challenger;
  
  const myScore = isChallenger ? challenge.challengerScore : challenge.challengeeScore;
  const opponentScore = isChallenger ? challenge.challengeeScore : challenge.challengerScore;
  
  const forfeitMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest("POST", `/api/activity-challenges/${challenge.id}/forfeit`, {});
    },
    onSuccess: () => {
      toast({ title: "Challenge forfeited", description: "You've forfeited the challenge." });
      queryClient.invalidateQueries({ queryKey: ['/api/activity-challenges'] });
    }
  });
  
  const evaluateMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest("POST", `/api/activity-challenges/${challenge.id}/evaluate`, {});
    },
    onSuccess: (data: any) => {
      toast({ title: "Evaluation complete", description: data.message || "Challenge days have been evaluated." });
      queryClient.invalidateQueries({ queryKey: ['/api/activity-challenges'] });
    },
    onError: () => {
      toast({ title: "Evaluation failed", description: "Could not evaluate challenge days.", variant: "destructive" });
    }
  });
  
  // Check if there are any past days that haven't been evaluated
  const hasPastUnevaluatedDays = challenge.days.some(day => {
    if (!day.challengeDate || day.isEvaluated) return false;
    const challengeDate = new Date(day.challengeDate);
    challengeDate.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return challengeDate < today;
  });
  
  return (
    <Card data-testid="active-challenge-tracker">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between text-lg">
          <div className="flex items-center gap-2">
            <Swords className="h-5 w-5 text-orange-500" />
            Ring Challenge
          </div>
          <Badge variant="secondary">Day {challenge.currentDay || 1} of 5</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Avatar className="h-8 w-8">
              <AvatarImage src={user?.profilePhotoPath || undefined} />
              <AvatarFallback>{user?.name?.charAt(0)}</AvatarFallback>
            </Avatar>
            <span className="font-medium">You</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-2xl font-bold">{myScore || 0}</span>
            <span className="text-muted-foreground">vs</span>
            <span className="text-2xl font-bold">{opponentScore || 0}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-medium">{opponent.name}</span>
            <Avatar className="h-8 w-8">
              <AvatarImage src={opponent.profilePhotoPath || undefined} />
              <AvatarFallback>{opponent.name.charAt(0)}</AvatarFallback>
            </Avatar>
          </div>
        </div>
        
        <div className="grid grid-cols-5 gap-1.5">
          {challenge.days.map((day) => {
            const isCurrentDay = day.dayNumber === challenge.currentDay;
            const didIWin = day.dayWinnerUserId === user?.id;
            const didOpponentWin = day.dayWinnerUserId === opponent.id;
            
            return (
              <div 
                key={day.id} 
                className={`p-1.5 rounded-lg border text-center min-h-[70px] flex flex-col justify-between ${
                  isCurrentDay 
                    ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/30' 
                    : day.isEvaluated 
                      ? didIWin 
                        ? 'border-green-300 bg-green-50 dark:bg-green-950/20' 
                        : didOpponentWin 
                          ? 'border-red-200 bg-red-50/50 dark:bg-red-950/20' 
                          : 'border-gray-300 bg-gray-50 dark:bg-gray-800/20'
                      : ''
                }`}
                data-testid={`challenge-day-${day.dayNumber}`}
              >
                <div>
                  <div className="text-[10px] font-medium text-muted-foreground">Day {day.dayNumber}</div>
                  {day.challengeDate && (
                    <div className="text-[10px] text-muted-foreground">
                      {format(new Date(day.challengeDate), 'MMM d')}
                    </div>
                  )}
                </div>
                <div className="flex-1 flex items-center justify-center">
                  {day.isEvaluated ? (
                    <div className="flex flex-col items-center">
                      {didIWin && (
                        <div className="flex items-center gap-0.5">
                          <Crown className="h-4 w-4 text-yellow-500" />
                          <span className="text-[10px] font-semibold text-green-600">Won</span>
                        </div>
                      )}
                      {didOpponentWin && (
                        <span className="text-[10px] font-medium text-red-500">Lost</span>
                      )}
                      {day.isTie && (
                        <div className="flex items-center gap-0.5">
                          <Users className="h-3 w-3 text-gray-500" />
                          <span className="text-[10px] font-medium text-gray-500">Tie</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-center">
                      {isCurrentDay ? (
                        <span className="text-[10px] font-medium text-orange-600">Active</span>
                      ) : (
                        <span className="text-[10px] text-muted-foreground">Pending</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        
        <div className="flex justify-between items-center">
          {hasPastUnevaluatedDays && (
            <Button 
              variant="outline" 
              size="sm"
              onClick={() => evaluateMutation.mutate()}
              disabled={evaluateMutation.isPending}
              data-testid="evaluate-challenge"
            >
              <RefreshCw className={`h-4 w-4 mr-1 ${evaluateMutation.isPending ? 'animate-spin' : ''}`} />
              {evaluateMutation.isPending ? 'Updating...' : 'Update Results'}
            </Button>
          )}
          <div className="flex-1" />
          <Button 
            variant="ghost" 
            size="sm" 
            className="text-destructive hover:text-destructive"
            onClick={() => forfeitMutation.mutate()}
            disabled={forfeitMutation.isPending}
            data-testid="forfeit-challenge"
          >
            <Flag className="h-4 w-4 mr-1" />
            Forfeit
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function CompletedChallengeCard({ challenge }: { challenge: Challenge }) {
  const { user } = useAuth();
  const isChallenger = challenge.challengerId === user?.id;
  const opponent = isChallenger ? challenge.challengee : challenge.challenger;
  const isWinner = challenge.winnerUserId === user?.id;
  const isTie = challenge.isTie;
  
  return (
    <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg" data-testid={`completed-challenge-${challenge.id}`}>
      <div className="flex items-center gap-3">
        <Avatar className="h-8 w-8">
          <AvatarImage src={opponent.profilePhotoPath || undefined} />
          <AvatarFallback>{opponent.name.charAt(0)}</AvatarFallback>
        </Avatar>
        <div>
          <span className="font-medium">{opponent.name}</span>
          {challenge.endDate && (
            <div className="text-xs text-muted-foreground">
              {format(new Date(challenge.endDate), 'MMM d, yyyy')}
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {isWinner && (
          <Badge className="bg-yellow-500 text-white">
            <Trophy className="h-3 w-3 mr-1" />
            Won
          </Badge>
        )}
        {isTie && (
          <Badge variant="secondary">
            <Users className="h-3 w-3 mr-1" />
            Tie
          </Badge>
        )}
        {!isWinner && !isTie && (
          <Badge variant="outline">Lost</Badge>
        )}
      </div>
    </div>
  );
}

export function ActivityRingChallenge() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  
  // Collapsible state with localStorage persistence
  const [isExpanded, setIsExpanded] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('activityRingChallenge_expanded');
      return saved !== null ? saved === 'true' : true;
    }
    return true;
  });
  
  // Persist expanded state to localStorage
  useEffect(() => {
    localStorage.setItem('activityRingChallenge_expanded', String(isExpanded));
  }, [isExpanded]);
  
  // Get user's timezone offset for accurate currentDay calculation
  const timezoneOffset = new Date().getTimezoneOffset();
  
  const { data: pendingChallenges = [] } = useQuery<Challenge[]>({
    queryKey: ['/api/activity-challenges/pending'],
    enabled: !!user?.id,
    staleTime: 60000, // Cache for 1 minute
    refetchInterval: 60000, // Reduce to 1 minute
  });
  
  const { data: sentChallenges = [] } = useQuery<Challenge[]>({
    queryKey: ['/api/activity-challenges/sent'],
    enabled: !!user?.id,
    staleTime: 60000,
    refetchInterval: 60000,
  });
  
  const { data: activeChallenges = [] } = useQuery<Challenge[]>({
    queryKey: ['/api/activity-challenges/active', timezoneOffset],
    queryFn: async () => {
      const response = await fetch(`/api/activity-challenges/active?timezoneOffset=${timezoneOffset}`);
      if (!response.ok) throw new Error('Failed to fetch active challenges');
      return response.json();
    },
    enabled: !!user?.id,
    staleTime: 60000,
    refetchInterval: 60000,
  });
  
  const { data: allChallenges = [] } = useQuery<Challenge[]>({
    queryKey: ['/api/activity-challenges'],
    enabled: !!user?.id,
  });
  
  const { data: trophies = [] } = useQuery<Trophy[]>({
    queryKey: ['/api/activity-trophies'],
    enabled: !!user?.id,
  });
  
  const completedChallenges = allChallenges.filter(c => c.status === 'completed').slice(0, 3);
  const hasAnyChallengeActivity = activeChallenges.length > 0 || sentChallenges.length > 0;
  
  return (
    <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
      <div className="space-y-4" data-testid="activity-ring-challenge-section">
        {pendingChallenges.map(challenge => (
          <PendingChallengeBanner key={challenge.id} challenge={challenge} />
        ))}
        
        {activeChallenges.map(challenge => (
          <ActiveChallengeTracker key={challenge.id} challenge={challenge} />
        ))}
        
        {hasAnyChallengeActivity && (
          <Card className={isExpanded ? "" : "h-fit"}>
            <CardHeader className="pb-2 py-3 sm:py-4">
              <CardTitle className="flex items-center justify-between text-base sm:text-lg gap-2">
                <CollapsibleTrigger asChild>
                  <button className="flex items-center justify-between flex-1 gap-2 hover:bg-accent/50 active:bg-accent/70 transition-colors cursor-pointer min-h-[44px] -mx-2 px-2 rounded-md" data-testid="toggle-activity-ring-challenge">
                    <div className="flex items-center gap-2">
                      <Trophy className="h-5 w-5 text-yellow-500" />
                      <span className="hidden sm:inline">Ring Challenges</span>
                      <span className="sm:hidden">Challenges</span>
                    </div>
                    <div className="flex items-center justify-center h-8 w-8 rounded-full bg-muted/50">
                      {isExpanded ? (
                        <ChevronUp className="h-5 w-5 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="h-5 w-5 text-muted-foreground" />
                      )}
                    </div>
                  </button>
                </CollapsibleTrigger>
                <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="min-h-[44px] flex-shrink-0" data-testid="start-challenge-button">
                      <Swords className="h-4 w-4 sm:mr-1" />
                      <span className="hidden sm:inline">New Challenge</span>
                    </Button>
                  </DialogTrigger>
                  <CreateChallengeDialog onClose={() => setShowCreateDialog(false)} />
                </Dialog>
              </CardTitle>
            </CardHeader>
            <CollapsibleContent>
              <CardContent className="space-y-3">
                {sentChallenges.length > 0 && (
                  <div className="space-y-2">
                    {sentChallenges.map(challenge => (
                      <SentChallengeBanner key={challenge.id} challenge={challenge} />
                    ))}
                  </div>
                )}
                
                {trophies.length > 0 && (
                  <div className="flex items-center gap-2 pt-2">
                    <Trophy className="h-5 w-5 text-yellow-500" />
                    <span className="font-medium">{trophies.length} Trophies</span>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="ml-auto"
                      onClick={() => setLocation('/trophy-case')}
                      data-testid="view-trophies"
                    >
                      View All <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </CollapsibleContent>
          </Card>
        )}
        
        {!hasAnyChallengeActivity && (
          <Card className={isExpanded ? "" : "h-fit"}>
            <CardHeader className="pb-2 py-3 sm:py-4">
              <CardTitle className="flex items-center justify-between text-base sm:text-lg gap-2">
                <CollapsibleTrigger asChild>
                  <button className="flex items-center justify-between flex-1 gap-2 hover:bg-accent/50 active:bg-accent/70 transition-colors cursor-pointer min-h-[44px] -mx-2 px-2 rounded-md" data-testid="toggle-activity-ring-challenge">
                    <div className="flex items-center gap-2">
                      <Trophy className="h-5 w-5 text-yellow-500" />
                      <span className="hidden sm:inline">Ring Challenges</span>
                      <span className="sm:hidden">Challenges</span>
                    </div>
                    <div className="flex items-center justify-center h-8 w-8 rounded-full bg-muted/50">
                      {isExpanded ? (
                        <ChevronUp className="h-5 w-5 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="h-5 w-5 text-muted-foreground" />
                      )}
                    </div>
                  </button>
                </CollapsibleTrigger>
                <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="min-h-[44px] flex-shrink-0" data-testid="start-challenge-button">
                      <Swords className="h-4 w-4 sm:mr-1" />
                      <span className="hidden sm:inline">Start Challenge</span>
                    </Button>
                  </DialogTrigger>
                  <CreateChallengeDialog onClose={() => setShowCreateDialog(false)} />
                </Dialog>
              </CardTitle>
            </CardHeader>
            <CollapsibleContent>
              <CardContent className="space-y-4">
                {trophies.length > 0 && (
                  <div className="flex items-center gap-2">
                    <Trophy className="h-5 w-5 text-yellow-500" />
                    <span className="font-medium">{trophies.length} Trophies</span>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="ml-auto"
                      onClick={() => setLocation('/trophy-case')}
                      data-testid="view-trophies"
                    >
                      View All <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                  </div>
                )}
                
                {completedChallenges.length > 0 ? (
                  <div className="space-y-2">
                    <h4 className="text-sm font-medium text-muted-foreground">Recent Challenges</h4>
                    {completedChallenges.map(challenge => (
                      <CompletedChallengeCard key={challenge.id} challenge={challenge} />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-6 text-muted-foreground">
                    <Swords className="h-10 w-10 mx-auto mb-2 opacity-50" />
                    <p>No challenges yet</p>
                    <p className="text-sm">Challenge a colleague to a 5-day ring competition!</p>
                  </div>
                )}
              </CardContent>
            </CollapsibleContent>
          </Card>
        )}
      </div>
    </Collapsible>
  );
}

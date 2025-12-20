import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { format } from "date-fns";
import {
  ArrowLeft,
  Loader2,
  CheckCircle2,
  Circle,
  MessageSquare,
  User,
  Send,
  Star,
  Users,
  Eye,
  EyeOff,
  Lock,
} from "lucide-react";

interface DiscussionFeedback {
  id: string;
  submittedBy: string;
  subjectUserId: string;
  selfAssessment: boolean;
  feedbackData: {
    ratings: Record<string, string>;
    comments?: string;
  };
  submittedAt: string;
}

interface DiscussionDetails {
  id: string;
  reportId: string;
  status: "pending" | "in_progress" | "completed";
  quarter: string;
  dueDate: string | null;
  createdAt: string;
  completedAt: string | null;
  dataRevealedAt: string | null;
  initiator: { id: string; name: string; avatarUrl: string | null };
  participant: { id: string; name: string; avatarUrl: string | null };
  report: {
    id: string;
    title: string;
    description: string | null;
    reportData: {
      entries: Array<{
        id: string;
        userId?: string;
        name: string;
        position?: string;
        action?: string;
        ratings: Array<{ valueKey: string; rating: string }>;
      }>;
    };
  } | null;
  snapshotReportData?: {
    entries: Array<{
      id: string;
      userId?: string;
      name: string;
      position?: string;
      action?: string;
      ratings: Array<{ valueKey: string; rating: string }>;
    }>;
  };
  feedback: DiscussionFeedback[];
  isInitiator: boolean;
}

interface CoreValue {
  id: string;
  title: string;
  description?: string;
}

interface MissionVisionValues {
  id: string;
  companyId: string;
  mission: string | null;
  vision: string | null;
  coreValues: CoreValue[];
}

const ratingOptions = [
  { value: "plus", label: "+", color: "text-green-600" },
  { value: "plus_minus", label: "+/-", color: "text-amber-600" },
  { value: "minus", label: "-", color: "text-red-600" },
];

const gwcValues = [
  { key: "gets_it", label: "Gets It", description: "Understands the role, company culture, and mission" },
  { key: "wants_it", label: "Wants It", description: "Motivated and passionate about the role" },
  { key: "capacity", label: "Capacity to Do It", description: "Has the skills, time, and resources to succeed" },
];

export default function QuarterlyDiscussionPage() {
  const { discussionId } = useParams();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { user } = useAuth();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();

  const [activeTab, setActiveTab] = useState<"self" | "other">("self");
  const [selfRatings, setSelfRatings] = useState<Record<string, string>>({});
  const [selfComments, setSelfComments] = useState("");
  const [otherRatings, setOtherRatings] = useState<Record<string, string>>({});
  const [otherComments, setOtherComments] = useState("");

  const { data: discussion, isLoading } = useQuery<DiscussionDetails>({
    queryKey: [`/api/quarterly-discussions/${discussionId}`],
    enabled: !!discussionId,
  });

  // Fetch mission-vision-values to get core values for display
  const { data: mvv } = useQuery<MissionVisionValues>({
    queryKey: ["/api/mission-vision-values"],
  });

  // Mutation to reveal evaluation data to participant
  const revealDataMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", `/api/quarterly-discussions/${discussionId}/reveal`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/quarterly-discussions/${discussionId}`] });
      toast({ title: "Evaluation data revealed", description: "The participant can now see the evaluation data" });
    },
    onError: () => {
      toast({ title: "Failed to reveal data", variant: "destructive" });
    },
  });

  const submitFeedbackMutation = useMutation({
    mutationFn: async (data: { subjectUserId: string; selfAssessment: boolean; feedbackData: { ratings: Record<string, string>; comments: string } }) => {
      return apiRequest("POST", `/api/quarterly-discussions/${discussionId}/feedback`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/quarterly-discussions/${discussionId}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/quarterly-discussions/active"] });
      queryClient.invalidateQueries({ queryKey: ["/api/quarterly-discussions"] });
      toast({ title: "Feedback submitted successfully" });
    },
    onError: () => {
      toast({ title: "Failed to submit feedback", variant: "destructive" });
    },
  });

  const hasSelfFeedback = useMemo(() => {
    if (!discussion?.feedback || !user) return false;
    return discussion.feedback.some(
      (f) => f.submittedBy === user.id && f.selfAssessment
    );
  }, [discussion, user]);

  const hasOtherFeedback = useMemo(() => {
    if (!discussion?.feedback || !user) return false;
    return discussion.feedback.some(
      (f) => f.submittedBy === user.id && !f.selfAssessment
    );
  }, [discussion, user]);

  const otherPerson = useMemo(() => {
    if (!discussion || !user) return null;
    return discussion.initiator?.id === user.id
      ? discussion.participant
      : discussion.initiator;
  }, [discussion, user]);

  // Build all value columns from the participant's snapshot entry (core values + GWC)
  // GWC values are ALWAYS included regardless of snapshot data
  const allValueColumns = useMemo(() => {
    // Build column definitions: core values first, then GWC (always included)
    const columns: Array<{ key: string; label: string; description?: string }> = [];
    
    // Find the participant's entry in snapshot to get the relevant value keys
    const participantEntry = discussion?.snapshotReportData?.entries?.find(
      e => e.userId === discussion?.participant?.id
    );
    
    // If we have the participant's snapshot entry, extract core value keys from it
    if (participantEntry?.ratings) {
      const coreValues = mvv?.coreValues || [];
      
      // Add core values in the order they appear in the participant's ratings
      participantEntry.ratings.forEach(r => {
        // Skip GWC values - they're added separately at the end
        if (!gwcValues.some(g => g.key === r.valueKey)) {
          const coreValue = coreValues.find(v => v.id === r.valueKey);
          columns.push({
            key: r.valueKey,
            label: coreValue?.title || r.valueKey,
          });
        }
      });
    }
    
    // ALWAYS add GWC values at the end (regardless of snapshot)
    gwcValues.forEach(g => {
      columns.push({ key: g.key, label: g.label, description: g.description });
    });
    
    return columns;
  }, [discussion, mvv]);

  // Check if data is revealed (initiator always sees it, participant only after reveal)
  const canSeeEvaluationData = useMemo(() => {
    if (!discussion || !user) return false;
    // Initiator always sees the data
    if (discussion.isInitiator) return true;
    // Participant sees after reveal
    return !!discussion.dataRevealedAt;
  }, [discussion, user]);

  // Valid rating values
  const validRatings = new Set(ratingOptions.map(r => r.value));

  const handleSubmitSelfAssessment = () => {
    if (!user) return;
    
    // Validate that ALL required keys are present with valid rating values
    const missingKeys = allValueColumns.filter(col => 
      !selfRatings[col.key] || !validRatings.has(selfRatings[col.key])
    );
    if (missingKeys.length > 0) {
      toast({
        title: "Please complete all ratings",
        description: `Missing: ${missingKeys.map(k => k.label).join(", ")}`,
        variant: "destructive",
      });
      return;
    }

    submitFeedbackMutation.mutate({
      subjectUserId: user.id, // Self-assessment is about yourself
      selfAssessment: true,
      feedbackData: {
        ratings: selfRatings,
        comments: selfComments,
      },
    });
  };

  const handleSubmitOtherAssessment = () => {
    if (!otherPerson) return;
    
    // Validate that ALL required keys are present with valid rating values
    const missingKeys = allValueColumns.filter(col => 
      !otherRatings[col.key] || !validRatings.has(otherRatings[col.key])
    );
    if (missingKeys.length > 0) {
      toast({
        title: "Please complete all ratings",
        description: `Missing: ${missingKeys.map(k => k.label).join(", ")}`,
        variant: "destructive",
      });
      return;
    }

    submitFeedbackMutation.mutate({
      subjectUserId: otherPerson.id, // Rating the other person
      selfAssessment: false,
      feedbackData: {
        ratings: otherRatings,
        comments: otherComments,
      },
    });
  };

  const getRatingDisplay = (rating: string | undefined) => {
    if (!rating) return { text: "-", color: "text-muted-foreground" };
    switch (rating) {
      case "plus":
        return { text: "+", color: "text-green-600" };
      case "plus_minus":
        return { text: "+/-", color: "text-amber-600" };
      case "minus":
        return { text: "-", color: "text-red-600" };
      default:
        return { text: "-", color: "text-muted-foreground" };
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-300">Pending</Badge>;
      case "in_progress":
        return <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-300">In Progress</Badge>;
      case "completed":
        return <Badge variant="outline" className="bg-green-50 text-green-700 border-green-300">Completed</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  // Get initiator's original evaluation of participant from snapshot data
  const initiatorEvaluationOfParticipant = useMemo(() => {
    if (!discussion?.snapshotReportData?.entries || !discussion.participant) return null;
    const entry = discussion.snapshotReportData.entries.find(
      e => e.userId === discussion.participant.id
    );
    if (!entry?.ratings) return null;
    const ratings: Record<string, string> = {};
    entry.ratings.forEach(r => {
      ratings[r.valueKey] = r.rating;
    });
    return ratings;
  }, [discussion]);

  // Get feedback entries for comparison display
  const feedbackByPerson = useMemo(() => {
    if (!discussion?.feedback) return { initiator: null, participant: null };
    
    const initiatorId = discussion.initiator?.id;
    const participantId = discussion.participant?.id;
    
    // Initiator's feedback about themselves (self-assessment)
    const initiatorSelf = discussion.feedback.find(
      f => f.submittedBy === initiatorId && f.selfAssessment
    );
    // Initiator's feedback about participant (from original People Analyzer)
    // This is stored in the snapshot, not in feedback table
    
    // Participant's feedback about themselves (self-assessment)
    const participantSelf = discussion.feedback.find(
      f => f.submittedBy === participantId && f.selfAssessment
    );
    // Participant's feedback about initiator
    const participantAboutInitiator = discussion.feedback.find(
      f => f.submittedBy === participantId && !f.selfAssessment
    );
    
    return {
      initiatorSelf,
      participantSelf,
      participantAboutInitiator,
    };
  }, [discussion]);

  // Render the shared evaluation comparison table
  const renderEvaluationComparison = () => {
    if (!discussion || !canSeeEvaluationData) return null;
    
    const initiator = discussion.initiator;
    const participant = discussion.participant;
    
    return (
      <Card className="border-2 border-blue-200 bg-blue-50/30 dark:bg-blue-950/20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-600" />
            Shared Evaluation Results
          </CardTitle>
          <CardDescription>
            Compare evaluations side-by-side for a productive 1-on-1 discussion
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-8">
          {/* Section 1: Evaluating the Participant */}
          <div>
            <div className="flex items-center gap-3 mb-4">
              <Avatar className="w-10 h-10">
                <AvatarImage src={participant?.avatarUrl || undefined} />
                <AvatarFallback>{participant?.name?.slice(0, 2).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div>
                <h3 className="font-semibold text-lg">{participant?.name}</h3>
                <p className="text-sm text-muted-foreground">Evaluations from both perspectives</p>
              </div>
            </div>
            
            <div className="overflow-x-auto">
              <table className="w-full border-collapse" data-testid="table-participant-comparison">
                <thead>
                  <tr className="border-b">
                    <th className="text-left p-2 font-medium text-muted-foreground">Value / Criteria</th>
                    <th className="text-center p-2 font-medium">
                      <div className="flex flex-col items-center gap-1">
                        <span className="text-xs text-muted-foreground">Self-Rating</span>
                        <span className="text-sm">{participant?.name}</span>
                      </div>
                    </th>
                    <th className="text-center p-2 font-medium">
                      <div className="flex flex-col items-center gap-1">
                        <span className="text-xs text-muted-foreground">Evaluation by</span>
                        <span className="text-sm">{initiator?.name}</span>
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {allValueColumns.map((col, idx) => {
                    const participantSelfRating = feedbackByPerson.participantSelf?.feedbackData?.ratings?.[col.key];
                    const initiatorRating = initiatorEvaluationOfParticipant?.[col.key];
                    const participantDisplay = getRatingDisplay(participantSelfRating);
                    const initiatorDisplay = getRatingDisplay(initiatorRating);
                    
                    const isGwc = gwcValues.some(g => g.key === col.key);
                    
                    return (
                      <tr key={col.key} className={`border-b ${idx % 2 === 0 ? 'bg-muted/20' : ''}`}>
                        <td className="p-2">
                          <div className="font-medium">{col.label}</div>
                          {col.description && (
                            <div className="text-xs text-muted-foreground">{col.description}</div>
                          )}
                          {isGwc && <Badge variant="outline" className="mt-1 text-xs">GWC</Badge>}
                        </td>
                        <td className="text-center p-2">
                          <span className={`text-2xl font-bold ${participantDisplay.color}`}>
                            {participantDisplay.text}
                          </span>
                        </td>
                        <td className="text-center p-2">
                          <span className={`text-2xl font-bold ${initiatorDisplay.color}`}>
                            {initiatorDisplay.text}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Comments for participant */}
            {feedbackByPerson.participantSelf?.feedbackData?.comments && (
              <div className="mt-4 p-3 bg-muted/50 rounded-lg">
                <div className="text-sm font-medium mb-1">{participant?.name}'s self-reflection:</div>
                <div className="text-sm text-muted-foreground italic">"{feedbackByPerson.participantSelf.feedbackData.comments}"</div>
              </div>
            )}
          </div>

          <Separator />

          {/* Section 2: Evaluating the Initiator */}
          <div>
            <div className="flex items-center gap-3 mb-4">
              <Avatar className="w-10 h-10">
                <AvatarImage src={initiator?.avatarUrl || undefined} />
                <AvatarFallback>{initiator?.name?.slice(0, 2).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div>
                <h3 className="font-semibold text-lg">{initiator?.name}</h3>
                <p className="text-sm text-muted-foreground">Feedback from {participant?.name}</p>
              </div>
            </div>
            
            <div className="overflow-x-auto">
              <table className="w-full border-collapse" data-testid="table-initiator-feedback">
                <thead>
                  <tr className="border-b">
                    <th className="text-left p-2 font-medium text-muted-foreground">Value / Criteria</th>
                    <th className="text-center p-2 font-medium">
                      <div className="flex flex-col items-center gap-1">
                        <span className="text-xs text-muted-foreground">Feedback from</span>
                        <span className="text-sm">{participant?.name}</span>
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {allValueColumns.map((col, idx) => {
                    const rating = feedbackByPerson.participantAboutInitiator?.feedbackData?.ratings?.[col.key];
                    const display = getRatingDisplay(rating);
                    const isGwc = gwcValues.some(g => g.key === col.key);
                    
                    return (
                      <tr key={col.key} className={`border-b ${idx % 2 === 0 ? 'bg-muted/20' : ''}`}>
                        <td className="p-2">
                          <div className="font-medium">{col.label}</div>
                          {col.description && (
                            <div className="text-xs text-muted-foreground">{col.description}</div>
                          )}
                          {isGwc && <Badge variant="outline" className="mt-1 text-xs">GWC</Badge>}
                        </td>
                        <td className="text-center p-2">
                          {rating ? (
                            <span className={`text-2xl font-bold ${display.color}`}>{display.text}</span>
                          ) : (
                            <span className="text-muted-foreground text-sm">Not yet submitted</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Comments for initiator */}
            {feedbackByPerson.participantAboutInitiator?.feedbackData?.comments && (
              <div className="mt-4 p-3 bg-muted/50 rounded-lg">
                <div className="text-sm font-medium mb-1">{participant?.name}'s feedback for {initiator?.name}:</div>
                <div className="text-sm text-muted-foreground italic">"{feedbackByPerson.participantAboutInitiator.feedbackData.comments}"</div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  if (teamsLoading || isLoading) {
    return (
      <div className="flex h-screen bg-background">
        <Sidebar
          user={user}
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
        />
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  if (!discussion) {
    return (
      <div className="flex h-screen bg-background">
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
          />
          <main className="flex-1 overflow-auto p-4 sm:p-6">
            <div className="text-center py-12">
              <p className="text-muted-foreground">Discussion not found</p>
              <Button
                variant="outline"
                onClick={() => setLocation("/people-analyzer")}
                className="mt-4"
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to People Analyzer
              </Button>
            </div>
          </main>
        </div>
      </div>
    );
  }

  const allFeedbackComplete = hasSelfFeedback && hasOtherFeedback;
  const isCompleted = discussion.status === "completed";

  return (
    <div className="flex h-screen bg-background">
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
        />
        <main className="flex-1 overflow-auto p-4 sm:p-6">
          <div className="max-w-4xl mx-auto">
            <Button
              variant="ghost"
              onClick={() => setLocation("/people-analyzer")}
              className="mb-4"
              data-testid="button-back"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to People Analyzer
            </Button>

            <div className="flex items-center gap-3 mb-6">
              <div className="w-1.5 h-10 bg-orange-500 rounded-full"></div>
              <div>
                <h1 className="text-2xl md:text-3xl font-bold text-foreground tracking-tight">
                  {discussion.quarter} Quarterly Discussion
                </h1>
                <div className="flex items-center gap-2 mt-1">
                  {getStatusBadge(discussion.status)}
                  <span className="text-sm text-muted-foreground">
                    with {otherPerson?.name}
                  </span>
                </div>
              </div>
            </div>

            {/* Initial Evaluation Context Card */}
            {discussion.snapshotReportData && discussion.snapshotReportData.entries.length > 0 && (
              <Card className="mb-6 border-blue-200 dark:border-blue-800">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Users className="w-5 h-5 text-blue-600" />
                    Initial Evaluation by {discussion.initiator?.name}
                  </CardTitle>
                  <CardDescription>
                    {canSeeEvaluationData 
                      ? "Evaluation ratings from the People Analyzer report"
                      : "This evaluation will be revealed during the 1-on-1 meeting"
                    }
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {canSeeEvaluationData ? (
                    <>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b">
                              <th className="text-left font-medium py-2 px-3 min-w-[120px]">Person</th>
                              {allValueColumns.map((col) => (
                                <th key={col.key} className="text-center font-medium py-2 px-2 min-w-[60px]">
                                  {col.label}
                                </th>
                              ))}
                              <th className="text-center font-medium py-2 px-2 min-w-[70px]">Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {discussion.snapshotReportData.entries.map((entry) => {
                              const isCurrentUser = entry.userId === user?.id;
                              return (
                                <tr 
                                  key={entry.id} 
                                  className={`border-b last:border-b-0 ${isCurrentUser ? 'bg-blue-50/50 dark:bg-blue-950/30' : ''}`}
                                >
                                  <td className="py-2 px-3">
                                    <div className="flex items-center gap-2">
                                      <span className="font-medium">{entry.name}</span>
                                      {isCurrentUser && (
                                        <Badge variant="outline" className="text-xs bg-blue-100 text-blue-700 border-blue-200">
                                          You
                                        </Badge>
                                      )}
                                    </div>
                                    {entry.position && (
                                      <div className="text-xs text-muted-foreground">{entry.position}</div>
                                    )}
                                  </td>
                                  {allValueColumns.map((col) => {
                                    const rating = entry.ratings?.find((r) => r.valueKey === col.key);
                                    const display = getRatingDisplay(rating?.rating);
                                    return (
                                      <td key={col.key} className="text-center py-2 px-2">
                                        <span className={`font-bold ${display.color}`}>{display.text}</span>
                                      </td>
                                    );
                                  })}
                                  <td className="text-center py-2 px-2">
                                    {entry.action ? (
                                      <Badge 
                                        variant="outline" 
                                        className={
                                          entry.action === 'keep' ? 'bg-green-50 text-green-700 border-green-200' :
                                          entry.action === 'coach' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                                          'bg-red-50 text-red-700 border-red-200'
                                        }
                                      >
                                        {entry.action.charAt(0).toUpperCase() + entry.action.slice(1)}
                                      </Badge>
                                    ) : (
                                      <span className="text-muted-foreground">-</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      
                      {/* Reveal button for initiator if not yet revealed */}
                      {discussion.isInitiator && !discussion.dataRevealedAt && (
                        <div className="mt-4 pt-4 border-t">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              <EyeOff className="w-4 h-4" />
                              <span>{discussion.participant?.name} cannot see this evaluation yet</span>
                            </div>
                            <Button
                              onClick={() => revealDataMutation.mutate()}
                              disabled={revealDataMutation.isPending}
                              variant="outline"
                              className="border-blue-300 text-blue-700 hover:bg-blue-50"
                              data-testid="button-reveal-data"
                            >
                              {revealDataMutation.isPending ? (
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              ) : (
                                <Eye className="w-4 h-4 mr-2" />
                              )}
                              Reveal to {discussion.participant?.name}
                            </Button>
                          </div>
                        </div>
                      )}
                      
                      {/* Show revealed status */}
                      {discussion.dataRevealedAt && (
                        <div className="mt-4 pt-4 border-t">
                          <div className="flex items-center gap-2 text-sm text-green-600">
                            <Eye className="w-4 h-4" />
                            <span>
                              Revealed to {discussion.participant?.name} on{" "}
                              {format(new Date(discussion.dataRevealedAt), "MMM d, yyyy 'at' h:mm a")}
                            </span>
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    /* Greyed out state for participant before reveal */
                    <div className="relative">
                      <div className="bg-muted/50 rounded-lg p-8 text-center">
                        <Lock className="w-12 h-12 mx-auto mb-4 text-muted-foreground/50" />
                        <h3 className="font-semibold text-lg text-muted-foreground mb-2">
                          Waiting to see during 1-on-1 meeting
                        </h3>
                        <p className="text-sm text-muted-foreground max-w-md mx-auto">
                          {discussion.initiator?.name} will reveal the evaluation data during your discussion.
                          You can still complete your self-assessment and feedback below.
                        </p>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {isCompleted ? (
              <div className="space-y-6">
                <Card className="bg-green-50 border-green-200 dark:bg-green-950/30 dark:border-green-800">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-green-600" />
                      Discussion Completed
                    </CardTitle>
                    <CardDescription>
                      This discussion was completed on{" "}
                      {discussion.completedAt
                        ? format(new Date(discussion.completedAt), "MMM d, yyyy")
                        : "Unknown date"}
                    </CardDescription>
                  </CardHeader>
                </Card>

                {/* Show full comparison for completed discussions */}
                {renderEvaluationComparison()}
              </div>
            ) : discussion.isInitiator ? (
              /* INITIATOR VIEW - They already rated the receiver in the original People Analyzer */
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Star className="w-5 h-5 text-orange-500" />
                      Waiting for {otherPerson?.name}
                    </CardTitle>
                    <CardDescription>
                      You've already provided your evaluation in the People Analyzer report. 
                      Waiting for {otherPerson?.name} to complete their self-assessment and feedback.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="bg-muted/50 rounded-lg p-4">
                      <h4 className="font-medium mb-3">Their Progress:</h4>
                      <div className="flex items-center gap-6">
                        <div className="flex items-center gap-2">
                          {discussion.feedback?.some(f => f.submittedBy === otherPerson?.id && f.selfAssessment) ? (
                            <CheckCircle2 className="w-5 h-5 text-green-600" />
                          ) : (
                            <Circle className="w-5 h-5 text-muted-foreground" />
                          )}
                          <span className={discussion.feedback?.some(f => f.submittedBy === otherPerson?.id && f.selfAssessment) ? "text-green-600" : "text-muted-foreground"}>
                            Self-assessment
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {discussion.feedback?.some(f => f.submittedBy === otherPerson?.id && !f.selfAssessment) ? (
                            <CheckCircle2 className="w-5 h-5 text-green-600" />
                          ) : (
                            <Circle className="w-5 h-5 text-muted-foreground" />
                          )}
                          <span className={discussion.feedback?.some(f => f.submittedBy === otherPerson?.id && !f.selfAssessment) ? "text-green-600" : "text-muted-foreground"}>
                            Feedback for you
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Reveal button for initiator */}
                    {!discussion.dataRevealedAt ? (
                      <div className="border rounded-lg p-4 bg-orange-50 dark:bg-orange-950/30">
                        <div className="flex items-center gap-2 mb-2">
                          <EyeOff className="w-5 h-5 text-orange-600" />
                          <span className="font-medium text-orange-800 dark:text-orange-200">Evaluation Hidden</span>
                        </div>
                        <p className="text-sm text-muted-foreground mb-3">
                          Your original People Analyzer ratings are hidden from {otherPerson?.name} until you reveal them during your 1-on-1 meeting.
                        </p>
                        <Button
                          onClick={() => revealDataMutation.mutate()}
                          disabled={revealDataMutation.isPending}
                          className="bg-orange-500 hover:bg-orange-600"
                          data-testid="button-reveal-evaluation"
                        >
                          {revealDataMutation.isPending ? (
                            <>
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              Revealing...
                            </>
                          ) : (
                            <>
                              <Eye className="w-4 h-4 mr-2" />
                              Reveal Evaluation to {otherPerson?.name}
                            </>
                          )}
                        </Button>
                      </div>
                    ) : (
                      <div className="border rounded-lg p-4 bg-green-50 dark:bg-green-950/30">
                        <div className="flex items-center gap-2">
                          <Eye className="w-5 h-5 text-green-600" />
                          <span className="font-medium text-green-800 dark:text-green-200">Evaluation Revealed</span>
                        </div>
                        <p className="text-sm text-muted-foreground mt-1">
                          Both parties can now see all evaluation data below for your 1-on-1 discussion.
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Show comparison table after reveal */}
                {discussion.dataRevealedAt && renderEvaluationComparison()}
              </div>
            ) : (
              /* RECEIVER VIEW - They complete self-assessment and rate the initiator */
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Your Progress</CardTitle>
                    <CardDescription>
                      Complete both your self-assessment and feedback for {otherPerson?.name}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-6">
                      <div className="flex items-center gap-2">
                        {hasSelfFeedback ? (
                          <CheckCircle2 className="w-5 h-5 text-green-600" />
                        ) : (
                          <Circle className="w-5 h-5 text-muted-foreground" />
                        )}
                        <span className={hasSelfFeedback ? "text-green-600" : "text-muted-foreground"}>
                          Self-assessment
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {hasOtherFeedback ? (
                          <CheckCircle2 className="w-5 h-5 text-green-600" />
                        ) : (
                          <Circle className="w-5 h-5 text-muted-foreground" />
                        )}
                        <span className={hasOtherFeedback ? "text-green-600" : "text-muted-foreground"}>
                          Feedback for {otherPerson?.name}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "self" | "other")} className="space-y-4">
                  <TabsList className="grid w-full max-w-md grid-cols-2">
                    <TabsTrigger value="self" disabled={hasSelfFeedback} data-testid="tab-self-assessment">
                      <User className="w-4 h-4 mr-2" />
                      Self-Assessment
                      {hasSelfFeedback && <CheckCircle2 className="w-4 h-4 ml-2 text-green-600" />}
                    </TabsTrigger>
                    <TabsTrigger value="other" disabled={hasOtherFeedback} data-testid="tab-other-assessment">
                      <Users className="w-4 h-4 mr-2" />
                      {otherPerson?.name}
                      {hasOtherFeedback && <CheckCircle2 className="w-4 h-4 ml-2 text-green-600" />}
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="self">
                    {hasSelfFeedback ? (
                      <Card>
                        <CardContent className="p-6 text-center">
                          <CheckCircle2 className="w-12 h-12 mx-auto mb-4 text-green-600" />
                          <h3 className="font-semibold text-lg mb-2">Self-Assessment Complete</h3>
                          <p className="text-muted-foreground">
                            You've already submitted your self-assessment for this discussion.
                          </p>
                        </CardContent>
                      </Card>
                    ) : (
                      <Card>
                        <CardHeader>
                          <CardTitle>Rate Yourself</CardTitle>
                          <CardDescription>
                            How would you rate yourself on all company core values and GWC criteria?
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                          {/* Core Values Section */}
                          {allValueColumns.filter(col => !gwcValues.some(g => g.key === col.key)).length > 0 && (
                            <>
                              <div className="border-b pb-2">
                                <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                                  Core Values
                                </h4>
                              </div>
                              {allValueColumns
                                .filter(col => !gwcValues.some(g => g.key === col.key))
                                .map((value) => (
                                  <div key={value.key}>
                                    <Label className="font-semibold">{value.label}</Label>
                                    <RadioGroup
                                      value={selfRatings[value.key] || ""}
                                      onValueChange={(v) => setSelfRatings({ ...selfRatings, [value.key]: v })}
                                      className="flex gap-4 mt-2"
                                    >
                                      {ratingOptions.map((opt) => (
                                        <div key={opt.value} className="flex items-center space-x-2">
                                          <RadioGroupItem
                                            value={opt.value}
                                            id={`self-${value.key}-${opt.value}`}
                                            data-testid={`radio-self-${value.key}-${opt.value}`}
                                          />
                                          <Label
                                            htmlFor={`self-${value.key}-${opt.value}`}
                                            className={`font-bold text-lg cursor-pointer ${opt.color}`}
                                          >
                                            {opt.label}
                                          </Label>
                                        </div>
                                      ))}
                                    </RadioGroup>
                                  </div>
                                ))}
                              <Separator />
                            </>
                          )}

                          {/* GWC Section */}
                          <div className="border-b pb-2">
                            <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                              GWC Criteria
                            </h4>
                          </div>
                          {gwcValues.map((gwc) => (
                            <div key={gwc.key}>
                              <Label className="font-semibold">{gwc.label}</Label>
                              <p className="text-sm text-muted-foreground mb-2">{gwc.description}</p>
                              <RadioGroup
                                value={selfRatings[gwc.key] || ""}
                                onValueChange={(v) => setSelfRatings({ ...selfRatings, [gwc.key]: v })}
                                className="flex gap-4"
                              >
                                {ratingOptions.map((opt) => (
                                  <div key={opt.value} className="flex items-center space-x-2">
                                    <RadioGroupItem
                                      value={opt.value}
                                      id={`self-${gwc.key}-${opt.value}`}
                                      data-testid={`radio-self-${gwc.key}-${opt.value}`}
                                    />
                                    <Label
                                      htmlFor={`self-${gwc.key}-${opt.value}`}
                                      className={`font-bold text-lg cursor-pointer ${opt.color}`}
                                    >
                                      {opt.label}
                                    </Label>
                                  </div>
                                ))}
                              </RadioGroup>
                            </div>
                          ))}

                          <Separator />

                          <div>
                            <Label className="font-semibold">Additional Comments (Optional)</Label>
                            <Textarea
                              value={selfComments}
                              onChange={(e) => setSelfComments(e.target.value)}
                              placeholder="Share any additional thoughts about your performance..."
                              rows={4}
                              className="mt-2"
                              data-testid="textarea-self-comments"
                            />
                          </div>

                          <Button
                            onClick={handleSubmitSelfAssessment}
                            disabled={submitFeedbackMutation.isPending}
                            className="w-full bg-orange-500 hover:bg-orange-600"
                            data-testid="button-submit-self"
                          >
                            {submitFeedbackMutation.isPending ? (
                              <>
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                Submitting...
                              </>
                            ) : (
                              <>
                                <Send className="w-4 h-4 mr-2" />
                                Submit Self-Assessment
                              </>
                            )}
                          </Button>
                        </CardContent>
                      </Card>
                    )}
                  </TabsContent>

                  <TabsContent value="other">
                    {hasOtherFeedback ? (
                      <Card>
                        <CardContent className="p-6 text-center">
                          <CheckCircle2 className="w-12 h-12 mx-auto mb-4 text-green-600" />
                          <h3 className="font-semibold text-lg mb-2">Feedback Complete</h3>
                          <p className="text-muted-foreground">
                            You've already submitted your feedback for {otherPerson?.name}.
                          </p>
                        </CardContent>
                      </Card>
                    ) : (
                      <Card>
                        <CardHeader>
                          <CardTitle className="flex items-center gap-3">
                            <Avatar className="w-8 h-8">
                              <AvatarImage src={otherPerson?.avatarUrl || undefined} />
                              <AvatarFallback>
                                {otherPerson?.name?.slice(0, 2).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            Rate {otherPerson?.name}
                          </CardTitle>
                          <CardDescription>
                            How would you rate {otherPerson?.name} on all company core values and GWC criteria?
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                          {/* Core Values Section */}
                          {allValueColumns.filter(col => !gwcValues.some(g => g.key === col.key)).length > 0 && (
                            <>
                              <div className="border-b pb-2">
                                <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                                  Core Values
                                </h4>
                              </div>
                              {allValueColumns
                                .filter(col => !gwcValues.some(g => g.key === col.key))
                                .map((value) => (
                                  <div key={value.key}>
                                    <Label className="font-semibold">{value.label}</Label>
                                    <RadioGroup
                                      value={otherRatings[value.key] || ""}
                                      onValueChange={(v) => setOtherRatings({ ...otherRatings, [value.key]: v })}
                                      className="flex gap-4 mt-2"
                                    >
                                      {ratingOptions.map((opt) => (
                                        <div key={opt.value} className="flex items-center space-x-2">
                                          <RadioGroupItem
                                            value={opt.value}
                                            id={`other-${value.key}-${opt.value}`}
                                            data-testid={`radio-other-${value.key}-${opt.value}`}
                                          />
                                          <Label
                                            htmlFor={`other-${value.key}-${opt.value}`}
                                            className={`font-bold text-lg cursor-pointer ${opt.color}`}
                                          >
                                            {opt.label}
                                          </Label>
                                        </div>
                                      ))}
                                    </RadioGroup>
                                  </div>
                                ))}
                              <Separator />
                            </>
                          )}

                          {/* GWC Section */}
                          <div className="border-b pb-2">
                            <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                              GWC Criteria
                            </h4>
                          </div>
                          {gwcValues.map((gwc) => (
                            <div key={gwc.key}>
                              <Label className="font-semibold">{gwc.label}</Label>
                              <p className="text-sm text-muted-foreground mb-2">{gwc.description}</p>
                              <RadioGroup
                                value={otherRatings[gwc.key] || ""}
                                onValueChange={(v) => setOtherRatings({ ...otherRatings, [gwc.key]: v })}
                                className="flex gap-4"
                              >
                                {ratingOptions.map((opt) => (
                                  <div key={opt.value} className="flex items-center space-x-2">
                                    <RadioGroupItem
                                      value={opt.value}
                                      id={`other-${gwc.key}-${opt.value}`}
                                      data-testid={`radio-other-${gwc.key}-${opt.value}`}
                                    />
                                    <Label
                                      htmlFor={`other-${gwc.key}-${opt.value}`}
                                      className={`font-bold text-lg cursor-pointer ${opt.color}`}
                                    >
                                      {opt.label}
                                    </Label>
                                  </div>
                                ))}
                              </RadioGroup>
                            </div>
                          ))}

                          <Separator />

                          <div>
                            <Label className="font-semibold">Additional Comments (Optional)</Label>
                            <Textarea
                              value={otherComments}
                              onChange={(e) => setOtherComments(e.target.value)}
                              placeholder={`Share any feedback for ${otherPerson?.name}...`}
                              rows={4}
                              className="mt-2"
                              data-testid="textarea-other-comments"
                            />
                          </div>

                          <Button
                            onClick={handleSubmitOtherAssessment}
                            disabled={submitFeedbackMutation.isPending}
                            className="w-full bg-orange-500 hover:bg-orange-600"
                            data-testid="button-submit-other"
                          >
                            {submitFeedbackMutation.isPending ? (
                              <>
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                Submitting...
                              </>
                            ) : (
                              <>
                                <Send className="w-4 h-4 mr-2" />
                                Submit Feedback
                              </>
                            )}
                          </Button>
                        </CardContent>
                      </Card>
                    )}
                  </TabsContent>
                </Tabs>

                {allFeedbackComplete && (
                  <Card className="bg-green-50 border-green-200 dark:bg-green-950/30 dark:border-green-800">
                    <CardContent className="p-6 text-center">
                      <CheckCircle2 className="w-12 h-12 mx-auto mb-4 text-green-600" />
                      <h3 className="font-semibold text-lg text-green-900 dark:text-green-100 mb-2">
                        All Your Feedback Submitted!
                      </h3>
                      <p className="text-green-700 dark:text-green-300">
                        You've completed both your self-assessment and feedback for {otherPerson?.name}.
                        The discussion will be marked complete once {otherPerson?.name} also submits their feedback.
                      </p>
                    </CardContent>
                  </Card>
                )}

                {/* Show comparison table for participant after reveal */}
                {discussion.dataRevealedAt && renderEvaluationComparison()}

                {/* Message when waiting for reveal */}
                {!discussion.dataRevealedAt && (
                  <Card className="border-orange-200 bg-orange-50/50 dark:bg-orange-950/20">
                    <CardContent className="p-6 text-center">
                      <Lock className="w-12 h-12 mx-auto mb-4 text-orange-500" />
                      <h3 className="font-semibold text-lg mb-2">Evaluation Data Hidden</h3>
                      <p className="text-muted-foreground">
                        {otherPerson?.name}'s original People Analyzer ratings will be revealed during your 1-on-1 meeting.
                        Complete your assessments above so you're ready for the discussion.
                      </p>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

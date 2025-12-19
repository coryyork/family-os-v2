import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Star, User, Check, Clock, UserX, MessageSquare } from "lucide-react";

interface MeetingAttendee {
  id: string;
  meetingId: string;
  userId: string;
  user: {
    id: string;
    name: string;
  };
  status: string;
}

interface AttendeeFeedback {
  id: string;
  meetingId: string;
  userId: string;
  rating: number | null;
  notes: string | null;
  isAbsent: boolean;
  submittedAt: string;
  user: {
    id: string;
    name: string;
  };
}

interface FeedbackStatus {
  totalAttendees: number;
  feedbackReceived: number;
  allFeedbackSubmitted: boolean;
  missingFeedback: { userId: string; name: string }[];
}

interface MeetingRatingsPanelProps {
  meetingId: string;
  currentUserId: string;
}

const ratingDescriptions: Record<number, string> = {
  1: "Very poor - significant issues",
  2: "Poor - many problems",
  3: "Below average",
  4: "Somewhat below average",
  5: "Average - met basic expectations",
  6: "Above average",
  7: "Good - productive meeting",
  8: "Very good - efficient and focused",
  9: "Excellent - highly productive",
  10: "Outstanding - exceptional meeting",
};

export function MeetingRatingsPanel({
  meetingId,
  currentUserId,
}: MeetingRatingsPanelProps) {
  const { toast } = useToast();
  const [selectedRating, setSelectedRating] = useState<number | null>(null);
  const [notes, setNotes] = useState("");

  const { data: attendees = [] } = useQuery<MeetingAttendee[]>({
    queryKey: ["/api/meetings", meetingId, "attendees"],
    enabled: !!meetingId && !!currentUserId,
  });

  const { data: feedback = [], refetch: refetchFeedback } = useQuery<AttendeeFeedback[]>({
    queryKey: ["/api/meetings", meetingId, "feedback"],
    enabled: !!meetingId && !!currentUserId,
    refetchInterval: 5000,
  });

  const { data: feedbackStatus, refetch: refetchStatus } = useQuery<FeedbackStatus>({
    queryKey: ["/api/meetings", meetingId, "feedback-status"],
    enabled: !!meetingId && !!currentUserId,
    refetchInterval: 5000,
  });

  const submitFeedbackMutation = useMutation({
    mutationFn: async ({ rating, notes, isAbsent }: { rating?: number | null; notes?: string; isAbsent?: boolean }) => {
      const response = await apiRequest("POST", `/api/meetings/${meetingId}/feedback`, {
        rating,
        notes,
        isAbsent,
      });
      if (!response.ok) throw new Error("Failed to submit feedback");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meetingId, "feedback"] });
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meetingId, "feedback-status"] });
      refetchFeedback();
      refetchStatus();
      toast({ title: "Rating submitted", description: "Your rating has been recorded." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to submit rating.", variant: "destructive" });
    },
  });

  const currentUserFeedback = feedback.find((f) => f.userId === currentUserId);
  const hasSubmittedRating = !!currentUserFeedback && !currentUserFeedback.isAbsent && currentUserFeedback.rating !== null;

  useEffect(() => {
    if (currentUserFeedback && currentUserFeedback.rating !== null) {
      setSelectedRating(currentUserFeedback.rating);
      setNotes(currentUserFeedback.notes || "");
    }
  }, [currentUserFeedback]);

  const handleSubmitRating = () => {
    if (selectedRating === null) {
      toast({
        title: "Rating required",
        description: "Please select a rating from 1 to 10.",
        variant: "destructive",
      });
      return;
    }
    
    if (selectedRating < 8.5 && (!notes || notes.trim().length === 0)) {
      toast({
        title: "Feedback required",
        description: "Please share what needs to change to make this meeting a 10.",
        variant: "destructive",
      });
      return;
    }
    
    submitFeedbackMutation.mutate({ rating: selectedRating, notes, isAbsent: false });
  };

  const getFeedbackForUser = (userId: string) => {
    return feedback.find((f) => f.userId === userId);
  };

  const getRatingColor = (rating: number | null) => {
    if (rating === null) return "bg-gray-100 text-gray-600";
    if (rating <= 3) return "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400";
    if (rating <= 6) return "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400";
    return "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400";
  };

  const getInitials = (name: string) => {
    return name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
  };

  const progressPercent = feedbackStatus 
    ? (feedbackStatus.feedbackReceived / feedbackStatus.totalAttendees) * 100 
    : 0;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Star className="h-5 w-5 text-yellow-500" />
                Meeting Ratings
              </CardTitle>
              <CardDescription>
                Rate this meeting and see how others rated it
              </CardDescription>
            </div>
            <Badge variant={feedbackStatus?.allFeedbackSubmitted ? "default" : "secondary"}>
              {feedbackStatus?.feedbackReceived || 0} / {feedbackStatus?.totalAttendees || 0} rated
            </Badge>
          </div>
          <Progress value={progressPercent} className="h-2 mt-2" />
        </CardHeader>
        <CardContent>
          {!hasSubmittedRating ? (
            <div className="space-y-4 p-4 bg-muted/50 rounded-lg border mb-6">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-primary" />
                <span className="font-medium">Your Rating</span>
              </div>

              <div className="space-y-3">
                <Label>How would you rate this meeting? (1-10)</Label>
                <div className="flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                    <Button
                      key={num}
                      variant={selectedRating === num ? "default" : "outline"}
                      size="sm"
                      onClick={() => setSelectedRating(num)}
                      className={`w-10 h-10 ${
                        selectedRating === num
                          ? num <= 3
                            ? "bg-red-500 hover:bg-red-600"
                            : num <= 6
                            ? "bg-yellow-500 hover:bg-yellow-600"
                            : "bg-green-500 hover:bg-green-600"
                          : ""
                      }`}
                      data-testid={`inline-rating-button-${num}`}
                    >
                      {num}
                    </Button>
                  ))}
                </div>
                {selectedRating !== null && (
                  <p className="text-sm text-muted-foreground">
                    {ratingDescriptions[selectedRating]}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="inline-notes">
                  {selectedRating !== null && selectedRating < 8.5 ? (
                    <span className="text-red-600 dark:text-red-400">
                      What needs to change to make this meeting a 10? (required)
                    </span>
                  ) : (
                    "Additional comments (optional)"
                  )}
                </Label>
                <Textarea
                  id="inline-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={selectedRating !== null && selectedRating < 8.5 
                    ? "Please share what would make this meeting a 10..."
                    : "What went well? What could be improved?"}
                  rows={3}
                  className={selectedRating !== null && selectedRating < 8.5 && !notes.trim() 
                    ? "border-red-300 focus:border-red-500" 
                    : ""}
                  data-testid="input-inline-rating-notes"
                />
              </div>

              <Button
                onClick={handleSubmitRating}
                disabled={selectedRating === null || submitFeedbackMutation.isPending}
                className="w-full"
                data-testid="button-submit-inline-rating"
              >
                {submitFeedbackMutation.isPending ? "Submitting..." : "Submit My Rating"}
              </Button>
            </div>
          ) : (
            <div className="p-4 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800 mb-6">
              <div className="flex items-center gap-2 text-green-700 dark:text-green-400">
                <Check className="h-5 w-5" />
                <span className="font-medium">Your rating: {currentUserFeedback?.rating}/10</span>
              </div>
              {currentUserFeedback?.notes && (
                <p className="text-sm text-muted-foreground mt-2">{currentUserFeedback.notes}</p>
              )}
            </div>
          )}

          <div className="space-y-4">
            <h3 className="font-medium text-lg">Team Ratings</h3>
            <ScrollArea className="h-[350px]">
              <div className="space-y-3 pr-4">
                {attendees.map((attendee) => {
                  const userFeedback = getFeedbackForUser(attendee.userId);
                  const isCurrentUser = attendee.userId === currentUserId;
                  const hasRated = userFeedback && !userFeedback.isAbsent && userFeedback.rating !== null;
                  const isAbsent = userFeedback?.isAbsent;

                  return (
                    <div
                      key={attendee.id}
                      className={`p-4 rounded-lg border ${
                        hasRated
                          ? "bg-card border-border"
                          : isAbsent
                          ? "bg-gray-50 dark:bg-gray-900/20 border-gray-200 dark:border-gray-700"
                          : "bg-yellow-50/50 dark:bg-yellow-900/10 border-yellow-200 dark:border-yellow-800"
                      }`}
                      data-testid={`rating-row-${attendee.userId}`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-10 w-10">
                            <AvatarFallback className={hasRated ? "bg-primary/10 text-primary" : "bg-muted"}>
                              {getInitials(attendee.user.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <span className="font-medium">
                              {attendee.user.name}
                              {isCurrentUser && (
                                <span className="text-sm text-muted-foreground ml-2">(you)</span>
                              )}
                            </span>
                            {isAbsent && (
                              <div className="flex items-center gap-1 text-sm text-gray-500">
                                <UserX className="h-3 w-3" />
                                Marked absent
                              </div>
                            )}
                            {!hasRated && !isAbsent && (
                              <div className="flex items-center gap-1 text-sm text-yellow-600 dark:text-yellow-400">
                                <Clock className="h-3 w-3" />
                                Waiting for rating
                              </div>
                            )}
                          </div>
                        </div>

                        {hasRated && userFeedback?.rating !== null && (
                          <div className={`px-3 py-1.5 rounded-full font-bold text-lg ${getRatingColor(userFeedback.rating)}`}>
                            {userFeedback.rating}/10
                          </div>
                        )}
                      </div>

                      {hasRated && userFeedback?.notes && (
                        <div className="mt-3 pl-13 flex items-start gap-2 text-sm text-muted-foreground bg-muted/30 p-3 rounded-md ml-13">
                          <MessageSquare className="h-4 w-4 mt-0.5 flex-shrink-0" />
                          <p>{userFeedback.notes}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Star, User, AlertCircle, Check, UserX, Clock } from "lucide-react";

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

interface MeetingRatingModalProps {
  meetingId: string;
  currentUserId: string;
  isOpen: boolean;
  onClose: () => void;
  onComplete: () => void;
  isCompleting?: boolean;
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

export function MeetingRatingModal({
  meetingId,
  currentUserId,
  isOpen,
  onClose,
  onComplete,
  isCompleting = false,
}: MeetingRatingModalProps) {
  const { toast } = useToast();
  const [selectedRating, setSelectedRating] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [showConfirmAbsent, setShowConfirmAbsent] = useState<string | null>(null);

  // Fetch attendees
  const { data: attendees = [] } = useQuery<MeetingAttendee[]>({
    queryKey: ["/api/meetings", meetingId, "attendees"],
    enabled: isOpen,
  });

  // Fetch existing feedback
  const { data: feedback = [], refetch: refetchFeedback } = useQuery<AttendeeFeedback[]>({
    queryKey: ["/api/meetings", meetingId, "feedback"],
    enabled: isOpen,
  });

  // Fetch feedback status
  const { data: feedbackStatus, refetch: refetchStatus } = useQuery<FeedbackStatus>({
    queryKey: ["/api/meetings", meetingId, "feedback-status"],
    enabled: isOpen,
  });

  // Submit feedback mutation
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
      toast({ title: "Feedback submitted", description: "Your rating has been recorded." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to submit feedback.", variant: "destructive" });
    },
  });

  // Mark attendee absent mutation
  const markAbsentMutation = useMutation({
    mutationFn: async (userId: string) => {
      const response = await apiRequest("POST", `/api/meetings/${meetingId}/attendees/${userId}/absent`);
      if (!response.ok) throw new Error("Failed to mark attendee as absent");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meetingId, "feedback"] });
      queryClient.invalidateQueries({ queryKey: ["/api/meetings", meetingId, "feedback-status"] });
      refetchFeedback();
      refetchStatus();
      setShowConfirmAbsent(null);
      toast({ title: "Marked absent", description: "Attendee marked as absent." });
    },
  });

  // Check if current user has submitted feedback
  const currentUserFeedback = feedback.find((f) => f.userId === currentUserId);
  const hasSubmittedRating = !!currentUserFeedback && !currentUserFeedback.isAbsent;

  // Pre-populate if user already submitted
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
    
    // Require notes/feedback if rating is below 8.5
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

  const handleMarkAbsent = (userId: string) => {
    markAbsentMutation.mutate(userId);
  };

  const canCompleteMeeting = feedbackStatus?.allFeedbackSubmitted ?? false;

  const getFeedbackForUser = (userId: string) => {
    return feedback.find((f) => f.userId === userId);
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={() => onClose()}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Star className="h-5 w-5 text-yellow-500" />
              Rate This Meeting
            </DialogTitle>
            <DialogDescription>
              All attendees must rate the meeting (1-10) or be marked as absent before the meeting can be completed.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-hidden">
            <ScrollArea className="h-[calc(85vh-200px)]">
              <div className="space-y-6 py-4 pr-4">
                {/* Current User's Rating Section */}
                {!hasSubmittedRating && (
                  <div className="space-y-4 p-4 bg-muted/50 rounded-lg border">
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4 text-primary" />
                      <span className="font-medium">Your Rating</span>
                    </div>

                    {/* Rating Slider */}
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
                            data-testid={`rating-button-${num}`}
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

                    {/* Notes - Required if rating < 8.5 */}
                    <div className="space-y-2">
                      <Label htmlFor="notes">
                        {selectedRating !== null && selectedRating < 8.5 ? (
                          <span className="text-red-600 dark:text-red-400">
                            What needs to change to make this meeting a 10? (required)
                          </span>
                        ) : (
                          "Additional comments (optional)"
                        )}
                      </Label>
                      <Textarea
                        id="notes"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder={selectedRating !== null && selectedRating < 8.5 
                          ? "Please share what would make this meeting a 10..."
                          : "What went well? What could be improved?"}
                        rows={3}
                        className={selectedRating !== null && selectedRating < 8.5 && !notes.trim() 
                          ? "border-red-300 focus:border-red-500" 
                          : ""}
                        data-testid="input-rating-notes"
                      />
                    </div>

                    <Button
                      onClick={handleSubmitRating}
                      disabled={selectedRating === null || submitFeedbackMutation.isPending}
                      className="w-full"
                      data-testid="button-submit-rating"
                    >
                      {submitFeedbackMutation.isPending ? "Submitting..." : "Submit My Rating"}
                    </Button>
                  </div>
                )}

                {hasSubmittedRating && (
                  <div className="p-4 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800">
                    <div className="flex items-center gap-2 text-green-700 dark:text-green-400">
                      <Check className="h-5 w-5" />
                      <span className="font-medium">Your rating submitted: {currentUserFeedback?.rating}/10</span>
                    </div>
                    {currentUserFeedback?.notes && (
                      <p className="text-sm text-muted-foreground mt-2">{currentUserFeedback.notes}</p>
                    )}
                  </div>
                )}

                <Separator />

                {/* Attendee Feedback Status */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-medium">Attendee Feedback Status</h3>
                    <Badge variant={canCompleteMeeting ? "default" : "secondary"}>
                      {feedbackStatus?.feedbackReceived || 0} / {feedbackStatus?.totalAttendees || 0} completed
                    </Badge>
                  </div>

                  <div className="space-y-2">
                    {attendees.map((attendee) => {
                      const userFeedback = getFeedbackForUser(attendee.userId);
                      const isCurrentUser = attendee.userId === currentUserId;
                      const hasRated = userFeedback && !userFeedback.isAbsent && userFeedback.rating !== null;
                      const isAbsent = userFeedback?.isAbsent;

                      return (
                        <div
                          key={attendee.id}
                          className={`flex items-center justify-between p-3 rounded-lg border ${
                            hasRated
                              ? "bg-green-50 dark:bg-green-900/10 border-green-200 dark:border-green-800"
                              : isAbsent
                              ? "bg-gray-50 dark:bg-gray-900/20 border-gray-200 dark:border-gray-700"
                              : "bg-yellow-50 dark:bg-yellow-900/10 border-yellow-200 dark:border-yellow-800"
                          }`}
                          data-testid={`attendee-row-${attendee.userId}`}
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-8 h-8 rounded-full flex items-center justify-center ${
                                hasRated
                                  ? "bg-green-100 text-green-600"
                                  : isAbsent
                                  ? "bg-gray-100 text-gray-500"
                                  : "bg-yellow-100 text-yellow-600"
                              }`}
                            >
                              {hasRated ? (
                                <Check className="h-4 w-4" />
                              ) : isAbsent ? (
                                <UserX className="h-4 w-4" />
                              ) : (
                                <Clock className="h-4 w-4" />
                              )}
                            </div>
                            <div>
                              <span className="font-medium">
                                {attendee.user.name}
                                {isCurrentUser && (
                                  <span className="text-sm text-muted-foreground ml-2">(you)</span>
                                )}
                              </span>
                              {hasRated && (
                                <span className="ml-2 text-sm text-green-600 dark:text-green-400">
                                  Rated {userFeedback?.rating}/10
                                </span>
                              )}
                              {isAbsent && (
                                <span className="ml-2 text-sm text-gray-500">Marked absent</span>
                              )}
                            </div>
                          </div>

                          {!hasRated && !isAbsent && !isCurrentUser && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setShowConfirmAbsent(attendee.userId)}
                              className="text-muted-foreground hover:text-foreground"
                              data-testid={`button-mark-absent-${attendee.userId}`}
                            >
                              <UserX className="h-4 w-4 mr-1" />
                              Mark Absent
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {!canCompleteMeeting && feedbackStatus && feedbackStatus.missingFeedback.length > 0 && (
                    <div className="flex items-start gap-2 p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg border border-amber-200 dark:border-amber-800">
                      <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400 mt-0.5" />
                      <div className="text-sm">
                        <p className="font-medium text-amber-700 dark:text-amber-300">
                          Waiting for feedback from:
                        </p>
                        <p className="text-amber-600 dark:text-amber-400">
                          {feedbackStatus.missingFeedback.map((m) => m.name).join(", ")}
                        </p>
                        <p className="text-muted-foreground mt-1">
                          Mark them as absent if they didn't attend the meeting.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </ScrollArea>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              onClick={onComplete}
              disabled={!canCompleteMeeting || isCompleting}
              data-testid="button-complete-meeting"
            >
              {isCompleting ? "Completing..." : canCompleteMeeting ? "Complete Meeting" : "Waiting for Ratings..."}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Absent Dialog */}
      <AlertDialog open={!!showConfirmAbsent} onOpenChange={() => setShowConfirmAbsent(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mark Attendee as Absent</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to mark this attendee as absent? This means they didn't participate in the meeting and won't need to submit a rating.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => showConfirmAbsent && handleMarkAbsent(showConfirmAbsent)}
            >
              Mark as Absent
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export default MeetingRatingModal;

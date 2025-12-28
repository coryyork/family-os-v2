import { useState, memo, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { 
  ChevronLeft, 
  ChevronRight, 
  Clock, 
  MessageSquarePlus, 
  Video,
  Play,
  AlertCircle,
  X,
  Trash2,
  Send
} from "lucide-react";
import { format, differenceInDays } from "date-fns";
import type { GoalUpdate, User } from "@shared/schema";
import ScreenCapture from "@/components/screen-capture/ScreenCapture";

interface GoalUpdatesProps {
  goalId: string;
  goalPriority: string; // 'company', 'team', 'personal'
  isOwner: boolean;
  currentUserId: string;
}

type GoalUpdateWithUser = GoalUpdate & { createdBy: User };

export const GoalUpdates = memo(({ goalId, goalPriority, isOwner, currentUserId }: GoalUpdatesProps) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showNewUpdateForm, setShowNewUpdateForm] = useState(false);
  const [showVideoRecorder, setShowVideoRecorder] = useState(false);
  const [newUpdateContent, setNewUpdateContent] = useState("");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch all updates for this goal
  const { data: updates = [], isLoading } = useQuery<GoalUpdateWithUser[]>({
    queryKey: ['/api/goals', goalId, 'updates'],
  });

  // Create update mutation
  const createUpdateMutation = useMutation({
    mutationFn: async (data: { content: string; videoUrl?: string; videoThumbnailUrl?: string }) => {
      return apiRequest('POST', `/api/goals/${goalId}/updates`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/goals', goalId, 'updates'] });
      setShowNewUpdateForm(false);
      setNewUpdateContent("");
      setVideoFile(null);
      toast({ title: "Update posted successfully" });
    },
    onError: (error: any) => {
      toast({ 
        title: "Failed to post update", 
        description: error.message,
        variant: "destructive" 
      });
    }
  });

  // Delete update mutation
  const deleteUpdateMutation = useMutation({
    mutationFn: async (updateId: string) => {
      return apiRequest('DELETE', `/api/goals/${goalId}/updates/${updateId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/goals', goalId, 'updates'] });
      toast({ title: "Update deleted" });
    },
    onError: (error: any) => {
      toast({ 
        title: "Failed to delete update", 
        description: error.message,
        variant: "destructive" 
      });
    }
  });

  // Calculate staleness based on goal priority
  const getStaleStatus = useCallback(() => {
    if (goalPriority === 'personal') {
      return { isStale: false, message: null };
    }

    if (updates.length === 0) {
      return { 
        isStale: true, 
        message: "No updates yet - add your first update!" 
      };
    }

    const latestUpdate = updates[0]; // Updates are sorted by createdAt desc
    const daysSinceUpdate = differenceInDays(new Date(), new Date(latestUpdate.createdAt!));
    
    if (daysSinceUpdate >= 7) {
      return { 
        isStale: true, 
        message: `Last update ${daysSinceUpdate} days ago - time for a new update!` 
      };
    }

    return { isStale: false, message: null };
  }, [updates, goalPriority]);

  const { isStale, message: staleMessage } = getStaleStatus();

  // Navigation handlers
  const goToPrevious = useCallback(() => {
    setCurrentIndex(prev => Math.max(0, prev - 1));
  }, []);

  const goToNext = useCallback(() => {
    setCurrentIndex(prev => Math.min(updates.length - 1, prev + 1));
  }, [updates.length]);

  // Handle video capture
  const handleVideoCapture = useCallback((file: File, type: 'video' | 'image') => {
    if (type === 'video') {
      setVideoFile(file);
      setShowVideoRecorder(false);
      setShowNewUpdateForm(true);
    }
  }, []);

  // Handle submit update
  const handleSubmitUpdate = useCallback(async () => {
    if (!newUpdateContent.trim() && !videoFile) {
      toast({ 
        title: "Please add content or record a video", 
        variant: "destructive" 
      });
      return;
    }

    // For now, just submit text content
    // Video upload would need to be handled separately with object storage
    await createUpdateMutation.mutateAsync({
      content: newUpdateContent.trim(),
      // TODO: Handle video upload to object storage
    });
  }, [newUpdateContent, videoFile, createUpdateMutation, toast]);

  // Handle delete update
  const handleDeleteUpdate = useCallback((updateId: string) => {
    if (confirm("Are you sure you want to delete this update?")) {
      deleteUpdateMutation.mutate(updateId);
    }
  }, [deleteUpdateMutation]);

  const currentUpdate = updates[currentIndex];

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-cyan-400" />
            Latest Update
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="animate-pulse space-y-2">
            <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4"></div>
            <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/2"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card className={isStale && goalPriority !== 'personal' ? 'border-red-500 dark:border-red-400' : ''}>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <div className="flex items-center gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="h-5 w-5 text-cyan-400" />
              Latest Update
            </CardTitle>
            {isStale && goalPriority !== 'personal' && (
              <Badge variant="destructive" className="flex items-center gap-1">
                <AlertCircle className="h-3 w-3" />
                Stale
              </Badge>
            )}
          </div>
          {isOwner && (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowVideoRecorder(true)}
                className="flex items-center gap-1"
                data-testid="button-record-video-update"
              >
                <Video className="h-4 w-4" />
                <span className="hidden sm:inline">Record</span>
              </Button>
              <Button
                size="sm"
                onClick={() => setShowNewUpdateForm(true)}
                className="flex items-center gap-1"
                data-testid="button-new-update"
              >
                <MessageSquarePlus className="h-4 w-4" />
                <span className="hidden sm:inline">New Update</span>
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {updates.length === 0 ? (
            <div className="text-center py-4 text-muted-foreground">
              {isStale ? (
                <p className="text-red-500 dark:text-red-400">{staleMessage}</p>
              ) : (
                <p>No updates yet. {isOwner ? "Click 'New Update' to add your first update." : ""}</p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {/* Navigation */}
              <div className="flex items-center justify-between">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={goToPrevious}
                  disabled={currentIndex === 0}
                  className="h-8 w-8 p-0"
                  data-testid="button-prev-update"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-sm text-muted-foreground">
                  {currentIndex + 1} of {updates.length}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={goToNext}
                  disabled={currentIndex === updates.length - 1}
                  className="h-8 w-8 p-0"
                  data-testid="button-next-update"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>

              {/* Current Update */}
              {currentUpdate && (
                <div className="space-y-3">
                  {/* Video if exists */}
                  {currentUpdate.videoUrl && (
                    <div className="relative aspect-video bg-black rounded-lg overflow-hidden">
                      <video
                        src={currentUpdate.videoUrl}
                        poster={currentUpdate.videoThumbnailUrl || undefined}
                        controls
                        className="w-full h-full object-contain"
                      />
                    </div>
                  )}

                  {/* Text content */}
                  {currentUpdate.content && (
                    <p className="text-gray-700 dark:text-gray-300 whitespace-pre-wrap leading-relaxed">
                      {currentUpdate.content}
                    </p>
                  )}

                  {/* Author and timestamp */}
                  <div className="flex items-center justify-between pt-2 border-t">
                    <div className="flex items-center gap-2">
                      <Avatar className="h-6 w-6">
                        <AvatarImage src={currentUpdate.createdBy?.profilePhotoPath || undefined} />
                        <AvatarFallback className="text-xs">
                          {currentUpdate.createdBy?.name?.slice(0, 2).toUpperCase() || '??'}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-sm text-muted-foreground">
                        {currentUpdate.createdBy?.name || 'Unknown'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        {format(new Date(currentUpdate.createdAt!), 'MMM d, yyyy h:mm a')}
                      </span>
                      {currentUpdate.createdById === currentUserId && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteUpdate(currentUpdate.id)}
                          className="h-6 w-6 p-0 text-red-500 hover:text-red-700"
                          data-testid="button-delete-update"
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Stale warning */}
              {isStale && staleMessage && (
                <div className="mt-2 p-2 bg-red-50 dark:bg-red-900/20 rounded text-sm text-red-600 dark:text-red-400 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 flex-shrink-0" />
                  {staleMessage}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* New Update Form Dialog */}
      <Dialog open={showNewUpdateForm} onOpenChange={setShowNewUpdateForm}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New Update</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {videoFile && (
              <div className="relative">
                <video
                  src={URL.createObjectURL(videoFile)}
                  controls
                  className="w-full rounded-lg"
                />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setVideoFile(null)}
                  className="absolute top-2 right-2 h-8 w-8 p-0 bg-black/50 hover:bg-black/70 text-white"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            )}
            
            <Textarea
              value={newUpdateContent}
              onChange={(e) => setNewUpdateContent(e.target.value)}
              placeholder="Share the latest progress on this goal..."
              className="min-h-32"
              data-testid="textarea-update-content"
            />
            
            <div className="flex justify-between items-center">
              <Button
                variant="outline"
                onClick={() => setShowVideoRecorder(true)}
                className="flex items-center gap-2"
              >
                <Video className="h-4 w-4" />
                {videoFile ? 'Replace Video' : 'Add Video'}
              </Button>
              
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowNewUpdateForm(false);
                    setNewUpdateContent("");
                    setVideoFile(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSubmitUpdate}
                  disabled={createUpdateMutation.isPending || (!newUpdateContent.trim() && !videoFile)}
                  data-testid="button-submit-update"
                >
                  <Send className="h-4 w-4 mr-2" />
                  Post Update
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Video Recorder Dialog */}
      <Dialog open={showVideoRecorder} onOpenChange={setShowVideoRecorder}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Record Video Update</DialogTitle>
          </DialogHeader>
          <ScreenCapture
            onCapture={handleVideoCapture}
            onCancel={() => setShowVideoRecorder(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
});

GoalUpdates.displayName = 'GoalUpdates';

export default GoalUpdates;

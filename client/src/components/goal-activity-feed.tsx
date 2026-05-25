import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { format, formatDistanceToNow } from "date-fns";
import { 
  MessageSquare, 
  History, 
  Target,
  CheckCircle, 
  Circle, 
  UserPlus, 
  Flag,
  Calendar,
  Edit,
  AtSign,
  Send,
  RotateCcw,
  Users
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem } from "@/components/ui/command";
import type { GoalComment, User, Team, GoalPublicVisitor } from "@shared/schema";

interface GoalActivity {
  id: string;
  goalId: string;
  userId: string;
  action: string;
  details?: string;
  changes?: string;
  createdAt: Date | null;
  user: User;
}

interface GoalActivityFeedProps {
  goalId: string;
}

export default function GoalActivityFeed({ goalId }: GoalActivityFeedProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [comment, setComment] = useState("");
  const [mentionSearch, setMentionSearch] = useState("");
  const [showMentions, setShowMentions] = useState(false);
  const [cursorPosition, setCursorPosition] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Fetch activities (placeholder for now - would need backend endpoint)
  const { data: activities = [], isLoading: activitiesLoading } = useQuery<GoalActivity[]>({
    queryKey: [`/api/goals/${goalId}/activities`],
    enabled: !!goalId,
    retry: false, // Don't retry if endpoint doesn't exist yet
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  // Fetch comments (reusing existing endpoint from goal details)
  const { data: comments = [], isLoading: commentsLoading } = useQuery<(GoalComment & { user: User | null; visitor: GoalPublicVisitor | null })[]>({
    queryKey: [`/api/goals/${goalId}/comments`],
    enabled: !!goalId,
    refetchOnWindowFocus: true,
    refetchOnMount: true,
    staleTime: 0, // Always refetch when data is invalidated
    gcTime: 0, // Don't cache in memory to force fresh data
  });

  // Fetch goal details to get associated teams
  const { data: goalDetails } = useQuery({
    queryKey: [`/api/goals/${goalId}/details`],
    enabled: !!goalId,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    staleTime: 5 * 60 * 1000,
  });

  // Fetch team members for mentions (only from goal's teams)
  const { data: teamMembers = [] } = useQuery<User[]>({
    queryKey: [`/api/goals/${goalId}/team-members`],
    enabled: !!goalId && !!goalDetails?.teams,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    staleTime: 5 * 60 * 1000, // 5 minutes - OK to cache user list longer
  });

  // Fetch company teams for team mentions
  const { data: companyTeams = [] } = useQuery<Team[]>({
    queryKey: ['/api/teams'],
    enabled: !!user?.companyId,
  });

  // Fetch company users for mention resolution in comments
  const { data: companyUsers = [] } = useQuery<User[]>({
    queryKey: [`/api/companies/${user?.companyId}/users`],
    enabled: !!user?.companyId,
  });

  // Create comment mutation (reusing existing endpoint)
  const createCommentMutation = useMutation({
    mutationFn: async (data: { content: string; mentionedUserIds: string[] }) => {
      return apiRequest("POST", `/api/goals/${goalId}/comments`, data);
    },
    onSuccess: async () => {
      // Clear comment immediately and show success message
      setComment("");
      toast({
        title: "Comment added",
        description: "Your comment has been posted successfully.",
      });
      
      // Force refetch comments with explicit cache invalidation
      await queryClient.invalidateQueries({ 
        queryKey: [`/api/goals/${goalId}/comments`],
        refetchType: 'active'
      });
      await queryClient.invalidateQueries({ 
        queryKey: [`/api/goals/${goalId}/activities`],
        refetchType: 'active'
      });
      await queryClient.invalidateQueries({ 
        queryKey: [`/api/goals/${goalId}/details`],
        refetchType: 'active'
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to add comment. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Render comment content with hyperlinks and proper formatting
  const renderCommentContent = (content: string) => {
    // Handle new format: @[userId:Name]
    const newFormatRegex = /@\[([^:]+):([^\]]+)\]/g;
    let rendered = content.replace(newFormatRegex, '@$2');
    
    // Handle legacy format: @email@domain.com -> try to find user name
    const legacyEmailRegex = /@([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z]+)/g;
    rendered = rendered.replace(legacyEmailRegex, (match, email) => {
      const foundUser = companyUsers.find((u: any) => u.username === email || u.email === email);
      return foundUser ? `@${foundUser.name}` : `@${email.split('@')[0]}`;
    });
    
    // Split content by URLs and render them as clickable links
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const parts = rendered.split(urlRegex);
    
    return parts.map((part, index) => {
      if (urlRegex.test(part)) {
        // Reset regex lastIndex since test() advances it
        urlRegex.lastIndex = 0;
        return (
          <a 
            key={index}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 underline break-all"
          >
            {part}
          </a>
        );
      }
      return <span key={index}>{part}</span>;
    });
  };

  // Helper to get display info for comments (handles both users and visitors)
  const getCommentAuthorInfo = (comment: GoalComment & { user: User | null; visitor: GoalPublicVisitor | null }) => {
    if (comment.user) {
      return {
        name: comment.user.name,
        id: comment.user.id,
        isVisitor: false,
        email: comment.user.email || comment.user.username,
      };
    } else if (comment.visitor) {
      return {
        name: comment.visitor.name,
        id: comment.visitor.id,
        isVisitor: true,
        email: comment.visitor.email,
      };
    }
    return {
      name: 'Unknown',
      id: 'unknown',
      isVisitor: false,
      email: '',
    };
  };

  // Combine activities and comments into a single timeline
  // goal_created activity is always pinned to the top
  const timeline = [
    ...activities.map((activity) => ({
      ...activity,
      type: 'activity' as const,
      timestamp: activity.createdAt,
    })),
    ...comments.map((comment) => ({
      ...comment,
      type: 'comment' as const,
      timestamp: comment.createdAt,
      authorInfo: getCommentAuthorInfo(comment),
    })),
  ].sort((a, b) => {
    // goal_created activity always comes first (pinned at top)
    const aIsCreated = a.type === 'activity' && (a as any).action === 'goal_created';
    const bIsCreated = b.type === 'activity' && (b as any).action === 'goal_created';
    if (aIsCreated && !bIsCreated) return -1;
    if (bIsCreated && !aIsCreated) return 1;
    
    // Then sort by date (newest first)
    const aTime = a.timestamp ? new Date(a.timestamp).getTime() : 0;
    const bTime = b.timestamp ? new Date(b.timestamp).getTime() : 0;
    return bTime - aTime;
  });


  // Handle mention selection
  const handleMentionSelect = (userId: string, username: string) => {
    const beforeMention = comment.slice(0, cursorPosition - mentionSearch.length - 1);
    const afterMention = comment.slice(cursorPosition);
    const newComment = `${beforeMention}@${username} ${afterMention}`;
    setComment(newComment);
    setShowMentions(false);
    setMentionSearch("");
    
    // Focus back on textarea
    if (textareaRef.current) {
      textareaRef.current.focus();
      const newPosition = beforeMention.length + username.length + 2;
      textareaRef.current.setSelectionRange(newPosition, newPosition);
    }
  };

  // Handle comment input change
  const handleCommentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    const position = e.target.selectionStart || 0;
    setComment(value);
    setCursorPosition(position);

    // Check for @ mentions
    const textBeforeCursor = value.slice(0, position);
    const lastAtIndex = textBeforeCursor.lastIndexOf('@');
    
    if (lastAtIndex !== -1 && lastAtIndex === textBeforeCursor.length - 1) {
      // Just typed @
      setShowMentions(true);
      setMentionSearch("");
    } else if (lastAtIndex !== -1) {
      const searchText = textBeforeCursor.slice(lastAtIndex + 1);
      // Check if we're still in a mention (no space after @)
      if (!searchText.includes(' ')) {
        setShowMentions(true);
        setMentionSearch(searchText);
      } else {
        setShowMentions(false);
        setMentionSearch("");
      }
    } else {
      setShowMentions(false);
      setMentionSearch("");
    }
  };

  // Submit comment
  const handleSubmitComment = () => {
    if (!comment.trim()) return;

    // Extract mentioned user IDs from comment (only team members)
    const mentionedUserIds: string[] = [];
    const mentionRegex = /@([a-zA-Z0-9._@-]+)/g;
    let match;
    
    while ((match = mentionRegex.exec(comment)) !== null) {
      const username = match[1];
      const mentionedUser = teamMembers.find((u: any) => u.username === username);
      if (mentionedUser && !mentionedUserIds.includes(mentionedUser.id)) {
        mentionedUserIds.push(mentionedUser.id);
      }
    }

    createCommentMutation.mutate({
      content: comment,
      mentionedUserIds,
    });
  };

  // Get activity icon
  const getActivityIcon = (action: string) => {
    switch (action) {
      case 'goal_created':
      case 'created':
        return <Target className="h-4 w-4 text-green-500" />;
      case 'title_changed':
      case 'description_changed':
      case 'updated':
        return <Edit className="h-4 w-4 text-blue-500" />;
      case 'status_changed':
        return <Flag className="h-4 w-4 text-orange-500" />;
      case 'progress_changed':
        return <Target className="h-4 w-4 text-emerald-500" />;
      case 'assigned':
        return <UserPlus className="h-4 w-4 text-purple-500" />;
      case 'due_date_changed':
        return <Calendar className="h-4 w-4 text-indigo-500" />;
      case 'milestone_completed':
      case 'completed':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'milestone_added':
        return <Target className="h-4 w-4 text-cyan-500" />;
      case 'milestone_removed':
        return <Circle className="h-4 w-4 text-red-500" />;
      case 'milestone_updated':
      case 'milestone_reopened':
        return <RotateCcw className="h-4 w-4 text-amber-500" />;
      case 'todo_linked':
        return <CheckCircle className="h-4 w-4 text-blue-500" />;
      case 'todo_unlinked':
        return <Circle className="h-4 w-4 text-gray-500" />;
      case 'issue_linked':
        return <Flag className="h-4 w-4 text-purple-500" />;
      case 'issue_unlinked':
        return <Circle className="h-4 w-4 text-gray-500" />;
      case 'raci_assigned':
        return <UserPlus className="h-4 w-4 text-purple-500" />;
      case 'raci_removed':
        return <UserPlus className="h-4 w-4 text-gray-500" />;
      case 'outcome_changed':
        return <Edit className="h-4 w-4 text-teal-500" />;
      case 'strategies_changed':
        return <Target className="h-4 w-4 text-violet-500" />;
      default:
        return <History className="h-4 w-4 text-gray-500" />;
    }
  };

  // Parse changes JSON safely
  const parseChanges = (changes: string | undefined) => {
    if (!changes) return null;
    try {
      return JSON.parse(changes);
    } catch {
      return null;
    }
  };

  // Format activity message
  const formatActivityMessage = (activity: GoalActivity) => {
    const changes = parseChanges(activity.changes);
    
    switch (activity.action) {
      case 'goal_created':
        return 'created this goal';
      case 'created':
        return 'created this goal';
      case 'title_changed':
        if (changes?.from && changes?.to) {
          return `changed title from "${changes.from}" to "${changes.to}"`;
        }
        return 'updated the title';
      case 'description_changed':
        return 'updated the description';
      case 'status_changed':
        if (changes?.from && changes?.to) {
          const fromLabel = changes.from?.replace('_', ' ');
          const toLabel = changes.to?.replace('_', ' ');
          return `changed status from "${fromLabel}" to "${toLabel}"`;
        }
        return 'changed the status';
      case 'milestone_added':
        if (changes?.title) {
          return `added milestone "${changes.title}"`;
        }
        return 'added a milestone';
      case 'milestone_completed':
        if (changes?.title) {
          return `completed milestone "${changes.title}"`;
        }
        return 'completed a milestone';
      case 'milestone_reopened':
        if (changes?.title) {
          return `reopened milestone "${changes.title}"`;
        }
        return 'reopened a milestone';
      case 'milestone_updated':
        if (changes?.from && changes?.to) {
          return `updated milestone from "${changes.from}" to "${changes.to}"`;
        }
        return 'updated a milestone';
      case 'milestone_removed':
        if (changes?.title) {
          return `removed milestone "${changes.title}"`;
        }
        return 'removed a milestone';
      case 'todo_linked':
        if (changes?.title) {
          return `linked todo "${changes.title}"`;
        }
        return 'linked a todo';
      case 'todo_unlinked':
        if (changes?.title) {
          return `unlinked todo "${changes.title}"`;
        }
        return 'unlinked a todo';
      case 'issue_linked':
        if (changes?.title) {
          return `linked issue "${changes.title}"`;
        }
        return 'linked an issue';
      case 'issue_unlinked':
        if (changes?.title) {
          return `unlinked issue "${changes.title}"`;
        }
        return 'unlinked an issue';
      case 'updated':
        return `updated ${activity.details || 'this goal'}`;
      case 'assigned':
        return `assigned this goal to ${activity.details || 'someone'}`;
      case 'progress_changed':
        if (changes && typeof changes.to === 'number') {
          if (typeof changes.from === 'number') {
            return `changed progress from ${changes.from}% to ${changes.to}%`;
          }
          return `set progress to ${changes.to}%`;
        }
        return 'updated progress';
      case 'due_date_changed':
        if (changes && 'to' in changes) {
          const fmt = (v: any) => {
            if (!v) return 'none';
            const d = new Date(v);
            return isNaN(d.getTime()) ? String(v) : d.toLocaleDateString();
          };
          if ('from' in changes) {
            return `changed due date from ${fmt(changes.from)} to ${fmt(changes.to)}`;
          }
          return `changed due date to ${fmt(changes.to)}`;
        }
        return `changed due date to ${activity.details || 'unknown'}`;
      case 'completed':
        return 'marked this goal as completed';
      case 'raci_assigned':
        if (changes?.userName && changes?.roleLabel) {
          return `added ${changes.userName} as ${changes.roleLabel}`;
        }
        return 'added a RACI assignee';
      case 'raci_removed':
        if (changes?.userName && changes?.roleLabel) {
          return `removed ${changes.userName} as ${changes.roleLabel}`;
        }
        return 'removed a RACI assignee';
      case 'outcome_changed': {
        const fromTxt = (changes?.from ?? '').toString().trim();
        const toTxt = (changes?.to ?? '').toString().trim();
        if (!fromTxt && toTxt) return `set the outcome to "${toTxt}"`;
        if (fromTxt && !toTxt) return `cleared the outcome`;
        if (fromTxt && toTxt) return `updated the outcome to "${toTxt}"`;
        return 'updated the outcome';
      }
      case 'strategies_changed': {
        const added: string[] = Array.isArray(changes?.added) ? changes.added : [];
        const removed: string[] = Array.isArray(changes?.removed) ? changes.removed : [];
        const parts: string[] = [];
        if (added.length === 1) parts.push(`added strategy "${added[0]}"`);
        else if (added.length > 1) parts.push(`added ${added.length} strategies`);
        if (removed.length === 1) parts.push(`removed strategy "${removed[0]}"`);
        else if (removed.length > 1) parts.push(`removed ${removed.length} strategies`);
        return parts.length > 0 ? parts.join(' and ') : 'updated strategies';
      }
      default:
        return activity.details || 'performed an action';
    }
  };

  const filteredUsers = teamMembers.filter((u: any) =>
    u.username.toLowerCase().includes(mentionSearch.toLowerCase()) ||
    u.name.toLowerCase().includes(mentionSearch.toLowerCase())
  );

  // Filter teams for mention suggestions (exclude personal spaces)
  const filteredTeams = companyTeams.filter((t: Team) => 
    !t.isPersonalSpace &&
    t.name.toLowerCase().includes(mentionSearch.toLowerCase())
  );

  // Check if we have any suggestions to show
  const hasSuggestions = filteredUsers.length > 0 || filteredTeams.length > 0;

  return (
    <div className="space-y-4">
      {/* Add Comment Section */}
      <div className="space-y-3">
        <div className="relative">
          <Textarea
            ref={textareaRef}
            placeholder="Add a comment... Use @ to mention team members"
            value={comment}
            onChange={handleCommentChange}
            className="min-h-[80px] resize-none pr-12"
            data-testid="textarea-goal-comment"
          />
          
          {/* Send Button */}
          <Button
            size="sm"
            className="absolute bottom-2 right-2 h-8 w-8 p-0"
            onClick={handleSubmitComment}
            disabled={!comment.trim() || createCommentMutation.isPending}
            data-testid="button-send-comment"
          >
            <Send className="h-4 w-4" />
          </Button>

          {/* Mentions Popover */}
          {showMentions && hasSuggestions && (
            <div className="absolute left-0 right-0 top-full mt-1 z-[9999]">
              <Card className="shadow-xl border bg-background">
                <CardContent className="p-0">
                  <ScrollArea className="max-h-64">
                    {filteredTeams.length > 0 && (
                      <div>
                        <div className="px-2 py-1 text-xs font-medium text-muted-foreground bg-muted/50">Teams</div>
                        {filteredTeams.slice(0, 3).map((team: Team) => (
                          <div
                            key={`team-${team.id}`}
                            className="flex items-center gap-2 p-2 hover:bg-muted cursor-pointer"
                            onClick={() => handleMentionSelect(team.id, team.name)}
                          >
                            <div className="h-6 w-6 bg-primary/10 rounded-full flex items-center justify-center">
                              <Users className="h-3.5 w-3.5 text-primary" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium text-foreground truncate">
                                {team.name}
                              </div>
                              <div className="text-xs text-muted-foreground truncate">
                                Notify all team members
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {filteredUsers.length > 0 && (
                      <div>
                        <div className="px-2 py-1 text-xs font-medium text-muted-foreground bg-muted/50">Users</div>
                        {filteredUsers.slice(0, 5).map((user: any) => (
                          <div
                            key={`user-${user.id}`}
                            className="flex items-center gap-2 p-2 hover:bg-muted cursor-pointer"
                            onClick={() => handleMentionSelect(user.id, user.username)}
                          >
                            <Avatar className="h-6 w-6">
                              <AvatarImage src={`/api/avatar/${user.id}`} alt={user.name} />
                              <AvatarFallback className="text-xs">
                                {user.name.substring(0, 2).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium text-foreground truncate">
                                {user.name}
                              </div>
                              <div className="text-xs text-muted-foreground truncate">
                                @{user.username}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </ScrollArea>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>

      <Separator />

      {/* Timeline */}
      <ScrollArea className="h-[400px]">
        <div className="space-y-4">
          {timeline.length === 0 && !activitiesLoading && !commentsLoading && (
            <div className="text-center py-8 text-muted-foreground">
              <MessageSquare className="h-12 w-12 mx-auto mb-3 opacity-30" />
              <p className="text-sm">No activity yet</p>
              <p className="text-xs mt-1">Be the first to leave a comment!</p>
            </div>
          )}

          {timeline.map((item, index) => {
            // For comments, access user/visitor directly; for activities, use user
            const isComment = item.type === 'comment';
            const commentUser = isComment ? (item as any).user : null;
            const commentVisitor = isComment ? (item as any).visitor : null;
            const activityUser = !isComment ? (item as GoalActivity).user : null;
            
            // Determine display name and avatar ID
            const isVisitor = isComment && !commentUser && !!commentVisitor;
            const displayName = isComment 
              ? (commentUser?.name || commentVisitor?.name || 'Unknown')
              : activityUser?.name;
            const avatarId = isComment 
              ? (commentUser?.id || null)  // Only authenticated users have avatars
              : activityUser?.id;
            
            return (
              <div key={`${item.type}-${item.id}`} className="flex gap-3">
                <Avatar className="h-8 w-8 flex-shrink-0">
                  {avatarId ? (
                    <AvatarImage src={`/api/avatar/${avatarId}`} alt={displayName || 'User'} />
                  ) : null}
                  <AvatarFallback className="text-xs">
                    {displayName ? displayName.substring(0, 2).toUpperCase() : '??'}
                  </AvatarFallback>
                </Avatar>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start gap-2">
                    {item.type === 'activity' ? (
                      <div className="flex items-center gap-2 text-sm">
                        {getActivityIcon((item as GoalActivity).action)}
                        <span className="font-medium">{displayName}</span>
                        <span className="text-muted-foreground">
                          {formatActivityMessage(item as GoalActivity)}
                        </span>
                      </div>
                    ) : (
                      <MessageSquare className="h-4 w-4 text-blue-500 mt-0.5 flex-shrink-0" />
                    )}
                  </div>

                  {item.type === 'comment' && (
                    <div className="mt-1">
                      <div className="flex items-center gap-2 text-sm mb-1">
                        <span className="font-medium">{displayName}</span>
                        {isVisitor && (
                          <Badge variant="outline" className="text-xs py-0 px-1.5">
                            Visitor
                          </Badge>
                        )}
                        <span className="text-muted-foreground">commented</span>
                      </div>
                      <div className="bg-muted/30 rounded-md p-3 text-sm leading-relaxed overflow-hidden">
                        <p className="whitespace-pre-wrap break-words" style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                          {renderCommentContent((item as any).content)}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                    <time dateTime={item.timestamp?.toString()}>
                      {item.timestamp 
                        ? formatDistanceToNow(new Date(item.timestamp), { addSuffix: true })
                        : 'Unknown time'
                      }
                    </time>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
}
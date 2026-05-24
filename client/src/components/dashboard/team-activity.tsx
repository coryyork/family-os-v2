import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Activity, CheckCircle, Target, AlertCircle, Users, Clock, Calendar, Heart, MessageCircle, ChevronDown, ChevronUp } from "lucide-react";
import { OrgFilter } from "@/components/dashboard/org-filter";
import { useOrgFilter } from "@/hooks/use-org-filter";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useQuery, useMutation } from "@tanstack/react-query";
import { TeamActivity as TeamActivityType, Team, Company } from "@shared/schema";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { useLocation } from "wouter";
import { useNavigateToEntity } from "@/hooks/use-navigate-to-entity";

interface TeamActivityProps {
  teamId: string;
}

type ActivityWithUser = TeamActivityType & {
  user: {
    id: string;
    name: string;
  };
  team?: {
    id: string;
    name: string;
  };
  likesCount?: number;
  commentsCount?: number;
};

function getActivityIcon(action: string) {
  switch (action) {
    case 'created_todo':
    case 'completed_todo':
    case 'linked_todo':
    case 'unlinked_todo':
      return CheckCircle;
    case 'created_goal':
    case 'completed_goal':
    case 'updated_goal':
    case 'updated_goal_title':
    case 'updated_goal_due_date':
    case 'added_milestone':
    case 'updated_milestone':
    case 'completed_milestone':
    case 'removed_milestone':
      return Target;
    case 'created_issue':
    case 'resolved_issue':
    case 'reopened_issue':
    case 'status_changed_issue':
    case 'linked_issue':
    case 'unlinked_issue':
      return AlertCircle;
    case 'joined_team':
      return Users;
    case 'user_login':
      return Clock;
    case 'created_headline':
      return Calendar;
    case 'commented_goal':
    case 'commented_todo':
    case 'commented_issue':
      return MessageCircle;
    default:
      return Activity;
  }
}

function getActivityMessage(activity: ActivityWithUser): string {
  const { action, entityTitle, details } = activity;
  
  switch (action) {
    case 'created_todo':
      return `created todo "${entityTitle}"`;
    case 'completed_todo':
      return `completed todo "${entityTitle}"`;
    case 'linked_todo':
      return details || `linked todo to goal "${entityTitle}"`;
    case 'unlinked_todo':
      return details || `unlinked todo from goal "${entityTitle}"`;
    case 'created_goal':
      return `created goal "${entityTitle}"`;
    case 'completed_goal':
      return `completed goal "${entityTitle}"`;
    case 'updated_goal':
      return details || `updated goal "${entityTitle}"`;
    case 'updated_goal_title':
      return details || `updated title for goal "${entityTitle}"`;
    case 'updated_goal_due_date':
      return details || `updated due date for goal "${entityTitle}"`;
    case 'added_milestone':
      return details || `added milestone to goal "${entityTitle}"`;
    case 'updated_milestone':
      return details || `updated milestone on goal "${entityTitle}"`;
    case 'completed_milestone':
      return details || `completed milestone on goal "${entityTitle}"`;
    case 'removed_milestone':
      return details || `removed milestone from goal "${entityTitle}"`;
    case 'linked_issue':
      return details || `linked issue to goal "${entityTitle}"`;
    case 'unlinked_issue':
      return details || `unlinked issue from goal "${entityTitle}"`;
    case 'created_issue':
      return `reported issue "${entityTitle}"`;
    case 'resolved_issue':
      return `resolved issue "${entityTitle}"`;
    case 'reopened_issue':
      return `reopened issue "${entityTitle}"`;
    case 'status_changed_issue':
      return details ? `${details} on issue "${entityTitle}"` : `updated status of issue "${entityTitle}"`;
    case 'joined_team':
      return `joined the team`;
    case 'user_login':
      return `logged in`;
    case 'created_headline':
      return `shared headline "${entityTitle}"`;
    case 'commented_goal':
      return `commented on goal "${entityTitle}"${details ? `: "${details}"` : ''}`;
    case 'commented_todo':
      return `commented on todo "${entityTitle}"${details ? `: "${details}"` : ''}`;
    case 'commented_issue':
      return `commented on issue "${entityTitle}"${details ? `: "${details}"` : ''}`;
    default:
      return `performed ${action.replace('_', ' ')}`;
  }
}

function getActivityColor(action: string): string {
  switch (action) {
    case 'completed_todo':
    case 'completed_goal':
    case 'completed_milestone':
    case 'resolved_issue':
      return 'text-green-600';
    case 'reopened_issue':
      return 'text-blue-600';
    case 'status_changed_issue':
      return 'text-amber-600';
    case 'created_todo':
    case 'created_goal':
    case 'added_milestone':
    case 'linked_todo':
    case 'linked_issue':
      return 'text-blue-600';
    case 'updated_goal':
    case 'updated_goal_title':
    case 'updated_goal_due_date':
    case 'updated_milestone':
      return 'text-amber-600';
    case 'created_issue':
    case 'removed_milestone':
    case 'unlinked_todo':
    case 'unlinked_issue':
      return 'text-red-600';
    case 'joined_team':
    case 'user_login':
      return 'text-purple-600';
    case 'created_headline':
      return 'text-indigo-600';
    case 'commented_goal':
    case 'commented_todo':
    case 'commented_issue':
      return 'text-cyan-600';
    default:
      return 'text-gray-600';
  }
}

function formatTimeAgo(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffInMinutes = Math.floor((now.getTime() - date.getTime()) / (1000 * 60));
  
  if (diffInMinutes < 1) return 'just now';
  if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
  
  const diffInHours = Math.floor(diffInMinutes / 60);
  if (diffInHours < 24) return `${diffInHours}h ago`;
  
  const diffInDays = Math.floor(diffInHours / 24);
  if (diffInDays < 7) return `${diffInDays}d ago`;
  
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric'
  });
}

type Comment = {
  id: string;
  activityId: string;
  userId: string;
  content: string;
  parentCommentId: string | null;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string;
  };
  replies?: Comment[];
};

type Like = {
  id: string;
  activityId: string;
  userId: string;
  createdAt: string;
  user: {
    id: string;
    name: string;
  };
};

export default function TeamActivity({ teamId }: TeamActivityProps) {
  const { user } = useAuth();
  const [expandedActivity, setExpandedActivity] = useState<string | null>(null);
  const [commentText, setCommentText] = useState<{ [key: string]: string }>({});
  const [replyToComment, setReplyToComment] = useState<{ activityId: string; commentId: string } | null>(null);
  const [likedActivities, setLikedActivities] = useState<Set<string>>(new Set());
  
  // Use different API endpoint when "ALL" is selected
  const isAllTeams = teamId === "ALL";
  const queryKey = isAllTeams 
    ? ['/api/user/activities'] 
    : ['/api/teams', teamId, 'activities'];
  
  const { data: activities, isLoading, error } = useQuery<ActivityWithUser[]>({
    queryKey,
    enabled: !!teamId,
  });

  // Fetch all teams across all companies for the teamId -> companyId mapping
  const { data: allUserTeams } = useQuery<Team[]>({
    queryKey: ["/api/user/all-teams"],
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
  });

  // Fetch user's accounts (companies) for the org filter
  const { data: userCompanies } = useQuery<Company[]>({
    queryKey: ["/api/companies"],
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
  });

  // Org filter — uses accounts/companies the user belongs to
  const orgFilterItems = (userCompanies ?? []).map((c: Company) => ({ id: c.id, name: c.name }));
  const {
    selectedTeamIds: orgSelectedCompanyIds,
    toggleTeam: orgToggleCompany,
    selectAll: orgSelectAll,
    clearAll: orgClearAll,
    isAllSelected: orgIsAllSelected,
  } = useOrgFilter(orgFilterItems, "teamActivity");

  // Map teamId -> companyId across ALL companies the user belongs to
  const teamCompanyMap = new Map<string, string>(
    (allUserTeams ?? []).map((t: Team) => [t.id, t.companyId])
  );

  // Fetch likes for expanded activity
  const { data: likes } = useQuery<Like[]>({
    queryKey: ['/api/activities', expandedActivity, 'likes'],
    enabled: !!expandedActivity,
    onSuccess: (data) => {
      // Update local state with whether current user has liked this activity
      if (expandedActivity && data) {
        const userLiked = data.some(like => like.userId === user?.id);
        setLikedActivities(prev => {
          const next = new Set(prev);
          if (userLiked) {
            next.add(expandedActivity);
          } else {
            next.delete(expandedActivity);
          }
          return next;
        });
      }
    },
  });

  // Fetch comments for expanded activity
  const { data: comments } = useQuery<Comment[]>({
    queryKey: ['/api/activities', expandedActivity, 'comments'],
    enabled: !!expandedActivity,
  });

  // Like mutation
  const likeMutation = useMutation({
    mutationFn: (activityId: string) => 
      apiRequest('POST', `/api/activities/${activityId}/like`),
    onMutate: (activityId) => {
      // Optimistically update UI
      setLikedActivities(prev => new Set(prev).add(activityId));
    },
    onSuccess: (_, activityId) => {
      queryClient.invalidateQueries({ queryKey: ['/api/activities', activityId, 'likes'] });
      queryClient.invalidateQueries({ queryKey });
    },
    onError: (_, activityId) => {
      // Rollback on error
      setLikedActivities(prev => {
        const next = new Set(prev);
        next.delete(activityId);
        return next;
      });
    },
  });

  // Unlike mutation
  const unlikeMutation = useMutation({
    mutationFn: (activityId: string) => 
      apiRequest('DELETE', `/api/activities/${activityId}/like`),
    onMutate: (activityId) => {
      // Optimistically update UI
      setLikedActivities(prev => {
        const next = new Set(prev);
        next.delete(activityId);
        return next;
      });
    },
    onSuccess: (_, activityId) => {
      queryClient.invalidateQueries({ queryKey: ['/api/activities', activityId, 'likes'] });
      queryClient.invalidateQueries({ queryKey });
    },
    onError: (_, activityId) => {
      // Rollback on error
      setLikedActivities(prev => new Set(prev).add(activityId));
    },
  });

  // Comment mutation
  const commentMutation = useMutation({
    mutationFn: ({ activityId, content, parentCommentId }: { activityId: string; content: string; parentCommentId?: string }) => 
      apiRequest('POST', `/api/activities/${activityId}/comments`, { content, parentCommentId }),
    onSuccess: (_, { activityId }) => {
      queryClient.invalidateQueries({ queryKey: ['/api/activities', activityId, 'comments'] });
      queryClient.invalidateQueries({ queryKey });
      setCommentText({ ...commentText, [activityId]: '' });
      setReplyToComment(null);
    },
  });

  const handleLikeToggle = (activityId: string) => {
    const isLiked = likedActivities.has(activityId);
    if (isLiked) {
      unlikeMutation.mutate(activityId);
    } else {
      likeMutation.mutate(activityId);
    }
  };

  const handleCommentSubmit = (activityId: string) => {
    const content = commentText[activityId]?.trim();
    if (!content) return;

    commentMutation.mutate({
      activityId,
      content,
      parentCommentId: replyToComment?.commentId,
    });
  };

  const getUserInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  /**
   * Get the navigation URL for an activity based on its entityType and entityId
   */
  const getActivityNavigationUrl = (activity: ActivityWithUser): string | null => {
    if (!activity.entityType || !activity.entityId) {
      return null;
    }

    switch (activity.entityType) {
      case 'todo':
        return `/todos/${activity.entityId}`; // Navigate to specific todo detail page
      case 'goal':
        return `/goals/${activity.entityId}`; // Navigate to specific goal detail page
      case 'issue':
        return `/issues/${activity.entityId}`; // Navigate to specific issue detail page
      default:
        return null; // Non-navigable activities like 'user_login', 'joined_team'
    }
  };

  /**
   * Check if an activity is clickable (has a valid navigation target)
   */
  const isActivityClickable = (activity: ActivityWithUser): boolean => {
    return getActivityNavigationUrl(activity) !== null;
  };

  const [, setLocation] = useLocation();
  const navigateToEntity = useNavigateToEntity();

  // Collapsible state with localStorage persistence
  const [isWidgetExpanded, setIsWidgetExpanded] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('teamActivity_expanded');
      return saved !== null ? saved === 'true' : true;
    }
    return true;
  });

  useEffect(() => {
    localStorage.setItem('teamActivity_expanded', String(isWidgetExpanded));
  }, [isWidgetExpanded]);

  const handleActivityClick = (activity: ActivityWithUser) => {
    const url = getActivityNavigationUrl(activity);
    if (!url) return;
    const targetCompanyId = activity.teamId
      ? teamCompanyMap.get(activity.teamId) ?? null
      : null;
    void navigateToEntity({
      url,
      companyId: targetCompanyId,
      entityType: activity.entityType ?? null,
      entityId: activity.entityId ?? null,
    });
  };

  const filteredActivities = (activities ?? []).filter(activity => {
    if (orgFilterItems.length <= 1) return true;
    const companyId = activity.teamId ? teamCompanyMap.get(activity.teamId) : undefined;
    if (!companyId) return false;
    return orgSelectedCompanyIds.has(companyId);
  });
  
  return (
    <Collapsible open={isWidgetExpanded} onOpenChange={setIsWidgetExpanded} className="block">
      <Card className="h-fit overflow-hidden bg-card">
        <CardHeader className="border-b border-border py-3 sm:py-4 flex-shrink-0">
          <div className="flex items-center justify-between gap-2 min-h-[44px]">
            <CollapsibleTrigger asChild>
              <button 
                className="flex items-center gap-2 hover:bg-accent/50 active:bg-accent/70 transition-colors cursor-pointer min-h-[44px] -ml-2 pl-2 pr-2 rounded-md flex-1 text-left"
                data-testid="toggle-team-activity"
              >
                <CardTitle className="text-base sm:text-lg font-semibold text-card-foreground flex items-center gap-2">
                  Team Activity
                </CardTitle>
                <div className="flex items-center justify-center h-8 w-8 rounded-full bg-muted/50">
                  {isWidgetExpanded ? (
                    <ChevronUp className="h-5 w-5 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-muted-foreground" />
                  )}
                </div>
              </button>
            </CollapsibleTrigger>
            <OrgFilter
              teams={orgFilterItems}
              selectedTeamIds={orgSelectedCompanyIds}
              onToggleTeam={orgToggleCompany}
              onSelectAll={orgSelectAll}
              onClearAll={orgClearAll}
              isAllSelected={orgIsAllSelected}
            />
          </div>
        </CardHeader>
        <CollapsibleContent>
          <CardContent className="p-6">
        {isLoading ? (
          <div className="text-center py-8">
            <Activity className="w-8 h-8 text-muted-foreground mx-auto mb-4 animate-pulse" />
            <p className="text-muted-foreground">Loading activity...</p>
          </div>
        ) : error ? (
          <div className="text-center py-8">
            <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-4" />
            <p className="text-muted-foreground">Failed to load activity</p>
          </div>
        ) : filteredActivities.length === 0 ? (
          <div className="text-center py-8">
            <Activity className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">
              {!activities || activities.length === 0
                ? "No recent activity"
                : "No activity for selected orgs"}
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              {!activities || activities.length === 0
                ? "Team activity will appear here"
                : "Select different orgs to see their activity"}
            </p>
          </div>
        ) : (
          <div className="space-y-4 max-h-[400px] overflow-y-auto overscroll-contain touch-pan-y pr-2" style={{ WebkitOverflowScrolling: 'touch' }}>
            {filteredActivities.map((activity) => {
              const IconComponent = getActivityIcon(activity.action);
              const isExpanded = expandedActivity === activity.id;
              const hasLiked = likedActivities.has(activity.id);
              
              const isClickable = isActivityClickable(activity);
              
              return (
                <div key={activity.id} className="rounded-lg border border-border bg-card">
                  <div 
                    className={`flex items-start space-x-3 p-3 ${isClickable ? 'cursor-pointer hover:bg-accent/50 transition-colors' : ''}`}
                    onClick={() => isClickable && handleActivityClick(activity)}
                    data-testid={`activity-card-${activity.id}`}
                  >
                    <Avatar className="h-8 w-8 flex-shrink-0">
                      <AvatarFallback className="text-xs font-medium">
                        {getUserInitials(activity.user.name)}
                      </AvatarFallback>
                    </Avatar>
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center space-x-2">
                        <IconComponent className={`h-4 w-4 ${getActivityColor(activity.action)}`} />
                        <span className="font-medium text-sm text-foreground">
                          {activity.user.name}
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {getActivityMessage(activity)}
                        </span>
                      </div>
                      
                      {activity.details && (
                        <p className="text-xs text-muted-foreground mt-1 truncate">
                          {activity.details}
                        </p>
                      )}
                      
                      <div className="flex items-center space-x-2 mt-1">
                        {isAllTeams && activity.team && (
                          <>
                            <Badge variant="outline" className="text-xs px-2 py-0">
                              {activity.team.name}
                            </Badge>
                            <span className="text-muted-foreground">•</span>
                          </>
                        )}
                        <Calendar className="h-3 w-3 text-muted-foreground" />
                        <span className="text-xs text-muted-foreground">
                          {activity.createdAt ? formatTimeAgo(typeof activity.createdAt === 'string' ? activity.createdAt : activity.createdAt.toISOString()) : 'Unknown time'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 mt-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 gap-1 text-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleLikeToggle(activity.id);
                          }}
                          data-testid={`button-like-${activity.id}`}
                        >
                          <Heart className={`h-3 w-3 ${hasLiked ? 'fill-red-500 text-red-500' : ''}`} />
                          <span>{activity.likesCount || 0}</span>
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 gap-1 text-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedActivity(isExpanded ? null : activity.id);
                          }}
                          data-testid={`button-comment-${activity.id}`}
                        >
                          <MessageCircle className="h-3 w-3" />
                          <span>{activity.commentsCount || 0}</span>
                        </Button>
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-border">
                      <div className="p-3 space-y-3">
                        {comments && comments.length > 0 ? (
                          <div className="space-y-2">
                            {comments.map((comment) => (
                              <div key={comment.id} className="space-y-2">
                                <div className="flex items-start gap-2">
                                  <Avatar className="h-6 w-6 flex-shrink-0">
                                    <AvatarFallback className="text-xs">
                                      {getUserInitials(comment.user.name)}
                                    </AvatarFallback>
                                  </Avatar>
                                  <div className="flex-1">
                                    <div className="bg-muted rounded-lg p-2">
                                      <p className="font-medium text-xs">{comment.user.name}</p>
                                      <p className="text-sm">{comment.content}</p>
                                    </div>
                                    <div className="flex items-center gap-2 mt-1">
                                      <span className="text-xs text-muted-foreground">
                                        {formatTimeAgo(comment.createdAt)}
                                      </span>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-5 text-xs"
                                        onClick={() => setReplyToComment({ activityId: activity.id, commentId: comment.id })}
                                        data-testid={`button-reply-${comment.id}`}
                                      >
                                        Reply
                                      </Button>
                                    </div>
                                    
                                    {comment.replies && comment.replies.length > 0 && (
                                      <div className="ml-4 mt-2 space-y-2">
                                        {comment.replies.map((reply) => (
                                          <div key={reply.id} className="flex items-start gap-2">
                                            <Avatar className="h-5 w-5 flex-shrink-0">
                                              <AvatarFallback className="text-xs">
                                                {getUserInitials(reply.user.name)}
                                              </AvatarFallback>
                                            </Avatar>
                                            <div className="flex-1">
                                              <div className="bg-muted rounded-lg p-2">
                                                <p className="font-medium text-xs">{reply.user.name}</p>
                                                <p className="text-sm">{reply.content}</p>
                                              </div>
                                              <span className="text-xs text-muted-foreground">
                                                {formatTimeAgo(reply.createdAt)}
                                              </span>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-muted-foreground text-center py-2">No comments yet</p>
                        )}
                        
                        <div className="flex gap-2">
                          <Textarea
                            placeholder={replyToComment ? "Write a reply..." : "Write a comment..."}
                            value={commentText[activity.id] || ''}
                            onChange={(e) => setCommentText({ ...commentText, [activity.id]: e.target.value })}
                            className="min-h-[60px] text-sm"
                            data-testid={`input-comment-${activity.id}`}
                          />
                          <Button
                            size="sm"
                            onClick={() => handleCommentSubmit(activity.id)}
                            disabled={!commentText[activity.id]?.trim() || commentMutation.isPending}
                            data-testid={`button-submit-comment-${activity.id}`}
                          >
                            {commentMutation.isPending ? 'Sending...' : 'Send'}
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}

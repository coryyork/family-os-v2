import { useState, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem } from "@/components/ui/command";
import { 
  History, 
  MessageCircle, 
  Send, 
  Plus, 
  Edit, 
  Trash2, 
  CheckCircle, 
  RotateCcw, 
  AlertCircle,
  User as UserIcon,
  Clock,
  ArrowUp,
  ArrowDown,
  UserPlus,
  Settings,
  Users
} from "lucide-react";
import { format } from "date-fns";
import { type User, type Team, type IssueActivity, type IssueComment } from "@shared/schema";

interface IssueActivityFeedProps {
  issueId: string;
}

export default function IssueActivityFeed({ issueId }: IssueActivityFeedProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [comment, setComment] = useState("");
  const [mentionSearch, setMentionSearch] = useState("");
  const [showMentions, setShowMentions] = useState(false);
  const [cursorPosition, setCursorPosition] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Fetch activities
  const { data: activities = [], isLoading: activitiesLoading } = useQuery<(IssueActivity & { user: User })[]>({
    queryKey: [`/api/issues/${issueId}/activities`],
    enabled: !!issueId,
  });

  // Fetch comments
  const { data: comments = [], isLoading: commentsLoading } = useQuery<(IssueComment & { user: User })[]>({
    queryKey: [`/api/issues/${issueId}/comments`],
    enabled: !!issueId,
  });

  // Fetch company users for mentions
  const { data: companyUsers = [] } = useQuery<User[]>({
    queryKey: [`/api/companies/${user?.companyId}/users`],
    enabled: !!user?.companyId,
  });

  // Fetch company teams for team mentions
  const { data: companyTeams = [] } = useQuery<Team[]>({
    queryKey: ['/api/teams'],
    enabled: !!user?.companyId,
  });

  // Create comment mutation
  const createCommentMutation = useMutation({
    mutationFn: async (data: { content: string; mentionedUserIds: string[] }) => {
      return apiRequest("POST", `/api/issues/${issueId}/comments`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/issues/${issueId}/comments`] });
      queryClient.invalidateQueries({ queryKey: [`/api/issues/${issueId}/activities`] });
      setComment("");
      toast({
        title: "Comment added",
        description: "Your comment has been posted successfully.",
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

  // Combine activities and comments into a single timeline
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
    })),
  ].sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());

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

    // Extract mentioned user IDs from comment
    const mentionedUserIds: string[] = [];
    const mentionRegex = /@([a-zA-Z0-9._@-]+)/g;
    let match;
    
    while ((match = mentionRegex.exec(comment)) !== null) {
      const username = match[1];
      const mentionedUser = companyUsers.find((u: any) => u.username === username);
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
      case 'created':
        return <Plus className="h-4 w-4 text-green-500" />;
      case 'updated':
      case 'description_updated':
        return <Edit className="h-4 w-4 text-blue-500" />;
      case 'status_changed':
        return <Settings className="h-4 w-4 text-purple-500" />;
      case 'priority_changed':
        return action.includes('5') ? <ArrowUp className="h-4 w-4 text-red-500" /> : <ArrowDown className="h-4 w-4 text-yellow-500" />;
      case 'assigned':
      case 'reassigned':
        return <UserPlus className="h-4 w-4 text-indigo-500" />;
      case 'commented':
        return <MessageCircle className="h-4 w-4 text-blue-500" />;
      case 'todo_created':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      default:
        return <Clock className="h-4 w-4 text-gray-500" />;
    }
  };

  // Get activity description
  const getActivityDescription = (action: string, changes: any) => {
    try {
      const changesObj = typeof changes === 'string' ? JSON.parse(changes) : changes;
      
      switch (action) {
        case 'created':
          return 'created this issue';
        case 'updated':
          return 'updated this issue';
        case 'description_updated':
          return 'updated the description';
        case 'status_changed':
          const fromStatus = changesObj.status?.from || 'unknown';
          const toStatus = changesObj.status?.to || 'unknown';
          return `changed status from ${fromStatus.replace('_', ' ')} to ${toStatus.replace('_', ' ')}`;
        case 'assigned':
        case 'reassigned':
          return `reassigned this issue`;
        case 'priority_changed':
          return `changed priority from ${changesObj.priority?.from || 'none'} to ${changesObj.priority?.to || 'none'}`;
        case 'commented':
          return 'added a comment';
        case 'todo_created':
          return `created todo: "${changesObj.todoTitle || 'Untitled'}"`;
        default:
          const changesList = Object.keys(changesObj)
            .filter(key => key !== 'status')
            .map(key => key.replace('_', ' '));
          return changesList.length > 0 
            ? `updated ${changesList.join(', ')}`
            : 'made changes';
      }
    } catch (e) {
      return 'made changes';
    }
  };

  // Helper to render comment content with clickable URLs
  const renderCommentContent = (content: string) => {
    // Split content by URLs and render them as clickable links
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const parts = content.split(urlRegex);
    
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
            className="text-blue-500 hover:text-blue-600 hover:underline break-all"
            onClick={(e) => e.stopPropagation()}
          >
            {part}
          </a>
        );
      }
      return <span key={index}>{part}</span>;
    });
  };

  // Filter users for mention suggestions
  const filteredUsers = companyUsers.filter((u: any) => 
    u.id !== user?.id && 
    (u.name.toLowerCase().includes(mentionSearch.toLowerCase()) ||
     u.username.toLowerCase().includes(mentionSearch.toLowerCase()))
  );

  // Filter teams for mention suggestions (exclude personal spaces)
  const filteredTeams = companyTeams.filter((t: Team) => 
    !t.isPersonalSpace &&
    t.name.toLowerCase().includes(mentionSearch.toLowerCase())
  );

  // Check if we have any suggestions to show
  const hasSuggestions = filteredUsers.length > 0 || filteredTeams.length > 0;

  return (
    <Card className="h-full flex flex-col">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="h-5 w-5" />
          Activity Feed
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col p-0">
        <ScrollArea className="flex-1 px-6">
          {timeline.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No activity yet
            </div>
          ) : (
            <div className="space-y-4 pb-4">
              {timeline.map((item: any, index: number) => (
                <div key={`${item.type}-${item.id}`} className="flex gap-3">
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={item.user?.id ? `/api/avatar/${item.user.id}` : undefined} alt={item.user?.name} />
                    <AvatarFallback>
                      {item.user?.name?.charAt(0) || 'U'}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <div className="flex items-start justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          {getActivityIcon(item.action || 'comment')}
                          <span className="font-medium text-sm">
                            {item.user?.name || 'Unknown User'}
                          </span>
                          <span className="text-sm text-muted-foreground">
                            {item.type === 'comment' ? 'commented' : getActivityDescription(item.action, item.changes)}
                          </span>
                        </div>
                        {item.type === 'comment' && (
                          <div className="bg-muted/50 rounded-lg p-3 mt-2 overflow-hidden -ml-6 sm:ml-0">
                            <p className="text-sm leading-relaxed whitespace-pre-wrap break-words" style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                              {renderCommentContent(item.content)}
                            </p>
                          </div>
                        )}
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          {item.timestamp ? format(new Date(item.timestamp), "MMM dd, yyyy 'at' h:mm a") : 'Unknown time'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
        
        <div className="p-4 space-y-3 border-t">
          <div className="relative">
            <Textarea
              ref={textareaRef}
              placeholder="Add a comment... Use @ to mention someone"
              value={comment}
              onChange={handleCommentChange}
              className="min-h-[80px] pr-12 resize-none"
              data-testid="input-comment"
            />
            <Button
              size="icon"
              variant="ghost"
              className="absolute bottom-2 right-2 z-10 touch-manipulation"
              onClick={handleSubmitComment}
              disabled={!comment.trim() || createCommentMutation.isPending}
              data-testid="button-send-comment"
            >
              <Send className="h-4 w-4" />
            </Button>
            
            {/* Mention suggestions popover */}
            {showMentions && hasSuggestions && (
              <div className="absolute bottom-full mb-2 w-full max-h-64 overflow-auto bg-background border rounded-md shadow-lg z-50">
                <Command>
                  <CommandInput 
                    placeholder="Search users or teams..." 
                    value={mentionSearch}
                    onValueChange={setMentionSearch}
                  />
                  <CommandEmpty>No users or teams found.</CommandEmpty>
                  {filteredTeams.length > 0 && (
                    <CommandGroup heading="Teams">
                      {filteredTeams.map((team: Team) => (
                        <CommandItem
                          key={`team-${team.id}`}
                          onSelect={() => handleMentionSelect(team.id, team.name)}
                          className="cursor-pointer"
                        >
                          <div className="h-6 w-6 mr-2 bg-primary/10 rounded-full flex items-center justify-center">
                            <Users className="h-3.5 w-3.5 text-primary" />
                          </div>
                          <div className="flex flex-col">
                            <span className="text-sm font-medium">{team.name}</span>
                            <span className="text-xs text-muted-foreground">Notify all team members</span>
                          </div>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  )}
                  {filteredUsers.length > 0 && (
                    <CommandGroup heading="Users">
                      {filteredUsers.map((u: any) => (
                        <CommandItem
                          key={`user-${u.id}`}
                          onSelect={() => handleMentionSelect(u.id, u.username)}
                          className="cursor-pointer"
                        >
                          <Avatar className="h-6 w-6 mr-2">
                            <AvatarImage src={u.profilePhotoPath} />
                            <AvatarFallback>{u.name?.charAt(0) || 'U'}</AvatarFallback>
                          </Avatar>
                          <div className="flex flex-col">
                            <span className="text-sm font-medium">{u.name}</span>
                            <span className="text-xs text-muted-foreground">@{u.username}</span>
                          </div>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  )}
                </Command>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { format, formatDistanceToNow } from "date-fns";
import { 
  MessageSquare, 
  History, 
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
import type { TodoActivity, TodoComment, User, Team } from "@shared/schema";

interface TodoActivityFeedProps {
  todoId: string;
}

export default function TodoActivityFeed({ todoId }: TodoActivityFeedProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [comment, setComment] = useState("");
  const [mentionSearch, setMentionSearch] = useState("");
  const [showMentions, setShowMentions] = useState(false);
  const [cursorPosition, setCursorPosition] = useState(0);
  const [mentionedUsers, setMentionedUsers] = useState<Array<{id: string, name: string}>>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Fetch activities
  const { data: activities = [], isLoading: activitiesLoading } = useQuery<(TodoActivity & { user: User })[]>({
    queryKey: [`/api/todos/${todoId}/activities`],
    enabled: !!todoId,
  });

  // Fetch comments
  const { data: comments = [], isLoading: commentsLoading } = useQuery<(TodoComment & { user: User })[]>({
    queryKey: [`/api/todos/${todoId}/comments`],
    enabled: !!todoId,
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
      return apiRequest("POST", `/api/todos/${todoId}/comments`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/todos/${todoId}/comments`] });
      queryClient.invalidateQueries({ queryKey: [`/api/todos/${todoId}/activities`] });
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
  const handleMentionSelect = (userId: string, userName: string) => {
    const beforeMention = comment.slice(0, cursorPosition - mentionSearch.length - 1);
    const afterMention = comment.slice(cursorPosition);
    // Display just @Name in the textarea for better UX
    const mentionText = `@${userName}`;
    const newComment = `${beforeMention}${mentionText} ${afterMention}`;
    setComment(newComment);
    // Track the mentioned user separately for submission
    setMentionedUsers(prev => {
      if (prev.some(u => u.id === userId)) return prev;
      return [...prev, { id: userId, name: userName }];
    });
    setShowMentions(false);
    setMentionSearch("");
    
    // Focus back on textarea
    if (textareaRef.current) {
      textareaRef.current.focus();
      const newPosition = beforeMention.length + mentionText.length + 1;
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

  // Helper to render comment content with proper mention names and clickable URLs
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

  // Submit comment
  const handleSubmitComment = () => {
    if (!comment.trim()) return;

    // Use tracked mentioned users from state
    const mentionedUserIds = mentionedUsers.map(u => u.id);

    createCommentMutation.mutate({
      content: comment,
      mentionedUserIds,
    });
    
    // Clear mentioned users after submit
    setMentionedUsers([]);
  };

  // Get activity icon
  const getActivityIcon = (action: string) => {
    switch (action) {
      case 'created':
        return <Edit className="h-4 w-4" />;
      case 'completed':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'reopened':
        return <Circle className="h-4 w-4" />;
      case 'status_changed':
        return <RotateCcw className="h-4 w-4" />;
      case 'reassigned':
        return <UserPlus className="h-4 w-4" />;
      case 'priority_changed':
        return <Flag className="h-4 w-4" />;
      case 'updated':
        return <History className="h-4 w-4" />;
      case 'commented':
        return <MessageSquare className="h-4 w-4" />;
      default:
        return <History className="h-4 w-4" />;
    }
  };

  // Format activity description
  const formatActivityDescription = (item: any) => {
    if (item.type === 'comment') {
      // Just say "commented" since full content is shown below
      return 'commented';
    }

    let changes = {};
    if (item.changes) {
      try {
        changes = JSON.parse(item.changes);
      } catch (error) {
        // If changes is not valid JSON, treat it as a plain text description
        console.warn('Invalid JSON in changes field:', item.changes);
        changes = {};
      }
    }
    
    switch (item.action) {
      case 'created':
        return 'created this todo';
      case 'completed':
        return 'marked this todo as completed';
      case 'reopened':
        return 'reopened this todo';
      case 'status_changed':
        const fromStatus = changes.status?.from || 'unknown';
        const toStatus = changes.status?.to || 'unknown';
        return `changed status from ${fromStatus.replace('_', ' ')} to ${toStatus.replace('_', ' ')}`;
      case 'reassigned':
        return `reassigned this todo`;
      case 'priority_changed':
        return `changed priority from ${changes.priority?.from || 'none'} to ${changes.priority?.to || 'none'}`;
      case 'commented':
        return 'added a comment';
      default:
        const changesList = Object.keys(changes)
          .filter(key => key !== 'status')
          .map(key => key.replace('_', ' '));
        return changesList.length > 0 
          ? `updated ${changesList.join(', ')}`
          : 'made changes';
    }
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
            <div className="space-y-2 pb-4">
              {timeline.map((item: any, index: number) => (
                <div key={`${item.type}-${item.id}`} className="flex gap-3 p-3 rounded-lg hover:bg-muted/30 transition-colors">
                  <Avatar className="h-8 w-8 flex-shrink-0">
                    <AvatarImage src={item.user?.profilePhotoPath} />
                    <AvatarFallback>
                      {item.user?.name?.charAt(0) || 'U'}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start gap-2">
                          <div className="flex-shrink-0 mt-0.5">
                            {getActivityIcon(item.action || 'comment')}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-medium text-sm truncate">
                                {item.user?.name || 'Unknown User'}
                              </span>
                              <span className="text-sm text-muted-foreground">
                                {formatActivityDescription(item)}
                              </span>
                            </div>
                          </div>
                        </div>
                        {item.type === 'comment' && (
                          <div className="mt-2 p-3 bg-muted/50 rounded-lg border overflow-hidden -ml-6 sm:ml-0">
                            <p className="text-sm whitespace-pre-wrap break-words overflow-wrap-anywhere" style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}>{renderCommentContent(item.content)}</p>
                          </div>
                        )}
                      </div>
                      <span className="flex-shrink-0 text-xs text-muted-foreground" title={item.timestamp ? format(new Date(item.timestamp), 'PPpp') : ''}>
                        {item.timestamp ? formatDistanceToNow(new Date(item.timestamp), { addSuffix: true }) : ''}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
        
        <Separator />
        
        <div className="p-4 space-y-3">
          <div className="relative">
            <Textarea
              ref={textareaRef}
              placeholder="Add a comment... Use @ to mention someone"
              value={comment}
              onChange={handleCommentChange}
              className="min-h-[80px] pr-12"
              data-testid="input-comment"
            />
            <Button
              size="icon"
              variant="ghost"
              className="absolute bottom-2 right-2"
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
                          onSelect={() => handleMentionSelect(u.id, u.name)}
                          className="cursor-pointer"
                        >
                          <Avatar className="h-6 w-6 mr-2">
                            <AvatarImage src={u.profilePhotoPath} />
                            <AvatarFallback>{u.name?.charAt(0) || 'U'}</AvatarFallback>
                          </Avatar>
                          <div className="flex flex-col">
                            <span className="text-sm font-medium">{u.name}</span>
                          </div>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  )}
                </Command>
              </div>
            )}
          </div>
          
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <AtSign className="h-3 w-3" />
            <span>Type @ to mention someone</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
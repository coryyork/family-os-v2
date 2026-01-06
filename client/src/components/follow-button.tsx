import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Bell, BellOff, Loader2, Users } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface FollowButtonProps {
  entityType: "todo" | "issue" | "goal" | "metric";
  entityId: string;
  entityTitle?: string;
  variant?: "default" | "outline" | "ghost";
  size?: "default" | "sm" | "lg" | "icon";
  className?: string;
  showText?: boolean;
  showFollowers?: boolean;
}

interface FollowerWithUser {
  id: string;
  userId: string;
  entityType: string;
  entityId: string;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    profilePhotoPath?: string | null;
  };
}

function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function FollowButton({
  entityType,
  entityId,
  entityTitle,
  variant = "outline",
  size = "sm",
  className,
  showText = true,
  showFollowers = true,
}: FollowButtonProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: followStatus, isLoading: checkingFollow } = useQuery<{ following: boolean }>({
    queryKey: ["/api/follow/status", entityType, entityId],
    queryFn: async () => {
      const response = await fetch(`/api/follow/status?entityType=${entityType}&entityId=${entityId}`);
      if (!response.ok) throw new Error("Failed to check follow status");
      return response.json();
    },
  });

  const { data: followers = [] } = useQuery<FollowerWithUser[]>({
    queryKey: ["/api/follow/followers", entityType, entityId],
    queryFn: async () => {
      const response = await fetch(`/api/follow/followers?entityType=${entityType}&entityId=${entityId}`);
      if (!response.ok) throw new Error("Failed to fetch followers");
      return response.json();
    },
    enabled: showFollowers,
  });

  const followMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/follow", { entityType, entityId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/follow/status", entityType, entityId] });
      queryClient.invalidateQueries({ queryKey: ["/api/follow/followers", entityType, entityId] });
      toast({
        title: "Following",
        description: `You'll be notified about updates to ${entityTitle || "this item"}`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to follow",
        description: error.message || "Please try again",
        variant: "destructive",
      });
    },
  });

  const unfollowMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("DELETE", "/api/follow", { entityType, entityId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/follow/status", entityType, entityId] });
      queryClient.invalidateQueries({ queryKey: ["/api/follow/followers", entityType, entityId] });
      toast({
        title: "Unfollowed",
        description: `You won't receive updates about ${entityTitle || "this item"} anymore`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to unfollow",
        description: error.message || "Please try again",
        variant: "destructive",
      });
    },
  });

  const isFollowing = followStatus?.following ?? false;
  const isPending = followMutation.isPending || unfollowMutation.isPending;

  const handleClick = () => {
    if (isPending) return;
    if (isFollowing) {
      unfollowMutation.mutate();
    } else {
      followMutation.mutate();
    }
  };

  const maxDisplayedFollowers = 5;
  const displayedFollowers = followers.slice(0, maxDisplayedFollowers);
  const remainingCount = Math.max(0, followers.length - maxDisplayedFollowers);

  if (checkingFollow) {
    return (
      <div className="flex items-center gap-2">
        <Button variant={variant} size={size} disabled className={className}>
          <Loader2 className="h-4 w-4 animate-spin" />
          {showText && <span className="ml-2">Loading...</span>}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      {showFollowers && followers.length > 0 && (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="flex items-center">
                <div className="flex -space-x-2">
                  {displayedFollowers.map((follower) => (
                    <Avatar 
                      key={follower.id} 
                      className="h-7 w-7 border-2 border-white dark:border-gray-800 ring-0"
                    >
                      <AvatarImage 
                        src={follower.user.profilePhotoPath || undefined} 
                        alt={follower.user.name} 
                      />
                      <AvatarFallback className="text-xs bg-gradient-to-br from-blue-500 to-purple-500 text-white">
                        {getUserInitials(follower.user.name)}
                      </AvatarFallback>
                    </Avatar>
                  ))}
                  {remainingCount > 0 && (
                    <div className="h-7 w-7 rounded-full bg-gray-200 dark:bg-gray-700 border-2 border-white dark:border-gray-800 flex items-center justify-center">
                      <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
                        +{remainingCount}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-xs">
              <div className="text-sm">
                <p className="font-medium mb-1">Following ({followers.length})</p>
                <div className="space-y-1">
                  {followers.map((follower) => (
                    <div key={follower.id} className="flex items-center gap-2">
                      <Avatar className="h-5 w-5">
                        <AvatarImage 
                          src={follower.user.profilePhotoPath || undefined} 
                          alt={follower.user.name} 
                        />
                        <AvatarFallback className="text-xs">
                          {getUserInitials(follower.user.name)}
                        </AvatarFallback>
                      </Avatar>
                      <span>{follower.user.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}
      
      <Button
        variant={isFollowing ? "default" : variant}
        size={size}
        onClick={handleClick}
        disabled={isPending}
        className={cn(
          isFollowing 
            ? "bg-green-600 hover:bg-green-700 text-white border-green-600 shadow-sm" 
            : "text-muted-foreground hover:text-foreground border-dashed",
          className
        )}
        data-testid={`button-${isFollowing ? "unfollow" : "follow"}-${entityType}-${entityId}`}
      >
        {isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : isFollowing ? (
          <Bell className="h-4 w-4 fill-current animate-pulse" />
        ) : (
          <Bell className="h-4 w-4 opacity-60" />
        )}
        {showText && (
          <span className="ml-2 font-medium">{isFollowing ? "Following" : "Follow"}</span>
        )}
      </Button>
    </div>
  );
}

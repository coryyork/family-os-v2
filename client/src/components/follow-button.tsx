import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Bell, BellOff, Loader2 } from "lucide-react";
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
}

export function FollowButton({
  entityType,
  entityId,
  entityTitle,
  variant = "outline",
  size = "sm",
  className,
  showText = true,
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

  const followMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/follow", { entityType, entityId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/follow/status", entityType, entityId] });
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

  if (checkingFollow) {
    return (
      <Button variant={variant} size={size} disabled className={className}>
        <Loader2 className="h-4 w-4 animate-spin" />
        {showText && <span className="ml-2">Loading...</span>}
      </Button>
    );
  }

  return (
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
  );
}

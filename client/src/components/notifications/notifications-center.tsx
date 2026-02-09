import { useState, useEffect, useRef } from "react";
import { Bell, BellRing, X, Check, Clock, ArrowRight, BarChart3, Trophy, Archive, Circle, CheckCircle2, AtSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { cn } from "@/lib/utils";
import { Notification } from "@shared/schema";
import { useLocation } from "wouter";
import { useUIInteraction } from "@/contexts/ui-interaction-context";

export function NotificationsCenter() {
  const [isOpen, setIsOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [mentionsOnly, setMentionsOnly] = useState(false);
  const queryClient = useQueryClient();
  const previousCountRef = useRef<number>(0);
  const { isEditingForm } = useUIInteraction();

  // Fetch notifications - refetch immediately when popover opens
  const { data: notifications = [], isLoading, refetch: refetchNotifications } = useQuery<Notification[]>({
    queryKey: ["/api/notifications", { includeArchived: showArchived }],
    queryFn: async () => {
      const response = await fetch(`/api/notifications?includeArchived=${showArchived}`);
      if (!response.ok) throw new Error('Failed to fetch notifications');
      return response.json();
    },
    enabled: isOpen,
  });

  // Fetch unread count - smart polling that respects user interaction
  const { data: unreadCountData, refetch: refetchUnreadCount } = useQuery<{ count: number }>({
    queryKey: ["/api/notifications/unread-count"],
    refetchInterval: () => {
      // Only check isEditingForm to avoid DOM focus interference
      if (isEditingForm) {
        return false;
      }
      return 15000; // Poll every 15 seconds when not editing
    },
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    staleTime: 30000, // Data is fresh for 30 seconds
  });

  // Refetch immediately when popover opens to get latest data
  useEffect(() => {
    if (isOpen) {
      refetchNotifications();
      refetchUnreadCount();
    }
  }, [isOpen, refetchNotifications, refetchUnreadCount]);

  const unreadCount = unreadCountData?.count || 0;

  // Play notification sound when new notifications arrive
  const playNotificationSound = () => {
    try {
      // Create a simple notification beep sound using Web Audio API
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      
      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      
      // Create a pleasant notification sound (two-tone beep)
      oscillator.frequency.setValueAtTime(800, audioContext.currentTime);
      oscillator.frequency.setValueAtTime(1000, audioContext.currentTime + 0.1);
      
      gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);
      
      oscillator.start(audioContext.currentTime);
      oscillator.stop(audioContext.currentTime + 0.3);
    } catch (error) {
      console.warn('Could not play notification sound:', error);
    }
  };

  // Track notification count changes and play sound for new notifications
  useEffect(() => {
    if (previousCountRef.current > 0 && unreadCount > previousCountRef.current) {
      // New notifications arrived - play sound
      playNotificationSound();
    }
    previousCountRef.current = unreadCount;
  }, [unreadCount]);

  // Mark notification as read
  const markAsReadMutation = useMutation({
    mutationFn: async (notificationId: string) => {
      const response = await fetch(`/api/notifications/${notificationId}/read`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) throw new Error('Failed to mark notification as read');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
    },
  });

  // Mark notification as unread
  const markAsUnreadMutation = useMutation({
    mutationFn: async (notificationId: string) => {
      const response = await fetch(`/api/notifications/${notificationId}/unread`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) throw new Error('Failed to mark notification as unread');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
    },
  });

  // Mark all as read
  const markAllAsReadMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/notifications/mark-all-read", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) throw new Error('Failed to mark all notifications as read');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
    },
  });

  // Archive all read notifications
  const archiveAllReadMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/notifications/archive-all-read", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) throw new Error('Failed to archive notifications');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
    },
  });

  const filteredNotifications = mentionsOnly
    ? notifications.filter(n => n.type?.includes('mention'))
    : notifications;

  const unreadNotifications = notifications.filter(n => !n.read);
  const readNotifications = notifications.filter(n => n.read && !(n as any).archived);

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative hover:bg-cyan-500/10 hover:scale-105 transition-all"
          data-testid="button-notifications"
        >
          {unreadCount > 0 ? (
            <BellRing className="h-5 w-5 text-cyan-400 animate-pulse" />
          ) : (
            <Bell className="h-5 w-5 text-cyan-400" />
          )}
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 bg-gradient-to-r from-orange-500 to-red-500 text-white text-xs rounded-full h-5 w-5 flex items-center justify-center animate-pulse shadow-lg shadow-orange-500/50">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-80 p-0 bg-gray-900/95 border border-cyan-500/30 shadow-xl shadow-cyan-500/20"
        align="end"
        data-testid="popup-notifications"
      >
        <div className="p-4 border-b border-cyan-500/20 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-cyan-400 text-lg">Notifications</h3>
            {unreadNotifications.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => markAllAsReadMutation.mutate()}
                disabled={markAllAsReadMutation.isPending}
                className="text-cyan-400 hover:text-cyan-300 hover:bg-cyan-500/10"
                data-testid="button-mark-all-read"
              >
                <Check className="h-4 w-4 mr-1" />
                Mark all read
              </Button>
            )}
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <Switch
                  id="show-archived"
                  checked={showArchived}
                  onCheckedChange={setShowArchived}
                  className="data-[state=checked]:bg-cyan-500"
                />
                <Label htmlFor="show-archived" className="text-xs text-gray-400 cursor-pointer">
                  Archived
                </Label>
              </div>
              <div className="flex items-center gap-1.5">
                <Switch
                  id="mentions-only"
                  checked={mentionsOnly}
                  onCheckedChange={setMentionsOnly}
                  className="data-[state=checked]:bg-cyan-500"
                />
                <Label htmlFor="mentions-only" className="text-xs text-gray-400 cursor-pointer flex items-center gap-1">
                  <AtSign className="h-3 w-3" />
                  Mentions
                </Label>
              </div>
            </div>
            {readNotifications.length > 0 && !showArchived && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => archiveAllReadMutation.mutate()}
                disabled={archiveAllReadMutation.isPending}
                className="text-gray-400 hover:text-cyan-300 hover:bg-cyan-500/10 text-xs"
                data-testid="button-archive-all-read"
              >
                <Archive className="h-3 w-3 mr-1" />
                Archive read
              </Button>
            )}
          </div>
        </div>
        
        <div className="max-h-96 overflow-y-auto">
          {isLoading ? (
            <div className="p-4 text-center text-gray-400">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-cyan-400 mx-auto"></div>
              <p className="mt-2">Loading notifications...</p>
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className="p-8 text-center text-gray-400">
              {mentionsOnly ? (
                <>
                  <AtSign className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p className="text-lg font-medium">No mentions</p>
                  <p className="text-sm mt-1">You'll see @ mentions from your team here</p>
                </>
              ) : showArchived ? (
                <>
                  <Archive className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p className="text-lg font-medium">No archived notifications</p>
                  <p className="text-sm mt-1">Archived notifications will appear here</p>
                </>
              ) : (
                <>
                  <Bell className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p className="text-lg font-medium">No notifications yet</p>
                  <p className="text-sm mt-1">You'll see notifications here when team members assign you tasks</p>
                </>
              )}
            </div>
          ) : (
            <div className="divide-y divide-cyan-500/10">
              {filteredNotifications.map((notification) => (
                <NotificationItem
                  key={notification.id}
                  notification={notification}
                  onMarkAsRead={markAsReadMutation.mutate}
                  onMarkAsUnread={markAsUnreadMutation.mutate}
                  isMarking={markAsReadMutation.isPending || markAsUnreadMutation.isPending}
                />
              ))}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface NotificationItemProps {
  notification: Notification;
  onMarkAsRead: (id: string) => void;
  onMarkAsUnread: (id: string) => void;
  isMarking: boolean;
}

// Helper function to generate navigation URLs based on notification type and related entity
const getNotificationUrl = (notification: Notification): string | null => {
  // For scorecard/metric reminders, go directly to the scorecard section on the dashboard
  if (notification.type === 'metric_reminder') {
    return '/dashboard#scorecard';
  }
  
  if (!notification.relatedEntityId || !notification.relatedEntityType) {
    return null;
  }

  switch (notification.relatedEntityType) {
    case 'todo':
      return `/todos/${notification.relatedEntityId}`;
    case 'issue':
      return `/issues/${notification.relatedEntityId}`;
    case 'goal':
      return `/goals/${notification.relatedEntityId}`;
    case 'scorecard':
      return '/dashboard';
    case 'team_talk_recording':
      return '/team-talk';
    case 'badge':
      return '/trophy-case';
    default:
      return null;
  }
};

function NotificationItem({ notification, onMarkAsRead, onMarkAsUnread, isMarking }: NotificationItemProps) {
  const timeAgo = getTimeAgo(notification.createdAt ? new Date(notification.createdAt) : new Date());
  const [, setLocation] = useLocation();
  const navigationUrl = getNotificationUrl(notification);

  const handleNotificationClick = () => {
    if (navigationUrl) {
      // Mark as read when clicking to navigate
      if (!notification.read) {
        onMarkAsRead(notification.id);
      }
      
      // For hash navigation, we need to handle it specially
      // because wouter's setLocation doesn't trigger hashchange events
      if (navigationUrl.includes('#')) {
        const [path, hash] = navigationUrl.split('#');
        const currentPath = window.location.pathname;
        
        if (currentPath === path) {
          // Already on the page, directly set the hash to trigger hashchange event
          window.location.hash = hash;
          return;
        }
      }
      
      // Navigate to the related content
      setLocation(navigationUrl);
    }
  };

  const handleToggleRead = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    if (notification.read) {
      onMarkAsUnread(notification.id);
    } else {
      onMarkAsRead(notification.id);
    }
  };

  return (
    <div
      className={cn(
        "p-4 hover:bg-cyan-500/5 transition-colors",
        navigationUrl ? "cursor-pointer" : "cursor-default",
        !notification.read && "bg-gradient-to-r from-cyan-500/10 to-transparent border-l-2 border-cyan-400"
      )}
      onClick={handleNotificationClick}
      data-testid={`notification-${notification.id}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h4 className="font-medium text-white text-sm truncate">
              {notification.title}
            </h4>
            {!notification.read && (
              <span className="w-2 h-2 bg-cyan-400 rounded-full animate-pulse"></span>
            )}
          </div>
          <p className="text-gray-300 text-xs leading-relaxed mb-2">
            {notification.message}
          </p>
          {notification.type === 'metric_reminder' && (
            <div className="flex items-center gap-1.5 text-xs text-cyan-400 hover:text-cyan-300 mb-2 font-medium">
              <BarChart3 className="h-3 w-3" />
              <span>Go to Scorecard</span>
              <ArrowRight className="h-3 w-3" />
            </div>
          )}
          {notification.type === 'badge_awarded' && (
            <div className="flex items-center gap-2 mb-2 p-2 rounded-lg bg-gradient-to-r from-amber-500/20 to-yellow-500/10 border border-amber-500/30">
              <div className="w-10 h-10 bg-gradient-to-br from-amber-400 to-yellow-500 rounded-full flex items-center justify-center shadow-lg">
                <Trophy className="h-5 w-5 text-white" />
              </div>
              <div className="flex items-center gap-1.5 text-xs text-amber-400 hover:text-amber-300 font-medium">
                <span>View Trophy Case</span>
                <ArrowRight className="h-3 w-3" />
              </div>
            </div>
          )}
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <Clock className="h-3 w-3" />
            <span>{timeAgo}</span>
            {notification.type && (
              <>
                <span>•</span>
                <span className="text-cyan-400 capitalize">
                  {notification.type.replace('_', ' ')}
                </span>
              </>
            )}
          </div>
        </div>
        
        <Button
          variant="ghost"
          size="sm"
          onClick={handleToggleRead}
          disabled={isMarking}
          className={cn(
            "h-10 w-10 p-0 rounded-full transition-all flex-shrink-0",
            notification.read 
              ? "hover:bg-cyan-500/20 text-gray-500 hover:text-cyan-400" 
              : "hover:bg-cyan-500/20 text-cyan-400 hover:text-cyan-300"
          )}
          title={notification.read ? "Mark as unread" : "Mark as read"}
          data-testid={`button-toggle-read-${notification.id}`}
        >
          {notification.read ? (
            <Circle className="h-5 w-5" />
          ) : (
            <CheckCircle2 className="h-5 w-5" />
          )}
        </Button>
      </div>
    </div>
  );
}

function getTimeAgo(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  
  return date.toLocaleDateString();
}
import { useState, useEffect, useRef } from "react";
import { Bell, BellRing, Check, ArrowRight, Archive, AtSign, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Notification } from "@shared/schema";
import { useLocation } from "wouter";
import { useUIInteraction } from "@/contexts/ui-interaction-context";
import { NotificationItem } from "./notification-item";
import {
  OrganizationFilter,
  filterNotificationsByOrg,
  useOrganizationFilter,
} from "./organization-filter";

export function NotificationsCenter() {
  const [isOpen, setIsOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [mentionsOnly, setMentionsOnly] = useState(false);
  const queryClient = useQueryClient();
  const previousCountRef = useRef<number>(0);
  const { isEditingForm } = useUIInteraction();
  const [, setLocation] = useLocation();

  // Page size for the dropdown — keeps each fetch small and bounded even for
  // users with thousands of notifications. Older pages are fetched on demand
  // via the "Load more" button below using offset-based pagination so we
  // never re-request earlier rows.
  const PAGE_SIZE = 50;

  type NotificationPage = {
    items: Notification[];
    hasMore: boolean;
    nextOffset: number | null;
  };

  const [pages, setPages] = useState<NotificationPage[]>([]);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Fetch the most-recent page. Reset accumulated pages whenever the
  // underlying query (archived filter) flips, so we always start fresh.
  const { isLoading, isError, refetch: refetchNotifications } = useQuery<NotificationPage>({
    queryKey: ["/api/notifications", { includeArchived: showArchived }],
    queryFn: async () => {
      const response = await fetch(
        `/api/notifications?includeArchived=${showArchived}&limit=${PAGE_SIZE}&offset=0`,
      );
      if (!response.ok) throw new Error('Failed to fetch notifications');
      const data = (await response.json()) as NotificationPage;
      setPages([data]);
      return data;
    },
    enabled: isOpen,
  });

  const notifications = pages.flatMap((p) => p.items);
  const lastPage = pages[pages.length - 1];
  const hasMore = lastPage?.hasMore ?? false;
  const nextOffset = lastPage?.nextOffset ?? null;

  const loadMore = async () => {
    if (!hasMore || nextOffset === null || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const response = await fetch(
        `/api/notifications?includeArchived=${showArchived}&limit=${PAGE_SIZE}&offset=${nextOffset}`,
      );
      if (!response.ok) throw new Error('Failed to fetch notifications');
      const data = (await response.json()) as NotificationPage;
      setPages((prev) => [...prev, data]);
    } finally {
      setIsLoadingMore(false);
    }
  };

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

  const orgFilter = useOrganizationFilter();

  const orgFilteredNotifications = filterNotificationsByOrg(notifications, orgFilter);

  const filteredNotifications = mentionsOnly
    ? orgFilteredNotifications.filter(n => n.type?.includes('mention'))
    : orgFilteredNotifications;

  const unreadNotifications = orgFilteredNotifications.filter(n => !n.read);
  const readNotifications = orgFilteredNotifications.filter(n => n.read && !n.archived);

  // Mismatch guard: when default filters are active (All orgs, Archived off,
  // Mentions off) but the badge says there are unread notifications and the
  // fetched list came back empty, the badge and list have diverged — treat
  // this as a failed-load state rather than misleading the user with
  // "No notifications yet". This is the second half of the bug from task #104.
  const isDefaultView = orgFilter.isAll && !showArchived && !mentionsOnly;
  const hasCountListMismatch =
    isDefaultView && unreadCount > 0 && !isLoading && !isError && filteredNotifications.length === 0;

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
          <div className="flex items-center justify-end">
            <OrganizationFilter value={orgFilter} />
          </div>
        </div>
        
        <div className="max-h-96 overflow-y-auto" data-testid="notifications-list">
          {isLoading ? (
            <div className="p-4 text-center text-gray-400">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-cyan-400 mx-auto"></div>
              <p className="mt-2">Loading notifications...</p>
            </div>
          ) : isError || hasCountListMismatch ? (
            <div className="p-8 text-center text-gray-400" data-testid="notifications-error">
              <Bell className="h-12 w-12 mx-auto mb-4 opacity-50 text-red-400" />
              <p className="text-lg font-medium text-red-300">Couldn't load notifications</p>
              <p className="text-sm mt-1">
                {hasCountListMismatch
                  ? `You have ${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}, but we couldn't load them right now.`
                  : "Something went wrong fetching your notifications."}
              </p>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  refetchNotifications();
                  refetchUnreadCount();
                }}
                className="mt-3 text-cyan-400 hover:text-cyan-300 hover:bg-cyan-500/10"
                data-testid="button-retry-notifications"
              >
                Retry
              </Button>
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
              {hasMore && (
                <div className="p-2 flex justify-center">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={loadMore}
                    disabled={isLoadingMore}
                    className="text-cyan-400 hover:text-cyan-300 hover:bg-cyan-500/10 text-xs"
                    data-testid="button-load-more-notifications"
                  >
                    <ChevronDown className="h-3 w-3 mr-1" />
                    {isLoadingMore ? "Loading…" : "Load more"}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="border-t border-cyan-500/20">
          <button
            className="w-full py-3 px-4 text-sm text-cyan-400 hover:text-cyan-300 hover:bg-cyan-500/5 transition-colors flex items-center justify-center gap-2"
            onClick={() => {
              setIsOpen(false);
              setLocation("/notifications");
            }}
            data-testid="link-view-all-notifications"
          >
            View all notifications
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}


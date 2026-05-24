import { useEffect, useState } from "react";
import { Bell, Check, Archive, AtSign, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Notification } from "@shared/schema";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Helmet } from "react-helmet-async";
import { NotificationItem } from "@/components/notifications/notification-item";
import {
  OrganizationFilter,
  filterNotificationsByOrg,
  useOrganizationFilter,
} from "@/components/notifications/organization-filter";

export default function NotificationsPage() {
  const [showArchived, setShowArchived] = useState(false);
  const [mentionsOnly, setMentionsOnly] = useState(false);
  const queryClient = useQueryClient();

  // Page size for the full notifications page. Larger than the dropdown but
  // still bounded so a single request never returns the entire history.
  const PAGE_SIZE = 100;

  type NotificationPage = {
    items: Notification[];
    hasMore: boolean;
    nextOffset: number | null;
  };

  const [pages, setPages] = useState<NotificationPage[]>([]);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Reset accumulated pages whenever the filter that changes the underlying
  // server query flips, so the first useQuery fetch starts from offset 0.
  useEffect(() => {
    setPages([]);
  }, [showArchived]);

  const { isLoading } = useQuery<NotificationPage>({
    queryKey: ["/api/notifications", { includeArchived: showArchived }],
    queryFn: async () => {
      const response = await fetch(
        `/api/notifications?includeArchived=${showArchived}&limit=${PAGE_SIZE}&offset=0`,
      );
      if (!response.ok) throw new Error("Failed to fetch notifications");
      const data = (await response.json()) as NotificationPage;
      setPages([data]);
      return data;
    },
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
      if (!response.ok) throw new Error("Failed to fetch notifications");
      const data = (await response.json()) as NotificationPage;
      setPages((prev) => [...prev, data]);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const markAsReadMutation = useMutation({
    mutationFn: async (notificationId: string) => {
      const response = await fetch(`/api/notifications/${notificationId}/read`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) throw new Error("Failed to mark notification as read");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
    },
  });

  const markAsUnreadMutation = useMutation({
    mutationFn: async (notificationId: string) => {
      const response = await fetch(`/api/notifications/${notificationId}/unread`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) throw new Error("Failed to mark notification as unread");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
    },
  });

  const markAllAsReadMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/notifications/mark-all-read", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) throw new Error("Failed to mark all notifications as read");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
    },
  });

  const archiveAllReadMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/notifications/archive-all-read", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) throw new Error("Failed to archive notifications");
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
    ? orgFilteredNotifications.filter((n) => n.type?.includes("mention"))
    : orgFilteredNotifications;

  const unreadNotifications = orgFilteredNotifications.filter((n) => !n.read);
  const readNotifications = orgFilteredNotifications.filter((n) => n.read && !n.archived);

  return (
    <div className="flex h-screen bg-gray-950">
      <Helmet>
        <title>Notifications | DayZero</title>
        <meta name="description" content="View and manage all your notifications in one place." />
      </Helmet>
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header />
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-3xl mx-auto px-4 py-6">
            <div className="sticky top-0 z-10 bg-gray-950 pb-4 border-b border-cyan-500/20 mb-4">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <Bell className="h-6 w-6 text-cyan-400" />
                  <h1 className="text-2xl font-semibold text-cyan-400">Notifications</h1>
                  {unreadNotifications.length > 0 && (
                    <span className="bg-gradient-to-r from-orange-500 to-red-500 text-white text-xs rounded-full px-2 py-0.5 font-medium">
                      {unreadNotifications.length}
                    </span>
                  )}
                </div>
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
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-1.5">
                    <Switch
                      id="show-archived"
                      checked={showArchived}
                      onCheckedChange={setShowArchived}
                      className="data-[state=checked]:bg-cyan-500"
                    />
                    <Label htmlFor="show-archived" className="text-sm text-gray-400 cursor-pointer">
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
                    <Label htmlFor="mentions-only" className="text-sm text-gray-400 cursor-pointer flex items-center gap-1">
                      <AtSign className="h-3.5 w-3.5" />
                      Mentions
                    </Label>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <OrganizationFilter value={orgFilter} />
                  {readNotifications.length > 0 && !showArchived && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => archiveAllReadMutation.mutate()}
                      disabled={archiveAllReadMutation.isPending}
                      className="text-gray-400 hover:text-cyan-300 hover:bg-cyan-500/10 text-sm"
                      data-testid="button-archive-all-read"
                    >
                      <Archive className="h-4 w-4 mr-1" />
                      Archive read
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-gray-900/50 border border-cyan-500/20 rounded-lg overflow-hidden">
              {isLoading ? (
                <div className="p-8 text-center text-gray-400">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-cyan-400 mx-auto"></div>
                  <p className="mt-3">Loading notifications...</p>
                </div>
              ) : filteredNotifications.length === 0 ? (
                <div className="p-12 text-center text-gray-400">
                  {mentionsOnly ? (
                    <>
                      <AtSign className="h-14 w-14 mx-auto mb-4 opacity-50" />
                      <p className="text-lg font-medium">No mentions</p>
                      <p className="text-sm mt-1">You'll see @ mentions from your team here</p>
                    </>
                  ) : showArchived ? (
                    <>
                      <Archive className="h-14 w-14 mx-auto mb-4 opacity-50" />
                      <p className="text-lg font-medium">No archived notifications</p>
                      <p className="text-sm mt-1">Archived notifications will appear here</p>
                    </>
                  ) : (
                    <>
                      <Bell className="h-14 w-14 mx-auto mb-4 opacity-50" />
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
                    <div className="p-3 flex justify-center">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={loadMore}
                        disabled={isLoadingMore}
                        className="text-cyan-400 hover:text-cyan-300 hover:bg-cyan-500/10 text-sm"
                        data-testid="button-load-more-notifications"
                      >
                        <ChevronDown className="h-4 w-4 mr-1" />
                        {isLoadingMore ? "Loading…" : "Load more"}
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

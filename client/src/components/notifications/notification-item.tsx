import { Clock, ArrowRight, BarChart3, Trophy, Circle, CheckCircle2, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Notification } from "@shared/schema";
import { useNavigateToEntity } from "@/hooks/use-navigate-to-entity";

// API returns notifications enriched with the owning org so cross-org links
// can auto-switch the active company before navigating.
export type NotificationWithOrg = Notification & {
  companyId?: string | null;
  companyName?: string | null;
};

export function getTimeAgo(date: Date): string {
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

export function getNotificationUrl(notification: Notification): string | null {
  if (notification.type === "metric_reminder") {
    return "/dashboard#scorecard";
  }

  if (!notification.relatedEntityId || !notification.relatedEntityType) {
    return null;
  }

  switch (notification.relatedEntityType) {
    case "todo":
      return `/todos/${notification.relatedEntityId}`;
    case "issue":
      return `/issues/${notification.relatedEntityId}`;
    case "goal":
      return `/goals/${notification.relatedEntityId}`;
    case "scorecard":
      return "/dashboard";
    case "team_talk_recording":
      return "/team-talk";
    case "badge":
      return "/trophy-case";
    default:
      return null;
  }
}

export interface NotificationItemProps {
  notification: NotificationWithOrg;
  onMarkAsRead: (id: string) => void;
  onMarkAsUnread: (id: string) => void;
  isMarking: boolean;
}

export function NotificationItem({ notification, onMarkAsRead, onMarkAsUnread, isMarking }: NotificationItemProps) {
  const timeAgo = getTimeAgo(notification.createdAt ? new Date(notification.createdAt) : new Date());
  const navigateToEntity = useNavigateToEntity();
  const navigationUrl = getNotificationUrl(notification);

  const handleNotificationClick = () => {
    if (navigationUrl) {
      if (!notification.read) {
        onMarkAsRead(notification.id);
      }

      if (navigationUrl.includes("#")) {
        const [path, hash] = navigationUrl.split("#");
        const currentPath = window.location.pathname;

        if (currentPath === path) {
          window.location.hash = hash;
          return;
        }
      }

      void navigateToEntity({
        url: navigationUrl,
        companyId: notification.companyId,
        companyName: notification.companyName,
        entityType: notification.relatedEntityType ?? null,
        entityId: notification.relatedEntityId ?? null,
      });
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
              <span className="w-2 h-2 bg-cyan-400 rounded-full animate-pulse flex-shrink-0"></span>
            )}
          </div>
          <p className="text-gray-300 text-xs leading-relaxed mb-2">
            {notification.message}
          </p>
          {notification.type === "metric_reminder" && (
            <div className="flex items-center gap-1.5 text-xs text-cyan-400 hover:text-cyan-300 mb-2 font-medium">
              <BarChart3 className="h-3 w-3" />
              <span>Go to Scorecard</span>
              <ArrowRight className="h-3 w-3" />
            </div>
          )}
          {notification.type === "badge_awarded" && (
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
          <div className="flex items-center gap-2 text-xs text-gray-500 flex-wrap">
            <Clock className="h-3 w-3" />
            <span>{timeAgo}</span>
            {notification.type && (
              <>
                <span>•</span>
                <span className="text-cyan-400 capitalize">
                  {notification.type.replace("_", " ")}
                </span>
              </>
            )}
            {notification.companyName && (
              <Badge
                variant="outline"
                className="h-4 px-1.5 py-0 text-[10px] font-medium border-cyan-500/30 text-cyan-300 bg-cyan-500/5 gap-1"
                data-testid={`badge-org-${notification.id}`}
              >
                <Building2 className="h-2.5 w-2.5" />
                <span className="truncate max-w-[120px]">{notification.companyName}</span>
              </Badge>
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

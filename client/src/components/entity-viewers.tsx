import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { EntityViewer } from "@/hooks/use-presence";

function getInitials(name: string): string {
  if (!name) return "??";
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

interface EntityViewersProps {
  viewers: EntityViewer[];
  max?: number;
}

export function EntityViewers({ viewers, max = 5 }: EntityViewersProps) {
  if (!viewers || viewers.length === 0) return null;

  const shown = viewers.slice(0, max);
  const overflow = viewers.length - shown.length;

  return (
    <div className="flex items-center" data-testid="entity-viewers">
      <TooltipProvider delayDuration={100}>
        <div className="flex items-center -space-x-2">
          {shown.map((viewer) => (
            <Tooltip key={viewer.userId}>
              <TooltipTrigger asChild>
                <Avatar
                  className="h-7 w-7 border-2 border-background ring-1 ring-green-500"
                  data-testid={`viewer-avatar-${viewer.userId}`}
                >
                  <AvatarImage
                    src={viewer.profileImage || `/api/avatar/${viewer.userId}`}
                    alt={viewer.name}
                  />
                  <AvatarFallback className="text-[10px] bg-primary/10">
                    {getInitials(viewer.name)}
                  </AvatarFallback>
                </Avatar>
              </TooltipTrigger>
              <TooltipContent>{viewer.name} is viewing</TooltipContent>
            </Tooltip>
          ))}
          {overflow > 0 && (
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-background bg-muted text-[10px] font-medium text-muted-foreground"
                  data-testid="viewer-overflow"
                >
                  +{overflow}
                </div>
              </TooltipTrigger>
              <TooltipContent>
                {overflow} more {overflow === 1 ? "person" : "people"} viewing
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      </TooltipProvider>
    </div>
  );
}

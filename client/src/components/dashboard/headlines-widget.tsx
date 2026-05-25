import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Megaphone, ChevronRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { formatDistanceToNow } from "date-fns";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";

interface Headline {
  id: string;
  title: string;
  description?: string | null;
  status: string;
  createdAt: string;
  createdById: string;
  teamIds?: string[];
  teamStatuses?: Record<string, string>;
  createdBy?: {
    id: string;
    name: string;
  };
  teams?: {
    id: string;
    name: string;
  }[];
}

interface HeadlinesWidgetProps {
  teamId?: string;
}

export default function HeadlinesWidget({ teamId = "ALL" }: HeadlinesWidgetProps) {
  const [, navigate] = useLocation();

  const { data: headlines = [], isLoading } = useQuery<Headline[]>({
    queryKey: ["/api/headlines", { teamId }],
    queryFn: async () => {
      const url = teamId && teamId !== "ALL" 
        ? `/api/headlines?teamId=${teamId}` 
        : "/api/headlines";
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch headlines");
      return res.json();
    },
  });

  const isActiveFor = (h: Headline) => {
    if (teamId && teamId !== "ALL") {
      const s = h.teamStatuses?.[teamId];
      if (s) return s === "active";
    }
    if (h.teamStatuses && Object.keys(h.teamStatuses).length > 0) {
      return Object.values(h.teamStatuses).some(s => s === "active");
    }
    return h.status === "active";
  };

  const activeHeadlines = headlines.filter(isActiveFor).slice(0, 5);

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const handleHeadlineClick = (headlineId: string) => {
    navigate("/headlines");
  };

  if (isLoading) {
    return (
      <Card className="h-full">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-orange-500" />
            Headlines
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-start gap-3">
              <Skeleton className="h-8 w-8 rounded-full" />
              <div className="flex-1 space-y-1">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="h-full">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-orange-500" />
            Headlines
          </div>
          {activeHeadlines.length > 0 && (
            <Badge variant="secondary" className="text-xs">
              {activeHeadlines.length} active
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {activeHeadlines.length === 0 ? (
          <div className="text-center py-6 text-muted-foreground text-sm">
            <Megaphone className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p>No active headlines</p>
          </div>
        ) : (
          <div className="space-y-3">
            {activeHeadlines.map((headline) => (
              <div
                key={headline.id}
                onClick={() => handleHeadlineClick(headline.id)}
                className="flex items-start gap-3 p-2 rounded-lg hover:bg-muted/50 cursor-pointer transition-colors group"
              >
                <Avatar className="h-8 w-8 flex-shrink-0">
                  <img
                    src={`/api/avatar/${headline.createdById}`}
                    alt={headline.createdBy?.name || "User"}
                    className="h-full w-full object-cover"
                  />
                  <AvatarFallback className="text-xs bg-orange-100 text-orange-700">
                    {headline.createdBy?.name ? getInitials(headline.createdBy.name) : "?"}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate group-hover:text-orange-600 transition-colors">
                    {headline.title}
                  </p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{headline.createdBy?.name || "Unknown"}</span>
                    <span>•</span>
                    <span>{formatDistanceToNow(new Date(headline.createdAt), { addSuffix: true })}</span>
                  </div>
                  {headline.teams && headline.teams.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {headline.teams.slice(0, 2).map((team) => (
                        <Badge key={team.id} variant="outline" className="text-[10px] px-1 py-0">
                          {team.name}
                        </Badge>
                      ))}
                      {headline.teams.length > 2 && (
                        <Badge variant="outline" className="text-[10px] px-1 py-0">
                          +{headline.teams.length - 2}
                        </Badge>
                      )}
                    </div>
                  )}
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

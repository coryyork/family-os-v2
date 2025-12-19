import { useQuery } from "@tanstack/react-query";
import { useRoute } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Users, ChevronDown, ChevronUp, Eye, Edit, GitBranch, AlertTriangle } from "lucide-react";
import { useState } from "react";

interface DraftSeat {
  id: string;
  title: string;
  parentSeatId: string | null;
  assignedUser?: { id: string; name: string };
  roles?: { id: string; title: string; description?: string }[];
}

interface SharedDraftData {
  draft: {
    id: string;
    name: string;
    description?: string;
    seats: DraftSeat[];
  };
  permission: string;
}

function buildSeatTree(seats: DraftSeat[]): DraftSeat[] {
  const seatMap = new Map<string, DraftSeat & { childSeats?: DraftSeat[] }>();
  const rootSeats: DraftSeat[] = [];

  seats.forEach((seat) => {
    seatMap.set(seat.id, { ...seat, childSeats: [] });
  });

  seats.forEach((seat) => {
    const seatWithChildren = seatMap.get(seat.id)!;
    if (seat.parentSeatId && seatMap.has(seat.parentSeatId)) {
      const parent = seatMap.get(seat.parentSeatId)!;
      parent.childSeats = parent.childSeats || [];
      parent.childSeats.push(seatWithChildren);
    } else {
      rootSeats.push(seatWithChildren);
    }
  });

  return rootSeats;
}

function SeatNode({ seat, level = 0, collapsedSeats, toggleCollapse }: { 
  seat: DraftSeat & { childSeats?: DraftSeat[] }; 
  level?: number;
  collapsedSeats: Set<string>;
  toggleCollapse: (id: string) => void;
}) {
  const hasChildren = seat.childSeats && seat.childSeats.length > 0;
  const isCollapsed = collapsedSeats.has(seat.id);
  const initials = seat.assignedUser?.name
    ?.split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase() || "?";

  return (
    <div className="flex flex-col items-center">
      <Card className="w-48 text-center shadow-sm border">
        <CardHeader className="p-3 pb-1">
          <div className="flex justify-between items-start">
            <CardTitle className="text-sm font-semibold flex-1">{seat.title}</CardTitle>
            {hasChildren && (
              <button
                onClick={() => toggleCollapse(seat.id)}
                className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
              >
                {isCollapsed ? (
                  <ChevronDown className="w-3 h-3" />
                ) : (
                  <ChevronUp className="w-3 h-3" />
                )}
              </button>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-3 pt-0">
          {seat.assignedUser ? (
            <div className="flex items-center gap-2 justify-center mb-2">
              <Avatar className="w-6 h-6">
                <AvatarFallback className="text-[10px]">{initials}</AvatarFallback>
              </Avatar>
              <span className="text-xs">{seat.assignedUser.name}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 justify-center text-muted-foreground mb-2">
              <AlertTriangle className="w-4 h-4 text-yellow-500" />
              <span className="text-xs italic">Vacant</span>
            </div>
          )}
          {seat.roles && seat.roles.length > 0 && (
            <div className="space-y-1">
              {seat.roles.map((role) => (
                <div key={role.id} className="text-[10px] text-muted-foreground">
                  {role.title}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {hasChildren && !isCollapsed && (
        <>
          <div className="w-px h-3 bg-gray-300 dark:bg-gray-600"></div>
          <div className="flex gap-3">
            {seat.childSeats!.map((child, index) => (
              <div key={child.id} className="flex flex-col items-center">
                {seat.childSeats!.length > 1 && (
                  <div className={`h-3 border-gray-300 dark:border-gray-600 ${
                    index === 0 
                      ? "border-r border-t w-1/2 self-end" 
                      : index === seat.childSeats!.length - 1 
                        ? "border-l border-t w-1/2 self-start" 
                        : "border-t w-full"
                  }`}></div>
                )}
                <div className="w-px h-3 bg-gray-300 dark:bg-gray-600"></div>
                <SeatNode 
                  seat={child as DraftSeat & { childSeats?: DraftSeat[] }} 
                  level={level + 1} 
                  collapsedSeats={collapsedSeats}
                  toggleCollapse={toggleCollapse}
                />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default function SharedAccountabilityDraftPage() {
  const [, params] = useRoute("/share/accountability/:token");
  const token = params?.token;
  const [collapsedSeats, setCollapsedSeats] = useState<Set<string>>(new Set());

  const { data, isLoading, error } = useQuery<SharedDraftData>({
    queryKey: ["/api/shared/accountability", token],
    enabled: !!token,
  });

  const toggleCollapse = (seatId: string) => {
    setCollapsedSeats(prev => {
      const next = new Set(prev);
      if (next.has(seatId)) {
        next.delete(seatId);
      } else {
        next.add(seatId);
      }
      return next;
    });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading draft...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <Card className="p-8 text-center max-w-md">
          <AlertTriangle className="w-12 h-12 text-yellow-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">Draft Not Found</h2>
          <p className="text-muted-foreground">
            This shared draft link may have expired or been revoked.
          </p>
        </Card>
      </div>
    );
  }

  const seatTree = buildSeatTree(data.draft.seats);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <header className="bg-white dark:bg-gray-800 border-b p-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <GitBranch className="w-6 h-6 text-primary" />
            <div>
              <h1 className="text-xl font-bold" data-testid="shared-draft-title">{data.draft.name}</h1>
              {data.draft.description && (
                <p className="text-sm text-muted-foreground">{data.draft.description}</p>
              )}
            </div>
          </div>
          <Badge variant={data.permission === "edit" ? "default" : "secondary"}>
            {data.permission === "edit" ? (
              <><Edit className="w-3 h-3 mr-1" /> Can Edit</>
            ) : (
              <><Eye className="w-3 h-3 mr-1" /> View Only</>
            )}
          </Badge>
        </div>
      </header>

      <main className="p-6 overflow-auto">
        <div className="max-w-7xl mx-auto">
          {seatTree.length === 0 ? (
            <Card className="p-12 text-center">
              <Users className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">No Positions Yet</h3>
              <p className="text-muted-foreground">
                This draft doesn't have any positions defined yet.
              </p>
            </Card>
          ) : (
            <div className="flex justify-center overflow-x-auto py-4">
              <div className="flex gap-6">
                {seatTree.map((seat) => (
                  <SeatNode 
                    key={seat.id} 
                    seat={seat as DraftSeat & { childSeats?: DraftSeat[] }}
                    collapsedSeats={collapsedSeats}
                    toggleCollapse={toggleCollapse}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Video, Users, Globe, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useState } from "react";
import { useLocation } from "wouter";

interface RoomPresence {
  roomId: string;
  isActive: boolean;
  participants: {
    id: string;
    userName: string | null;
    userId: string | null;
    profilePhotoPath: string | null;
  }[];
}

interface Room {
  id: string;
  name: string;
  dailyRoomName: string;
  isPersonal: boolean;
  teamId: string | null;
  createdBy: string;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export default function WorldAtWork() {
  const [isOpen, setIsOpen] = useState(true);
  const [, navigate] = useLocation();

  const { data: presence = [], isLoading: presenceLoading } = useQuery<RoomPresence[]>({
    queryKey: ["/api/rooms/presence"],
    refetchInterval: 10000,
  });

  const { data: rooms = [] } = useQuery<Room[]>({
    queryKey: ["/api/rooms"],
  });

  const activeRooms = presence.filter((p) => p.isActive && p.participants.length > 0);
  const totalActiveUsers = activeRooms.reduce((acc, room) => acc + room.participants.length, 0);

  const getRoomName = (roomId: string) => {
    const room = rooms.find((r) => r.id === roomId);
    return room?.name || "Meeting Room";
  };

  const handleRoomClick = (roomId: string) => {
    navigate(`/rooms?join=${roomId}`);
  };

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <Card className="overflow-hidden">
        <CollapsibleTrigger asChild>
          <CardHeader className="cursor-pointer hover:bg-muted/50 transition-colors pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe className="h-5 w-5 text-primary" />
                <CardTitle className="text-lg">World at Work</CardTitle>
                {totalActiveUsers > 0 && (
                  <Badge variant="secondary" className="ml-2 bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                    <span className="relative flex h-2 w-2 mr-1.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                    </span>
                    {totalActiveUsers} Active
                  </Badge>
                )}
              </div>
              {isOpen ? (
                <ChevronUp className="h-4 w-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              )}
            </div>
          </CardHeader>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="pt-0">
            {presenceLoading ? (
              <div className="flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
              </div>
            ) : activeRooms.length === 0 ? (
              <div className="text-center py-6 text-muted-foreground">
                <Users className="h-10 w-10 mx-auto mb-2 opacity-40" />
                <p className="text-sm">No one is in a meeting right now</p>
                <p className="text-xs mt-1">Team members will appear here when they join a room</p>
              </div>
            ) : (
              <div className="space-y-4">
                {activeRooms.map((room) => (
                  <div
                    key={room.roomId}
                    className="p-3 rounded-lg border bg-card hover:bg-muted/50 transition-colors cursor-pointer"
                    onClick={() => handleRoomClick(room.roomId)}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <Video className="h-4 w-4 text-green-500" />
                      <span className="font-medium text-sm">{getRoomName(room.roomId)}</span>
                      <Badge variant="outline" className="ml-auto text-xs">
                        {room.participants.length} in room
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {room.participants.map((participant) => (
                        <div
                          key={participant.id}
                          className="flex items-center gap-2 bg-muted/50 rounded-full pl-1 pr-3 py-1"
                        >
                          <Avatar className="h-6 w-6 ring-2 ring-green-500/50">
                            {participant.profilePhotoPath ? (
                              <AvatarImage src={participant.profilePhotoPath} alt={participant.userName || ""} />
                            ) : null}
                            <AvatarFallback className="text-xs bg-primary/10">
                              {participant.userName ? getInitials(participant.userName) : "?"}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-xs font-medium">{participant.userName || "Guest"}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}

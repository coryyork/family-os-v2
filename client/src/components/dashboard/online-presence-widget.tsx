import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { usePresence } from "@/hooks/use-presence";
import { Users, Circle, MapPin, ShieldAlert } from "lucide-react";
import type { User } from "@shared/schema";

export default function OnlinePresenceWidget() {
  const { onlineUsers } = usePresence();
  
  const { data: companyUsers = [] } = useQuery<User[]>({
    queryKey: ["/api/companies/users"],
  });

  const onlineUsersList = companyUsers.filter(user => onlineUsers.has(user.id));
  const onlineCount = onlineUsersList.length;

  const getInitials = (user: User) => {
    if (user.name) {
      const parts = user.name.split(' ');
      if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
      }
      return user.name.slice(0, 2).toUpperCase();
    }
    if (user.username) {
      return user.username.slice(0, 2).toUpperCase();
    }
    return "??";
  };

  const getDisplayName = (user: User) => {
    return user.name || user.username || "Unknown";
  };
  
  const getFirstName = (user: User) => {
    if (user.name) {
      return user.name.split(' ')[0];
    }
    return user.username?.split('@')[0] || "User";
  };

  return (
    <Card className="h-full">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Users className="h-4 w-4" />
          Online Now
          <span className="ml-auto bg-green-500 text-white text-xs px-2 py-0.5 rounded-full">
            {onlineCount}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {onlineCount === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">
            No one else is online right now
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {onlineUsersList.map(user => (
              <div
                key={user.id}
                className="flex flex-col items-center gap-1 p-2 rounded-lg hover:bg-muted/50 transition-colors"
                title={`${getDisplayName(user)}${user.currentCity === 'NO_PERMISSION' ? ' - Location permission denied' : user.currentCity ? ` - ${user.currentCity}${user.currentCountry ? `, ${user.currentCountry}` : ''}` : ''}`}
              >
                <div className="relative">
                  <Avatar className="h-10 w-10 border-2 border-green-500">
                    <AvatarImage 
                      src={user.profilePhotoPath || `/api/avatar/${user.id}`} 
                      alt={getDisplayName(user)} 
                    />
                    <AvatarFallback className="text-xs bg-primary/10">
                      {getInitials(user)}
                    </AvatarFallback>
                  </Avatar>
                  <Circle className="absolute -bottom-0.5 -right-0.5 h-3 w-3 fill-green-500 text-green-500" />
                </div>
                <span className="text-xs text-center max-w-[70px] truncate font-medium">
                  {getFirstName(user)}
                </span>
                {user.currentCity === 'NO_PERMISSION' ? (
                  <span className="text-[10px] text-red-500 font-semibold flex items-center gap-0.5">
                    <ShieldAlert className="h-2.5 w-2.5 shrink-0" />
                    No Permission
                  </span>
                ) : (user.currentCity || user.currentCountry) ? (
                  <span className="text-[10px] text-muted-foreground flex items-center gap-0.5 max-w-[90px] truncate">
                    <MapPin className="h-2.5 w-2.5 shrink-0" />
                    {user.currentCity}{user.currentCountry ? `, ${user.currentCountry}` : ''}
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

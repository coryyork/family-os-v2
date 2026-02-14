import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { User } from "@shared/schema";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Map } from "lucide-react";

interface UserLocationsMapProps {
  users: User[];
  onlineUsers: Set<number>;
}

function getUserInitials(name: string): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}

function escapeHtml(str: string): string {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function parseCoord(val: string | null | undefined): number | null {
  if (val == null || val === '') return null;
  const num = parseFloat(val);
  return isFinite(num) ? num : null;
}

export default function UserLocationsMap({ users, onlineUsers }: UserLocationsMapProps) {
  const usersWithLocation = users.filter(
    u => u.geoLatitude != null && u.geoLatitude !== '' && u.geoLongitude != null && u.geoLongitude !== '' && u.currentCity !== 'NO_PERMISSION'
  );

  const validUsers = usersWithLocation.filter(u => {
    const lat = parseCoord(u.geoLatitude);
    const lng = parseCoord(u.geoLongitude);
    return lat !== null && lng !== null;
  });

  if (validUsers.length === 0) return null;

  const createUserIcon = (u: User) => {
    const borderColor = onlineUsers.has(u.id) ? '#22c55e' : '#9ca3af';
    const initials = escapeHtml(getUserInitials(u.name));
    return L.divIcon({
      className: 'custom-user-marker',
      html: `<div style="width:40px;height:40px;border-radius:50%;border:3px solid ${borderColor};overflow:hidden;background:#e5e7eb;box-shadow:0 2px 8px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:600;color:#374151;position:relative;">
        <img src="/api/avatar/${encodeURIComponent(String(u.id))}" style="width:100%;height:100%;object-fit:cover;position:absolute;top:0;left:0;" />
        <span style="position:relative;z-index:0;">${initials}</span>
      </div>`,
      iconSize: [40, 40],
      iconAnchor: [20, 20],
      popupAnchor: [0, -24],
    });
  };

  const bounds = validUsers.map(u => [
    parseFloat(u.geoLatitude!), parseFloat(u.geoLongitude!)
  ] as [number, number]);

  return (
    <Card className="mb-4">
      <CardHeader className="pb-3">
        <div className="flex items-center space-x-2">
          <Map className="h-5 w-5 text-primary" />
          <CardTitle className="text-lg">Team Locations</CardTitle>
        </div>
        <CardDescription>
          {validUsers.length} user{validUsers.length !== 1 ? 's' : ''} with known locations
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div style={{ height: '400px', borderRadius: '8px', overflow: 'hidden' }}>
          <MapContainer
            bounds={bounds.length > 1 ? L.latLngBounds(bounds) : undefined}
            center={bounds.length === 1 ? bounds[0] : [20, 0]}
            zoom={bounds.length === 1 ? 10 : 2}
            style={{ height: '100%', width: '100%' }}
            scrollWheelZoom={true}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {validUsers.map(u => (
              <Marker
                key={u.id}
                position={[parseFloat(u.geoLatitude!), parseFloat(u.geoLongitude!)]}
                icon={createUserIcon(u)}
              >
                <Popup>
                  <div style={{ textAlign: 'center', minWidth: '120px' }}>
                    <strong>{u.name}</strong>
                    <br />
                    <span style={{ fontSize: '12px', color: '#666' }}>
                      {u.currentCity}{u.currentCountry ? `, ${u.currentCountry}` : ''}
                    </span>
                    <br />
                    <span style={{ 
                      fontSize: '11px', 
                      color: onlineUsers.has(u.id) ? '#22c55e' : '#9ca3af',
                      fontWeight: 600
                    }}>
                      {onlineUsers.has(u.id) ? 'Online' : 'Offline'}
                    </span>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      </CardContent>
    </Card>
  );
}

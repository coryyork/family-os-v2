import { useState, useCallback, useMemo, useEffect, useRef } from "react";
import { GoogleMap, useJsApiLoader, Marker, InfoWindow } from "@react-google-maps/api";
import { useQuery } from "@tanstack/react-query";
import { User } from "@shared/schema";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Map, Loader2 } from "lucide-react";

interface UserLocationsMapProps {
  users: User[];
  onlineUsers: Set<number>;
}

function parseCoord(val: string | null | undefined): number | null {
  if (val == null || val === '') return null;
  const num = parseFloat(val);
  return isFinite(num) ? num : null;
}

function getValidUsers(users: User[]) {
  return users.filter(u => {
    if (u.currentCity === 'NO_PERMISSION') return false;
    const lat = parseCoord(u.geoLatitude);
    const lng = parseCoord(u.geoLongitude);
    return lat !== null && lng !== null;
  });
}

const containerStyle = {
  width: '100%',
  height: '400px',
  borderRadius: '8px',
};

const MARKER_SIZE = 44;
const BORDER_WIDTH = 3;

const INITIALS_COLORS = [
  '#6366f1', '#8b5cf6', '#ec4899', '#ef4444', '#f97316',
  '#eab308', '#22c55e', '#14b8a6', '#06b6d4', '#3b82f6',
];

function getInitialsColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return INITIALS_COLORS[Math.abs(hash) % INITIALS_COLORS.length];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return (parts[0]?.[0] || '?').toUpperCase();
}

function drawInitialsFallback(ctx: CanvasRenderingContext2D, name: string, center: number, innerRadius: number) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(center, center, innerRadius, 0, Math.PI * 2);
  ctx.fillStyle = getInitialsColor(name);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.round(innerRadius * 0.9)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(getInitials(name), center, center + 1);
  ctx.restore();
}

function createCircularMarkerIcon(avatarUrl: string, isOnline: boolean, userName: string): Promise<string> {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    canvas.width = MARKER_SIZE;
    canvas.height = MARKER_SIZE;
    const ctx = canvas.getContext('2d')!;
    const center = MARKER_SIZE / 2;
    const outerRadius = MARKER_SIZE / 2;
    const innerRadius = outerRadius - BORDER_WIDTH;

    ctx.beginPath();
    ctx.arc(center, center, outerRadius, 0, Math.PI * 2);
    ctx.fillStyle = isOnline ? '#22c55e' : '#9ca3af';
    ctx.fill();

    fetch(avatarUrl, { credentials: 'include' })
      .then(res => {
        if (!res.ok) throw new Error('Avatar fetch failed');
        return res.blob();
      })
      .then(blob => {
        const objectUrl = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          ctx.save();
          ctx.beginPath();
          ctx.arc(center, center, innerRadius, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(img, BORDER_WIDTH, BORDER_WIDTH, innerRadius * 2, innerRadius * 2);
          ctx.restore();
          URL.revokeObjectURL(objectUrl);
          resolve(canvas.toDataURL());
        };
        img.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          drawInitialsFallback(ctx, userName, center, innerRadius);
          resolve(canvas.toDataURL());
        };
        img.src = objectUrl;
      })
      .catch(() => {
        drawInitialsFallback(ctx, userName, center, innerRadius);
        resolve(canvas.toDataURL());
      });
  });
}

function createSyncInitialsIcon(userName: string, isOnline: boolean): string {
  const canvas = document.createElement('canvas');
  canvas.width = MARKER_SIZE;
  canvas.height = MARKER_SIZE;
  const ctx = canvas.getContext('2d')!;
  const center = MARKER_SIZE / 2;
  const outerRadius = MARKER_SIZE / 2;
  const innerRadius = outerRadius - BORDER_WIDTH;

  ctx.beginPath();
  ctx.arc(center, center, outerRadius, 0, Math.PI * 2);
  ctx.fillStyle = isOnline ? '#22c55e' : '#9ca3af';
  ctx.fill();

  drawInitialsFallback(ctx, userName, center, innerRadius);
  return canvas.toDataURL();
}

function useCircularMarkerIcons(users: User[], onlineUsers: Set<number>) {
  const initialsIcons = useMemo(() => {
    const map: Record<string, string> = {};
    for (const u of users) {
      map[String(u.id)] = createSyncInitialsIcon(u.name, onlineUsers.has(u.id));
    }
    return map;
  }, [users, onlineUsers]);

  const [icons, setIcons] = useState<Record<string, string>>({});
  const prevKeyRef = useRef<string>('');

  const cacheKey = users.map(u => `${u.id}:${onlineUsers.has(u.id)}`).join(',');

  useEffect(() => {
    if (cacheKey === prevKeyRef.current) return;
    prevKeyRef.current = cacheKey;

    let cancelled = false;
    Promise.all(
      users.map(async (u) => {
        const url = `/api/avatar/${encodeURIComponent(String(u.id))}`;
        const dataUrl = await createCircularMarkerIcon(url, onlineUsers.has(u.id), u.name);
        return [String(u.id), dataUrl] as [string, string];
      })
    ).then((entries) => {
      if (!cancelled) {
        setIcons(Object.fromEntries(entries));
      }
    });
    return () => { cancelled = true; };
  }, [cacheKey, users, onlineUsers]);

  const merged = useMemo(() => {
    const result: Record<string, string> = { ...initialsIcons };
    for (const [key, val] of Object.entries(icons)) {
      if (val) result[key] = val;
    }
    return result;
  }, [initialsIcons, icons]);

  return merged;
}

function GoogleMapInner({ users, onlineUsers, apiKey }: UserLocationsMapProps & { apiKey: string }) {
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: apiKey,
  });

  const validUsers = useMemo(() => getValidUsers(users), [users]);
  const markerIcons = useCircularMarkerIcons(validUsers, onlineUsers);

  const center = useMemo(() => {
    if (validUsers.length === 0) return { lat: 20, lng: 0 };
    if (validUsers.length === 1) {
      return {
        lat: parseFloat(validUsers[0].geoLatitude!),
        lng: parseFloat(validUsers[0].geoLongitude!),
      };
    }
    const avgLat = validUsers.reduce((sum, u) => sum + parseFloat(u.geoLatitude!), 0) / validUsers.length;
    const avgLng = validUsers.reduce((sum, u) => sum + parseFloat(u.geoLongitude!), 0) / validUsers.length;
    return { lat: avgLat, lng: avgLng };
  }, [validUsers]);

  const onMapLoad = useCallback((map: google.maps.Map) => {
    if (validUsers.length > 1) {
      const bounds = new google.maps.LatLngBounds();
      validUsers.forEach(u => {
        bounds.extend({
          lat: parseFloat(u.geoLatitude!),
          lng: parseFloat(u.geoLongitude!),
        });
      });
      map.fitBounds(bounds, 50);
    }
  }, [validUsers]);

  if (loadError) {
    return (
      <div className="text-center text-sm text-muted-foreground py-8">
        Map could not be loaded. Please check the Google Maps API key configuration.
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div className="flex items-center justify-center" style={{ height: '400px' }}>
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <GoogleMap
      mapContainerStyle={containerStyle}
      center={center}
      zoom={validUsers.length === 1 ? 10 : 2}
      onLoad={onMapLoad}
      options={{
        disableDefaultUI: false,
        zoomControl: true,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
      }}
    >
      {validUsers.map(u => {
        const iconUrl = markerIcons[String(u.id)];
        return (
          <Marker
            key={u.id}
            position={{
              lat: parseFloat(u.geoLatitude!),
              lng: parseFloat(u.geoLongitude!),
            }}
            onClick={() => setSelectedUser(u)}
            icon={iconUrl ? {
              url: iconUrl,
              scaledSize: new google.maps.Size(MARKER_SIZE, MARKER_SIZE),
              anchor: new google.maps.Point(MARKER_SIZE / 2, MARKER_SIZE / 2),
            } : undefined}
          />
        );
      })}

      {selectedUser && (
        <InfoWindow
          position={{
            lat: parseFloat(selectedUser.geoLatitude!),
            lng: parseFloat(selectedUser.geoLongitude!),
          }}
          onCloseClick={() => setSelectedUser(null)}
        >
          <div style={{ textAlign: 'center', minWidth: '120px', padding: '4px' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '6px' }}>
              <div style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                border: `3px solid ${onlineUsers.has(selectedUser.id) ? '#22c55e' : '#9ca3af'}`,
                overflow: 'hidden',
                background: '#e5e7eb',
              }}>
                <img
                  src={`/api/avatar/${encodeURIComponent(String(selectedUser.id))}`}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  alt={selectedUser.name}
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none';
                  }}
                />
              </div>
            </div>
            <strong style={{ fontSize: '14px' }}>{selectedUser.name}</strong>
            <br />
            <span style={{ fontSize: '12px', color: '#666' }}>
              {selectedUser.currentCity}{selectedUser.currentCountry ? `, ${selectedUser.currentCountry}` : ''}
            </span>
            <br />
            <span style={{
              fontSize: '11px',
              color: onlineUsers.has(selectedUser.id) ? '#22c55e' : '#9ca3af',
              fontWeight: 600,
            }}>
              {onlineUsers.has(selectedUser.id) ? 'Online' : 'Offline'}
            </span>
          </div>
        </InfoWindow>
      )}
    </GoogleMap>
  );
}

export default function UserLocationsMap({ users, onlineUsers }: UserLocationsMapProps) {
  const { data: configData, isLoading: configLoading, isError: configError } = useQuery<{ apiKey: string }>({
    queryKey: ["/api/config/google-maps-key"],
  });

  const validUsers = useMemo(() => getValidUsers(users), [users]);

  if (validUsers.length === 0) return null;

  const apiKey = configData?.apiKey;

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
        {configError ? (
          <div className="text-center text-sm text-muted-foreground py-8">
            Map could not be loaded. Please check the Google Maps API key configuration.
          </div>
        ) : configLoading || !apiKey ? (
          <div className="flex items-center justify-center" style={{ height: '400px' }}>
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <GoogleMapInner users={users} onlineUsers={onlineUsers} apiKey={apiKey} />
        )}
      </CardContent>
    </Card>
  );
}

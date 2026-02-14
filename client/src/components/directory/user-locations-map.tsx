import { useState, useCallback, useMemo } from "react";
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

const containerStyle = {
  width: '100%',
  height: '400px',
  borderRadius: '8px',
};

export default function UserLocationsMap({ users, onlineUsers }: UserLocationsMapProps) {
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  const { data: configData, isError: configError } = useQuery<{ apiKey: string }>({
    queryKey: ["/api/config/google-maps-key"],
  });

  const apiKey = configData?.apiKey || "";

  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: apiKey,
  });

  const validUsers = useMemo(() => {
    return users.filter(u => {
      if (u.currentCity === 'NO_PERMISSION') return false;
      const lat = parseCoord(u.geoLatitude);
      const lng = parseCoord(u.geoLongitude);
      return lat !== null && lng !== null;
    });
  }, [users]);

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

  if (validUsers.length === 0) return null;

  if (configError || loadError) {
    return (
      <Card className="mb-4">
        <CardHeader className="pb-3">
          <div className="flex items-center space-x-2">
            <Map className="h-5 w-5 text-primary" />
            <CardTitle className="text-lg">Team Locations</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="text-center text-sm text-muted-foreground py-8">
            Map could not be loaded. Please check the Google Maps API key configuration.
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!apiKey) {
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
          <div className="flex items-center justify-center" style={{ height: '400px' }}>
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    );
  }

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
        {!isLoaded ? (
          <div className="flex items-center justify-center" style={{ height: '400px' }}>
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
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
            {validUsers.map(u => (
              <Marker
                key={u.id}
                position={{
                  lat: parseFloat(u.geoLatitude!),
                  lng: parseFloat(u.geoLongitude!),
                }}
                onClick={() => setSelectedUser(u)}
                icon={{
                  url: `/api/avatar/${encodeURIComponent(String(u.id))}`,
                  scaledSize: new google.maps.Size(40, 40),
                }}
              />
            ))}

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
        )}
      </CardContent>
    </Card>
  );
}

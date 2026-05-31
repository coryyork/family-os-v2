import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { queryClient } from '@/lib/queryClient';

interface PresenceUpdate {
  type: 'presence_update';
  userId: string;
  isOnline: boolean;
  timestamp: string;
}

interface InitialPresence {
  type: 'initial_presence';
  onlineUsers: string[];
  timestamp: string;
}

interface CacheInvalidateMessage {
  type: 'cache_invalidate';
  queryKeys: string[];
  metadata: {
    userId: string;
    action: string;
    entityType: string;
    entityId: string;
  };
  timestamp: string;
}

interface ZeroPresenceMessage {
  type: 'zero_presence';
  sessionId: string;
  isPresent: boolean;
  state: 'idle' | 'listening' | 'thinking' | 'suggesting';
  hasSuggestions?: boolean;
  timestamp: string;
}

interface AISuggestionMessage {
  type: 'ai_suggestion';
  sessionId: string;
  suggestion: {
    id: string;
    type: string;
    title: string;
    description?: string;
  };
  timestamp: string;
}

export interface ZeroPresenceState {
  isPresent: boolean;
  state: 'idle' | 'listening' | 'thinking' | 'suggesting';
  hasSuggestions: boolean;
}

export type ViewableEntityType = 'goal' | 'issue' | 'todo';

export interface EntityViewer {
  userId: string;
  name: string;
  profileImage: string | null;
}

interface EntityViewersMessage {
  type: 'entity_viewers';
  entityType: string;
  entityId: string;
  viewers: EntityViewer[];
  timestamp: string;
}

interface WatchableEntity {
  type: ViewableEntityType;
  id: string;
}

interface UsePresenceOptions {
  /** When set, registers the current user as actively viewing this entity. */
  viewingEntity?: { type: ViewableEntityType; id: string } | null;
  /**
   * When set, subscribes to viewer counts for these entities WITHOUT registering
   * the current user as a viewer. Used by list pages to surface who's looking at
   * each row. Results are exposed via `entityViewersMap`.
   */
  watchingEntities?: WatchableEntity[] | null;
}

interface UsePresenceReturn {
  onlineUsers: Set<string>;
  connect: () => void;
  disconnect: () => void;
  isConnected: boolean;
  zeroPresence: Map<string, ZeroPresenceState>;
  /** Other users currently viewing the entity passed via options (excludes self). */
  entityViewers: EntityViewer[];
  /**
   * Viewers for each entity passed via `watchingEntities`, keyed by `${type}:${id}`
   * (excludes self). Empty/absent entries mean no other viewers.
   */
  entityViewersMap: Map<string, EntityViewer[]>;
}

export function usePresence(options?: UsePresenceOptions): UsePresenceReturn {
  const { user } = useAuth();
  const viewingEntity = options?.viewingEntity ?? null;
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());
  const [zeroPresence, setZeroPresence] = useState<Map<string, ZeroPresenceState>>(new Map());
  const [isConnected, setIsConnected] = useState(false);
  const [entityViewers, setEntityViewers] = useState<EntityViewer[]>([]);
  const [entityViewersMap, setEntityViewersMap] = useState<Map<string, EntityViewer[]>>(new Map());
  const wsRef = useRef<WebSocket | null>(null);
  const viewingEntityRef = useRef<{ type: ViewableEntityType; id: string } | null>(viewingEntity);
  const watchingEntitiesRef = useRef<WatchableEntity[]>(options?.watchingEntities ?? []);
  const userIdRef = useRef<string | undefined>(user?.id);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const heartbeatIntervalRef = useRef<number | null>(null);
  const geoRetryIntervalRef = useRef<number | null>(null);
  const geoGrantedRef = useRef<boolean>(false);
  const lastPongRef = useRef<number>(Date.now());
  const lastUserActivityRef = useRef<number>(Date.now());
  const isUserActiveRef = useRef<boolean>(true);

  const getViewerIdentity = () => {
    const name = user?.name || user?.username || 'Unknown';
    const profileImage = user?.profilePhotoPath || null;
    return { name, profileImage };
  };

  const sendStartViewing = () => {
    const entity = viewingEntityRef.current;
    const ws = wsRef.current;
    if (!entity || !ws || ws.readyState !== WebSocket.OPEN) return;
    const { name, profileImage } = getViewerIdentity();
    ws.send(JSON.stringify({
      type: 'start_viewing',
      entityType: entity.type,
      entityId: entity.id,
      name,
      profileImage,
    }));
  };

  const sendStopViewing = (entity: { type: ViewableEntityType; id: string }) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({
      type: 'stop_viewing',
      entityType: entity.type,
      entityId: entity.id,
    }));
  };

  const sendWatchEntities = () => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const entities = watchingEntitiesRef.current.map((e) => ({
      entityType: e.type,
      entityId: e.id,
    }));
    ws.send(JSON.stringify({ type: 'watch_entities', entities }));
  };

  const connect = async () => {
    if (!user?.id || !user?.companyId || wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    // iOS PWA CRITICAL FIX: Detect standalone mode and force production URLs
    const isStandalone = (navigator as any).standalone || 
                        window.matchMedia('(display-mode: standalone)').matches;
    const isSecureContext = window.isSecureContext;
    
    // Build production-safe WebSocket URL
    let wsUrl: string;
    
    if (isStandalone && window.location.host.includes('localhost')) {
      // iOS PWA reporting localhost - fetch correct URL from server
      console.log("🍎 [PRESENCE-iOS] Detected iOS PWA, fetching WebSocket config from server...");
      
      try {
        const response = await fetch('/api/ws-config', { credentials: 'include' });
        if (response.ok) {
          const wsConfig = await response.json();
          
          // Normalize URL and enforce correct path
          let baseUrl = wsConfig.presenceUrl;
          const urlObj = new URL(baseUrl || `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws`);
          
          // Force correct path if missing or incorrect
          if (!urlObj.pathname || urlObj.pathname === '/') {
            urlObj.pathname = '/ws';
          }
          
          // Add query parameters
          urlObj.searchParams.set('userId', user.id);
          urlObj.searchParams.set('companyId', user.companyId);
          
          wsUrl = urlObj.toString();
          console.log("🍎 [PRESENCE-iOS] Normalized URL:", wsUrl);
        } else {
          console.error("🍎 [PRESENCE-iOS] Failed to fetch WebSocket config:", response.status);
          return; // Can't connect without URL
        }
      } catch (error) {
        console.error("🍎 [PRESENCE-iOS] Failed to fetch WebSocket config:", error);
        return; // Can't connect without URL
      }
    } else {
      // Standard URL construction with production safety
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      let host = window.location.host;
      
      // Handle edge cases in host detection
      if (!host || host === 'undefined' || host.includes(':undefined')) {
        console.warn("⚠️ [PRESENCE] Invalid host detected, reconstructing");
        const hostname = window.location.hostname || 'localhost';
        const port = window.location.port || (protocol === 'wss:' ? '' : '5000');
        host = port ? `${hostname}:${port}` : hostname;
      }
      
      // Construct URL with proper path normalization
      const urlObj = new URL(`${protocol}//${host}`);
      urlObj.pathname = '/ws';
      urlObj.searchParams.set('userId', user.id);
      urlObj.searchParams.set('companyId', user.companyId);
      wsUrl = urlObj.toString();
    }
    
    // Final path validation
    const finalUrlObj = new URL(wsUrl);
    if (!finalUrlObj.pathname || finalUrlObj.pathname === '/') {
      finalUrlObj.pathname = '/ws';
      wsUrl = finalUrlObj.toString();
      console.log("🔧 [PRESENCE] Enforced correct path:", wsUrl);
    }
    
    // iOS mobile debugging telemetry
    console.log("🔗 [PRESENCE] iOS Mobile Diagnostics:", {
      isStandalone,
      isSecureContext,
      userAgent: navigator.userAgent.includes('iPhone') || navigator.userAgent.includes('iPad'),
      protocol: window.location.protocol,
      hostname: window.location.hostname,
      host: window.location.host,
      origin: window.location.origin,
      finalUrl: wsUrl,
      finalPath: finalUrlObj.pathname,
      timestamp: new Date().toISOString()
    });
    
    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('WebSocket connected for presence tracking');
        setIsConnected(true);
        lastPongRef.current = Date.now();

        // Re-announce entity viewing on (re)connect so the server's in-memory
        // viewer set is restored after a dropped connection.
        sendStartViewing();
        // Re-subscribe to watched entities (list pages) after a reconnect.
        sendWatchEntities();
        
        // Clear any existing reconnect timeout
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
          reconnectTimeoutRef.current = null;
        }
        
        const GEO_CACHE_KEY = 'geo_location_cache';
        const GEO_CACHE_DURATION = 24 * 60 * 60 * 1000;

        const getCachedLocation = () => {
          try {
            const cached = localStorage.getItem(GEO_CACHE_KEY);
            if (!cached) return null;
            const parsed = JSON.parse(cached);
            if (Date.now() - parsed.timestamp < GEO_CACHE_DURATION) {
              return parsed;
            }
            localStorage.removeItem(GEO_CACHE_KEY);
          } catch {}
          return null;
        };

        const setCachedLocation = (city: string, country: string, latitude: string, longitude: string) => {
          try {
            localStorage.setItem(GEO_CACHE_KEY, JSON.stringify({ city, country, latitude, longitude, timestamp: Date.now() }));
          } catch {}
        };

        const sendNoPermission = () => {
          const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'geo_permission_denied', timezone, timestamp: Date.now() }));
          }
        };

        const fetchAndSendLocation = () => {
          const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
          navigator.geolocation.getCurrentPosition(
            async (position) => {
              geoGrantedRef.current = true;
              if (geoRetryIntervalRef.current) {
                clearInterval(geoRetryIntervalRef.current);
                geoRetryIntervalRef.current = null;
              }

              const { latitude, longitude } = position.coords;
              console.log(`📍 [GEO] Got coordinates: ${latitude}, ${longitude}`);

              try {
                const response = await fetch(
                  `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json&zoom=10`,
                  { headers: { 'Accept-Language': 'en' } }
                );
                const data = await response.json();
                const city = data.address?.city || data.address?.town || data.address?.village || data.address?.municipality || data.address?.county || '';
                const country = data.address?.country || '';

                console.log(`📍 [GEO] Reverse geocoded: ${city}, ${country}`);

                if (city || country) {
                  setCachedLocation(city, country, latitude.toString(), longitude.toString());
                  if (ws.readyState === WebSocket.OPEN) {
                    ws.send(JSON.stringify({
                      type: 'geo_location_update',
                      city, country,
                      latitude: latitude.toString(),
                      longitude: longitude.toString(),
                      timezone,
                      userAgent: navigator.userAgent,
                      timestamp: Date.now()
                    }));
                  }
                } else {
                  setCachedLocation('', '', latitude.toString(), longitude.toString());
                  if (ws.readyState === WebSocket.OPEN) {
                    ws.send(JSON.stringify({ type: 'timezone_update', timezone, userAgent: navigator.userAgent, timestamp: Date.now() }));
                  }
                }
              } catch (geoError) {
                console.warn('📍 [GEO] Reverse geocoding failed, caching coords and falling back to timezone:', geoError);
                setCachedLocation('', '', latitude.toString(), longitude.toString());
                if (ws.readyState === WebSocket.OPEN) {
                  ws.send(JSON.stringify({ type: 'timezone_update', timezone, userAgent: navigator.userAgent, timestamp: Date.now() }));
                }
              }
            },
            (error) => {
              console.warn('📍 [GEO] Geolocation denied/failed:', error.message);
              sendNoPermission();
              startGeoRetry();
            },
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
          );
        };

        const startGeoRetry = () => {
          if (!geoRetryIntervalRef.current) {
            geoRetryIntervalRef.current = window.setInterval(() => {
              if (geoGrantedRef.current) return;
              console.log('📍 [GEO] Retrying geolocation request...');
              initGeolocation();
            }, 5 * 60 * 1000);
          }
        };

        const initGeolocation = async () => {
          if (!navigator.geolocation) {
            sendNoPermission();
            startGeoRetry();
            return;
          }

          const cached = getCachedLocation();
          if (cached) {
            geoGrantedRef.current = true;
            const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
            if (cached.city || cached.country) {
              console.log(`📍 [GEO] Using cached location: ${cached.city}, ${cached.country}`);
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({
                  type: 'geo_location_update',
                  city: cached.city,
                  country: cached.country,
                  latitude: cached.latitude,
                  longitude: cached.longitude,
                  timezone,
                  userAgent: navigator.userAgent,
                  timestamp: Date.now()
                }));
              }
            } else {
              console.log(`📍 [GEO] Using cached permission (no city/country), sending timezone`);
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'timezone_update', timezone, userAgent: navigator.userAgent, timestamp: Date.now() }));
              }
            }
            return;
          }

          try {
            const permResult = await navigator.permissions.query({ name: 'geolocation' });
            if (permResult.state === 'granted') {
              fetchAndSendLocation();
            } else {
              sendNoPermission();
              startGeoRetry();
              if (permResult.state === 'prompt') {
                fetchAndSendLocation();
              }
            }
          } catch {
            fetchAndSendLocation();
          }
        };

        try {
          // Super admins who have opted out of location sharing skip geo capture entirely
          if (user?.shareLocation === false) {
            const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'timezone_update', timezone, userAgent: navigator.userAgent, timestamp: Date.now() }));
            }
          } else {
            initGeolocation();
          }
        } catch (error) {
          console.error('Failed to detect location:', error);
        }
        
        heartbeatIntervalRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            const now = Date.now();
            const isActive = (now - lastUserActivityRef.current) < 5 * 60 * 1000;
            
            if (isActive !== isUserActiveRef.current) {
              isUserActiveRef.current = isActive;
            }
            
            ws.send(JSON.stringify({ type: 'ping', timestamp: now, isActive }));
            
            if (now - lastPongRef.current > 35000) {
              console.warn('🔔 [PRESENCE] Heartbeat timeout, reconnecting...');
              ws.close(1000, 'Heartbeat timeout');
            }
          }
        }, 25000);
      };

      ws.onmessage = (event) => {
        try {
          const data: PresenceUpdate | InitialPresence | CacheInvalidateMessage | ZeroPresenceMessage | AISuggestionMessage | EntityViewersMessage | { type: 'pong' } = JSON.parse(event.data);
          
          if (data.type === 'entity_viewers') {
            const viewersData = data as EntityViewersMessage;
            const filtered = viewersData.viewers.filter((v) => v.userId !== userIdRef.current);
            const current = viewingEntityRef.current;
            if (current && viewersData.entityType === current.type && viewersData.entityId === current.id) {
              setEntityViewers(filtered);
            }
            // Update the watched-entity map (list pages) when this entity is watched.
            const isWatched = watchingEntitiesRef.current.some(
              (e) => e.type === viewersData.entityType && e.id === viewersData.entityId
            );
            if (isWatched) {
              const mapKey = `${viewersData.entityType}:${viewersData.entityId}`;
              setEntityViewersMap((prev) => {
                const next = new Map(prev);
                if (filtered.length === 0) {
                  next.delete(mapKey);
                } else {
                  next.set(mapKey, filtered);
                }
                return next;
              });
            }
          } else if (data.type === 'pong') {
            lastPongRef.current = Date.now();
            console.log('💓 [PRESENCE] Heartbeat pong received');
          } else if (data.type === 'initial_presence') {
            // Handle initial list of online users when connecting
            const initialData = data as InitialPresence;
            console.log('📥 [PRESENCE] Received initial presence:', initialData.onlineUsers.length, 'users online');
            setOnlineUsers(new Set(initialData.onlineUsers));
          } else if (data.type === 'presence_update') {
            const presenceData = data as PresenceUpdate;
            setOnlineUsers(prev => {
              const newSet = new Set(prev);
              if (presenceData.isOnline) {
                newSet.add(presenceData.userId);
              } else {
                newSet.delete(presenceData.userId);
              }
              return newSet;
            });
          } else if (data.type === 'cache_invalidate') {
            const cacheData = data as CacheInvalidateMessage;
            console.log('🔄 [CACHE] Received cache invalidation for:', cacheData.queryKeys, 'Entity:', cacheData.metadata.entityType);
            
            // Invalidate all specified query keys
            cacheData.queryKeys.forEach(queryKey => {
              // Convert string query key to array format for TanStack Query v5
              queryClient.invalidateQueries({ queryKey: [queryKey] });
              console.log('🔄 [CACHE] Invalidated query:', queryKey);
            });
            
            // Log the successful cache invalidation
            console.log(`✅ [CACHE] Successfully invalidated ${cacheData.queryKeys.length} queries for ${cacheData.metadata.entityType} ${cacheData.metadata.action} by user ${cacheData.metadata.userId}`);
          } else if (data.type === 'presence_sync') {
            const syncData = data as InitialPresence;
            setOnlineUsers(new Set(syncData.onlineUsers));
          } else if (data.type === 'zero_presence') {
            const zeroData = data as ZeroPresenceMessage;
            console.log('🤖 [ZERO] Received Zero presence update:', zeroData);
            
            setZeroPresence(prev => {
              const newMap = new Map(prev);
              newMap.set(zeroData.sessionId, {
                isPresent: zeroData.isPresent,
                state: zeroData.state,
                hasSuggestions: zeroData.hasSuggestions || false,
              });
              return newMap;
            });
          } else if (data.type === 'ai_suggestion') {
            const suggestionData = data as AISuggestionMessage;
            console.log('💡 [ZERO] Received AI suggestion:', suggestionData.suggestion.title);
            
            // Invalidate the suggestions query for this session
            queryClient.invalidateQueries({ 
              queryKey: ['/api/meeting-sessions', suggestionData.sessionId, 'suggestions'] 
            });
          }
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };

      ws.onclose = () => {
        console.log('WebSocket disconnected');
        setIsConnected(false);
        
        if (geoRetryIntervalRef.current) {
          clearInterval(geoRetryIntervalRef.current);
          geoRetryIntervalRef.current = null;
        }
        
        if (heartbeatIntervalRef.current) {
          clearInterval(heartbeatIntervalRef.current);
          heartbeatIntervalRef.current = null;
        }
        
        // Attempt to reconnect after 3 seconds
        reconnectTimeoutRef.current = window.setTimeout(() => {
          console.log('Attempting to reconnect WebSocket...');
          connect();
        }, 3000);
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        setIsConnected(false);
      };
    } catch (error) {
      console.error('Failed to create WebSocket connection:', error);
    }
  };

  const disconnect = () => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    
    if (heartbeatIntervalRef.current) {
      clearInterval(heartbeatIntervalRef.current);
      heartbeatIntervalRef.current = null;
    }
    
    if (geoRetryIntervalRef.current) {
      clearInterval(geoRetryIntervalRef.current);
      geoRetryIntervalRef.current = null;
    }
    
    setIsConnected(false);
    setOnlineUsers(new Set());
  };

  useEffect(() => {
    const markActive = () => {
      lastUserActivityRef.current = Date.now();
      if (!isUserActiveRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
        isUserActiveRef.current = true;
        wsRef.current.send(JSON.stringify({ type: 'activity', isActive: true, timestamp: Date.now() }));
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          isUserActiveRef.current = false;
          wsRef.current.send(JSON.stringify({ type: 'activity', isActive: false, timestamp: Date.now() }));
        }
      } else {
        markActive();
      }
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'] as const;
    events.forEach(evt => window.addEventListener(evt, markActive, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      events.forEach(evt => window.removeEventListener(evt, markActive));
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Keep the current user id ref in sync for self-exclusion in the message handler.
  useEffect(() => {
    userIdRef.current = user?.id;
  }, [user?.id]);

  // Register/deregister entity viewing as the viewed entity changes.
  useEffect(() => {
    viewingEntityRef.current = viewingEntity;
    setEntityViewers([]);

    if (viewingEntity) {
      sendStartViewing();
    }

    return () => {
      if (viewingEntity) {
        sendStopViewing(viewingEntity);
      }
    };
  }, [viewingEntity?.type, viewingEntity?.id]);

  // Keep the watched-entities subscription in sync as the list changes.
  const watchingKey = (options?.watchingEntities ?? [])
    .map((e) => `${e.type}:${e.id}`)
    .sort()
    .join(',');
  useEffect(() => {
    watchingEntitiesRef.current = options?.watchingEntities ?? [];
    // Drop stale entries no longer being watched.
    setEntityViewersMap((prev) => {
      if (prev.size === 0) return prev;
      const watchedKeys = new Set(watchingEntitiesRef.current.map((e) => `${e.type}:${e.id}`));
      let changed = false;
      const next = new Map(prev);
      for (const key of Array.from(next.keys())) {
        if (!watchedKeys.has(key)) {
          next.delete(key);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    sendWatchEntities();
  }, [watchingKey]);

  // Auto-connect when user is available
  useEffect(() => {
    if (user?.id && user?.companyId) {
      connect();
    }

    return () => {
      disconnect();
    };
  }, [user?.id, user?.companyId]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, []);

  return {
    onlineUsers,
    connect,
    disconnect,
    isConnected,
    zeroPresence,
    entityViewers,
    entityViewersMap,
  };
}
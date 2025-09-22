import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { queryClient } from '@/lib/queryClient';

interface PresenceUpdate {
  type: 'presence_update';
  userId: string;
  isOnline: boolean;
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

interface UsePresenceReturn {
  onlineUsers: Set<string>;
  connect: () => void;
  disconnect: () => void;
  isConnected: boolean;
}

export function usePresence(): UsePresenceReturn {
  const { user } = useAuth();
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);

  const connect = () => {
    if (!user?.id || !user?.companyId || wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    // CRITICAL FIX: More robust URL construction for WebSocket presence connection
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    
    // Build host with proper port handling
    let host = window.location.host;
    
    // Handle various edge cases in host detection
    if (!host || host === 'undefined' || host.includes(':undefined')) {
      console.warn("⚠️ [PRESENCE] Invalid host detected, falling back to defaults");
      const hostname = window.location.hostname || 'localhost';
      const port = window.location.port || (protocol === 'wss:' ? '443' : '5000');
      host = `${hostname}:${port}`;
    }
    
    // Ensure we have the /ws path for presence WebSocket
    const params = new URLSearchParams({
      userId: user.id,
      companyId: user.companyId
    });
    const wsUrl = `${protocol}//${host}/ws?${params.toString()}`;
    
    console.log("🔗 [PRESENCE] Connecting to presence WebSocket:", wsUrl);
    console.log("🔍 [PRESENCE] Connection details:", {
      protocol: window.location.protocol,
      hostname: window.location.hostname,
      port: window.location.port,
      host: window.location.host,
      finalHost: host,
      finalUrl: wsUrl
    });
    
    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('WebSocket connected for presence tracking');
        setIsConnected(true);
        
        // Clear any existing reconnect timeout
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
          reconnectTimeoutRef.current = null;
        }
      };

      ws.onmessage = (event) => {
        try {
          const data: PresenceUpdate | CacheInvalidateMessage = JSON.parse(event.data);
          
          if (data.type === 'presence_update') {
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
          }
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };

      ws.onclose = () => {
        console.log('WebSocket disconnected');
        setIsConnected(false);
        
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
    
    setIsConnected(false);
    setOnlineUsers(new Set());
  };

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
  };
}
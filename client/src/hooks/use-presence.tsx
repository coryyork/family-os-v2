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
  const heartbeatIntervalRef = useRef<number | null>(null);
  const lastPongRef = useRef<number>(Date.now());

  const connect = () => {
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
      // iOS PWA reporting localhost in production - use environment fallback or reconstruct
      let baseUrl = import.meta.env.VITE_PUBLIC_BASE_URL;
      
      if (!baseUrl) {
        // Try to detect actual production URL from various sources
        if (document.referrer) {
          try {
            const referrerUrl = new URL(document.referrer);
            baseUrl = referrerUrl.origin;
            console.log("🍎 [PRESENCE-iOS] Using referrer for base URL:", baseUrl);
          } catch (e) {
            console.error("🍎 [PRESENCE-iOS] Failed to parse referrer:", e);
          }
        }
        
        // Check script sources for production domain
        if (!baseUrl && typeof window !== 'undefined') {
          const scripts = Array.from(document.getElementsByTagName('script'));
          for (let script of scripts) {
            if (script.src && script.src.includes('.replit.app')) {
              const scriptUrl = new URL(script.src);
              baseUrl = scriptUrl.origin;
              console.log("🍎 [PRESENCE-iOS] Detected production URL from script:", baseUrl);
              break;
            }
          }
        }
        
        if (!baseUrl) {
          console.error("🍎 [PRESENCE-iOS] Unable to determine production URL. VITE_PUBLIC_BASE_URL not set.");
          return; // Can't connect without URL
        }
      }
      
      const prodUrl = new URL('/ws', baseUrl);
      prodUrl.protocol = prodUrl.protocol === 'https:' ? 'wss:' : 'ws:';
      prodUrl.searchParams.set('userId', user.id);
      prodUrl.searchParams.set('companyId', user.companyId);
      wsUrl = prodUrl.toString();
      console.log("🍎 [PRESENCE-iOS] Using production fallback for PWA:", wsUrl);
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
      
      const params = new URLSearchParams({
        userId: user.id,
        companyId: user.companyId
      });
      wsUrl = `${protocol}//${host}/ws?${params.toString()}`;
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
      timestamp: new Date().toISOString()
    });
    
    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('WebSocket connected for presence tracking');
        setIsConnected(true);
        lastPongRef.current = Date.now();
        
        // Clear any existing reconnect timeout
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
          reconnectTimeoutRef.current = null;
        }
        
        // Start heartbeat for mobile stability (every 25 seconds)
        heartbeatIntervalRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping', timestamp: Date.now() }));
            
            // Check if we've missed a pong (timeout after 10 seconds)
            if (Date.now() - lastPongRef.current > 35000) {
              console.warn('🔔 [PRESENCE] Heartbeat timeout, reconnecting...');
              ws.close(1000, 'Heartbeat timeout');
            }
          }
        }, 25000);
      };

      ws.onmessage = (event) => {
        try {
          const data: PresenceUpdate | CacheInvalidateMessage | { type: 'pong' } = JSON.parse(event.data);
          
          if (data.type === 'pong') {
            lastPongRef.current = Date.now();
            console.log('💓 [PRESENCE] Heartbeat pong received');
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
          }
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };

      ws.onclose = () => {
        console.log('WebSocket disconnected');
        setIsConnected(false);
        
        // Clear heartbeat interval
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
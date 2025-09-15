import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/hooks/use-auth';

interface PresenceUpdate {
  type: 'presence_update';
  userId: string;
  isOnline: boolean;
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

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    // Fix for undefined port issue - ensure we have a proper host:port combination
    let host = window.location.host;
    if (host.includes(':undefined') || !host.includes(':')) {
      // Default to port 5000 for development, or use hostname without port for production
      const hostname = window.location.hostname;
      host = hostname === 'localhost' ? 'localhost:5000' : hostname;
    }
    const wsUrl = `${protocol}//${host}/ws?userId=${user.id}&companyId=${user.companyId}`;
    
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
          const data: PresenceUpdate = JSON.parse(event.data);
          
          if (data.type === 'presence_update') {
            setOnlineUsers(prev => {
              const newSet = new Set(prev);
              if (data.isOnline) {
                newSet.add(data.userId);
              } else {
                newSet.delete(data.userId);
              }
              return newSet;
            });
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
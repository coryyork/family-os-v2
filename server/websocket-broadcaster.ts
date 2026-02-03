import { WebSocket } from 'ws';

interface ConnectedUser {
  ws: WebSocket;
  userId: string;
  companyId: string;
}

interface PendingBroadcast {
  queryKeys: Set<string>;
  contexts: Array<{ userId?: string; action?: string; entityType?: string; entityId?: string }>;
  timeout: NodeJS.Timeout;
}

class WebSocketBroadcaster {
  private connectedUsers = new Map<string, ConnectedUser>();
  
  // Throttling: batch cache invalidation broadcasts per company
  private pendingBroadcasts = new Map<string, PendingBroadcast>();
  private readonly BROADCAST_DEBOUNCE_MS = 100; // Batch broadcasts within 100ms

  // Register a new WebSocket connection
  addConnection(userId: string, ws: WebSocket, companyId: string) {
    this.connectedUsers.set(userId, { ws, userId, companyId });
    console.log(`🔗 [WS] User ${userId} connected to company ${companyId}`);
  }

  // Remove a WebSocket connection
  removeConnection(userId: string) {
    this.connectedUsers.delete(userId);
    console.log(`🔌 [WS] User ${userId} disconnected`);
  }

  // Broadcast presence updates (existing functionality)
  broadcastPresenceUpdate(companyId: string, userId: string, isOnline: boolean) {
    const message = JSON.stringify({
      type: 'presence_update',
      userId,
      isOnline,
      timestamp: new Date().toISOString()
    });
    
    this.connectedUsers.forEach(({ ws, companyId: userCompanyId }) => {
      if (userCompanyId === companyId && ws.readyState === WebSocket.OPEN) {
        ws.send(message);
      }
    });
  }

  // Broadcast cache invalidation messages with throttling/batching
  // Multiple invalidations within BROADCAST_DEBOUNCE_MS are batched together
  broadcastCacheInvalidation(companyId: string, queryKeys: string[], context?: { 
    userId?: string; 
    action?: string; 
    entityType?: string; 
    entityId?: string;
  }) {
    const pending = this.pendingBroadcasts.get(companyId);
    
    if (pending) {
      // Add to existing pending broadcast
      queryKeys.forEach(key => pending.queryKeys.add(key));
      if (context) pending.contexts.push(context);
      // Don't reset timeout - let it fire on schedule
    } else {
      // Create new pending broadcast
      const newPending: PendingBroadcast = {
        queryKeys: new Set(queryKeys),
        contexts: context ? [context] : [],
        timeout: setTimeout(() => this.flushBroadcast(companyId), this.BROADCAST_DEBOUNCE_MS)
      };
      this.pendingBroadcasts.set(companyId, newPending);
    }
  }
  
  // Flush pending broadcasts for a company
  private flushBroadcast(companyId: string) {
    const pending = this.pendingBroadcasts.get(companyId);
    if (!pending) return;
    
    this.pendingBroadcasts.delete(companyId);
    
    const queryKeys = Array.from(pending.queryKeys);
    const message = JSON.stringify({
      type: 'cache_invalidate',
      queryKeys,
      timestamp: new Date().toISOString(),
      metadata: pending.contexts.length === 1 ? pending.contexts[0] : { batched: true, count: pending.contexts.length }
    });
    
    console.log(`🔄 [CACHE] Broadcasting ${queryKeys.length} cache invalidations to company ${companyId}:`, queryKeys);
    
    let messagesSent = 0;
    this.connectedUsers.forEach(({ ws, companyId: userCompanyId }) => {
      if (userCompanyId === companyId && ws.readyState === WebSocket.OPEN) {
        ws.send(message);
        messagesSent++;
      }
    });
    
    console.log(`📡 [CACHE] Sent cache invalidation to ${messagesSent} connected users`);
  }

  // Get connection count for debugging
  getConnectionCount(companyId?: string): number {
    if (companyId) {
      return Array.from(this.connectedUsers.values()).filter(user => user.companyId === companyId).length;
    }
    return this.connectedUsers.size;
  }

  // Get all connected user IDs for a company
  getConnectedUsers(companyId: string): string[] {
    return Array.from(this.connectedUsers.values())
      .filter(user => user.companyId === companyId)
      .map(user => user.userId);
  }

  // Broadcast Zero AI presence state to meeting participants
  broadcastZeroPresence(companyId: string, sessionId: string, data: {
    isPresent: boolean;
    state: 'idle' | 'listening' | 'thinking' | 'suggesting';
    hasSuggestions?: boolean;
  }) {
    const message = JSON.stringify({
      type: 'zero_presence',
      sessionId,
      ...data,
      timestamp: new Date().toISOString()
    });
    
    console.log(`🤖 [ZERO] Broadcasting Zero presence to company ${companyId}:`, data);
    
    let messagesSent = 0;
    this.connectedUsers.forEach(({ ws, companyId: userCompanyId }) => {
      if (userCompanyId === companyId && ws.readyState === WebSocket.OPEN) {
        ws.send(message);
        messagesSent++;
      }
    });
    
    console.log(`📡 [ZERO] Sent Zero presence to ${messagesSent} connected users`);
  }

  // Broadcast new AI suggestion to meeting participants
  broadcastAISuggestion(companyId: string, sessionId: string, suggestion: {
    id: string;
    type: string;
    title: string;
    description?: string;
  }) {
    const message = JSON.stringify({
      type: 'ai_suggestion',
      sessionId,
      suggestion,
      timestamp: new Date().toISOString()
    });
    
    console.log(`💡 [ZERO] Broadcasting AI suggestion to company ${companyId}`);
    
    this.connectedUsers.forEach(({ ws, companyId: userCompanyId }) => {
      if (userCompanyId === companyId && ws.readyState === WebSocket.OPEN) {
        ws.send(message);
      }
    });
  }
}

// Export singleton instance
export const webSocketBroadcaster = new WebSocketBroadcaster();
import { WebSocket } from 'ws';

interface TabConnection {
  ws: WebSocket;
  lastActivity: number;
  isActive: boolean;
  lastPong: number;
  isAlive: boolean;
}

interface UserState {
  userId: string;
  companyId: string;
  tabs: Map<WebSocket, TabConnection>;
}

interface PendingBroadcast {
  queryKeys: Set<string>;
  contexts: Array<{ userId?: string; action?: string; entityType?: string; entityId?: string }>;
  timeout: NodeJS.Timeout;
}

interface EntityViewer {
  userId: string;
  name: string;
  profileImage: string | null;
  tabs: Set<WebSocket>;
}

type PresenceChangeCallback = (userId: string, isOnline: boolean) => void;

class WebSocketBroadcaster {
  private userStates = new Map<string, UserState>();
  
  private pendingBroadcasts = new Map<string, PendingBroadcast>();
  private readonly BROADCAST_DEBOUNCE_MS = 100;

  // Live per-entity viewer presence. Key = `${entityType}:${entityId}`, inner key = userId.
  private entityViewers = new Map<string, Map<string, EntityViewer>>();
  // Reverse index: which entity keys a given tab (WebSocket) is currently viewing.
  private wsViewing = new Map<WebSocket, Set<string>>();
  // Watchers: tabs that want viewer updates for entities without registering as viewers
  // (e.g. list pages). Key = `${entityType}:${entityId}` -> set of watcher tabs.
  private entityWatchers = new Map<string, Set<WebSocket>>();
  // Reverse index: which entity keys a given tab is currently watching.
  private wsWatching = new Map<WebSocket, Set<string>>();

  private readonly IDLE_TIMEOUT_MS = 5 * 60 * 1000;
  private readonly PING_INTERVAL_MS = 30000;
  private readonly PONG_TIMEOUT_MS = 10000;
  private idleCheckInterval: NodeJS.Timeout | null = null;
  private pingInterval: NodeJS.Timeout | null = null;
  private onPresenceChange: PresenceChangeCallback | null = null;

  constructor() {
    this.startIdleChecker();
    this.startPingInterval();
  }

  setPresenceChangeCallback(cb: PresenceChangeCallback) {
    this.onPresenceChange = cb;
  }

  private startIdleChecker() {
    let resyncCounter = 0;
    this.idleCheckInterval = setInterval(() => {
      const now = Date.now();
      this.userStates.forEach((state) => {
        const wasActive = this.isUserActive(state);
        state.tabs.forEach((tab) => {
          if (tab.isActive && (now - tab.lastActivity) > this.IDLE_TIMEOUT_MS) {
            tab.isActive = false;
          }
        });
        const isNowActive = this.isUserActive(state);
        if (wasActive && !isNowActive) {
          console.log(`😴 [PRESENCE] User ${state.userId} went idle (no activity for 5 min)`);
          this.broadcastPresenceUpdate(state.companyId, state.userId, false);
          this.onPresenceChange?.(state.userId, false);
        }
      });
      
      resyncCounter++;
      if (resyncCounter >= 2) {
        resyncCounter = 0;
        this.broadcastPresenceResync();
      }
    }, 30000);
  }

  private broadcastPresenceResync() {
    const companySets = new Map<string, string[]>();
    this.userStates.forEach((state) => {
      if (!companySets.has(state.companyId)) {
        companySets.set(state.companyId, []);
      }
      if (this.isUserActive(state)) {
        companySets.get(state.companyId)!.push(state.userId);
      }
    });
    
    companySets.forEach((activeUsers, companyId) => {
      const message = JSON.stringify({
        type: 'presence_sync',
        onlineUsers: activeUsers,
        timestamp: new Date().toISOString()
      });
      
      this.userStates.forEach((state) => {
        if (state.companyId === companyId) {
          state.tabs.forEach((tab) => {
            if (tab.ws.readyState === WebSocket.OPEN) {
              tab.ws.send(message);
            }
          });
        }
      });
    });
  }

  private isUserActive(state: UserState): boolean {
    for (const tab of state.tabs.values()) {
      if (tab.isActive) return true;
    }
    return false;
  }

  private startPingInterval() {
    this.pingInterval = setInterval(() => {
      const deadConnections: Array<{ userId: string; ws: WebSocket }> = [];

      this.userStates.forEach((state) => {
        state.tabs.forEach((tab) => {
          if (!tab.isAlive) {
            deadConnections.push({ userId: state.userId, ws: tab.ws });
          } else {
            tab.isAlive = false;
            try {
              if (tab.ws.readyState === WebSocket.OPEN) {
                tab.ws.ping();
              }
            } catch {
              deadConnections.push({ userId: state.userId, ws: tab.ws });
            }
          }
        });
      });

      for (const { userId, ws } of deadConnections) {
        console.log(`💀 [PRESENCE] Terminating dead connection for user ${userId} (no pong response)`);
        try {
          ws.terminate();
        } catch {}
        this.removeConnection(userId, ws);
      }
    }, this.PING_INTERVAL_MS);
  }

  addConnection(userId: string, ws: WebSocket, companyId: string) {
    let state = this.userStates.get(userId);
    if (!state) {
      state = { userId, companyId, tabs: new Map() };
      this.userStates.set(userId, state);
    }
    const now = Date.now();
    state.tabs.set(ws, { ws, lastActivity: now, isActive: true, lastPong: now, isAlive: true });

    ws.on('pong', () => {
      const tab = state!.tabs.get(ws);
      if (tab) {
        tab.isAlive = true;
        tab.lastPong = Date.now();
      }
    });

    console.log(`🔗 [WS] User ${userId} connected to company ${companyId} (${state.tabs.size} tab(s))`);
  }

  removeConnection(userId: string, ws: WebSocket) {
    // Clean up any per-entity viewing presence for this tab (broadcasts updates).
    this.cleanupViewing(ws);
    // Clean up any list-page watcher subscriptions for this tab.
    this.unwatchAll(ws);

    const state = this.userStates.get(userId);
    if (!state) return;
    
    const wasActive = this.isUserActive(state);
    state.tabs.delete(ws);
    
    if (state.tabs.size === 0) {
      this.userStates.delete(userId);
      console.log(`🔌 [WS] User ${userId} disconnected (all tabs closed)`);
      if (wasActive) {
        this.broadcastPresenceUpdate(state.companyId, userId, false);
        this.onPresenceChange?.(userId, false);
      }
    } else {
      console.log(`🔌 [WS] User ${userId} closed a tab (${state.tabs.size} tab(s) remaining)`);
      const isNowActive = this.isUserActive(state);
      if (wasActive && !isNowActive) {
        this.broadcastPresenceUpdate(state.companyId, userId, false);
        this.onPresenceChange?.(userId, false);
      }
    }
  }

  // ---- Live per-entity viewer presence ----

  startViewing(userId: string, ws: WebSocket, entityType: string, entityId: string, name: string, profileImage: string | null) {
    const key = `${entityType}:${entityId}`;

    let viewers = this.entityViewers.get(key);
    if (!viewers) {
      viewers = new Map();
      this.entityViewers.set(key, viewers);
    }

    let viewer = viewers.get(userId);
    if (!viewer) {
      viewer = { userId, name, profileImage, tabs: new Set() };
      viewers.set(userId, viewer);
    } else {
      viewer.name = name;
      viewer.profileImage = profileImage;
    }
    viewer.tabs.add(ws);

    let wsKeys = this.wsViewing.get(ws);
    if (!wsKeys) {
      wsKeys = new Set();
      this.wsViewing.set(ws, wsKeys);
    }
    wsKeys.add(key);

    this.broadcastEntityViewers(key);
  }

  stopViewing(userId: string, ws: WebSocket, entityType: string, entityId: string) {
    const key = `${entityType}:${entityId}`;
    if (this.removeTabFromEntity(ws, key, userId)) {
      this.broadcastEntityViewers(key);
    }
  }

  // Remove all entity-viewing state for a tab (called on disconnect/terminate).
  cleanupViewing(ws: WebSocket) {
    const wsKeys = this.wsViewing.get(ws);
    if (!wsKeys) return;
    const keys = Array.from(wsKeys);
    for (const key of keys) {
      if (this.removeTabFromEntity(ws, key)) {
        this.broadcastEntityViewers(key);
      }
    }
  }

  private removeTabFromEntity(ws: WebSocket, key: string, userId?: string): boolean {
    const viewers = this.entityViewers.get(key);
    if (!viewers) return false;

    let changed = false;
    if (userId) {
      const viewer = viewers.get(userId);
      if (viewer && viewer.tabs.has(ws)) {
        viewer.tabs.delete(ws);
        if (viewer.tabs.size === 0) viewers.delete(userId);
        changed = true;
      }
    } else {
      for (const [uid, viewer] of Array.from(viewers.entries())) {
        if (viewer.tabs.has(ws)) {
          viewer.tabs.delete(ws);
          if (viewer.tabs.size === 0) viewers.delete(uid);
          changed = true;
        }
      }
    }

    if (viewers.size === 0) this.entityViewers.delete(key);

    const wsKeys = this.wsViewing.get(ws);
    if (wsKeys) {
      wsKeys.delete(key);
      if (wsKeys.size === 0) this.wsViewing.delete(ws);
    }

    return changed;
  }

  private broadcastEntityViewers(key: string) {
    const separatorIndex = key.indexOf(':');
    const entityType = key.slice(0, separatorIndex);
    const entityId = key.slice(separatorIndex + 1);

    const viewers = this.entityViewers.get(key);
    const viewerList = viewers
      ? Array.from(viewers.values()).map((v) => ({ userId: v.userId, name: v.name, profileImage: v.profileImage }))
      : [];

    const message = JSON.stringify({
      type: 'entity_viewers',
      entityType,
      entityId,
      viewers: viewerList,
      timestamp: new Date().toISOString()
    });

    // Deliver to active viewers (detail pages) and watchers (list pages) alike.
    const recipients = new Set<WebSocket>();
    if (viewers) {
      viewers.forEach((viewer) => {
        viewer.tabs.forEach((tab) => recipients.add(tab));
      });
    }
    const watchers = this.entityWatchers.get(key);
    if (watchers) {
      watchers.forEach((tab) => recipients.add(tab));
    }

    recipients.forEach((tab) => {
      if (tab.readyState === WebSocket.OPEN) {
        tab.send(message);
      }
    });
  }

  // ---- List-page watchers (subscribe to viewer counts without being a viewer) ----

  /**
   * Replace the set of entities a tab is watching. Sends an immediate snapshot
   * for any newly-watched entity so the list reflects current viewers right away.
   */
  watchEntities(ws: WebSocket, entities: Array<{ entityType: string; entityId: string }>) {
    const newKeys = new Set(entities.map((e) => `${e.entityType}:${e.entityId}`));
    const oldKeys = this.wsWatching.get(ws) ?? new Set<string>();

    // Remove watcher from keys it no longer watches.
    for (const key of Array.from(oldKeys)) {
      if (!newKeys.has(key)) {
        const set = this.entityWatchers.get(key);
        if (set) {
          set.delete(ws);
          if (set.size === 0) this.entityWatchers.delete(key);
        }
      }
    }

    // Add watcher to newly-watched keys and snapshot them.
    const addedKeys: string[] = [];
    for (const key of Array.from(newKeys)) {
      if (!oldKeys.has(key)) {
        let set = this.entityWatchers.get(key);
        if (!set) {
          set = new Set();
          this.entityWatchers.set(key, set);
        }
        set.add(ws);
        addedKeys.push(key);
      }
    }

    if (newKeys.size === 0) {
      this.wsWatching.delete(ws);
    } else {
      this.wsWatching.set(ws, newKeys);
    }

    for (const key of addedKeys) {
      this.sendEntityViewersToTab(ws, key);
    }
  }

  // Remove all watcher subscriptions for a tab (called on disconnect/terminate).
  unwatchAll(ws: WebSocket) {
    const keys = this.wsWatching.get(ws);
    if (!keys) return;
    for (const key of Array.from(keys)) {
      const set = this.entityWatchers.get(key);
      if (set) {
        set.delete(ws);
        if (set.size === 0) this.entityWatchers.delete(key);
      }
    }
    this.wsWatching.delete(ws);
  }

  private sendEntityViewersToTab(ws: WebSocket, key: string) {
    if (ws.readyState !== WebSocket.OPEN) return;
    const separatorIndex = key.indexOf(':');
    const entityType = key.slice(0, separatorIndex);
    const entityId = key.slice(separatorIndex + 1);

    const viewers = this.entityViewers.get(key);
    const viewerList = viewers
      ? Array.from(viewers.values()).map((v) => ({ userId: v.userId, name: v.name, profileImage: v.profileImage }))
      : [];

    ws.send(JSON.stringify({
      type: 'entity_viewers',
      entityType,
      entityId,
      viewers: viewerList,
      timestamp: new Date().toISOString()
    }));
  }

  broadcastPresenceUpdate(companyId: string, userId: string, isOnline: boolean) {
    const message = JSON.stringify({
      type: 'presence_update',
      userId,
      isOnline,
      timestamp: new Date().toISOString()
    });
    
    this.userStates.forEach((state) => {
      if (state.companyId === companyId) {
        state.tabs.forEach((tab) => {
          if (tab.ws.readyState === WebSocket.OPEN) {
            tab.ws.send(message);
          }
        });
      }
    });
  }

  broadcastCacheInvalidation(companyId: string, queryKeys: string[], context?: { 
    userId?: string; 
    action?: string; 
    entityType?: string; 
    entityId?: string;
  }) {
    const pending = this.pendingBroadcasts.get(companyId);
    
    if (pending) {
      queryKeys.forEach(key => pending.queryKeys.add(key));
      if (context) pending.contexts.push(context);
    } else {
      const newPending: PendingBroadcast = {
        queryKeys: new Set(queryKeys),
        contexts: context ? [context] : [],
        timeout: setTimeout(() => this.flushBroadcast(companyId), this.BROADCAST_DEBOUNCE_MS)
      };
      this.pendingBroadcasts.set(companyId, newPending);
    }
  }
  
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
    this.userStates.forEach((state) => {
      if (state.companyId === companyId) {
        state.tabs.forEach((tab) => {
          if (tab.ws.readyState === WebSocket.OPEN) {
            tab.ws.send(message);
            messagesSent++;
          }
        });
      }
    });
    
    console.log(`📡 [CACHE] Sent cache invalidation to ${messagesSent} connected users`);
  }

  updateActivity(userId: string, ws?: WebSocket): boolean {
    const state = this.userStates.get(userId);
    if (!state) return false;
    
    const wasActive = this.isUserActive(state);
    
    if (ws) {
      const tab = state.tabs.get(ws);
      if (tab) {
        tab.lastActivity = Date.now();
        tab.isActive = true;
      }
    } else {
      state.tabs.forEach((tab) => {
        tab.lastActivity = Date.now();
        tab.isActive = true;
      });
    }
    
    if (!wasActive) {
      console.log(`🟢 [PRESENCE] User ${userId} became active again`);
      this.broadcastPresenceUpdate(state.companyId, userId, true);
      this.onPresenceChange?.(userId, true);
      return true;
    }
    return false;
  }

  markIdle(userId: string, ws?: WebSocket) {
    const state = this.userStates.get(userId);
    if (!state) return;
    
    const wasActive = this.isUserActive(state);
    
    if (ws) {
      const tab = state.tabs.get(ws);
      if (tab) {
        tab.isActive = false;
      }
    } else {
      state.tabs.forEach((tab) => {
        tab.isActive = false;
      });
    }
    
    const isNowActive = this.isUserActive(state);
    if (wasActive && !isNowActive) {
      console.log(`😴 [PRESENCE] User ${userId} reported idle (all tabs inactive)`);
      this.broadcastPresenceUpdate(state.companyId, userId, false);
      this.onPresenceChange?.(userId, false);
    }
  }

  getConnectionCount(companyId?: string): number {
    if (companyId) {
      let count = 0;
      this.userStates.forEach((state) => {
        if (state.companyId === companyId) count++;
      });
      return count;
    }
    return this.userStates.size;
  }

  getConnectedUsers(companyId: string): string[] {
    const result: string[] = [];
    this.userStates.forEach((state) => {
      if (state.companyId === companyId && this.isUserActive(state)) {
        result.push(state.userId);
      }
    });
    return result;
  }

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
    this.userStates.forEach((state) => {
      if (state.companyId === companyId) {
        state.tabs.forEach((tab) => {
          if (tab.ws.readyState === WebSocket.OPEN) {
            tab.ws.send(message);
            messagesSent++;
          }
        });
      }
    });
    
    console.log(`📡 [ZERO] Sent Zero presence to ${messagesSent} connected users`);
  }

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
    
    this.userStates.forEach((state) => {
      if (state.companyId === companyId) {
        state.tabs.forEach((tab) => {
          if (tab.ws.readyState === WebSocket.OPEN) {
            tab.ws.send(message);
          }
        });
      }
    });
  }
}

export const webSocketBroadcaster = new WebSocketBroadcaster();

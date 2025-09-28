// DayZero.TEAM Service Worker
// Provides offline functionality, caching, and background sync

const CACHE_NAME = 'dayzero-team-v3';
const STATIC_CACHE = 'dayzero-static-v3';
const DYNAMIC_CACHE = 'dayzero-dynamic-v3';

// Resources to cache immediately
const STATIC_ASSETS = [
  '/',
  '/src/main.tsx',
  '/src/index.css',
  '/manifest.json',
  // Add other critical assets here
];

// API endpoints that should be cached
// NOTE: Excluding AI/voice endpoints to prevent caching issues
const API_CACHE_PATTERNS = [
  '/api/teams',
  '/api/companies',
  '/api/dashboard/stats',
  '/api/notifications/unread-count'
  // Removed /api/user to prevent authentication caching issues
];

// Install event - cache static assets
self.addEventListener('install', (event) => {
  console.log('[SW] Installing service worker...');
  
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then(cache => {
        console.log('[SW] Caching static assets');
        return cache.addAll(STATIC_ASSETS);
      })
      .catch(err => {
        console.error('[SW] Failed to cache static assets:', err);
      })
  );
  
  // Activate immediately
  self.skipWaiting();
});

// Activate event - cleanup old caches
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating service worker...');
  
  event.waitUntil(
    caches.keys()
      .then(cacheNames => {
        return Promise.all(
          cacheNames
            .filter(cacheName => {
              return cacheName !== STATIC_CACHE && 
                     cacheName !== DYNAMIC_CACHE &&
                     cacheName !== CACHE_NAME;
            })
            .map(cacheName => {
              console.log('[SW] Deleting old cache:', cacheName);
              return caches.delete(cacheName);
            })
        );
      })
  );
  
  // Take control of all clients
  self.clients.claim();
});

// Fetch event - serve from cache with network fallback
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  
  // Skip non-http(s) requests
  if (!url.protocol.startsWith('http')) {
    return;
  }
  
  // CRITICAL: Skip WebSocket upgrade requests completely
  // These should never be cached or intercepted by service worker
  const upgradeHeader = request.headers.get('Upgrade');
  if (upgradeHeader && upgradeHeader.toLowerCase() === 'websocket') {
    console.log('[SW] Skipping WebSocket upgrade request:', url.pathname);
    return;
  }
  
  // Skip WebSocket endpoints completely
  if (isWebSocketPath(url.pathname)) {
    console.log('[SW] Skipping WebSocket path:', url.pathname);
    return;
  }
  
  // Skip voice and AI-related endpoints that should never be cached
  if (isVoiceRelatedPath(url.pathname)) {
    console.log('[SW] Skipping voice-related path:', url.pathname);
    return;
  }
  
  // Handle different types of requests
  if (request.method === 'GET') {
    if (isStaticAsset(url.pathname)) {
      // Static assets - cache first
      event.respondWith(cacheFirst(request));
    } else if (isApiRequest(url.pathname)) {
      // API requests - network first with cache fallback
      event.respondWith(networkFirst(request));
    } else {
      // Pages - stale while revalidate
      event.respondWith(staleWhileRevalidate(request));
    }
  }
});

// Background sync for offline actions
self.addEventListener('sync', (event) => {
  console.log('[SW] Background sync event:', event.tag);
  
  if (event.tag === 'sync-todos') {
    event.waitUntil(syncPendingTodos());
  } else if (event.tag === 'sync-offline-actions') {
    event.waitUntil(syncOfflineActions());
  }
});

// Push notification handling
self.addEventListener('push', (event) => {
  console.log('[SW] Push notification received');
  
  const options = {
    body: event.data ? event.data.text() : 'New notification from DayZero.TEAM',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-72x72.png',
    vibrate: [200, 100, 200],
    data: {
      url: '/'
    },
    actions: [
      {
        action: 'open',
        title: 'Open App'
      },
      {
        action: 'close',
        title: 'Dismiss'
      }
    ]
  };
  
  event.waitUntil(
    self.registration.showNotification('DayZero.TEAM', options)
  );
});

// Notification click handling
self.addEventListener('notificationclick', (event) => {
  console.log('[SW] Notification clicked');
  
  event.notification.close();
  
  if (event.action === 'open' || !event.action) {
    event.waitUntil(
      clients.openWindow(event.notification.data?.url || '/')
    );
  }
});

// Helper Functions

function isStaticAsset(pathname) {
  return pathname.startsWith('/src/') || 
         pathname.startsWith('/icons/') || 
         pathname.endsWith('.js') || 
         pathname.endsWith('.css') || 
         pathname.endsWith('.png') || 
         pathname.endsWith('.jpg') || 
         pathname.endsWith('.svg') ||
         pathname === '/manifest.json';
}

function isApiRequest(pathname) {
  return pathname.startsWith('/api/');
}

function isWebSocketPath(pathname) {
  // Skip all WebSocket connection paths
  return pathname === '/ws' || 
         pathname === '/realtime-voice' ||
         pathname.startsWith('/ws/') ||
         pathname.startsWith('/realtime-voice/') ||
         pathname.includes('socket') ||
         pathname.includes('websocket');
}

function isVoiceRelatedPath(pathname) {
  // Skip voice, AI, and authentication-sensitive endpoints
  // These should always get fresh data, never cached
  return pathname === '/api/ai/settings' ||
         pathname === '/api/ai/conversation/active' ||
         pathname === '/api/ai/chat' ||
         pathname === '/api/realtime/session' ||
         pathname.startsWith('/api/ai/') ||
         pathname.startsWith('/api/realtime/') ||
         pathname.includes('voice') ||
         pathname.includes('realtime');
}

// Cache strategies

async function cacheFirst(request) {
  try {
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }
    
    const networkResponse = await fetch(request);
    if (networkResponse.ok) {
      const cache = await caches.open(STATIC_CACHE);
      cache.put(request, networkResponse.clone());
    }
    
    return networkResponse;
  } catch (error) {
    console.error('[SW] Cache first strategy failed:', error);
    return new Response('Offline', { status: 503 });
  }
}

async function networkFirst(request) {
  try {
    const networkResponse = await fetch(request);
    
    if (networkResponse.ok) {
      // Cache successful API responses
      const cache = await caches.open(DYNAMIC_CACHE);
      cache.put(request, networkResponse.clone());
    }
    
    return networkResponse;
  } catch (error) {
    console.log('[SW] Network failed, trying cache:', request.url);
    
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }
    
    // Return offline response for API requests
    return new Response(JSON.stringify({
      error: 'offline',
      message: 'This request failed because you are offline.'
    }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(DYNAMIC_CACHE);
  const cachedResponse = await cache.match(request);
  
  const networkFetch = fetch(request).then(response => {
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  }).catch(() => cachedResponse);
  
  return cachedResponse || networkFetch;
}

// Offline sync functions

async function syncPendingTodos() {
  console.log('[SW] Syncing pending todos...');
  
  try {
    // Get pending todos from IndexedDB or localStorage
    const pendingTodos = await getPendingTodos();
    
    for (const todo of pendingTodos) {
      try {
        const response = await fetch('/api/todos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(todo)
        });
        
        if (response.ok) {
          await removePendingTodo(todo.tempId);
          console.log('[SW] Successfully synced todo:', todo.title);
        }
      } catch (error) {
        console.error('[SW] Failed to sync todo:', error);
      }
    }
  } catch (error) {
    console.error('[SW] Todo sync failed:', error);
  }
}

async function syncOfflineActions() {
  console.log('[SW] Syncing offline actions...');
  
  try {
    const pendingActions = await getPendingActions();
    
    for (const action of pendingActions) {
      try {
        const response = await fetch(action.url, {
          method: action.method,
          headers: action.headers,
          body: action.body
        });
        
        if (response.ok) {
          await removePendingAction(action.id);
          console.log('[SW] Successfully synced action:', action.type);
        }
      } catch (error) {
        console.error('[SW] Failed to sync action:', error);
      }
    }
  } catch (error) {
    console.error('[SW] Action sync failed:', error);
  }
}

// IndexedDB helpers for offline storage
async function getPendingTodos() {
  // Implementation would use IndexedDB to retrieve pending todos
  return [];
}

async function removePendingTodo(tempId) {
  // Implementation would remove todo from IndexedDB
  console.log('[SW] Removing pending todo:', tempId);
}

async function getPendingActions() {
  // Implementation would use IndexedDB to retrieve pending actions
  return [];
}

async function removePendingAction(actionId) {
  // Implementation would remove action from IndexedDB
  console.log('[SW] Removing pending action:', actionId);
}

console.log('[SW] Service worker script loaded');
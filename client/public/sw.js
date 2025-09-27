// DayZero.TEAM Service Worker
// SAFARI iOS LIVE SITE FIX: Updated to prevent caching of voice/AI endpoints

// INCREMENT VERSION TO FORCE UPDATE
const SW_VERSION = '2.0.0'; // Changed from v1 to force SW update
const CACHE_NAME = 'dayzero-team-v2';
const STATIC_CACHE = 'dayzero-static-v2';
const DYNAMIC_CACHE = 'dayzero-dynamic-v2';

// Resources to cache immediately (only truly static assets)
const STATIC_ASSETS = [
  '/manifest.json',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png'
];

// API endpoints that should be cached (reduced list - exclude voice/AI)
const API_CACHE_PATTERNS = [
  '/api/user',
  '/api/teams', 
  '/api/companies'
];

// CRITICAL: Endpoints that should NEVER be cached
const NEVER_CACHE_PATTERNS = [
  '/api/ai/',
  '/api/voice',
  '/api/chat',
  '/ws/',
  '/realtime',
  '/service-worker.js',
  '/sw.js'
];

// Install event - cache minimal static assets
self.addEventListener('install', (event) => {
  console.log(`[SW ${SW_VERSION}] Installing service worker...`);
  
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then(cache => {
        console.log(`[SW ${SW_VERSION}] Caching minimal static assets`);
        return cache.addAll(STATIC_ASSETS);
      })
      .catch(err => {
        console.error(`[SW ${SW_VERSION}] Failed to cache static assets:`, err);
      })
  );
  
  // FORCE UPDATE: Activate immediately to replace old SW
  self.skipWaiting();
});

// Activate event - cleanup ALL old caches
self.addEventListener('activate', (event) => {
  console.log(`[SW ${SW_VERSION}] Activating service worker...`);
  
  event.waitUntil(
    caches.keys()
      .then(cacheNames => {
        return Promise.all(
          cacheNames
            .filter(cacheName => {
              // Delete ALL old caches
              return cacheName !== STATIC_CACHE && 
                     cacheName !== DYNAMIC_CACHE &&
                     cacheName !== CACHE_NAME;
            })
            .map(cacheName => {
              console.log(`[SW ${SW_VERSION}] Deleting old cache:`, cacheName);
              return caches.delete(cacheName);
            })
        );
      })
  );
  
  // Take control of all clients immediately
  self.clients.claim();
});

// Fetch event - CRITICAL: Never cache voice/AI endpoints
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  
  // Skip non-http(s) requests
  if (!url.protocol.startsWith('http')) {
    return;
  }
  
  // SAFARI iOS FIX: Pass through voice/AI endpoints without caching
  const pathname = url.pathname;
  const shouldNeverCache = NEVER_CACHE_PATTERNS.some(pattern => pathname.startsWith(pattern)) ||
                           request.headers.get('Authorization') ||
                           request.headers.get('Cache-Control') === 'no-store' ||
                           request.headers.get('upgrade') === 'websocket';
  
  if (shouldNeverCache) {
    // CRITICAL: Direct fetch without any caching
    console.log(`[SW ${SW_VERSION}] BYPASS: ${pathname}`);
    // SAFARI iOS FIX: Explicitly set no-store to prevent any browser caching
    event.respondWith(fetch(request, { cache: 'no-store' }));
    return;
  }
  
  // Handle other requests
  if (request.method === 'GET') {
    if (isStaticAsset(url.pathname)) {
      // Static assets - cache first
      event.respondWith(cacheFirst(request));
    } else if (isApiRequest(url.pathname) && isCacheableApi(url.pathname)) {
      // Cacheable API requests only - network first
      event.respondWith(networkFirst(request));
    } else {
      // Everything else - network only (no caching)
      event.respondWith(fetch(request));
    }
  } else {
    // Non-GET requests - always network
    event.respondWith(fetch(request));
  }
});

// Background sync for offline actions
self.addEventListener('sync', (event) => {
  console.log(`[SW ${SW_VERSION}] Background sync event:`, event.tag);
  
  if (event.tag === 'sync-todos') {
    event.waitUntil(syncPendingTodos());
  } else if (event.tag === 'sync-offline-actions') {
    event.waitUntil(syncOfflineActions());
  }
});

// Push notification handling
self.addEventListener('push', (event) => {
  console.log(`[SW ${SW_VERSION}] Push notification received`);
  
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
  console.log(`[SW ${SW_VERSION}] Notification clicked`);
  
  event.notification.close();
  
  if (event.action === 'open' || !event.action) {
    event.waitUntil(
      clients.openWindow(event.notification.data?.url || '/')
    );
  }
});

// Helper Functions

function isStaticAsset(pathname) {
  return pathname.startsWith('/icons/') || 
         pathname.endsWith('.png') || 
         pathname.endsWith('.jpg') || 
         pathname.endsWith('.svg') ||
         pathname === '/manifest.json';
}

function isApiRequest(pathname) {
  return pathname.startsWith('/api/');
}

function isCacheableApi(pathname) {
  // Only cache specific safe API endpoints
  return API_CACHE_PATTERNS.some(pattern => pathname.startsWith(pattern));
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
    console.error(`[SW ${SW_VERSION}] Cache first strategy failed:`, error);
    return new Response('Offline', { status: 503 });
  }
}

async function networkFirst(request) {
  try {
    const networkResponse = await fetch(request);
    
    if (networkResponse.ok) {
      // Cache successful API responses (only for cacheable APIs)
      const cache = await caches.open(DYNAMIC_CACHE);
      cache.put(request, networkResponse.clone());
    }
    
    return networkResponse;
  } catch (error) {
    console.log(`[SW ${SW_VERSION}] Network failed, trying cache:`, request.url);
    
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

// Offline sync functions

async function syncPendingTodos() {
  console.log(`[SW ${SW_VERSION}] Syncing pending todos...`);
  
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
          console.log(`[SW ${SW_VERSION}] Successfully synced todo:`, todo.title);
        }
      } catch (error) {
        console.error(`[SW ${SW_VERSION}] Failed to sync todo:`, error);
      }
    }
  } catch (error) {
    console.error(`[SW ${SW_VERSION}] Todo sync failed:`, error);
  }
}

async function syncOfflineActions() {
  console.log(`[SW ${SW_VERSION}] Syncing offline actions...`);
  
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
          console.log(`[SW ${SW_VERSION}] Successfully synced action:`, action.type);
        }
      } catch (error) {
        console.error(`[SW ${SW_VERSION}] Failed to sync action:`, error);
      }
    }
  } catch (error) {
    console.error(`[SW ${SW_VERSION}] Action sync failed:`, error);
  }
}

// IndexedDB helpers for offline storage
async function getPendingTodos() {
  // Implementation would use IndexedDB to retrieve pending todos
  return [];
}

async function removePendingTodo(tempId) {
  // Implementation would remove todo from IndexedDB
  console.log(`[SW ${SW_VERSION}] Removing pending todo:`, tempId);
}

async function getPendingActions() {
  // Implementation would use IndexedDB to retrieve pending actions
  return [];
}

async function removePendingAction(actionId) {
  // Implementation would remove action from IndexedDB
  console.log(`[SW ${SW_VERSION}] Removing pending action:`, actionId);
}

console.log(`[SW ${SW_VERSION}] Service worker script loaded`);
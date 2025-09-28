// DayZero.TEAM Service Worker
// Provides offline functionality, caching, and background sync

// Get build version from URL params (injected by registration) with error handling
let BUILD_ID = 'default';
let IS_DEV = false;

try {
  const urlParams = new URL(self.location.href).searchParams;
  BUILD_ID = urlParams.get('v') || 'default';
  IS_DEV = urlParams.get('mode') === 'dev';
} catch (error) {
  console.log('[SW] Failed to parse URL params, using defaults:', error);
}

// Generate version-based cache names that change per deployment
const SW_VERSION = '2.1.0';
const CACHE_NAME = `dayzero-team-v${SW_VERSION}-${BUILD_ID}`;
const STATIC_CACHE = `dayzero-static-v${SW_VERSION}-${BUILD_ID}`;
const DYNAMIC_CACHE = `dayzero-dynamic-v${SW_VERSION}-${BUILD_ID}`;

// Resources to cache immediately (remove non-existent /src/ paths)
const STATIC_ASSETS = [
  '/',
  '/manifest.json'
];

// API endpoints that are safe to cache (exclude real-time/dynamic endpoints)
const SAFE_API_CACHE_PATTERNS = [
  '/api/user',
  '/api/teams',
  '/api/companies',
  '/api/dashboard/preferences'
];

// Dynamic endpoints that should NEVER be cached
const NO_CACHE_PATTERNS = [
  '/api/voice',
  '/api/realtime',
  '/api/presence',
  '/api/notifications/unread-count',
  '/api/ai/',
  '/api/google-calendar/events'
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

// Activate event - aggressive cleanup of old caches
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating service worker...');
  
  event.waitUntil(
    Promise.all([
      // Clear ALL old caches (aggressive cache busting)
      caches.keys().then(cacheNames => {
        return Promise.all(
          cacheNames
            .filter(cacheName => {
              // Keep only current caches, delete everything else
              return cacheName !== STATIC_CACHE && 
                     cacheName !== DYNAMIC_CACHE &&
                     cacheName !== CACHE_NAME;
            })
            .map(cacheName => {
              console.log('[SW] Deleting old cache:', cacheName);
              return caches.delete(cacheName);
            })
        );
      }),
      
      // In development, also clear current caches to force updates
      ...(IS_DEV ? [
        caches.delete(STATIC_CACHE),
        caches.delete(DYNAMIC_CACHE),
        caches.delete(CACHE_NAME)
      ].map(promise => promise.catch(() => {})) : [])
    ])
  );
  
  // Take control of all clients immediately
  self.clients.claim();
  
  // Force refresh in development to ensure fresh content
  if (IS_DEV) {
    self.skipWaiting();
    self.clients.matchAll().then(clients => {
      clients.forEach(client => {
        client.postMessage({ type: 'FORCE_RELOAD' });
      });
    });
  }
});

// Fetch event - serve from cache with network fallback
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  
  // Skip non-http(s) requests
  if (!url.protocol.startsWith('http')) {
    return;
  }
  
  // Handle different types of requests
  if (request.method === 'GET') {
    if (isStaticAsset(url.pathname)) {
      // In development: network first to get updates, in production: cache first
      event.respondWith(IS_DEV ? networkFirst(request) : cacheFirst(request));
    } else if (isApiRequest(url.pathname)) {
      // API requests - check if safe to cache
      if (isSafeToCacheApi(url.pathname)) {
        event.respondWith(networkFirstWithHeaders(request));
      } else {
        event.respondWith(networkOnlyResponse(request));
      }
    } else {
      // Pages - network first in development, stale while revalidate in production
      event.respondWith(IS_DEV ? networkFirst(request) : staleWhileRevalidate(request));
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

function isSafeToCacheApi(pathname) {
  // Check if it's in safe cache patterns
  const isSafe = SAFE_API_CACHE_PATTERNS.some(pattern => pathname.startsWith(pattern));
  
  // Check if it's explicitly in no-cache patterns
  const isNoCachePattern = NO_CACHE_PATTERNS.some(pattern => pathname.includes(pattern));
  
  return isSafe && !isNoCachePattern;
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
      // Cache successful responses for static assets
      const cache = await caches.open(STATIC_CACHE);
      cache.put(request, networkResponse.clone());
    }
    
    return networkResponse;
  } catch (error) {
    console.log('[SW] Network failed, trying cache:', request.url);
    
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }
    
    // Return offline response
    return new Response('Offline', { status: 503 });
  }
}

// Network-first with header respect for API responses
async function networkFirstWithHeaders(request) {
  try {
    const networkResponse = await fetch(request);
    
    if (networkResponse.ok) {
      // Check cache-control headers before caching
      const cacheControl = networkResponse.headers.get('cache-control') || '';
      const shouldCache = !cacheControl.includes('no-store') && 
                         !cacheControl.includes('private') && 
                         !cacheControl.includes('max-age=0') &&
                         !cacheControl.includes('no-cache') &&
                         !cacheControl.includes('must-revalidate') &&
                         !networkResponse.headers.has('set-cookie');
      
      if (shouldCache) {
        const cache = await caches.open(DYNAMIC_CACHE);
        cache.put(request, networkResponse.clone());
      }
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

// Network-only response (no caching)
async function networkOnlyResponse(request) {
  try {
    return await fetch(request);
  } catch (error) {
    console.log('[SW] Network-only request failed:', request.url);
    
    // Return error response for dynamic endpoints
    return new Response(JSON.stringify({
      error: 'offline',
      message: 'This real-time request requires an internet connection.'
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
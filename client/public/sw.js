// DayZero.TEAM Service Worker
// Provides offline caching for static assets only. Navigations (HTML) and API
// requests are always network-only to avoid serving stale per-company data and
// to prevent the SW from ever turning a route load into ERR_FAILED.

// Bumped (v2): previous versions intercepted HTML navigations with a
// stale-while-revalidate strategy that could resolve to `undefined`, which made
// passReq to respondWith reject and surfaced in the browser as
// "ERR_FAILED / This site can't be reached" on routes like /issues.
const CACHE_VERSION = 'v2';
const STATIC_CACHE = `dayzero-static-${CACHE_VERSION}`;

// Only cache the manifest and icons — everything else (JS/CSS hashes, HTML,
// API) goes straight to the network so org-scoped data is never stale.
const STATIC_ASSETS = [
  '/manifest.json',
];

// Install event - cache the few truly-static assets and activate immediately
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then(cache => cache.addAll(STATIC_ASSETS).catch(() => undefined))
  );
  self.skipWaiting();
});

// Activate event - cleanup old caches from previous SW versions
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(cacheNames =>
      Promise.all(
        cacheNames
          .filter(name => name !== STATIC_CACHE)
          .map(name => caches.delete(name))
      )
    )
  );
  self.clients.claim();
});

// Fetch event - network-only for navigations and APIs, cache-first for icons
self.addEventListener('fetch', (event) => {
  const request = event.request;

  // Only handle GET; let the browser deal with everything else
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (!url.protocol.startsWith('http')) return;

  // CRITICAL: never intercept HTML navigations. Browsers must reach the network
  // directly so routes like /issues can't be broken by a misbehaving SW handler.
  if (request.mode === 'navigate') return;
  const accept = request.headers.get('accept') || '';
  if (accept.includes('text/html')) return;

  // Never intercept API requests — they are user/company scoped and stale
  // cached responses are dangerous after an org switch.
  if (url.pathname.startsWith('/api/')) return;

  // Only cache the manifest and icon assets. Everything else falls through.
  if (url.pathname === '/manifest.json' || url.pathname.startsWith('/icons/')) {
    event.respondWith(cacheFirst(request));
  }
});

// Push notification handling
self.addEventListener('push', (event) => {
  const options = {
    body: event.data ? event.data.text() : 'New notification from DayZero.TEAM',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-72x72.png',
    vibrate: [200, 100, 200],
    data: { url: '/' },
    actions: [
      { action: 'open', title: 'Open App' },
      { action: 'close', title: 'Dismiss' },
    ],
  };
  event.waitUntil(self.registration.showNotification('DayZero.TEAM', options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'open' || !event.action) {
    event.waitUntil(clients.openWindow(event.notification.data?.url || '/'));
  }
});

// Allow the page to ask the SW to activate immediately after an update
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

async function cacheFirst(request) {
  try {
    const cached = await caches.match(request);
    if (cached) return cached;
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok) {
      const cache = await caches.open(STATIC_CACHE);
      cache.put(request, networkResponse.clone()).catch(() => undefined);
    }
    return networkResponse;
  } catch {
    // Always return a Response so respondWith never rejects
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

// DayZero.TEAM Service Worker - SELF-DESTRUCT VERSION
// This service worker will unregister itself immediately to fix voice AI issues

// CRITICAL: This SW will self-destruct on install/activate
const SW_VERSION = 'SELF-DESTRUCT-1.0.0';

// Install event - immediately unregister and cleanup
self.addEventListener('install', (event) => {
  console.log(`[SW ${SW_VERSION}] SELF-DESTRUCT: Installing temporary cleanup service worker...`);
  
  // Skip waiting to activate immediately
  self.skipWaiting();
});

// Activate event - unregister self and clean up all caches
self.addEventListener('activate', (event) => {
  console.log(`[SW ${SW_VERSION}] SELF-DESTRUCT: Activating and cleaning up...`);
  
  event.waitUntil(
    (async () => {
      try {
        // Take control of all clients
        await self.clients.claim();
        
        // Delete ALL caches
        const cacheNames = await caches.keys();
        console.log(`[SW ${SW_VERSION}] SELF-DESTRUCT: Found ${cacheNames.length} caches to delete`);
        
        for (const cacheName of cacheNames) {
          try {
            await caches.delete(cacheName);
            console.log(`[SW ${SW_VERSION}] SELF-DESTRUCT: Deleted cache: ${cacheName}`);
          } catch (err) {
            console.error(`[SW ${SW_VERSION}] SELF-DESTRUCT: Failed to delete cache ${cacheName}:`, err);
          }
        }
        
        // Get all clients and tell them SW is being removed
        const allClients = await self.clients.matchAll({ includeUncontrolled: true });
        console.log(`[SW ${SW_VERSION}] SELF-DESTRUCT: Notifying ${allClients.length} clients`);
        
        for (const client of allClients) {
          client.postMessage({
            type: 'SW_SELF_DESTRUCT',
            message: 'Service worker is being removed to fix voice AI issues'
          });
        }
        
        // Finally, unregister self
        console.log(`[SW ${SW_VERSION}] SELF-DESTRUCT: Unregistering service worker...`);
        const registrations = await self.registration.unregister();
        console.log(`[SW ${SW_VERSION}] SELF-DESTRUCT: Service worker unregistered: ${registrations}`);
        
      } catch (error) {
        console.error(`[SW ${SW_VERSION}] SELF-DESTRUCT: Error during cleanup:`, error);
      }
    })()
  );
});

// Fetch event - do nothing, just pass through all requests
self.addEventListener('fetch', (event) => {
  // Do nothing - let all requests pass through to network
  // This ensures voice AI and WebSocket connections are never cached/intercepted
  return;
});

// No other event handlers - this SW only exists to clean up and self-destruct
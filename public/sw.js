// Service worker that keeps card images in the browser's Cache Storage.
//
// Images go through next/image, so the browser asks for /_next/image?url=…&w=…&q=….
// The first request for an image goes to the network and the response is saved;
// every later request for the same image is answered from the cache, with no
// network at all, even after a reload or offline. Other requests are not touched.
//
// Image URLs are stable (picsum.photos with the word id as the seed), so a saved
// image never goes stale. To drop every saved image, change CACHE.

const CACHE = "images-v1";
// Oldest images are deleted beyond this many, so the cache cannot grow without end.
const MAX_ENTRIES = 1500;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name.startsWith("images-") && name !== CACHE).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname !== "/_next/image") return;
  event.respondWith(cacheFirst(event));
});

async function cacheFirst(event) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(event.request);
  if (cached) return cached;

  const response = await fetch(event.request);
  if (response.ok) {
    event.waitUntil(cache.put(event.request, response.clone()).then(() => trim(cache)));
  }
  return response;
}

/** Deletes the oldest entries (keys come back in the order they were added). */
async function trim(cache) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES)).map((key) => cache.delete(key)));
}

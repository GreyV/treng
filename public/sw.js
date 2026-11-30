// Service worker that keeps the whole app working offline.
//
// On install it saves every file of the build (HTML pages, JS, CSS, fonts) in
// Cache Storage, and from then on answers requests for them from the cache, with
// or without a network. Pictures come from picsum, another origin, and are not
// touched.
//
// VERSION, PRECACHE and DATA are filled in by scripts/build-sw.mjs after next
// build, in out/sw.js; this file in public/ is the template. Any change to the
// app changes VERSION, so the browser sees a new sw.js and installs it next to
// the running one. The new version waits until the page asks it to take over
// (the "Update" banner, see UpdateBanner.tsx), or until every tab of the app is
// closed: a page never gets new files in the middle of a session.
//
// The word list and translations (DATA, in /data/, see
// scripts/build-words.mjs) are not part of the version: new words need no app
// update. They live in a cache of their own, saved on install if missing and
// served stale-while-revalidate: a page gets the saved copy at once, and a fresh
// one, if the network has it, is saved for the next launch.

const VERSION = "dev";
const PRECACHE = [];
const DATA = [];

const CACHE = `app-${VERSION}`;
const DATA_CACHE = "data";
// Served for a page that is not in the cache when there is no network.
const NOT_FOUND = "/404";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(
        PRECACHE.map(async (url) => {
          // "reload" skips the HTTP cache, so no stale file from an earlier build gets in.
          const response = await fetch(url, { cache: "reload" });
          // The 404 page comes with status 404, and is kept that way. Any other
          // failed file fails the install, and the running version stays.
          if (!response.ok && url !== NOT_FOUND) throw new Error(`Precache ${url}: ${response.status}`);
          await cache.put(url, response);
        }),
      );
      // Data already saved stays: it is kept fresh while the app runs.
      const data = await caches.open(DATA_CACHE);
      await Promise.all(
        DATA.map(async (url) => {
          if (await data.match(url)) return;
          const response = await fetch(url, { cache: "reload" });
          if (!response.ok) throw new Error(`Precache ${url}: ${response.status}`);
          await data.put(url, response);
        }),
      );
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Files of earlier versions, and the image cache of the old service worker.
      const names = await caches.keys();
      const old = names.filter((name) => name !== CACHE && name !== DATA_CACHE);
      await Promise.all(old.map((name) => caches.delete(name)));
      // Data files this version no longer uses.
      const data = await caches.open(DATA_CACHE);
      const saved = await data.keys();
      await Promise.all(
        saved.filter((request) => !DATA.includes(new URL(request.url).pathname)).map((request) => data.delete(request)),
      );
      // The first install takes over the open page at once, so it works offline
      // without a reload. An update only gets here after the page asked for it.
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") event.respondWith(page(url));
  else if (DATA.includes(url.pathname)) {
    const fresh = refreshData(url.pathname);
    // The worker stays alive until the fresh copy is saved, even after it answered.
    event.waitUntil(fresh.catch(() => {}));
    event.respondWith(data(url.pathname, fresh));
  } else event.respondWith(file(request));
});

/** A page from the cache (any ?query), else the network, else the cached 404 page. */
async function page(url) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(url.pathname, { ignoreSearch: true });
  if (cached) return cached;
  try {
    return await fetch(url);
  } catch {
    return (await cache.match(NOT_FOUND)) ?? Response.error();
  }
}

/** A file from the cache, else the network. */
async function file(request) {
  const cached = await caches.match(request, { cacheName: CACHE });
  return cached ?? fetch(request);
}

/** Fetches a data file and saves it if the network has it. */
async function refreshData(path) {
  const response = await fetch(path, { cache: "no-cache" });
  if (response.ok) await (await caches.open(DATA_CACHE)).put(path, response.clone());
  return response;
}

/** A data file from the cache (any ?query), else the fresh one. */
async function data(path, fresh) {
  const cached = await caches.match(path, { cacheName: DATA_CACHE, ignoreSearch: true });
  return cached ?? fresh;
}

// Pronome's service worker: lets the web version start and play offline.
// Installing it saves every file of the build (the page, its scripts, the
// engine and all the drum samples), listed by scripts/build-web.sh in
// precache.json. After that the page and the engine come from the network
// when it's there (so updates arrive) and from the cache when it isn't; the
// bundled scripts (named by their contents) and the samples come from the
// cache.

// Set to the build's file list by scripts/build-web.sh, so each new build
// installs afresh.
const BUILD = "60b1d7742c3e";
const CACHE = "pronome-1";
// what to save if there's no list (not built with scripts/build-web.sh)
const SHELL = ["./", "index.html", "pronome_web.wasm", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/favicon.png"];

/** The files to keep: the build's list, or the essentials. */
async function fileList() {
  try {
    const response = await fetch("precache.json", { cache: "no-cache" });
    if (response.ok) return ["./", ...(await response.json())];
  } catch {
    // offline or no list
  }
  return SHELL;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // always the latest (not the browser's own cached copy)
      await cache.addAll((await fileList()).map((file) => new Request(file, { cache: "no-cache" })));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
      // drop what earlier builds saved that this one doesn't have
      const keep = new Set((await fileList()).map((file) => new URL(file, self.registration.scope).href));
      const cache = await caches.open(CACHE);
      for (const request of await cache.keys()) if (!keep.has(request.url)) await cache.delete(request);
      await self.clients.claim();
    })()
  );
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (e) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    throw e;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const lasting = url.pathname.includes("/assets/") || url.pathname.includes("/samples/") || url.pathname.includes("/icons/");
  event.respondWith(lasting ? cacheFirst(request) : networkFirst(request));
});

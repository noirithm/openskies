// Open Skies service worker.
// Caches the app shell so the app opens offline. Air-quality API calls are NOT
// cached here: the app stores its own labelled snapshots (src/lib/offlineCache.ts).
const VERSION = "v1";
const STATIC = `openskies-static-${VERSION}`;
const PAGES = `openskies-pages-${VERSION}`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const statics = await caches.open(STATIC);
      await statics.addAll(["/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"]);
      const pages = await caches.open(PAGES);
      await pages.add("/");
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC, PAGES]);
      for (const k of await caches.keys()) if (!keep.has(k)) await caches.delete(k);
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // API, map tiles: leave to the network

  // Page loads: network first, fall back to the cached shell when offline.
  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res.ok) (await caches.open(PAGES)).put("/", res.clone());
          return res;
        } catch {
          return (await caches.match("/")) || Response.error();
        }
      })()
    );
    return;
  }

  // Hashed build assets, icons, splash images: cache first.
  if (/^\/(_next\/static|icons|splash)\//.test(url.pathname)) {
    event.respondWith(
      (async () => {
        const hit = await caches.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) (await caches.open(STATIC)).put(req, res.clone());
        return res;
      })()
    );
  }
});

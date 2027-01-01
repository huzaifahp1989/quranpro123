/*
 * Quran Pro service worker.
 *
 * Goal: make the app installable and usable offline without changing how
 * anything behaves while online.
 *
 *  - App shell  : precached on install, served for every navigation when offline.
 *  - Build assets (JS/CSS/fonts): stale-while-revalidate, so repeat visits load instantly.
 *  - Quran text : network-first with a cache fallback (surah lists, surah editions,
 *                 translations, tafseer, juz payloads and the reciter catalogue).
 *  - Audio      : played files are cached in the background so a surah you have
 *                 listened to keeps playing offline. Existing audio playback is
 *                 never delayed or re-routed — range requests always hit the network
 *                 first and only fall back to the cache when the network is gone.
 */

const VERSION = "v1";
const CACHE = {
  shell: `qp-shell-${VERSION}`,
  assets: `qp-assets-${VERSION}`,
  data: `qp-data-${VERSION}`,
  audio: `qp-audio-${VERSION}`,
};
const KEEP = Object.values(CACHE);

const SHELL_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/favicon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

// Cross-origin hosts that serve JSON/Quran text we are happy to replay offline.
const DATA_HOSTS = new Set([
  "api.alquran.cloud",
  "quranenc.com",
  "hadeethenc.com",
  "cdn.jsdelivr.net",
  "mp3quran.net",
  "api.quran.com",
]);

const FONT_HOSTS = new Set([
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "static.qurancdn.com",
]);

// Same-origin API routes that are deterministic per URL and safe to cache.
const API_OFFLINE_PREFIXES = ["/api/juz/", "/api/surah/", "/api/surahs"];

// Don't hoard huge recitation files automatically — only cache what fits.
const MAX_AUTO_AUDIO_BYTES = 8 * 1024 * 1024;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE.shell);
      await Promise.allSettled(
        SHELL_URLS.map((url) => cache.add(new Request(url, { cache: "reload" })))
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("qp-") && !KEEP.includes(key))
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "skip-waiting") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  // Page loads: network first so deploys are picked up, cached shell when offline.
  if (req.mode === "navigate") {
    event.respondWith(navigationHandler(req));
    return;
  }

  const isAudio = /\.mp3$/i.test(url.pathname) || url.pathname.startsWith("/quran-audio/");
  if (isAudio) {
    event.respondWith(audioHandler(event));
    return;
  }

  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith("/api/")) {
      if (API_OFFLINE_PREFIXES.some((p) => url.pathname.startsWith(p))) {
        event.respondWith(networkFirst(req, CACHE.data));
      }
      // Search, sessions and bookmarks stay online-only.
      return;
    }
    event.respondWith(staleWhileRevalidate(req, CACHE.assets));
    return;
  }

  if (DATA_HOSTS.has(url.hostname)) {
    event.respondWith(networkFirst(req, CACHE.data));
    return;
  }
  if (FONT_HOSTS.has(url.hostname)) {
    event.respondWith(cacheFirst(req, CACHE.assets));
  }
});

async function navigationHandler(req) {
  const cache = await caches.open(CACHE.shell);
  try {
    const res = await fetch(req);
    if (res && res.ok) {
      // One shell entry serves every route (the app is a single-page app).
      cache.put("/index.html", res.clone()).catch(() => {});
    }
    return res;
  } catch (err) {
    const cached =
      (await cache.match("/index.html")) ||
      (await cache.match("/")) ||
      (await caches.match("/index.html"));
    if (cached) return cached;
    throw err;
  }
}

async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  const network = fetch(req)
    .then((res) => {
      if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
      return res;
    })
    .catch(() => undefined);
  if (cached) return cached;
  const res = await network;
  return res || Response.error();
}

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  if (cached) return cached;
  const res = await fetch(req);
  if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
  return res;
}

async function networkFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
    return res;
  } catch (err) {
    const cached = await cache.match(req);
    if (cached) return cached;
    throw err;
  }
}

async function audioHandler(event) {
  const req = event.request;
  const cache = await caches.open(CACHE.audio);
  const cached = await cache.match(req.url);

  // Media elements stream via Range requests. Those must always reach the network
  // so seeking stays instant; the cache is only a safety net for when it is gone.
  if (req.headers.has("range")) {
    try {
      const res = await fetch(req);
      // Opportunistically keep a full copy small enough to be worth storing.
      if (!cached && shouldAutoCache(res)) {
        event.waitUntil(populateAudio(cache, req.url));
      }
      return res;
    } catch (err) {
      if (cached) return cached;
      throw err;
    }
  }

  if (cached) {
    event.waitUntil(populateAudio(cache, req.url));
    return cached;
  }

  const res = await fetch(req);
  if (res && (res.ok || res.type === "opaque")) {
    cache.put(req.url, res.clone()).catch(() => {});
  }
  return res;
}

function shouldAutoCache(res) {
  if (!res) return false;
  const range = res.headers.get("content-range");
  const total = range
    ? Number((range.match(/\/(\d+)\s*$/) || [])[1])
    : Number(res.headers.get("content-length"));
  return Number.isFinite(total) && total > 0 && total <= MAX_AUTO_AUDIO_BYTES;
}

async function populateAudio(cache, url) {
  try {
    const res = await fetch(new Request(url, { cache: "reload" }));
    if (!res || !(res.ok || res.type === "opaque")) return;
    if (!shouldAutoCache(res) && res.type !== "opaque") return;
    await cache.put(url, res.clone());
  } catch {
    /* offline or aborted — try again next time */
  }
}

const CACHE_NAME = "weekly-availability-v1";

const APP_SHELL_ASSETS = [
  "./",
  "./index.html",
  "./editor.html",
  "./styles.css",
  "./app.js",
  "./favicon.svg",
  "./manifest.webmanifest",
  "./editor.webmanifest",
  "./js/constants.js",
  "./js/env.js",
  "./js/events.js",
  "./js/overlays.js",
  "./js/publish.js",
  "./js/render.js",
  "./js/schedule-model.js",
  "./js/state.js",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          APP_SHELL_ASSETS.map((asset) =>
            cache.add(new Request(asset, { cache: "reload" })).catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes("/__api/")) return;

  // Network-first with cache fallback so updates deploy immediately while still working offline.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok && response.type === "basic") {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;
        if (request.mode === "navigate") {
          const fallback = url.pathname.toLowerCase().endsWith("/editor.html")
            ? "./editor.html"
            : "./index.html";
          const page = await caches.match(fallback, { ignoreSearch: true });
          if (page) return page;
        }
        return new Response("Offline", { status: 503, statusText: "Offline" });
      })
  );
});

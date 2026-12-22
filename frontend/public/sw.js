const SHELL_CACHE = "bayan-studio-shell-v8.4.0";
const SHELL_CORE_URLS = [
  "/",
  "/studio/",
  "/manifest.webmanifest",
  "/favicon.ico",
  "/icons/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/brand/bayan-icon-dark.svg",
  "/brand/bayan-icon-light.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          SHELL_CORE_URLS.map((u) => cache.add(new Request(u, { cache: "reload" }))),
        ),
      )
      .then(() => {
        // First-ever install activates immediately; upgrades wait for user confirmation so active Studio sessions are never interrupted
        if (!self.registration.active) {
          return self.skipWaiting();
        }
        return undefined;
      }),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("bayan-studio-shell-") && k !== SHELL_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", async (event) => {
  const data = event.data;
  if (!data) return;
  if (data.type === "SKIP_WAITING") {
    await self.skipWaiting();
    return;
  }
  if (data.type !== "CHECK_OFFLINE_STATUS") return;
  try {
    const cache = await caches.open(SHELL_CACHE);
    const keys = await cache.keys();
    const hasStudio = keys.some(
      (r) => r.url.endsWith("/studio/") || r.url.endsWith("/studio/index.html") || r.url.endsWith("/index.html"),
    );
    event.ports?.[0]?.postMessage({
      shellReady: hasStudio && keys.length >= 2,
      cachedAssetCount: keys.length,
    });
  } catch {
    event.ports?.[0]?.postMessage({ shellReady: false, cachedAssetCount: 0 });
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Never intercept local backend API routes, marketing showcase videos (/media/), or Hugging Face ONNX model downloads
  // (Transformers.js caches ONNX shards directly in its own 'transformers-cache' Cache API store)
  if (
    req.headers.has("range") ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/media/") ||
    url.hostname.includes("workers.dev") ||
    url.hostname.includes("huggingface.co") ||
    url.hostname.includes("hf.co") ||
    url.hostname.includes("cdn-lfs")
  ) {
    return;
  }

  // Same-origin application shell & bundled JS/CSS/WASM assets
  if (url.origin === self.location.origin) {
    // HTML document navigations: Network-First so new deployments never serve stale hashed chunk links,
    // with automatic route-aware Cache fallback when offline.
    if (req.mode === "navigate") {
      event.respondWith(
        caches.open(SHELL_CACHE).then(async (cache) => {
          try {
            const live = await fetch(req.url, {
              cache: "no-cache",
              credentials: "same-origin",
              redirect: "manual",
            });
            if (live && live.type === "opaqueredirect") {
              return live;
            }
            if (live && live.ok && live.type === "basic" && !live.redirected) {
              cache.put(req, live.clone()).catch(() => undefined);
            }
            return live;
          } catch {
            const exact = await cache.match(req);
            if (exact) return exact;
            if (url.pathname.startsWith("/studio")) {
              const studioFallback =
                (await cache.match("/studio/index.html")) || (await cache.match("/studio/"));
              if (studioFallback) return studioFallback;
            }
            const fallback = (await cache.match("/index.html")) || (await cache.match("/"));
            if (fallback) return fallback;
            return new Response("Offline — cached Bayan Studio shell unavailable for this route.", {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" },
            });
          }
        }),
      );
      return;
    }

    // Hashed static assets & icons: Cache-First with background refresh
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        const networkPromise = fetch(req)
          .then((resp) => {
            if (resp && resp.ok && resp.type === "basic") {
              cache.put(req, resp.clone()).catch(() => undefined);
            }
            return resp;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        const live = await networkPromise;
        if (live) return live;

        return new Response("Offline — cached Bayan Studio asset unavailable.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }),
    );
  }
});

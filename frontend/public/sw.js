const SHELL_CACHE = "bayan-studio-shell-v4";
const SHELL_CORE_URLS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_CORE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting()),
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
  if (!data || data.type !== "CHECK_OFFLINE_STATUS") return;
  try {
    const cache = await caches.open(SHELL_CACHE);
    const keys = await cache.keys();
    const hasIndex = keys.some((r) => r.url.endsWith("/") || r.url.endsWith("/index.html"));
    event.ports?.[0]?.postMessage({
      shellReady: hasIndex && keys.length >= 2,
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

  // Never intercept local backend API routes or Hugging Face ONNX model downloads
  // (Transformers.js caches ONNX shards directly in its own 'transformers-cache' Cache API store)
  if (
    url.pathname.startsWith("/api/") ||
    url.hostname.includes("huggingface.co") ||
    url.hostname.includes("hf.co") ||
    url.hostname.includes("cdn-lfs")
  ) {
    return;
  }

  // Same-origin application shell & bundled JS/CSS/WASM assets: cache-first with background refresh
  if (url.origin === self.location.origin) {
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

        // Offline SPA navigation fallback
        if (req.mode === "navigate") {
          const fallback = (await cache.match("./index.html")) || (await cache.match("./"));
          if (fallback) return fallback;
        }
        return new Response("Offline — cached Bayan Studio shell unavailable for this resource.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }),
    );
  }
});

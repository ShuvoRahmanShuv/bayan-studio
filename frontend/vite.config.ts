import { resolve } from "node:path";
import { defineConfig } from "vite";

function studioRouteRewritePlugin() {
  return {
    name: "studio-route-rewrite",
    configureServer(server: { middlewares: { use: (fn: (req: { url?: string }, res: unknown, next: () => void) => void) => void } }) {
      server.middlewares.use((req, _res, next) => {
        if (req.url === "/studio") {
          req.url = "/studio/index.html";
        }
        next();
      });
    },
    configurePreviewServer(server: { middlewares: { use: (fn: (req: { url?: string }, res: unknown, next: () => void) => void) => void } }) {
      server.middlewares.use((req, _res, next) => {
        if (req.url === "/studio" || req.url === "/studio/") {
          req.url = "/studio/index.html";
        }
        next();
      });
    },
  };
}

export default defineConfig({
  base: "/",
  server: {
    host: "127.0.0.1",
    port: 5173,
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "credentialless",
    },
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "credentialless",
    },
  },
  worker: {
    format: "es",
    plugins: () => [
      {
        name: "drop-oversized-ort-wasm",
        generateBundle(_opts, bundle) {
          for (const key of Object.keys(bundle)) {
            if (key.includes("ort-wasm") && key.endsWith(".wasm")) {
              delete bundle[key];
            }
          }
        },
      },
    ],
  },
  plugins: [
    studioRouteRewritePlugin(),
    {
      name: "drop-oversized-ort-wasm-main",
      generateBundle(_opts, bundle) {
        for (const key of Object.keys(bundle)) {
          if (key.includes("ort-wasm") && key.endsWith(".wasm")) {
            delete bundle[key];
          }
        }
      },
    },
  ],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "esnext",
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        studio: resolve(__dirname, "studio/index.html"),
      },
    },
  },
});

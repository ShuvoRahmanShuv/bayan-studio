import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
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
  },
});

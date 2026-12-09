# Bayan Studio — Free Public Website Deployment Guide (Cloudflare Pages + GitHub Pages)

Bayan Studio's production web bundle (`frontend/dist`, **`~812 KB`** total across 12 static files) requires **zero backend server**, **zero database server**, and **\$0/month** to host worldwide.

---

## 1. Primary Production Host: Cloudflare Pages Free (Recommended)

**Why Cloudflare Pages Free:** Unlimited static bandwidth, global CDN, automatic HTTPS on `*.pages.dev` (zero domain purchase needed), commercial use allowed, **zero credit card required**, and native `_headers` support for Cross-Origin Isolation (`COOP`/`COEP`) enabling multi-threaded ONNX Runtime Web WASM.

### A. One-Command CLI Deploy (Direct from Your Machine)

```powershell
# 1. Build production bundle (frontend/dist)
cd frontend
npm.cmd run build

# 2. Authenticate once via official browser OAuth (never paste tokens into chat)
cd ..
npx.cmd wrangler@latest login

# 3. Create & deploy to Cloudflare Pages Free (gives https://bayan-studio.pages.dev)
npx.cmd wrangler@latest pages project create bayan-studio --production-branch main
npx.cmd wrangler@latest pages deploy frontend/dist --project-name bayan-studio
```

### B. Automatic Git-Triggered Continuous Deployment (Zero Manual Deploys)

1. Push the repository to GitHub (`ShuvoRahmanShuv/bayan-studio`).
2. In **Cloudflare Dashboard -> Workers & Pages -> Create -> Pages -> Connect to Git**:
   - Select repository: `bayan-studio`
   - Production branch: `main`
   - Build command: `cd frontend && npm ci && npm run build`
   - Build output directory: `frontend/dist`
   - Environment variables: none required (zero secrets, zero API keys!).
3. Every push to `main` rebuilds and publishes automatically within ~30 seconds (up to 500 free builds/month).

---

## 2. Included Cloudflare Security & Isolation Headers

`frontend/public/_headers` is copied automatically into `frontend/dist/_headers`:

```text
/*
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: credentialless
  Cross-Origin-Resource-Policy: same-origin
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), geolocation=(), microphone=(self)
```

---

## 3. Secondary Free Open-Source Mirror: GitHub Pages

An automatic GitHub Actions workflow is included at `.github/workflows/deploy-pages.yml` for non-commercial open-source mirroring on `https://shuvorahmanshuv.github.io/bayan-studio/`:
- Uses relative asset paths (`base: "./"` in `frontend/vite.config.ts`) so subpath hosting works cleanly.
- Note: GitHub Pages does not emit custom COOP/COEP headers, so ONNX Runtime Web falls back cleanly to single-threaded WASM or WebGPU while preserving full functionality.

---

## 4. Verifying a Live Public Deployment

After deployment completes, verify outside localhost:
1. Open the live `https://*.pages.dev` URL on desktop and on Android Chrome.
2. Open DevTools -> **Network** -> confirm **zero** requests to `127.0.0.1` or `localhost`.
3. Verify response headers include `cross-origin-opener-policy: same-origin` and `cross-origin-embedder-policy: credentialless`.
4. Confirm top bar displays `ON-DEVICE AI · WebGPU + WebCodecs` (or `WASM CPU + WebCodecs`) and `App Shell: Offline Ready`.
5. Upload a short Arabic MP4 -> verify transcription, English translation, live overlay editing, and burned-in MP4 download work end-to-end.

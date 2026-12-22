const { app, BrowserWindow, Menu, dialog, shell, ipcMain } = require("electron");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { probeHardwareEncoders, runNativeExport, cancelNativeExport } = require("./nativeExporter.cjs");
const DESKTOP_PKG = require("./package.json");
const APP_VERSION = String(DESKTOP_PKG.version || "8.4.0");
const APP_SHORT_VERSION = APP_VERSION.split(".").slice(0, 2).join(".");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
};

let mainWindow = null;
let splashWindow = null;
let staticServer = null;
let staticPort = 0;
let sidecarProc = null;
let sidecarBaseUrl = "";

function isStorePackage() {
  if (process.windowsStore) return true;
  if (process.env.BAYAN_STORE_BUILD === "1") return true;
  try {
    const marker = path.join(process.resourcesPath || "", "msix-store-package.json");
    if (fs.existsSync(marker)) return true;
  } catch {
    /* ignore */
  }
  return false;
}

function resolveWebRoot() {
  const packaged = path.join(__dirname, "web");
  if (fs.existsSync(path.join(packaged, "index.html"))) return packaged;
  return path.resolve(__dirname, "..", "frontend", "dist");
}

/**
 * Starts a local loopback static asset server inside Electron's main process
 * with Cross-Origin Isolation headers (COOP/COEP) so WebGPU, multi-threaded WASM,
 * WebCodecs H.264 MP4 export, and Cache API model caching work identically to HTTPS.
 */
function startStaticServer(webRoot) {
  const resolvedRoot = path.resolve(webRoot);
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        // Block DNS-rebinding attacks against the local loopback static server
        const hostHeader = String(req.headers.host || "").toLowerCase();
        if (
          staticPort > 0 &&
          hostHeader !== `127.0.0.1:${staticPort}` &&
          hostHeader !== `localhost:${staticPort}`
        ) {
          res.writeHead(403);
          res.end("Forbidden Host");
          return;
        }
        const cleanUrl = (req.url || "/").split("?")[0];
        const rel = decodeURIComponent(cleanUrl === "/" ? "index.html" : cleanUrl.replace(/^\/+/, ""));
        const safePath = path.resolve(resolvedRoot, rel);
        if (safePath !== resolvedRoot && !safePath.startsWith(resolvedRoot + path.sep)) {
          res.writeHead(403);
          res.end("Forbidden");
          return;
        }
        let target = path.join(resolvedRoot, "index.html");
        if (fs.existsSync(safePath)) {
          const stat = fs.statSync(safePath);
          if (stat.isFile()) {
            target = safePath;
          } else if (stat.isDirectory() && fs.existsSync(path.join(safePath, "index.html"))) {
            target = path.join(safePath, "index.html");
          }
        } else if (cleanUrl.startsWith("/studio") && fs.existsSync(path.join(resolvedRoot, "studio", "index.html"))) {
          target = path.join(resolvedRoot, "studio", "index.html");
        }
        const ext = path.extname(target).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
          "Cross-Origin-Opener-Policy": "same-origin",
          "Cross-Origin-Embedder-Policy": "credentialless",
          "X-Content-Type-Options": "nosniff",
          "X-Frame-Options": "DENY",
          "Referrer-Policy": "strict-origin-when-cross-origin",
        });
        fs.createReadStream(target).pipe(res);
      } catch {
        res.writeHead(500);
        res.end("Internal asset server error");
      }
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      staticServer = server;
      staticPort = typeof addr === "object" && addr ? addr.port : 0;
      resolve(staticPort);
    });
  });
}

function probeHealth(url) {
  return new Promise((resolve) => {
    const req = http.get(`${url}/api/health`, { timeout: 1200 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
  });
}

/**
 * Optional Native Turbo Sidecar: if Bayan Studio's high-performance local Python/FFmpeg QSV
 * engine is present alongside the desktop app (or already running locally), spawn/connect it
 * silently with zero terminal window. On fresh PCs without Python, Electron runs 100% standalone
 * using the built-in On-Device WebGPU/WASM + WebCodecs H.264 engine.
 */
async function maybeStartLocalTurboSidecar() {
  // Microsoft Store MSIX packages run 100% standalone (Cloud AI + On-Device WebGPU/WASM AI)
  // without probing local dev ports or spawning external Python interpreters unless explicitly opted in.
  if (isStorePackage() && process.env.BAYAN_ENABLE_SIDECAR !== "1") {
    return;
  }
  // Check if local engine already running on default port
  if (await probeHealth("http://127.0.0.1:8000")) {
    sidecarBaseUrl = "http://127.0.0.1:8000";
    return;
  }
  const candidates = [
    path.resolve(__dirname, "..", "backend"),
    path.resolve(process.resourcesPath || "", "backend"),
  ];
  for (const backendDir of candidates) {
    const pyExe = path.join(backendDir, ".venv", "Scripts", "pythonw.exe");
    const pyFallback = path.join(backendDir, ".venv", "Scripts", "python.exe");
    const runner = fs.existsSync(pyExe) ? pyExe : fs.existsSync(pyFallback) ? pyFallback : null;
    if (!runner || !fs.existsSync(path.join(backendDir, "app", "main.py"))) continue;

    const sidecarPort = 18765;
    sidecarProc = spawn(
      runner,
      ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", String(sidecarPort)],
      {
        cwd: backendDir,
        windowsHide: true,
        stdio: "ignore",
        env: { ...process.env, PYTHONIOENCODING: "utf-8" },
      },
    );
    const url = `http://127.0.0.1:${sidecarPort}`;
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 350));
      if (await probeHealth(url)) {
        sidecarBaseUrl = url;
        return;
      }
    }
    break;
  }
}

function createSplashWindow(iconPath) {
  const splash = new BrowserWindow({
    width: 440,
    height: 300,
    frame: false,
    resizable: false,
    movable: true,
    transparent: false,
    backgroundColor: "#0A0D14",
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    show: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  const splashHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0;}
    body{width:440px;height:300px;background:radial-gradient(70% 60% at 50% 35%,#151F33 0%,#0A0D14 78%);
      color:#FAF9F6;font-family:'Segoe UI',system-ui,sans-serif;display:flex;flex-direction:column;
      align-items:center;justify-content:center;gap:14px;border:1px solid rgba(226,190,91,0.28);overflow:hidden;}
    .title{font-size:22px;font-weight:700;letter-spacing:-0.02em;}
    .sub{font-family:Consolas,monospace;font-size:11px;color:#E2BE5B;letter-spacing:0.2em;text-transform:uppercase;}
    .bar{width:190px;height:3px;border-radius:99px;background:rgba(255,255,255,0.12);overflow:hidden;margin-top:8px;}
    .bar i{display:block;width:45%;height:100%;background:linear-gradient(90deg,#CFA43A,#F0D176);animation:slide 1.2s ease-in-out infinite;}
    .note{font-size:11.5px;color:#A4ADBE;}
    @keyframes slide{0%{transform:translateX(-110%);}100%{transform:translateX(260%);}}
  </style></head><body>
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="2" width="60" height="60" rx="15" fill="#131B2B" stroke="#E2BE5B" stroke-opacity="0.38" stroke-width="1.5"/>
      <rect x="14.5" y="13" width="6.5" height="38" rx="3.25" fill="#FAF9F6"/>
      <path d="M24.5 13H37.2C43.3 13 47.6 16.4 47.6 21.4C47.6 26.4 43.3 29.8 37.2 29.8H24.5V24.4H36.6C39.5 24.4 41.4 23.2 41.4 21.4C41.4 19.6 39.5 18.4 36.6 18.4H24.5V13Z" fill="#FAF9F6"/>
      <rect x="27" y="19.8" width="2.4" height="3.2" rx="1.2" fill="#E2BE5B"/>
      <rect x="31" y="18.8" width="2.4" height="5.2" rx="1.2" fill="#E2BE5B"/>
      <rect x="35" y="20.1" width="2.4" height="2.6" rx="1.2" fill="#E2BE5B"/>
      <path d="M24.5 33.4H39.4C46.1 33.4 50.8 37.1 50.8 42.2C50.8 47.3 46.1 51 39.4 51H24.5V45.5H38.8C42.2 45.5 44.4 44.2 44.4 42.2C44.4 40.2 42.2 38.9 38.8 38.9H24.5V33.4Z" fill="#E2BE5B"/>
      <rect x="27" y="40.6" width="11.5" height="3.2" rx="1.6" fill="#FAF9F6" fill-opacity="0.92"/>
    </svg>
    <div class="title">Bayan Studio</div>
    <div class="sub">Version ${APP_SHORT_VERSION} · Universal Cross-Platform Hybrid AI</div>
    <div class="bar"><i></i></div>
    <div class="note">Initializing local studio workspace…</div>
  </body></html>`;
  void splash.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(splashHtml)}`);
  return splash;
}

function showAboutDialog() {
  if (!mainWindow) return;
  void dialog.showMessageBox(mainWindow, {
    type: "info",
    title: "About Bayan Studio",
    message: `Bayan Studio v${APP_VERSION}`,
    detail:
      "Independent Zero-Cost AI Video Captioning, Bangla (বাংলা) & Multilingual Translation Studio.\n\n" +
      "• Customer-First Daily Quotas: 30 min/day Guest & 60 min/day Free Account (UTC / 06:00 AM BST daily reset; failed jobs never charged) + unlimited local MP4 & offline Desktop AI\n" +
      "• Local Video Privacy: Original video files & MP4 rendering stay 100% local on your device\n" +
      "• Cloud AI Router: Groq primary + Cloudflare Workers AI ZDR failover + opt-in Gemini 3.5 / OpenRouter Free & BYOK\n" +
      "• Hardened Security: Sandboxed Electron renderer, loopback DNS-rebinding guards, signed guest tokens & CSRF/rate-limit defenses\n" +
      "• Independent Caption Background: Tight text-wrapping box with color, opacity, padding, radius & per-caption overrides\n" +
      "• Local Offline Mode: On-Device Whisper (WebGPU / WASM & Local CTranslate2) + NLLB-200 / Opus-MT\n" +
      "• Export: WebCodecs H.264 / Intel Quick Sync QSV Burned-In MP4 + ASS / VTT / SRT / TXT\n" +
      "• Website: https://bayan-studio.pages.dev\n" +
      "• License: MIT (original source code); third-party libraries & optional AI models (including CC-BY-NC-4.0 NLLB-200) remain under their own licenses (see THIRD_PARTY_NOTICES.md)",
    buttons: ["OK"],
  });
}

async function createMainWindow() {
  const storeBuild = isStorePackage();
  const iconPath = path.join(__dirname, "icon.ico");
  splashWindow = createSplashWindow(iconPath);

  const webRoot = resolveWebRoot();
  const port = await startStaticServer(webRoot);
  await maybeStartLocalTurboSidecar();

  const helpSubmenu = [
    { label: "Bayan Studio Website", click: () => void shell.openExternal("https://bayan-studio.pages.dev/") },
    { label: "Privacy & Data Handling", click: () => void shell.openExternal("https://bayan-studio.pages.dev/privacy/") },
    { label: "Support & Contact", click: () => void shell.openExternal("https://bayan-studio.pages.dev/contact/") },
  ];
  if (!storeBuild) {
    helpSubmenu.push({
      label: "GitHub Releases",
      click: () => void shell.openExternal("https://github.com/ShuvoRahmanShuv/bayan-studio/releases"),
    });
  }
  helpSubmenu.push({ type: "separator" }, { label: "About Bayan Studio", click: () => showAboutDialog() });

  const menu = Menu.buildFromTemplate([
    {
      label: "File",
      submenu: [{ role: "reload" }, { type: "separator" }, { role: "quit" }],
    },
    {
      label: "Edit",
      submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }],
    },
    {
      label: "View",
      submenu: [{ role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { type: "separator" }, { role: "togglefullscreen" }],
    },
    {
      label: "Help",
      submenu: helpSubmenu,
    },
  ]);
  Menu.setApplicationMenu(menu);

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: `Bayan Studio v${APP_VERSION} — AI Video Caption & Translation Studio`,
    backgroundColor: "#0A0D14",
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.once("ready-to-show", () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
      splashWindow = null;
    }
    mainWindow?.show();
  });

  // Allow users to choose destination folder cleanly when downloading MP4s/subtitles
  mainWindow.webContents.session.on("will-download", (_ev, item) => {
    item.on("done", (_e, state) => {
      if (state === "completed" && item.getSavePath()) {
        // File saved cleanly to user-selected or Downloads folder
      }
    });
  });

  // Open external links in system browser safely (HTTPS only)
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  // Prevent untrusted external navigation from hijacking the local Electron studio window
  mainWindow.webContents.on("will-navigate", (event, targetUrl) => {
    if (!targetUrl.startsWith(`http://127.0.0.1:${port}/`)) {
      event.preventDefault();
      if (targetUrl.startsWith("https://")) {
        void shell.openExternal(targetUrl);
      }
    }
  });

  mainWindow.webContents.on("render-process-gone", (_ev, details) => {
    if (details.reason === "clean-exit") return;
    if (mainWindow && !mainWindow.isDestroyed()) {
      void dialog
        .showMessageBox(mainWindow, {
          type: "warning",
          title: "Bayan Studio — Workspace Reload Needed",
          message: "The Bayan Studio rendering process stopped unexpectedly.",
          detail: "Click Reload to restore your workspace. Saved projects stay safely in local storage.",
          buttons: ["Reload Workspace", "Close"],
          defaultId: 0,
        })
        .then(({ response }) => {
          if (response === 0 && mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.reload();
          }
        });
    }
  });

  const searchParams = new URLSearchParams();
  if (sidecarBaseUrl) searchParams.set("sidecar", sidecarBaseUrl);
  if (storeBuild) searchParams.set("store", "1");
  searchParams.set("v", APP_VERSION);
  const queryString = searchParams.toString();
  const query = queryString ? `?${queryString}` : "";
  const entryRoute = fs.existsSync(path.join(webRoot, "studio", "index.html")) ? "/studio/" : "/";
  await mainWindow.loadURL(`http://127.0.0.1:${port}${entryRoute}${query}`);
}

ipcMain.handle("bayan:pick-folder", async () => {
  if (!mainWindow) return null;
  const res = await dialog.showOpenDialog(mainWindow, {
    title: "Select Export Folder",
    properties: ["openDirectory", "createDirectory"],
  });
  return res.canceled ? null : res.filePaths[0] || null;
});

ipcMain.handle("bayan:get-sidecar-url", () => sidecarBaseUrl);
ipcMain.handle("bayan:get-app-info", () => ({
  version: APP_VERSION,
  isStorePackage: isStorePackage(),
  platform: process.platform,
  storeId: "9MZNZZ27GZFW",
}));
ipcMain.handle("bayan:open-downloads-folder", async () => {
  const dir = app.getPath("downloads");
  if (!dir || !fs.existsSync(dir)) return false;
  const err = await shell.openPath(dir);
  return err === "";
});

ipcMain.handle("bayan:reveal-file", (_ev, filePath) => {
  if (typeof filePath === "string" && filePath.trim() && fs.existsSync(filePath)) {
    shell.showItemInFolder(filePath);
    return true;
  }
  return false;
});

ipcMain.handle("bayan:probe-native-export", (_ev, forceRefresh) => {
  return probeHardwareEncoders(Boolean(forceRefresh));
});

ipcMain.handle("bayan:run-native-export", async (ev, payload) => {
  const sender = ev.sender;
  return runNativeExport(payload, (progressObj) => {
    try {
      if (!sender.isDestroyed()) {
        sender.send("bayan:native-export-progress", progressObj);
      }
    } catch {
      /* ignore closed window */
    }
  });
});

ipcMain.handle("bayan:cancel-native-export", (_ev, exportId) => {
  return cancelNativeExport(exportId);
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createMainWindow().catch((err) => {
      if (splashWindow && !splashWindow.isDestroyed()) {
        splashWindow.close();
        splashWindow = null;
      }
      dialog.showErrorBox(
        "Bayan Studio Startup Error",
        `Bayan Studio could not start its local workspace.\n\n${err && err.message ? err.message : String(err)}`,
      );
      app.quit();
    });
  });

  function cleanupBackgroundResources() {
    if (sidecarProc && !sidecarProc.killed) {
      try {
        sidecarProc.kill();
      } catch {
        /* ignore */
      }
    }
    if (staticServer) {
      try {
        staticServer.close();
      } catch {
        /* ignore */
      }
    }
  }

  app.on("before-quit", cleanupBackgroundResources);

  app.on("window-all-closed", () => {
    cleanupBackgroundResources();
    if (process.platform !== "darwin") app.quit();
  });
}

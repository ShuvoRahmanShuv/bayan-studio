const { app, BrowserWindow, dialog, shell, ipcMain } = require("electron");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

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
};

let mainWindow = null;
let staticServer = null;
let staticPort = 0;
let sidecarProc = null;
let sidecarBaseUrl = "";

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
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const cleanUrl = (req.url || "/").split("?")[0];
        const rel = decodeURIComponent(cleanUrl === "/" ? "index.html" : cleanUrl.replace(/^\/+/, ""));
        const safePath = path.resolve(webRoot, rel);
        if (!safePath.startsWith(path.resolve(webRoot))) {
          res.writeHead(403);
          res.end("Forbidden");
          return;
        }
        const target = fs.existsSync(safePath) && fs.statSync(safePath).isFile()
          ? safePath
          : path.join(webRoot, "index.html");
        const ext = path.extname(target).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
          "Cross-Origin-Opener-Policy": "same-origin",
          "Cross-Origin-Embedder-Policy": "credentialless",
          "X-Content-Type-Options": "nosniff",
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

async function createMainWindow() {
  const webRoot = resolveWebRoot();
  const port = await startStaticServer(webRoot);
  await maybeStartLocalTurboSidecar();

  const iconPath = path.join(__dirname, "icon.ico");
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: "Bayan Studio — AI Video Caption & Translation Studio",
    backgroundColor: "#090D16",
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  // Allow users to choose destination folder cleanly when downloading MP4s/subtitles
  mainWindow.webContents.session.on("will-download", (_ev, item) => {
    item.on("done", (_e, state) => {
      if (state === "completed" && item.getSavePath()) {
        // File saved cleanly to user-selected or Downloads folder
      }
    });
  });

  // Open external links in system browser safely
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") || url.startsWith("http://")) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  const query = sidecarBaseUrl ? `?sidecar=${encodeURIComponent(sidecarBaseUrl)}` : "";
  await mainWindow.loadURL(`http://127.0.0.1:${port}/${query}`);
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
    void createMainWindow();
  });

  app.on("window-all-closed", () => {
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
    if (process.platform !== "darwin") app.quit();
  });
}

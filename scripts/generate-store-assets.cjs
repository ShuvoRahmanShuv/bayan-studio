/**
 * Bayan Studio — Deterministic High-Resolution Microsoft Store & MSIX Asset Generator
 *
 * Uses plain Node.js + system headless Microsoft Edge (or Chrome) Chromium canvas rendering
 * (zero extra npm dependencies) to rasterize the official Bayan Studio vector mark
 * (`frontend/public/brand/bayan-icon-dark.svg` & `bayan-icon-light.svg`) into every required
 * MSIX scale/targetsize asset and Partner Center Store listing graphic.
 *
 * Usage:
 *   node scripts/generate-store-assets.cjs
 */

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawn } = require("node:child_process");

const repoRoot = path.resolve(__dirname, "..");
const darkSvgPath = path.join(repoRoot, "frontend", "public", "brand", "bayan-icon-dark.svg");
const lightSvgPath = path.join(repoRoot, "frontend", "public", "brand", "bayan-icon-light.svg");
const assetsDir = path.join(repoRoot, "desktop", "store", "assets");
const listingDir = path.join(repoRoot, "desktop", "store", "listing-assets");

fs.mkdirSync(assetsDir, { recursive: true });
fs.mkdirSync(listingDir, { recursive: true });

const darkSvg = fs.readFileSync(darkSvgPath, "utf8");
const lightSvg = fs.readFileSync(lightSvgPath, "utf8");

// Flatten per-pixel SVG linear gradients to exact Bayan Studio brand colors for MSIX tile assets
// so high-DPI 1240x1240 PNGs stay well under Microsoft Store's 204,800-byte per-asset limit.
const darkSvgFlat = darkSvg
  .replace(/fill="url\(#bg-dark\)"/g, 'fill="#0F1624"')
  .replace(/fill="url\(#gold-grad\)"/g, 'fill="#E2BE5B"');

function findBrowserExecutable() {
  const candidates = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error("Neither Microsoft Edge nor Google Chrome was found to rasterize Store SVG assets.");
}

const ASSETS = [
  // StoreLogo (50x50 base)
  { outDir: assetsDir, file: "StoreLogo.scale-100.png", w: 50, h: 50, mode: "icon", pad: 0.04, theme: "dark" },
  { outDir: assetsDir, file: "StoreLogo.scale-125.png", w: 63, h: 63, mode: "icon", pad: 0.04, theme: "dark" },
  { outDir: assetsDir, file: "StoreLogo.scale-150.png", w: 75, h: 75, mode: "icon", pad: 0.04, theme: "dark" },
  { outDir: assetsDir, file: "StoreLogo.scale-200.png", w: 100, h: 100, mode: "icon", pad: 0.04, theme: "dark" },
  { outDir: assetsDir, file: "StoreLogo.scale-400.png", w: 200, h: 200, mode: "icon", pad: 0.04, theme: "dark" },

  // Square44x44Logo (App list & taskbar scales)
  { outDir: assetsDir, file: "Square44x44Logo.scale-100.png", w: 44, h: 44, mode: "icon", pad: 0.04, theme: "dark" },
  { outDir: assetsDir, file: "Square44x44Logo.scale-125.png", w: 55, h: 55, mode: "icon", pad: 0.04, theme: "dark" },
  { outDir: assetsDir, file: "Square44x44Logo.scale-150.png", w: 66, h: 66, mode: "icon", pad: 0.04, theme: "dark" },
  { outDir: assetsDir, file: "Square44x44Logo.scale-200.png", w: 88, h: 88, mode: "icon", pad: 0.04, theme: "dark" },
  { outDir: assetsDir, file: "Square44x44Logo.scale-400.png", w: 176, h: 176, mode: "icon", pad: 0.04, theme: "dark" },

  // Square44x44Logo targetsize (plated, unplated, lightunplated)
  ...[16, 24, 32, 48, 256].flatMap((sz) => [
    { outDir: assetsDir, file: `Square44x44Logo.targetsize-${sz}.png`, w: sz, h: sz, mode: "icon", pad: 0.03, theme: "dark" },
    { outDir: assetsDir, file: `Square44x44Logo.targetsize-${sz}_altform-unplated.png`, w: sz, h: sz, mode: "icon", pad: 0.02, theme: "dark" },
    { outDir: assetsDir, file: `Square44x44Logo.targetsize-${sz}_altform-lightunplated.png`, w: sz, h: sz, mode: "icon", pad: 0.02, theme: "light" },
  ]),

  // Square71x71Logo (Small tile)
  { outDir: assetsDir, file: "Square71x71Logo.scale-100.png", w: 71, h: 71, mode: "tile-square", pad: 0.16, theme: "dark" },
  { outDir: assetsDir, file: "Square71x71Logo.scale-125.png", w: 89, h: 89, mode: "tile-square", pad: 0.16, theme: "dark" },
  { outDir: assetsDir, file: "Square71x71Logo.scale-150.png", w: 107, h: 107, mode: "tile-square", pad: 0.16, theme: "dark" },
  { outDir: assetsDir, file: "Square71x71Logo.scale-200.png", w: 142, h: 142, mode: "tile-square", pad: 0.16, theme: "dark" },
  { outDir: assetsDir, file: "Square71x71Logo.scale-400.png", w: 284, h: 284, mode: "tile-square", pad: 0.16, theme: "dark" },

  // Square150x150Logo (Medium tile - extra bottom space for ShowNameOnTiles)
  { outDir: assetsDir, file: "Square150x150Logo.scale-100.png", w: 150, h: 150, mode: "tile-square", pad: 0.22, offsetY: -0.05, theme: "dark" },
  { outDir: assetsDir, file: "Square150x150Logo.scale-125.png", w: 188, h: 188, mode: "tile-square", pad: 0.22, offsetY: -0.05, theme: "dark" },
  { outDir: assetsDir, file: "Square150x150Logo.scale-150.png", w: 225, h: 225, mode: "tile-square", pad: 0.22, offsetY: -0.05, theme: "dark" },
  { outDir: assetsDir, file: "Square150x150Logo.scale-200.png", w: 300, h: 300, mode: "tile-square", pad: 0.22, offsetY: -0.05, theme: "dark" },
  { outDir: assetsDir, file: "Square150x150Logo.scale-400.png", w: 600, h: 600, mode: "tile-square", pad: 0.22, offsetY: -0.05, theme: "dark" },

  // Square310x310Logo (Large tile)
  { outDir: assetsDir, file: "Square310x310Logo.scale-100.png", w: 310, h: 310, mode: "tile-square", pad: 0.24, offsetY: -0.04, theme: "dark" },
  { outDir: assetsDir, file: "Square310x310Logo.scale-125.png", w: 388, h: 388, mode: "tile-square", pad: 0.24, offsetY: -0.04, theme: "dark" },
  { outDir: assetsDir, file: "Square310x310Logo.scale-150.png", w: 465, h: 465, mode: "tile-square", pad: 0.24, offsetY: -0.04, theme: "dark" },
  { outDir: assetsDir, file: "Square310x310Logo.scale-200.png", w: 620, h: 620, mode: "tile-square", pad: 0.24, offsetY: -0.04, theme: "dark" },
  { outDir: assetsDir, file: "Square310x310Logo.scale-400.png", w: 1240, h: 1240, mode: "tile-square", pad: 0.24, offsetY: -0.04, theme: "dark" },

  // Wide310x150Logo (Wide tile)
  { outDir: assetsDir, file: "Wide310x150Logo.scale-100.png", w: 310, h: 150, mode: "tile-wide", theme: "dark" },
  { outDir: assetsDir, file: "Wide310x150Logo.scale-125.png", w: 388, h: 188, mode: "tile-wide", theme: "dark" },
  { outDir: assetsDir, file: "Wide310x150Logo.scale-150.png", w: 465, h: 225, mode: "tile-wide", theme: "dark" },
  { outDir: assetsDir, file: "Wide310x150Logo.scale-200.png", w: 620, h: 300, mode: "tile-wide", theme: "dark" },
  { outDir: assetsDir, file: "Wide310x150Logo.scale-400.png", w: 1240, h: 600, mode: "tile-wide", theme: "dark" },

  // Microsoft Partner Center Store Listing Brand Artwork
  { outDir: listingDir, file: "Store-AppIcon-300x300.png", w: 300, h: 300, mode: "listing-square", theme: "dark" },
  { outDir: listingDir, file: "Store-BoxArt-1080x1080.png", w: 1080, h: 1080, mode: "listing-square", theme: "dark" },
  { outDir: listingDir, file: "Store-Hero-1920x1080.png", w: 1920, h: 1080, mode: "listing-hero", theme: "dark" },
  { outDir: listingDir, file: "Store-Poster-720x1080.png", w: 720, h: 1080, mode: "listing-poster", theme: "dark" },
];

const payloadJson = JSON.stringify({
  darkSvg,
  darkSvgFlat,
  lightSvg,
  assets: ASSETS.map((a, idx) => ({ ...a, idx, isMsixAsset: a.outDir === assetsDir })),
});

const renderHtml = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Bayan Store Asset Generator</title></head>
<body>
<script>
const PAYLOAD = ${payloadJson};

function loadSvgImage(svgText) {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("SVG load failed")); };
    img.src = url;
  });
}

function drawRadialBg(ctx, w, h) {
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#121A2A");
  bg.addColorStop(1, "#080B12");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.5, h * 0.35, 0, w * 0.5, h * 0.35, Math.max(w, h) * 0.65);
  glow.addColorStop(0, "rgba(226, 190, 91, 0.14)");
  glow.addColorStop(1, "rgba(226, 190, 91, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
}

(async function run() {
  try {
    const darkImg = await loadSvgImage(PAYLOAD.darkSvg);
    const darkFlatImg = await loadSvgImage(PAYLOAD.darkSvgFlat);
    const lightImg = await loadSvgImage(PAYLOAD.lightSvg);

    for (const spec of PAYLOAD.assets) {
      const canvas = document.createElement("canvas");
      canvas.width = spec.w;
      canvas.height = spec.h;
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      const iconImg = spec.theme === "light" ? lightImg : (spec.isMsixAsset ? darkFlatImg : darkImg);

      if (spec.mode === "icon") {
        ctx.clearRect(0, 0, spec.w, spec.h);
        const pad = Math.round(spec.w * (spec.pad || 0));
        const sz = spec.w - pad * 2;
        ctx.drawImage(iconImg, pad, pad, sz, sz);
      } else if (spec.mode === "tile-square") {
        // Solid obsidian slate compresses cleanly well below Microsoft Store's 204,800-byte tile limit
        ctx.fillStyle = "#0D1320";
        ctx.fillRect(0, 0, spec.w, spec.h);
        const pad = Math.round(spec.w * (spec.pad || 0.2));
        const sz = spec.w - pad * 2;
        const dy = Math.round(spec.h * (spec.offsetY || 0));
        ctx.drawImage(iconImg, Math.round((spec.w - sz) / 2), Math.round((spec.h - sz) / 2) + dy, sz, sz);
      } else if (spec.mode === "tile-wide") {
        ctx.fillStyle = "#0D1320";
        ctx.fillRect(0, 0, spec.w, spec.h);
        const iconSz = Math.round(spec.h * 0.48);
        const iconX = Math.round(spec.w * 0.085);
        const iconY = Math.round((spec.h - iconSz) / 2);
        ctx.drawImage(iconImg, iconX, iconY, iconSz, iconSz);

        const textX = iconX + iconSz + Math.round(spec.w * 0.045);
        ctx.fillStyle = "#FAF9F6";
        ctx.font = "700 " + Math.round(spec.h * 0.155) + "px 'Segoe UI', sans-serif";
        ctx.textBaseline = "middle";
        ctx.fillText("Bayan Studio", textX, Math.round(spec.h * 0.42));

        ctx.fillStyle = "#E2BE5B";
        ctx.font = "600 " + Math.round(spec.h * 0.064) + "px 'Segoe UI', sans-serif";
        ctx.fillText("MULTILINGUAL AI CAPTIONS", textX, Math.round(spec.h * 0.62));
      } else if (spec.mode === "listing-square") {
        drawRadialBg(ctx, spec.w, spec.h);
        const sz = Math.round(spec.w * 0.72);
        const x = Math.round((spec.w - sz) / 2);
        ctx.drawImage(iconImg, x, x, sz, sz);
      } else if (spec.mode === "listing-hero") {
        drawRadialBg(ctx, spec.w, spec.h);
        ctx.strokeStyle = "rgba(226, 190, 91, 0.24)";
        ctx.lineWidth = 2;
        ctx.strokeRect(48, 48, spec.w - 96, spec.h - 96);

        const iconSz = 260;
        const iconX = 160;
        const iconY = Math.round((spec.h - iconSz) / 2);
        ctx.drawImage(iconImg, iconX, iconY, iconSz, iconSz);

        const tx = iconX + iconSz + 76;
        ctx.fillStyle = "#E2BE5B";
        ctx.font = "600 28px 'Segoe UI', sans-serif";
        ctx.fillText("FREE WINDOWS STUDIO · HYBRID CLOUD & LOCAL AI", tx, 382);

        ctx.fillStyle = "#FAF9F6";
        ctx.font = "700 108px 'Segoe UI', sans-serif";
        ctx.fillText("Bayan Studio", tx, 505);

        ctx.fillStyle = "#CBD4E2";
        ctx.font = "400 38px 'Segoe UI', sans-serif";
        ctx.fillText("Professional multilingual AI-powered video captions", tx, 595);
        ctx.fillText("and subtitles — Arabic, Bangla, English, Urdu & more.", tx, 648);

        ctx.fillStyle = "#95A2B8";
        ctx.font = "500 26px 'Segoe UI', sans-serif";
        ctx.fillText("Local MP4 Burn-In  ·  SRT / VTT / ASS Export  ·  Videos Stay on Your PC", tx, 735);
      } else if (spec.mode === "listing-poster") {
        drawRadialBg(ctx, spec.w, spec.h);
        ctx.strokeStyle = "rgba(226, 190, 91, 0.25)";
        ctx.lineWidth = 2;
        ctx.strokeRect(32, 32, spec.w - 64, spec.h - 64);

        const iconSz = 260;
        ctx.drawImage(iconImg, Math.round((spec.w - iconSz) / 2), 210, iconSz, iconSz);

        ctx.textAlign = "center";
        ctx.fillStyle = "#FAF9F6";
        ctx.font = "700 72px 'Segoe UI', sans-serif";
        ctx.fillText("Bayan Studio", spec.w / 2, 575);

        ctx.fillStyle = "#E2BE5B";
        ctx.font = "600 24px 'Segoe UI', sans-serif";
        ctx.fillText("MULTILINGUAL AI VIDEO CAPTIONS", spec.w / 2, 635);

        ctx.fillStyle = "#CBD4E2";
        ctx.font = "400 26px 'Segoe UI', sans-serif";
        ctx.fillText("Arabic · Bangla · English · Urdu", spec.w / 2, 725);
        ctx.fillText("Local Burned-In MP4 & SRT Export", spec.w / 2, 768);
        ctx.fillText("Hybrid Cloud + Offline Desktop AI", spec.w / 2, 811);
      }

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      const buf = await blob.arrayBuffer();
      const resp = await fetch("/upload?idx=" + spec.idx, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: buf,
      });
      if (!resp.ok) throw new Error("Upload failed for " + spec.file);
    }
    await fetch("/done", { method: "POST" });
  } catch (err) {
    await fetch("/error", { method: "POST", body: err && err.stack ? err.stack : String(err) });
  }
})();
</script>
</body>
</html>`;

async function main() {
  const browserPath = findBrowserExecutable();
  const tempProfile = fs.mkdtempSync(path.join(os.tmpdir(), "bayan-store-assets-"));
  let written = 0;
  let browserProc = null;

  const finish = (code, msg) => {
    try { server.close(); } catch { /* ignore */ }
    if (browserProc && !browserProc.killed) {
      try { browserProc.kill(); } catch { /* ignore */ }
    }
    setTimeout(() => {
      try { fs.rmSync(tempProfile, { recursive: true, force: true }); } catch { /* ignore */ }
      if (msg) console[code === 0 ? "log" : "error"](msg);
      process.exit(code);
    }, 300);
  };

  const server = http.createServer((req, res) => {
    const u = new URL(req.url, "http://127.0.0.1");
    if (req.method === "GET" && u.pathname === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(renderHtml);
      return;
    }
    if (req.method === "POST" && u.pathname === "/upload") {
      const idx = Number(u.searchParams.get("idx"));
      const spec = ASSETS[idx];
      if (!spec) {
        res.writeHead(400);
        res.end("bad idx");
        return;
      }
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        const buf = Buffer.concat(chunks);
        const outPath = path.join(spec.outDir, spec.file);
        if (spec.outDir === assetsDir && buf.length >= 204800) {
          res.writeHead(400);
          res.end(`Asset ${spec.file} is ${buf.length} bytes (exceeds 204,800-byte Microsoft Store limit).`);
          finish(1, `[generate-store-assets] ERROR: ${spec.file} is ${buf.length} bytes (>= 204800 limit).`);
          return;
        }
        fs.writeFileSync(outPath, buf);
        written += 1;
        res.writeHead(200);
        res.end("ok");
      });
      return;
    }
    if (req.method === "POST" && u.pathname === "/done") {
      res.writeHead(200);
      res.end("bye");
      finish(0, `[generate-store-assets] Wrote ${written}/${ASSETS.length} crisp PNG assets.`);
      return;
    }
    if (req.method === "POST" && u.pathname === "/error") {
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        res.writeHead(200);
        res.end("logged");
        finish(1, `[generate-store-assets] Renderer error:\n${Buffer.concat(chunks).toString("utf8")}`);
      });
      return;
    }
    res.writeHead(404);
    res.end("not found");
  });

  server.listen(0, "127.0.0.1", () => {
    const port = server.address().port;
    browserProc = spawn(
      browserPath,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check",
        `--user-data-dir=${tempProfile}`,
        `http://127.0.0.1:${port}/`,
      ],
      { stdio: "ignore", windowsHide: true },
    );

    setTimeout(() => {
      finish(1, `[generate-store-assets] Timed out after 30s (wrote ${written}/${ASSETS.length}).`);
    }, 30000).unref();
  });
}

void main();

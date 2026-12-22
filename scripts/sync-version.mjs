#!/usr/bin/env node
/**
 * Bayan Studio — Single Source of Truth Version Synchronizer & Parity Validator
 *
 * Reads root `version.json` and synchronizes version metadata across:
 *   - frontend/package.json
 *   - frontend/src/version.ts (generated)
 *   - frontend/public/version.json (generated update-check endpoint)
 *   - frontend/public/sw.js (SHELL_CACHE)
 *   - frontend/public/manifest.webmanifest (version field)
 *   - worker/package.json & worker/wrangler.toml (API_VERSION)
 *   - mobile/package.json & mobile/android/app/build.gradle (versionCode & versionName)
 *   - desktop/package.json (auto-feeds desktop/main.cjs & build-msix.ps1 4-part version)
 *   - backend/app/main.py (FastAPI version)
 *
 * Usage:
 *   node scripts/sync-version.mjs            # Synchronize all targets from version.json
 *   node scripts/sync-version.mjs --check    # Verify 100% parity (exits 1 on any drift)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const CHECK_ONLY = process.argv.includes("--check");

const rootVersionPath = path.join(REPO_ROOT, "version.json");
const cfg = JSON.parse(fs.readFileSync(rootVersionPath, "utf8"));

if (!/^\d+\.\d+\.\d+$/.test(cfg.version)) {
  throw new Error(`Invalid semantic version in version.json: ${cfg.version}`);
}
if (!Number.isInteger(cfg.androidVersionCode) || cfg.androidVersionCode < 1) {
  throw new Error(`Invalid androidVersionCode in version.json: ${cfg.androidVersionCode}`);
}
if (!/^\d+\.\d+\.\d+\.\d+$/.test(cfg.msixVersion)) {
  throw new Error(`Invalid msixVersion in version.json: ${cfg.msixVersion}`);
}

const drifts = [];

function syncFile(relPath, transform) {
  const full = path.join(REPO_ROOT, relPath);
  const current = fs.existsSync(full) ? fs.readFileSync(full, "utf8") : "";
  const next = transform(current);
  if (current !== next) {
    if (CHECK_ONLY) {
      drifts.push(relPath);
    } else {
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, next, "utf8");
      console.log(`[sync-version] Updated ${relPath}`);
    }
  }
}

function updatePackageJson(relPath, extraMutator) {
  syncFile(relPath, (raw) => {
    const pkg = JSON.parse(raw);
    pkg.version = cfg.version;
    if (extraMutator) extraMutator(pkg);
    return `${JSON.stringify(pkg, null, 2)}\n`;
  });
}

// 1. Package manifests
updatePackageJson("frontend/package.json");
updatePackageJson("worker/package.json");
updatePackageJson("mobile/package.json", (pkg) => {
  pkg.description = `Bayan Studio v${cfg.shortVersion} Android App — Multilingual Cloud AI Router, Translation Completeness, Independent Caption Background & Native AndroidX Media3 Video Export`;
});
updatePackageJson("desktop/package.json", (pkg) => {
  pkg.description = `Bayan Studio v${cfg.shortVersion} — Multilingual AI Video Captioning, Bangla & Arabic Translation, and Local MP4 Export Studio`;
});

// 2. Worker wrangler.toml API_VERSION
syncFile("worker/wrangler.toml", (raw) =>
  raw.replace(/^API_VERSION\s*=\s*"[^"]+"/m, `API_VERSION = "${cfg.version}"`),
);

// 3. Android Gradle versionCode & versionName
syncFile("mobile/android/app/build.gradle", (raw) => {
  let out = raw.replace(/versionCode\s+\d+/, `versionCode ${cfg.androidVersionCode}`);
  out = out.replace(/versionName\s+"[^"]+"/, `versionName "${cfg.version}"`);
  return out;
});

// 4. Service Worker SHELL_CACHE
syncFile("frontend/public/sw.js", (raw) =>
  raw.replace(/const SHELL_CACHE\s*=\s*"bayan-studio-shell-v[^"]+";/, `const SHELL_CACHE = "bayan-studio-shell-v${cfg.version}";`),
);

// 5. PWA manifest.webmanifest version metadata
syncFile("frontend/public/manifest.webmanifest", (raw) => {
  const m = JSON.parse(raw);
  m.version = cfg.version;
  return `${JSON.stringify(m, null, 2)}\n`;
});

// 6. Optional local Python backend FastAPI app version
syncFile("backend/app/main.py", (raw) =>
  raw.replace(/version="[^"]+"(\s*,\s*lifespan=lifespan)/, `version="${cfg.version}"$1`),
);

// 7. Generated TypeScript module for Web, Studio, Landing & Update Checker
syncFile("frontend/src/version.ts", () => {
  return `/**
 * AUTO-GENERATED FROM root version.json via scripts/sync-version.mjs
 * Do not edit hardcoded versions manually.
 */
export const BAYAN_VERSION = ${JSON.stringify(cfg.version)} as const;
export const BAYAN_SHORT_VERSION = ${JSON.stringify(cfg.shortVersion)} as const;
export const BAYAN_ANDROID_VERSION_CODE = ${cfg.androidVersionCode} as const;
export const BAYAN_MSIX_VERSION = ${JSON.stringify(cfg.msixVersion)} as const;
export const BAYAN_RELEASE_DATE = ${JSON.stringify(cfg.releaseDate)} as const;
export const BAYAN_RELEASE_CHANNEL = ${JSON.stringify(cfg.releaseChannel)} as const;
export const BAYAN_REPOSITORY = ${JSON.stringify(cfg.repository)} as const;

export const MICROSOFT_STORE_META = ${JSON.stringify(cfg.microsoftStore, null, 2)} as const;

export const PUBLISHED_DOWNLOAD_RELEASE = ${JSON.stringify(cfg.publishedDownloadRelease, null, 2)} as const;
`;
});

// 8. Public update-detection JSON served at /version.json
syncFile("frontend/public/version.json", () => {
  const publicManifest = {
    app: "Bayan Studio",
    latestBuildVersion: cfg.version,
    latestApprovedVersion: cfg.publishedDownloadRelease.version,
    androidVersionCode: cfg.androidVersionCode,
    msixVersion: cfg.msixVersion,
    releaseChannel: cfg.releaseChannel,
    releaseDate: cfg.publishedDownloadRelease.releaseDate,
    downloads: {
      androidApk: cfg.publishedDownloadRelease.androidApk,
      windowsInstaller: cfg.publishedDownloadRelease.windowsInstaller,
      checksumsUrl: cfg.publishedDownloadRelease.checksumsUrl,
      allReleasesUrl: cfg.publishedDownloadRelease.allReleasesUrl,
      microsoftStore: {
        storeId: cfg.microsoftStore.storeId,
        listingUrl: cfg.microsoftStore.listingUrl,
        protocolUri: cfg.microsoftStore.protocolUri,
        liveStoreVersion: cfg.microsoftStore.liveStoreVersion,
      },
    },
  };
  return `${JSON.stringify(publicManifest, null, 2)}\n`;
});

if (CHECK_ONLY) {
  if (drifts.length > 0) {
    console.error(`[sync-version] VERSION DRIFT DETECTED in ${drifts.length} file(s):`);
    for (const f of drifts) console.error(`  - ${f}`);
    console.error("Run `node scripts/sync-version.mjs` to synchronize all targets from version.json.");
    process.exit(1);
  }
  console.log(
    `[sync-version] OK — Verified v${cfg.version} (Android ${cfg.androidVersionCode}, MSIX ${cfg.msixVersion}) across all targets.`,
  );
} else {
  console.log(
    `[sync-version] Done — Synchronized v${cfg.version} (Android ${cfg.androidVersionCode}, MSIX ${cfg.msixVersion}).`,
  );
}

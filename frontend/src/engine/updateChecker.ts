/**
 * Bayan Studio v8.4 — Cross-Platform Version & Approved Update Checker
 *
 * - Web / PWA: detects waiting service-worker updates without interrupting active editing sessions.
 * - Android APK: compares installed version against approved public /version.json and links to verified APK + SHA-256.
 * - Windows Direct (.exe): compares installed version and links to verified .exe installer + SHA-256.
 * - Microsoft Store (MSIX): respects Microsoft Store Policy 10.2.2 (never links external unsigned .exe; routes to Store).
 */
import { BAYAN_ANDROID_VERSION_CODE, BAYAN_VERSION, MICROSOFT_STORE_META } from "../version";
import { isCapacitorAndroid } from "./nativeAndroidBridge";

export type PlatformChannel = "web-pwa" | "android-apk" | "windows-direct" | "microsoft-store";

export interface InstalledAppInfo {
  version: string;
  channel: PlatformChannel;
  label: string;
  isStorePackage: boolean;
}

export interface AvailableUpdateInfo {
  installedVersion: string;
  latestApprovedVersion: string;
  channel: PlatformChannel;
  updateAvailable: boolean;
  actionLabel: string;
  actionUrl: string | null;
  sha256?: string;
  sizeLabel?: string;
  releaseDate?: string;
  note: string;
}

interface RemoteVersionPayload {
  latestApprovedVersion?: string;
  releaseDate?: string;
  downloads?: {
    androidApk?: { downloadUrl: string; sha256: string; sizeLabel: string };
    windowsInstaller?: { downloadUrl: string; sha256: string; sizeLabel: string };
    microsoftStore?: { listingUrl: string; protocolUri: string; liveStoreVersion?: string };
  };
}

function parseSemver(v: string): [number, number, number] {
  const parts = String(v || "0.0.0")
    .replace(/^v/i, "")
    .split(".")
    .map((n) => parseInt(n, 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

export function isNewerSemver(candidate: string, current: string): boolean {
  const a = parseSemver(candidate);
  const b = parseSemver(current);
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

export function detectInstalledAppInfo(): InstalledAppInfo {
  const desk =
    typeof window !== "undefined"
      ? (window as unknown as {
          bayanDesktop?: { isDesktop?: boolean; isStorePackage?: boolean; appVersion?: string };
        }).bayanDesktop
      : undefined;

  if (desk?.isDesktop) {
    const version = desk.appVersion || BAYAN_VERSION;
    if (desk.isStorePackage) {
      return {
        version,
        channel: "microsoft-store",
        label: `v${version} · Microsoft Store`,
        isStorePackage: true,
      };
    }
    return {
      version,
      channel: "windows-direct",
      label: `v${version} · Windows x64`,
      isStorePackage: false,
    };
  }

  if (isCapacitorAndroid()) {
    return {
      version: BAYAN_VERSION,
      channel: "android-apk",
      label: `v${BAYAN_VERSION} · Android (${BAYAN_ANDROID_VERSION_CODE})`,
      isStorePackage: false,
    };
  }

  return {
    version: BAYAN_VERSION,
    channel: "web-pwa",
    label: `v${BAYAN_VERSION} Studio`,
    isStorePackage: false,
  };
}

export async function checkApprovedUpdate(offlineMode: boolean): Promise<AvailableUpdateInfo | null> {
  if (offlineMode || typeof fetch === "undefined") return null;
  const installed = detectInstalledAppInfo();
  const isNative = installed.channel !== "web-pwa";
  const manifestUrl = isNative
    ? "https://bayan-studio.pages.dev/version.json"
    : "/version.json";

  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 5000);
  try {
    const resp = await fetch(`${manifestUrl}?t=${Math.floor(Date.now() / 300_000)}`, {
      method: "GET",
      cache: "no-cache",
      signal: ctrl.signal,
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as RemoteVersionPayload;
    const latest = (data.latestApprovedVersion || "").trim();
    if (!latest) return null;

    if (installed.channel === "microsoft-store") {
      const storeVer = (data.downloads?.microsoftStore?.liveStoreVersion || "").split(".").slice(0, 3).join(".");
      const hasStoreUpdate = Boolean(storeVer) && isNewerSemver(storeVer, installed.version);
      return {
        installedVersion: installed.version,
        latestApprovedVersion: storeVer || latest,
        channel: "microsoft-store",
        updateAvailable: hasStoreUpdate,
        actionLabel: "Check Microsoft Store",
        actionUrl: MICROSOFT_STORE_META.listingUrl,
        releaseDate: data.releaseDate,
        note: hasStoreUpdate
          ? `Microsoft Store update v${storeVer} is available. Updates preserve your local settings and projects.`
          : "Updates for the Microsoft Store edition are delivered and signed automatically by Microsoft Store.",
      };
    }

    const updateAvailable = isNewerSemver(latest, installed.version);
    if (installed.channel === "android-apk") {
      const apk = data.downloads?.androidApk;
      return {
        installedVersion: installed.version,
        latestApprovedVersion: latest,
        channel: "android-apk",
        updateAvailable,
        actionLabel: `Download APK v${latest}`,
        actionUrl: apk?.downloadUrl || null,
        sha256: apk?.sha256,
        sizeLabel: apk?.sizeLabel,
        releaseDate: data.releaseDate,
        note: updateAvailable
          ? `Approved Android update v${latest} (${apk?.sizeLabel || "APK"}) is ready. Installing over the current APK preserves signing identity and local projects.`
          : `You are running the latest Android build (v${installed.version}).`,
      };
    }

    if (installed.channel === "windows-direct") {
      const exe = data.downloads?.windowsInstaller;
      return {
        installedVersion: installed.version,
        latestApprovedVersion: latest,
        channel: "windows-direct",
        updateAvailable,
        actionLabel: `Download Installer v${latest}`,
        actionUrl: exe?.downloadUrl || null,
        sha256: exe?.sha256,
        sizeLabel: exe?.sizeLabel,
        releaseDate: data.releaseDate,
        note: updateAvailable
          ? `Approved Windows update v${latest} (${exe?.sizeLabel || ".exe"}) is ready. Verify SHA-256 before running; local projects are preserved.`
          : `You are running the latest Windows build (v${installed.version}).`,
      };
    }

    return {
      installedVersion: installed.version,
      latestApprovedVersion: latest,
      channel: "web-pwa",
      updateAvailable,
      actionLabel: "Refresh Web Studio",
      actionUrl: null,
      releaseDate: data.releaseDate,
      note: updateAvailable
        ? `A newer Web Studio release (v${latest}) is published.`
        : `Web Studio v${installed.version} is up to date.`,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

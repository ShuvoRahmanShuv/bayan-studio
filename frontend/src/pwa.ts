export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export interface PwaController {
  canInstall: () => boolean;
  isStandalone: () => boolean;
  hasPendingUpdate: () => boolean;
  onUpdateReady: (cb: () => void) => void;
  applyPendingUpdate: () => void;
  promptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">;
  checkAppShellOffline: () => Promise<{ shellReady: boolean; cachedAssetCount: number }>;
}

export function initPwaSupport(onInstallAvailabilityChange: (available: boolean) => void): PwaController {
  let deferredPrompt: BeforeInstallPromptEvent | null = null;
  let waitingWorker: ServiceWorker | null = null;
  let reloadOnControllerChange = false;
  const updateListeners = new Set<() => void>();

  const notifyUpdateReady = (worker: ServiceWorker | null) => {
    if (!worker) return;
    waitingWorker = worker;
    for (const cb of updateListeners) {
      try {
        cb();
      } catch {
        /* ignore listener errors */
      }
    }
  };

  const isStandalone = (): boolean => {
    if (typeof window === "undefined") return false;
    return (
      window.matchMedia?.("(display-mode: standalone)").matches === true ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  };

  if (typeof window !== "undefined") {
    window.addEventListener("beforeinstallprompt", (ev) => {
      ev.preventDefault();
      deferredPrompt = ev as BeforeInstallPromptEvent;
      onInstallAvailabilityChange(true);
    });

    window.addEventListener("appinstalled", () => {
      deferredPrompt = null;
      onInstallAvailabilityChange(false);
    });

    // Register standard PWA Service Worker on web origins only (never inside Capacitor native WebView,
    // where assets are already bundled in the APK and SW can interfere with /_capacitor_file_/ video streams).
    const isNativeCapacitor = Boolean(
      (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.(),
    );
    if (isNativeCapacitor && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => undefined);
    } else if (
      "serviceWorker" in navigator &&
      (window.location.protocol === "https:" || window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost")
    ) {
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        // Reload ONLY when the user explicitly confirmed applying an update (never disrupt active editing)
        if (!reloadOnControllerChange) return;
        reloadOnControllerChange = false;
        window.location.reload();
      });

      window.addEventListener("load", () => {
        navigator.serviceWorker
          .register("/sw.js", { scope: "/", updateViaCache: "none" })
          .then((reg) => {
            if (reg.waiting && navigator.serviceWorker.controller) {
              notifyUpdateReady(reg.waiting);
            }
            reg.addEventListener("updatefound", () => {
              const installing = reg.installing;
              if (!installing) return;
              installing.addEventListener("statechange", () => {
                if (installing.state === "installed" && navigator.serviceWorker.controller) {
                  notifyUpdateReady(reg.waiting || installing);
                }
              });
            });
            return reg.update().catch(() => undefined);
          })
          .catch(() => {
            /* Non-fatal if SW unavailable in embedded view */
          });
      });
    }
  }

  return {
    canInstall: () => Boolean(deferredPrompt) && !isStandalone(),
    isStandalone,
    hasPendingUpdate: () => Boolean(waitingWorker),
    onUpdateReady(cb: () => void) {
      updateListeners.add(cb);
      if (waitingWorker) {
        try {
          cb();
        } catch {
          /* ignore */
        }
      }
    },
    applyPendingUpdate() {
      if (waitingWorker) {
        reloadOnControllerChange = true;
        waitingWorker.postMessage({ type: "SKIP_WAITING" });
      } else if (typeof window !== "undefined") {
        window.location.reload();
      }
    },
    async promptInstall() {
      if (!deferredPrompt) return "unavailable";
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        deferredPrompt = null;
        onInstallAvailabilityChange(false);
      }
      return choice.outcome;
    },
    async checkAppShellOffline() {
      if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
        return { shellReady: false, cachedAssetCount: 0 };
      }
      try {
        const reg = await navigator.serviceWorker.getRegistration("/");
        const active = reg?.active || navigator.serviceWorker.controller;
        if (!active) {
          if (typeof caches !== "undefined") {
            const allKeys = await caches.keys();
            const shellName =
              allKeys
                .filter((k) => k.startsWith("bayan-studio-shell-"))
                .sort()
                .pop() || "bayan-studio-shell-v8.4.0";
            const c = await caches.open(shellName);
            const ks = await c.keys();
            return { shellReady: ks.length >= 2, cachedAssetCount: ks.length };
          }
          return { shellReady: false, cachedAssetCount: 0 };
        }
        return await new Promise((resolve) => {
          const ch = new MessageChannel();
          const timer = window.setTimeout(() => resolve({ shellReady: true, cachedAssetCount: 1 }), 1200);
          ch.port1.onmessage = (ev) => {
            window.clearTimeout(timer);
            resolve({
              shellReady: Boolean(ev.data?.shellReady),
              cachedAssetCount: Number(ev.data?.cachedAssetCount || 0),
            });
          };
          active.postMessage({ type: "CHECK_OFFLINE_STATUS" }, [ch.port2]);
        });
      } catch {
        return { shellReady: false, cachedAssetCount: 0 };
      }
    },
  };
}

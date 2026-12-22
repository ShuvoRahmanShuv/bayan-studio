const { contextBridge, ipcRenderer } = require("electron");

const params = new URLSearchParams(window.location.search);
const sidecarFromQuery = params.get("sidecar") || "";
const isStorePackage = params.get("store") === "1";
const appVersion = params.get("v") || "";

contextBridge.exposeInMainWorld("bayanDesktop", {
  isDesktop: true,
  isStorePackage,
  appVersion,
  platform: process.platform,
  apiBaseUrl: sidecarFromQuery,
  pickExportFolder: () => ipcRenderer.invoke("bayan:pick-folder"),
  getSidecarUrl: () => ipcRenderer.invoke("bayan:get-sidecar-url"),
  getAppInfo: () => ipcRenderer.invoke("bayan:get-app-info"),
  openDownloadsFolder: () => ipcRenderer.invoke("bayan:open-downloads-folder"),
  revealFile: (filePath) => ipcRenderer.invoke("bayan:reveal-file", filePath),
  probeNativeExport: (forceRefresh = false) => ipcRenderer.invoke("bayan:probe-native-export", Boolean(forceRefresh)),
  runNativeExport: (payload) => ipcRenderer.invoke("bayan:run-native-export", payload),
  cancelNativeExport: (exportId) => ipcRenderer.invoke("bayan:cancel-native-export", exportId),
  onNativeExportProgress: (cb) => {
    if (typeof cb !== "function") return () => {};
    const handler = (_ev, data) => cb(data);
    ipcRenderer.on("bayan:native-export-progress", handler);
    return () => ipcRenderer.removeListener("bayan:native-export-progress", handler);
  },
});

// Microsoft Store policy hygiene (Policy 10.2.2): inside the Store MSIX package,
// do not prompt users to download an external unsigned Windows .exe installer or PWA wrapper.
if (isStorePackage) {
  window.addEventListener("DOMContentLoaded", () => {
    const winExeLink = document.getElementById("windows-release-link");
    if (winExeLink) {
      const card = winExeLink.closest(".privacy-box");
      winExeLink.setAttribute("hidden", "true");
      if (card) {
        const heading = card.querySelector("h3");
        if (heading) heading.textContent = "Other Platforms (Web Studio & Android)";
        const caption = card.querySelector("p.section-caption");
        if (caption) {
          caption.textContent =
            "You are running Bayan Studio for Windows (Microsoft Store edition). Bayan Studio is also available on the web at bayan-studio.pages.dev and on Android:";
        }
      }
    }
    const pwaBtn = document.getElementById("settings-install-pwa-btn");
    if (pwaBtn) pwaBtn.setAttribute("hidden", "true");
  });
}

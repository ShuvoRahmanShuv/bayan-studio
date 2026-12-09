const { contextBridge, ipcRenderer } = require("electron");

const params = new URLSearchParams(window.location.search);
const sidecarFromQuery = params.get("sidecar") || "";

contextBridge.exposeInMainWorld("bayanDesktop", {
  isDesktop: true,
  platform: process.platform,
  apiBaseUrl: sidecarFromQuery,
  pickExportFolder: () => ipcRenderer.invoke("bayan:pick-folder"),
  getSidecarUrl: () => ipcRenderer.invoke("bayan:get-sidecar-url"),
});

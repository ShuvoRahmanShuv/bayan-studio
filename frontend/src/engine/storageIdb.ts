import type { CaptionStyle, ExportRecord, GlossaryEntry, JobSummary, SegmentItem, StylePresetItem } from "../types";
import { INITIAL_CUSTOM_GLOSSARY } from "./glossary";

const DB_NAME = "bayan_studio_v4_db";
const DB_VERSION = 1;

export interface StoredJob extends JobSummary {
  style: CaptionStyle;
}

interface MediaBlobRecord {
  id: string;
  blob: Blob;
  filename: string;
  mime: string;
}

interface SettingRecord {
  key: string;
  value: unknown;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("jobs")) {
        db.createObjectStore("jobs", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("segments")) {
        const s = db.createObjectStore("segments", { keyPath: "id", autoIncrement: true });
        s.createIndex("by_job", "job_id", { unique: false });
      }
      if (!db.objectStoreNames.contains("media_blobs")) {
        db.createObjectStore("media_blobs", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("exports")) {
        const e = db.createObjectStore("exports", { keyPath: "id" });
        e.createIndex("by_job", "job_id", { unique: false });
      }
      if (!db.objectStoreNames.contains("export_blobs")) {
        db.createObjectStore("export_blobs", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("presets")) {
        db.createObjectStore("presets", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("glossary")) {
        db.createObjectStore("glossary", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("settings")) {
        db.createObjectStore("settings", { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function txReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGetSetting<T>(key: string, fallback: T): Promise<T> {
  const db = await openDb();
  const tx = db.transaction("settings", "readonly");
  const rec = (await txReq(tx.objectStore("settings").get(key))) as SettingRecord | undefined;
  return rec ? (rec.value as T) : fallback;
}

export async function idbSetSetting(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  const tx = db.transaction("settings", "readwrite");
  await txReq(tx.objectStore("settings").put({ key, value }));
}

export async function idbSaveJob(job: StoredJob): Promise<void> {
  const db = await openDb();
  const tx = db.transaction("jobs", "readwrite");
  await txReq(tx.objectStore("jobs").put(job));
}

export async function idbGetJob(jobId: string): Promise<StoredJob | null> {
  const db = await openDb();
  const tx = db.transaction("jobs", "readonly");
  const rec = (await txReq(tx.objectStore("jobs").get(jobId))) as StoredJob | undefined;
  return rec ?? null;
}

export async function idbListJobs(): Promise<StoredJob[]> {
  const db = await openDb();
  const tx = db.transaction("jobs", "readonly");
  const all = (await txReq(tx.objectStore("jobs").getAll())) as StoredJob[];
  return all.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
}

export async function idbDeleteJob(jobId: string): Promise<void> {
  const db = await openDb();
  const segs = await idbGetSegments(jobId);
  const exps = await idbListExports(jobId);
  const tx = db.transaction(["jobs", "segments", "media_blobs", "exports", "export_blobs"], "readwrite");
  tx.objectStore("jobs").delete(jobId);
  tx.objectStore("media_blobs").delete(jobId);
  for (const s of segs) tx.objectStore("segments").delete(s.id);
  for (const e of exps) {
    tx.objectStore("exports").delete(e.id);
    tx.objectStore("export_blobs").delete(e.id);
  }
  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function idbSaveMediaBlob(jobId: string, file: Blob, filename: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction("media_blobs", "readwrite");
  const rec: MediaBlobRecord = {
    id: jobId,
    blob: file,
    filename,
    mime: file.type || "video/mp4",
  };
  await txReq(tx.objectStore("media_blobs").put(rec));
}

export async function idbGetMediaBlob(jobId: string): Promise<MediaBlobRecord | null> {
  const db = await openDb();
  const tx = db.transaction("media_blobs", "readonly");
  const rec = (await txReq(tx.objectStore("media_blobs").get(jobId))) as MediaBlobRecord | undefined;
  return rec ?? null;
}

export async function idbGetSegments(jobId: string): Promise<SegmentItem[]> {
  const db = await openDb();
  const tx = db.transaction("segments", "readonly");
  const idx = tx.objectStore("segments").index("by_job");
  const all = (await txReq(idx.getAll(jobId))) as SegmentItem[];
  return all.sort((a, b) => a.seq - b.seq || a.start_sec - b.start_sec);
}

export async function idbReplaceSegments(jobId: string, segments: Omit<SegmentItem, "id">[]): Promise<SegmentItem[]> {
  const existing = await idbGetSegments(jobId);
  const db = await openDb();
  const tx = db.transaction("segments", "readwrite");
  const store = tx.objectStore("segments");
  for (const old of existing) store.delete(old.id);
  const saved: SegmentItem[] = [];
  for (let i = 0; i < segments.length; i++) {
    const item = { ...segments[i], job_id: jobId, seq: i + 1 };
    const newId = (await txReq(store.add(item))) as number;
    saved.push({ ...item, id: newId });
  }
  return saved;
}

export async function idbPutSegment(seg: SegmentItem): Promise<SegmentItem> {
  const db = await openDb();
  const tx = db.transaction("segments", "readwrite");
  await txReq(tx.objectStore("segments").put(seg));
  return seg;
}

export async function idbDeleteSegment(segId: number): Promise<void> {
  const db = await openDb();
  const tx = db.transaction("segments", "readwrite");
  await txReq(tx.objectStore("segments").delete(segId));
}

export async function idbSaveExport(rec: ExportRecord, blob?: Blob): Promise<void> {
  const db = await openDb();
  const stores = blob ? ["exports", "export_blobs"] : ["exports"];
  const tx = db.transaction(stores, "readwrite");
  tx.objectStore("exports").put(rec);
  if (blob) {
    tx.objectStore("export_blobs").put({
      id: rec.id,
      blob,
      filename: rec.output_filename,
      mime: blob.type || "video/mp4",
    });
  }
  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function idbGetExport(exportId: string): Promise<ExportRecord | null> {
  const db = await openDb();
  const tx = db.transaction("exports", "readonly");
  const rec = (await txReq(tx.objectStore("exports").get(exportId))) as ExportRecord | undefined;
  return rec ?? null;
}

export async function idbGetExportBlob(exportId: string): Promise<MediaBlobRecord | null> {
  const db = await openDb();
  const tx = db.transaction("export_blobs", "readonly");
  const rec = (await txReq(tx.objectStore("export_blobs").get(exportId))) as MediaBlobRecord | undefined;
  return rec ?? null;
}

export async function idbListExports(jobId?: string): Promise<ExportRecord[]> {
  const db = await openDb();
  const tx = db.transaction("exports", "readonly");
  const store = tx.objectStore("exports");
  const list = jobId
    ? ((await txReq(store.index("by_job").getAll(jobId))) as ExportRecord[])
    : ((await txReq(store.getAll())) as ExportRecord[]);
  return list.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
}

export async function idbDeleteExport(exportId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(["exports", "export_blobs"], "readwrite");
  tx.objectStore("exports").delete(exportId);
  tx.objectStore("export_blobs").delete(exportId);
  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function idbListCustomPresets(): Promise<StylePresetItem[]> {
  const db = await openDb();
  const tx = db.transaction("presets", "readonly");
  return (await txReq(tx.objectStore("presets").getAll())) as StylePresetItem[];
}

export async function idbSaveCustomPreset(preset: StylePresetItem): Promise<StylePresetItem> {
  const db = await openDb();
  const tx = db.transaction("presets", "readwrite");
  await txReq(tx.objectStore("presets").put(preset));
  return preset;
}

export async function idbDeleteCustomPreset(presetId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction("presets", "readwrite");
  await txReq(tx.objectStore("presets").delete(presetId));
}

export async function idbEnsureGlossarySeeded(): Promise<GlossaryEntry[]> {
  const db = await openDb();
  const seeded = await idbGetSetting<boolean>("glossary_seeded_v4", false);
  const txR = db.transaction("glossary", "readonly");
  const existing = (await txReq(txR.objectStore("glossary").getAll())) as GlossaryEntry[];
  if (existing.length > 0 || seeded) return existing;

  const txW = db.transaction("glossary", "readwrite");
  const store = txW.objectStore("glossary");
  const created: GlossaryEntry[] = [];
  for (const entry of INITIAL_CUSTOM_GLOSSARY) {
    const id = (await txReq(store.add(entry))) as number;
    created.push({ ...entry, id });
  }
  await idbSetSetting("glossary_seeded_v4", true);
  return created;
}

export async function idbAddGlossaryEntry(entry: Omit<GlossaryEntry, "id">): Promise<GlossaryEntry> {
  const db = await openDb();
  const tx = db.transaction("glossary", "readwrite");
  const id = (await txReq(tx.objectStore("glossary").add(entry))) as number;
  return { ...entry, id };
}

export async function idbDeleteGlossaryEntry(id: number): Promise<void> {
  const db = await openDb();
  const tx = db.transaction("glossary", "readwrite");
  await txReq(tx.objectStore("glossary").delete(id));
}

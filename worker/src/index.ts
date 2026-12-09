/**
 * Bayan Studio v5.2 — Secure Cloudflare Worker Cloud AI Gateway
 *
 * - Primary ASR: Cloudflare Workers AI @cf/openai/whisper-large-v3-turbo (Zero Data Retention, 10,000 Free Neurons/day)
 *   Optional Boost ASR: Groq Speech API (whisper-large-v3-turbo) when server-side GROQ_API_KEY secret is configured
 * - Primary Translation: @cf/meta/llama-4-scout-17b-16e-instruct (dialect-aware contextual batch JSON translation)
 *   Automatic Fallback Translation: @cf/meta/m2m100-1.2b
 * - Zero secrets in client bundles, zero audio persistence, idempotent chunk retries,
 *   per-session & NAT-safe per-IP rate limiting, and hard daily free-tier budget protection.
 */

export interface Env {
  AI: {
    run: (model: string, input: Record<string, unknown>) => Promise<unknown>;
  };
  QUOTA_KV?: KVNamespace;
  GROQ_API_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  DAILY_NEURON_BUDGET?: string;
  MAX_CHUNK_BYTES?: string;
  MAX_CHUNK_DURATION_SEC?: string;
  MAX_SESSION_CHUNKS_PER_DAY?: string;
  MAX_IP_CHUNKS_PER_HOUR?: string;
  PRIMARY_ASR_MODEL?: string;
  PRIMARY_MT_MODEL?: string;
  FALLBACK_MT_MODEL?: string;
}

interface WordStamp {
  word: string;
  start: number;
  end: number;
}

interface OutputSegment {
  start_sec: number;
  end_sec: number;
  original_text: string;
  translated_text: string;
  words: WordStamp[];
}

interface TranscribeChunkResponse {
  job_id: string;
  chunk_index: number;
  status: "completed";
  cached_idempotent?: boolean;
  provider: string;
  asr_model: string;
  translation_model: string | null;
  detected_language: string;
  duration_sec: number;
  segments: OutputSegment[];
  quota: {
    daily_neurons_used: number;
    daily_neuron_budget: number;
    daily_pct_used: number;
    resets_at_utc: string;
  };
}

// Isolate-level fallback caches when KV is not bound or daily KV free write budget is conserved
const memDailyNeurons = new Map<string, number>();
const memSessionChunks = new Map<string, number>();
const memIpHourlyChunks = new Map<string, number>();
const memIdempotency = new Map<string, { expiresAt: number; payload: TranscribeChunkResponse }>();

const DIALECT_NAMES: Record<string, string> = {
  ar: "Arabic (Modern Standard Arabic)",
  "ar-sa": "Gulf Arabic",
  "ar-eg": "Egyptian Arabic",
  "ar-lb": "Levantine Arabic",
  "ar-ma": "Moroccan / Maghrebi Arabic",
  ur: "Urdu",
  fa: "Persian (Farsi)",
  bn: "Bengali",
  tr: "Turkish",
  hi: "Hindi",
  en: "English",
  fr: "French",
  es: "Spanish",
  id: "Indonesian",
  ms: "Malay",
  de: "German",
};

const TARGET_LANG_NAMES: Record<string, string> = {
  en: "English",
  ar: "Arabic",
  ur: "Urdu",
  bn: "Bengali",
  fa: "Persian (Farsi)",
  tr: "Turkish",
  fr: "French",
  es: "Spanish",
  id: "Indonesian",
  de: "German",
  hi: "Hindi",
};

const WHISPER_LANG_CODE: Record<string, string> = {
  ar: "ar",
  "ar-sa": "ar",
  "ar-eg": "ar",
  "ar-lb": "ar",
  "ar-ma": "ar",
  ur: "ur",
  fa: "fa",
  bn: "bn",
  tr: "tr",
  hi: "hi",
  en: "en",
  fr: "fr",
  es: "es",
  id: "id",
  ms: "ms",
  de: "de",
};

function todayUtcKey(): string {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD
}

function currentUtcHourKey(): string {
  return new Date().toISOString().slice(0, 13); // YYYY-MM-DDTHH
}

function nextUtcMidnightIso(): string {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  return next.toISOString();
}

function secondsUntilUtcMidnight(): number {
  const diff = Math.floor((new Date(nextUtcMidnightIso()).getTime() - Date.now()) / 1000);
  return Math.max(60, diff);
}

function isOriginAllowed(origin: string | null): boolean {
  if (!origin) return true; // Native mobile HTTP clients without Origin header
  const o = origin.toLowerCase();
  if (o === "https://bayan-studio.pages.dev") return true;
  if (/^https:\/\/[a-z0-9-]+\.bayan-studio\.pages\.dev$/.test(o)) return true;
  if (o === "https://localhost" || o === "capacitor://localhost" || o === "ionic://localhost") return true;
  if (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(o)) return true;
  return false;
}

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = origin && isOriginAllowed(origin) ? origin : "https://bayan-studio.pages.dev";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, X-Bayan-Session, X-Bayan-Job-Id, X-Bayan-Chunk-Index, CF-Turnstile-Token",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
    "X-Bayan-Retention": "zero-data-retention",
  };
}

function jsonResponse(
  body: unknown,
  status: number,
  origin: string | null,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders(origin),
      ...extraHeaders,
    },
  });
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x4000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + chunkSize));
    let bin = "";
    for (let j = 0; j < slice.length; j++) {
      bin += String.fromCharCode(slice[j]);
    }
    parts.push(bin);
  }
  return btoa(parts.join(""));
}

async function kvGetNumber(env: Env, key: string, fallbackMap: Map<string, number>): Promise<number> {
  const memVal = fallbackMap.get(key) ?? 0;
  if (!env.QUOTA_KV) return memVal;
  try {
    const raw = await env.QUOTA_KV.get(key);
    const kvVal = raw ? Number(raw) || 0 : 0;
    return Math.max(memVal, kvVal);
  } catch {
    return memVal;
  }
}

async function kvAddNumber(
  env: Env,
  key: string,
  delta: number,
  ttlSec: number,
  fallbackMap: Map<string, number>,
): Promise<number> {
  const prev = await kvGetNumber(env, key, fallbackMap);
  const next = Math.round((prev + delta) * 100) / 100;
  fallbackMap.set(key, next);
  if (env.QUOTA_KV) {
    try {
      await env.QUOTA_KV.put(key, String(next), { expirationTtl: Math.max(60, ttlSec) });
    } catch {
      /* Preserve isolate memory fallback if free KV daily write quota is reached */
    }
  }
  return next;
}

async function verifyTurnstileIfConfigured(env: Env, token: string | null, ip: string): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  if (!token) return false;
  try {
    const form = new URLSearchParams();
    form.set("secret", env.TURNSTILE_SECRET_KEY);
    form.set("response", token);
    if (ip) form.set("remoteip", ip);
    const resp = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: form,
    });
    const data = (await resp.json()) as { success?: boolean };
    return Boolean(data?.success);
  } catch {
    return false;
  }
}

interface RawAsrResult {
  provider: string;
  model: string;
  detectedLanguage: string;
  durationSec: number;
  segments: Array<{ start: number; end: number; text: string; words: WordStamp[] }>;
}

async function runGroqAsr(
  apiKey: string,
  audioBytes: Uint8Array,
  filename: string,
  mimeType: string,
  whisperLang: string | undefined,
): Promise<RawAsrResult> {
  const form = new FormData();
  const safeBytes = new Uint8Array(audioBytes.byteLength);
  safeBytes.set(audioBytes);
  form.append("file", new Blob([safeBytes], { type: mimeType || "audio/mp4" }), filename || "chunk.m4a");
  form.append("model", "whisper-large-v3-turbo");
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "word");
  form.append("timestamp_granularities[]", "segment");
  form.append("temperature", "0");
  if (whisperLang) form.append("language", whisperLang);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 50_000);
  try {
    const resp = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: ctrl.signal,
    });
    if (!resp.ok) {
      const errTxt = await resp.text().catch(() => "");
      throw new Error(`GROQ_${resp.status}: ${errTxt.slice(0, 220)}`);
    }
    const data = (await resp.json()) as {
      text?: string;
      language?: string;
      duration?: number;
      words?: Array<{ word?: string; start?: number; end?: number }>;
      segments?: Array<{ start?: number; end?: number; text?: string }>;
    };

    const allWords: WordStamp[] = (data.words || [])
      .filter((w) => typeof w.word === "string" && w.word.trim())
      .map((w) => ({
        word: (w.word || "").trim(),
        start: Number((w.start ?? 0).toFixed(3)),
        end: Number((w.end ?? w.start ?? 0).toFixed(3)),
      }));

    const segs = (data.segments || [])
      .filter((s) => typeof s.text === "string" && s.text.trim())
      .map((s) => {
        const sStart = Number((s.start ?? 0).toFixed(3));
        const sEnd = Number((s.end ?? sStart + 1).toFixed(3));
        const segWords = allWords.filter((w) => w.start >= sStart - 0.15 && w.end <= sEnd + 0.15);
        return {
          start: sStart,
          end: Math.max(sStart + 0.25, sEnd),
          text: (s.text || "").trim(),
          words: segWords,
        };
      });

    if (!segs.length && data.text?.trim()) {
      segs.push({
        start: 0,
        end: Math.max(1, Number(data.duration || 3)),
        text: data.text.trim(),
        words: allWords,
      });
    }

    return {
      provider: "groq_speech_api",
      model: "whisper-large-v3-turbo",
      detectedLanguage: normalizeLangShort(data.language || whisperLang || "ar"),
      durationSec: Number(data.duration || (segs.length ? segs[segs.length - 1].end : 0)),
      segments: segs,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function runCloudflareAsr(
  env: Env,
  audioBytes: Uint8Array,
  whisperLang: string | undefined,
): Promise<RawAsrResult> {
  const model = env.PRIMARY_ASR_MODEL || "@cf/openai/whisper-large-v3-turbo";
  const audioB64 = uint8ToBase64(audioBytes);
  const input: Record<string, unknown> = {
    audio: audioB64,
    task: "transcribe",
  };
  if (whisperLang) {
    input.language = whisperLang;
  }

  let raw: unknown;
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      raw = await env.AI.run(model, input);
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 600));
    }
  }
  if (lastErr) throw lastErr;

  const res = (raw || {}) as {
    text?: string;
    segments?: Array<{
      start?: number;
      end?: number;
      text?: string;
      words?: Array<{ word?: string; start?: number; end?: number }>;
    }>;
    transcription_info?: { language?: string; duration?: number };
  };

  const segs = (res.segments || [])
    .filter((s) => typeof s.text === "string" && s.text.trim())
    .map((s) => {
      const sStart = Number((s.start ?? 0).toFixed(3));
      const sEnd = Number((s.end ?? sStart + 1).toFixed(3));
      const words: WordStamp[] = (s.words || [])
        .filter((w) => typeof w.word === "string" && w.word.trim())
        .map((w) => ({
          word: (w.word || "").trim(),
          start: Number((w.start ?? sStart).toFixed(3)),
          end: Number((w.end ?? w.start ?? sStart).toFixed(3)),
        }));
      return {
        start: sStart,
        end: Math.max(sStart + 0.25, sEnd),
        text: (s.text || "").trim(),
        words,
      };
    });

  if (!segs.length && res.text?.trim()) {
    const dur = Number(res.transcription_info?.duration || 3);
    segs.push({
      start: 0,
      end: Math.max(1, dur),
      text: res.text.trim(),
      words: [],
    });
  }

  const detected = normalizeLangShort(res.transcription_info?.language || whisperLang || "ar");
  const durationSec = Number(res.transcription_info?.duration || (segs.length ? segs[segs.length - 1].end : 0));

  return {
    provider: "cloudflare_workers_ai",
    model,
    detectedLanguage: detected,
    durationSec,
    segments: segs,
  };
}

function normalizeLangShort(raw: string): string {
  const s = (raw || "").trim().toLowerCase();
  const map: Record<string, string> = {
    arabic: "ar",
    english: "en",
    urdu: "ur",
    persian: "fa",
    farsi: "fa",
    bengali: "bn",
    turkish: "tr",
    hindi: "hi",
    french: "fr",
    spanish: "es",
    indonesian: "id",
    malay: "ms",
    german: "de",
  };
  if (map[s]) return map[s];
  if (s.startsWith("ar-")) return s;
  return s.slice(0, 2) || "ar";
}

/**
 * Splits overly long Whisper segments into readable subtitle cues (~<=14 words / <=88 chars)
 * using true word-level timestamps whenever present so subtitles never overflow mobile screens.
 */
function splitLongSegmentsByWords(
  segs: Array<{ start: number; end: number; text: string; words: WordStamp[] }>,
  offsetSec: number,
): Array<{ start: number; end: number; text: string; words: WordStamp[] }> {
  const out: Array<{ start: number; end: number; text: string; words: WordStamp[] }> = [];
  for (const seg of segs) {
    const shiftedWords = seg.words.map((w) => ({
      word: w.word,
      start: Number((w.start + offsetSec).toFixed(3)),
      end: Number((w.end + offsetSec).toFixed(3)),
    }));
    const s0 = Number((seg.start + offsetSec).toFixed(3));
    const e0 = Number((seg.end + offsetSec).toFixed(3));

    if (shiftedWords.length >= 12 && seg.text.length > 88) {
      let buf: WordStamp[] = [];
      let charLen = 0;
      for (const w of shiftedWords) {
        const nextLen = charLen + (buf.length ? 1 : 0) + w.word.length;
        const isPunctBreak = buf.length >= 5 && /[.!?؟،,;]$/.test(buf[buf.length - 1].word);
        if (buf.length >= 11 || nextLen > 84 || isPunctBreak) {
          const text = buf.map((b) => b.word).join(" ").trim();
          if (text) {
            out.push({
              start: buf[0].start,
              end: Math.max(buf[0].start + 0.35, buf[buf.length - 1].end),
              text,
              words: buf,
            });
          }
          buf = [w];
          charLen = w.word.length;
        } else {
          buf.push(w);
          charLen = nextLen;
        }
      }
      if (buf.length) {
        const text = buf.map((b) => b.word).join(" ").trim();
        if (text) {
          out.push({
            start: buf[0].start,
            end: Math.max(buf[0].start + 0.35, buf[buf.length - 1].end),
            text,
            words: buf,
          });
        }
      }
    } else {
      out.push({ start: s0, end: Math.max(s0 + 0.35, e0), text: seg.text, words: shiftedWords });
    }
  }
  return out;
}

function extractJsonArray(rawText: string): Array<{ id: number; translation: string }> | null {
  const cleaned = rawText
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();
  const start = cleaned.indexOf("[");
  const end = cleaned.lastIndexOf("]");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    if (!Array.isArray(parsed)) return null;
    return parsed
      .map((item, idx) => {
        if (typeof item === "string") {
          return { id: idx, translation: item.trim() };
        }
        const parsedId =
          typeof item?.id === "number"
            ? item.id
            : typeof item?.id === "string" && /^\d+$/.test(item.id.trim())
              ? Number(item.id.trim())
              : idx;
        const txt =
          typeof item?.translation === "string"
            ? item.translation.trim()
            : typeof item?.text === "string"
              ? item.text.trim()
              : typeof item?.en === "string"
                ? item.en.trim()
                : "";
        return { id: parsedId, translation: txt };
      })
      .filter((x) => x.translation.length > 0);
  } catch {
    return null;
  }
}

function parseNumberedLines(rawText: string, expectedIds: number[]): Map<number, string> {
  const out = new Map<number, string>();
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const m = line.match(/^\[?(\d+)\]?\s*[:.\-|]\s*(.+)$/);
    if (m) {
      const id = Number(m[1]);
      if (expectedIds.includes(id)) {
        out.set(id, m[2].replace(/^["']|["']$/g, "").trim());
      }
    }
  }
  return out;
}

async function translateSegmentsContextual(
  env: Env,
  cues: Array<{ id: number; text: string }>,
  sourceLangHint: string,
  targetLang: string,
  glossaryTerms: Array<{ source_term: string; target_term: string }>,
): Promise<{ translations: Map<number, string>; modelUsed: string; estNeurons: number }> {
  const resultMap = new Map<number, string>();
  if (!cues.length || targetLang === "none") {
    for (const c of cues) resultMap.set(c.id, c.text);
    return { translations: resultMap, modelUsed: "passthrough", estNeurons: 0 };
  }

  const primaryModel = env.PRIMARY_MT_MODEL || "@cf/meta/llama-4-scout-17b-16e-instruct";
  const fallbackModel = env.FALLBACK_MT_MODEL || "@cf/meta/m2m100-1.2b";
  const srcName = DIALECT_NAMES[sourceLangHint] || DIALECT_NAMES[sourceLangHint.slice(0, 2)] || sourceLangHint;
  const tgtName = TARGET_LANG_NAMES[targetLang] || targetLang;

  const glossaryBlock = glossaryTerms.length
    ? `\nMandatory terminology glossary (preserve exact spellings):\n${glossaryTerms
        .slice(0, 25)
        .map((g) => `- "${g.source_term}" -> "${g.target_term}"`)
        .join("\n")}`
    : "";

  // Process in batches of up to 16 cues so JSON output stays compact and accurate
  const batchSize = 16;
  let usedModel = primaryModel;
  let estNeurons = 0;

  for (let startIdx = 0; startIdx < cues.length; startIdx += batchSize) {
    const batch = cues.slice(startIdx, startIdx + batchSize);
    const systemPrompt =
      `You are an expert subtitle translator converting spoken ${srcName} into natural, idiomatic ${tgtName}.\n` +
      `Rules:\n` +
      `1. Translate each cue accurately in context of neighboring cues, understanding spoken dialects (Egyptian, Gulf, Levantine, Maghrebi, Urdu, Bengali, Persian, Turkish).\n` +
      `2. Preserve proper names, Hijri dates (e.g. "661 AH"), numbers, and Islamic/scholarly terminology faithfully.\n` +
      `3. Do NOT fabricate missing speech or drop cues. Keep translations concise and subtitle-ready.\n` +
      `4. Return ONLY a valid JSON array matching the exact input IDs: [{"id":0,"translation":"..."}].${glossaryBlock}`;

    const userPayload = JSON.stringify(batch.map((b) => ({ id: b.id, text: b.text })));
    let batchOk = false;

    try {
      const llmResp = (await env.AI.run(primaryModel, {
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPayload },
        ],
        temperature: 0.1,
        max_tokens: Math.min(2048, Math.max(256, batch.length * 90)),
      })) as {
        response?: string;
        choices?: Array<{ message?: { content?: string } }>;
      };

      const rawField = llmResp?.response ?? llmResp?.choices?.[0]?.message?.content ?? "";
      const content = typeof rawField === "string" ? rawField.trim() : JSON.stringify(rawField);

      estNeurons += Math.max(2, Math.ceil((userPayload.length + content.length) / 140));
      const parsed = extractJsonArray(content);
      if (parsed && parsed.length > 0) {
        let matched = 0;
        for (const item of parsed) {
          if (batch.some((b) => b.id === item.id) && item.translation) {
            resultMap.set(item.id, item.translation);
            matched++;
          }
        }
        if (matched >= Math.ceil(batch.length * 0.7)) {
          batchOk = true;
        }
      }
      if (!batchOk) {
        const lineMap = parseNumberedLines(content, batch.map((b) => b.id));
        if (lineMap.size >= Math.ceil(batch.length * 0.7)) {
          for (const [k, v] of lineMap.entries()) resultMap.set(k, v);
          batchOk = true;
        } else if (batch.length === 1 && content.length > 0 && !content.startsWith("{") && !content.startsWith("[")) {
          resultMap.set(batch[0].id, content.replace(/^["']|["']$/g, ""));
          batchOk = true;
        }
      }
    } catch {
      batchOk = false;
    }

    // Fallback to @cf/meta/m2m100-1.2b for any untranslated cues
    const missing = batch.filter((b) => !resultMap.has(b.id));
    if (!batchOk || missing.length > 0) {
      if (!batchOk) usedModel = fallbackModel;
      const m2mSrc = sourceLangHint.slice(0, 2);
      for (const cue of missing) {
        try {
          const mtResp = (await env.AI.run(fallbackModel, {
            text: cue.text,
            source_lang: m2mSrc === "auto" ? "ar" : m2mSrc,
            target_lang: targetLang.slice(0, 2),
          })) as { translated_text?: string };
          const tr = (mtResp?.translated_text || "").trim();
          resultMap.set(cue.id, tr || cue.text);
          estNeurons += 1;
        } catch {
          resultMap.set(cue.id, cue.text);
        }
      }
    }
  }

  return { translations: resultMap, modelUsed: usedModel, estNeurons };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get("Origin");
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (!isOriginAllowed(origin)) {
      return jsonResponse({ code: "FORBIDDEN_ORIGIN", message: "Origin not permitted." }, 403, origin);
    }

    const dailyBudget = Number(env.DAILY_NEURON_BUDGET || "9200");
    const maxChunkBytes = Number(env.MAX_CHUNK_BYTES || String(4 * 1024 * 1024));
    const maxChunkDuration = Number(env.MAX_CHUNK_DURATION_SEC || "95");
    const maxSessionPerDay = Number(env.MAX_SESSION_CHUNKS_PER_DAY || "40");
    const maxIpPerHour = Number(env.MAX_IP_CHUNKS_PER_HOUR || "60");

    const dayKey = `neurons:${todayUtcKey()}`;

    // ----------------------------------------------------------------
    // GET /v1/health — Public gateway capability & free quota telemetry
    // ----------------------------------------------------------------
    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/v1/health")) {
      const usedNeurons = await kvGetNumber(env, dayKey, memDailyNeurons);
      const pctUsed = Math.min(100, Number(((usedNeurons / dailyBudget) * 100).toFixed(1)));
      const hasGroq = Boolean(env.GROQ_API_KEY);
      return jsonResponse(
        {
          status: usedNeurons >= dailyBudget ? "quota_exhausted" : "ok",
          version: "5.2.0",
          asr_provider: hasGroq ? "groq_speech_api" : "cloudflare_workers_ai",
          asr_model: hasGroq ? "whisper-large-v3-turbo" : (env.PRIMARY_ASR_MODEL || "@cf/openai/whisper-large-v3-turbo"),
          translation_model: env.PRIMARY_MT_MODEL || "@cf/meta/llama-4-scout-17b-16e-instruct",
          fallback_translation_model: env.FALLBACK_MT_MODEL || "@cf/meta/m2m100-1.2b",
          turnstile_required: Boolean(env.TURNSTILE_SECRET_KEY),
          limits: {
            max_chunk_bytes: maxChunkBytes,
            max_chunk_duration_sec: maxChunkDuration,
            max_session_chunks_per_day: maxSessionPerDay,
          },
          quota: {
            daily_neurons_used: usedNeurons,
            daily_neuron_budget: dailyBudget,
            daily_pct_used: pctUsed,
            resets_at_utc: nextUtcMidnightIso(),
          },
          privacy: {
            video_uploaded: false,
            audio_only: true,
            retention: "Zero Data Retention on Cloudflare Workers AI; audio is discarded immediately after inference and never used for model training.",
          },
        },
        200,
        origin,
      );
    }

    // ----------------------------------------------------------------
    // POST /v1/transcribe-chunk — Audio chunk -> ASR + Contextual Translation
    // ----------------------------------------------------------------
    if (request.method === "POST" && url.pathname === "/v1/transcribe-chunk") {
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      const sessionId = (request.headers.get("X-Bayan-Session") || "anon").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
      const jobId = (request.headers.get("X-Bayan-Job-Id") || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
      const turnstileToken = request.headers.get("CF-Turnstile-Token");

      const turnstileOk = await verifyTurnstileIfConfigured(env, turnstileToken, clientIp);
      if (!turnstileOk) {
        return jsonResponse(
          { code: "CHALLENGE_REQUIRED", message: "Anti-abuse verification failed. Please retry." },
          403,
          origin,
        );
      }

      // Check content-length before parsing body
      const declaredLen = Number(request.headers.get("Content-Length") || "0");
      if (declaredLen > maxChunkBytes + 65_536) {
        return jsonResponse(
          {
            code: "PAYLOAD_TOO_LARGE",
            message: `Audio chunk exceeds the ${(maxChunkBytes / (1024 * 1024)).toFixed(1)} MB limit.`,
          },
          413,
          origin,
        );
      }

      let audioBytes: Uint8Array;
      let filename = "chunk.m4a";
      let mimeType = "audio/mp4";
      let sourceLang = "auto";
      let targetLang = "en";
      let offsetSec = 0;
      let declaredDurationSec = 0;
      let chunkIndex = Number(request.headers.get("X-Bayan-Chunk-Index") || "0") || 0;
      let glossaryTerms: Array<{ source_term: string; target_term: string }> = [];
      let effectiveJobId = jobId;

      const ctype = (request.headers.get("Content-Type") || "").toLowerCase();
      try {
        if (ctype.includes("multipart/form-data")) {
          const form = await request.formData();
          const audioField = form.get("audio") as File | string | null;
          if (!audioField || typeof audioField === "string") {
            return jsonResponse({ code: "MISSING_AUDIO", message: "Missing audio file in request." }, 400, origin);
          }
          filename = audioField.name || filename;
          mimeType = audioField.type || mimeType;
          audioBytes = new Uint8Array(await audioField.arrayBuffer());
          sourceLang = String(form.get("source_language") || "auto").trim().toLowerCase();
          targetLang = String(form.get("target_language") || "en").trim().toLowerCase();
          offsetSec = Math.max(0, Number(form.get("offset_sec") || "0") || 0);
          declaredDurationSec = Math.max(0, Number(form.get("duration_sec") || "0") || 0);
          if (form.get("chunk_index") !== null) chunkIndex = Math.max(0, Number(form.get("chunk_index")) || 0);
          if (!effectiveJobId && form.get("job_id")) {
            effectiveJobId = String(form.get("job_id")).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
          }
          const rawGloss = form.get("glossary_json");
          if (typeof rawGloss === "string" && rawGloss.trim()) {
            try {
              const g = JSON.parse(rawGloss);
              if (Array.isArray(g)) glossaryTerms = g;
            } catch {
              /* ignore malformed glossary */
            }
          }
        } else {
          audioBytes = new Uint8Array(await request.arrayBuffer());
          mimeType = ctype || "audio/wav";
          sourceLang = (url.searchParams.get("source_language") || "auto").toLowerCase();
          targetLang = (url.searchParams.get("target_language") || "en").toLowerCase();
          offsetSec = Math.max(0, Number(url.searchParams.get("offset_sec") || "0") || 0);
          declaredDurationSec = Math.max(0, Number(url.searchParams.get("duration_sec") || "0") || 0);
        }
      } catch (err) {
        return jsonResponse(
          { code: "INVALID_BODY", message: `Could not parse audio upload: ${err instanceof Error ? err.message : "invalid body"}` },
          400,
          origin,
        );
      }

      if (audioBytes.byteLength < 256) {
        return jsonResponse({ code: "EMPTY_AUDIO", message: "Audio chunk is empty or too short." }, 400, origin);
      }
      if (audioBytes.byteLength > maxChunkBytes) {
        return jsonResponse(
          {
            code: "PAYLOAD_TOO_LARGE",
            message: `Audio chunk (${(audioBytes.byteLength / 1048576).toFixed(2)} MB) exceeds ${(maxChunkBytes / 1048576).toFixed(1)} MB limit.`,
          },
          413,
          origin,
        );
      }
      if (declaredDurationSec > maxChunkDuration) {
        return jsonResponse(
          {
            code: "DURATION_TOO_LONG",
            message: `Single chunk duration (${declaredDurationSec}s) exceeds ${maxChunkDuration}s limit. Split audio into <=60s chunks.`,
          },
          400,
          origin,
        );
      }

      // Idempotency lookup: avoid consuming duplicate Neurons on mobile retries
      const idemKey = effectiveJobId ? `idem:${effectiveJobId}:${chunkIndex}:${sourceLang}:${targetLang}` : "";
      if (idemKey) {
        const memHit = memIdempotency.get(idemKey);
        if (memHit && memHit.expiresAt > Date.now()) {
          return jsonResponse({ ...memHit.payload, cached_idempotent: true }, 200, origin);
        }
        if (env.QUOTA_KV) {
          try {
            const kvHit = await env.QUOTA_KV.get(idemKey);
            if (kvHit) {
              const parsed = JSON.parse(kvHit) as TranscribeChunkResponse;
              return jsonResponse({ ...parsed, cached_idempotent: true }, 200, origin);
            }
          } catch {
            /* proceed */
          }
        }
      }

      // Enforce shared daily Neuron budget + per-session daily quota + generous shared-NAT IP hourly limit
      const usedNeurons = await kvGetNumber(env, dayKey, memDailyNeurons);
      if (usedNeurons >= dailyBudget) {
        return jsonResponse(
          {
            code: "QUOTA_EXHAUSTED",
            message: "Bayan Studio's shared free daily Cloud AI quota is temporarily full. No charges apply — quota resets at 00:00 UTC.",
            resets_at_utc: nextUtcMidnightIso(),
            retry_after_sec: secondsUntilUtcMidnight(),
          },
          429,
          origin,
          { "Retry-After": String(secondsUntilUtcMidnight()) },
        );
      }

      const sessKey = `sess:${todayUtcKey()}:${sessionId}`;
      const sessCount = await kvGetNumber(env, sessKey, memSessionChunks);
      if (sessCount >= maxSessionPerDay) {
        return jsonResponse(
          {
            code: "SESSION_QUOTA_EXHAUSTED",
            message: `Daily free session limit (${maxSessionPerDay} audio chunks) reached to keep Bayan Studio free for everyone. Resets at 00:00 UTC.`,
            resets_at_utc: nextUtcMidnightIso(),
            retry_after_sec: secondsUntilUtcMidnight(),
          },
          429,
          origin,
          { "Retry-After": String(secondsUntilUtcMidnight()) },
        );
      }

      const ipKey = `ip:${currentUtcHourKey()}:${clientIp}`;
      const ipCount = await kvGetNumber(env, ipKey, memIpHourlyChunks);
      if (ipCount >= maxIpPerHour) {
        return jsonResponse(
          {
            code: "RATE_LIMITED",
            message: "Hourly network burst limit reached. Please wait a few minutes and tap Retry.",
            retry_after_sec: 300,
          },
          429,
          origin,
          { "Retry-After": "300" },
        );
      }

      // Step 1: Cloud ASR (Groq boost if configured -> Cloudflare Workers AI fallback/default)
      const whisperLang = sourceLang === "auto" ? undefined : WHISPER_LANG_CODE[sourceLang];
      let asr: RawAsrResult;
      try {
        if (env.GROQ_API_KEY) {
          try {
            asr = await runGroqAsr(env.GROQ_API_KEY, audioBytes, filename, mimeType, whisperLang);
          } catch {
            asr = await runCloudflareAsr(env, audioBytes, whisperLang);
          }
        } else {
          asr = await runCloudflareAsr(env, audioBytes, whisperLang);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const isQuota = /429|quota|limit|neuron/i.test(msg);
        return jsonResponse(
          {
            code: isQuota ? "QUOTA_EXHAUSTED" : "PROVIDER_UNAVAILABLE",
            message: isQuota
              ? "Free Cloud AI quota temporarily reached. Please retry after 00:00 UTC."
              : "Cloud transcription service is temporarily busy. Tap Retry in a few seconds.",
            resets_at_utc: isQuota ? nextUtcMidnightIso() : undefined,
            retry_after_sec: isQuota ? secondsUntilUtcMidnight() : 15,
          },
          isQuota ? 429 : 503,
          origin,
        );
      }

      // Apply offset & clean word-boundary splitting
      const cleanSegs = splitLongSegmentsByWords(asr.segments, offsetSec);
      const effectiveSource = sourceLang !== "auto" ? sourceLang : asr.detectedLanguage;
      const needsTranslation =
        targetLang !== "none" &&
        effectiveSource.slice(0, 2) !== targetLang.slice(0, 2) &&
        cleanSegs.length > 0;

      // Step 2: Contextual Timestamp-Preserving Cloud Translation
      let mtModelUsed: string | null = null;
      let mtNeurons = 0;
      const outputSegments: OutputSegment[] = [];

      if (needsTranslation) {
        const mtInput = cleanSegs.map((s, idx) => ({ id: idx, text: s.text }));
        const mt = await translateSegmentsContextual(env, mtInput, effectiveSource, targetLang, glossaryTerms);
        mtModelUsed = mt.modelUsed;
        mtNeurons = mt.estNeurons;
        for (let idx = 0; idx < cleanSegs.length; idx++) {
          const seg = cleanSegs[idx];
          outputSegments.push({
            start_sec: seg.start,
            end_sec: seg.end,
            original_text: seg.text,
            translated_text: mt.translations.get(idx) || seg.text,
            words: seg.words,
          });
        }
      } else {
        for (const seg of cleanSegs) {
          outputSegments.push({
            start_sec: seg.start,
            end_sec: seg.end,
            original_text: seg.text,
            translated_text: seg.text,
            words: seg.words,
          });
        }
      }

      // Account for estimated Neurons (46.63/min for Cloudflare Whisper Turbo; 0 CF Neurons when Groq handled ASR)
      const actualDur = Math.max(asr.durationSec, declaredDurationSec, 5);
      const asrNeurons = asr.provider === "cloudflare_workers_ai" ? Math.ceil((actualDur / 60) * 47) : 0;
      const totalNeuronsAdded = asrNeurons + mtNeurons;

      const ttlDay = secondsUntilUtcMidnight() + 600;
      const newDailyNeurons = await kvAddNumber(env, dayKey, totalNeuronsAdded, ttlDay, memDailyNeurons);
      await kvAddNumber(env, sessKey, 1, ttlDay, memSessionChunks);
      await kvAddNumber(env, ipKey, 1, 3600, memIpHourlyChunks);

      const responseBody: TranscribeChunkResponse = {
        job_id: effectiveJobId || `job_${Date.now().toString(36)}`,
        chunk_index: chunkIndex,
        status: "completed",
        provider: asr.provider,
        asr_model: asr.model,
        translation_model: mtModelUsed,
        detected_language: asr.detectedLanguage,
        duration_sec: Number(actualDur.toFixed(2)),
        segments: outputSegments,
        quota: {
          daily_neurons_used: newDailyNeurons,
          daily_neuron_budget: dailyBudget,
          daily_pct_used: Math.min(100, Number(((newDailyNeurons / dailyBudget) * 100).toFixed(1))),
          resets_at_utc: nextUtcMidnightIso(),
        },
      };

      // Save short-lived idempotent text result (never audio bytes) for network retry safety
      if (idemKey) {
        memIdempotency.set(idemKey, { expiresAt: Date.now() + 10 * 60_000, payload: responseBody });
        if (env.QUOTA_KV) {
          try {
            await env.QUOTA_KV.put(idemKey, JSON.stringify(responseBody), { expirationTtl: 600 });
          } catch {
            /* ignore */
          }
        }
      }

      return jsonResponse(responseBody, 200, origin);
    }

    // ----------------------------------------------------------------
    // POST /v1/translate-segments — Re-translate edited text without re-uploading audio
    // ----------------------------------------------------------------
    if (request.method === "POST" && url.pathname === "/v1/translate-segments") {
      const usedNeurons = await kvGetNumber(env, dayKey, memDailyNeurons);
      if (usedNeurons >= dailyBudget) {
        return jsonResponse(
          {
            code: "QUOTA_EXHAUSTED",
            message: "Daily free Cloud AI quota reached. Resets at 00:00 UTC.",
            resets_at_utc: nextUtcMidnightIso(),
          },
          429,
          origin,
        );
      }

      let body: {
        source_language?: string;
        target_language?: string;
        segments?: Array<{ id: number; text: string }>;
        glossary?: Array<{ source_term: string; target_term: string }>;
      };
      try {
        body = (await request.json()) as typeof body;
      } catch {
        return jsonResponse({ code: "INVALID_JSON", message: "Invalid JSON body." }, 400, origin);
      }

      const segs = Array.isArray(body.segments) ? body.segments.slice(0, 120) : [];
      if (!segs.length) {
        return jsonResponse({ code: "EMPTY_SEGMENTS", message: "No segments provided." }, 400, origin);
      }

      const mt = await translateSegmentsContextual(
        env,
        segs,
        (body.source_language || "ar").toLowerCase(),
        (body.target_language || "en").toLowerCase(),
        Array.isArray(body.glossary) ? body.glossary : [],
      );
      const ttlDay = secondsUntilUtcMidnight() + 600;
      await kvAddNumber(env, dayKey, mt.estNeurons, ttlDay, memDailyNeurons);

      return jsonResponse(
        {
          status: "completed",
          translation_model: mt.modelUsed,
          translations: segs.map((s) => ({
            id: s.id,
            translated_text: mt.translations.get(s.id) || s.text,
          })),
        },
        200,
        origin,
      );
    }

    return jsonResponse({ code: "NOT_FOUND", message: "Unknown endpoint." }, 404, origin);
  },
};

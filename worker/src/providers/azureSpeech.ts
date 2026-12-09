/**
 * Bayan Studio v6 — Microsoft Azure AI Speech F0 Provider Adapter
 *
 * Official Azure F0 Free Tier constraints respected strictly:
 * - Free F0 allows 5 audio hours/month (18,000 sec) for real-time STT; NO batch transcription in F0.
 * - Uses Azure's real-time short-audio REST endpoint (`/speech/recognition/conversation/cognitiveservices/v1`)
 *   with `format=detailed`, supporting <= 60s 16 kHz mono 16-bit PCM WAV chunks directly from Cloudflare Workers
 *   (no native C++ SDK required) with exact word-level timestamps (`Offset` & `Duration` in 100 ns ticks).
 * - Supports explicit Arabic dialect locales (`ar-SA`, `ar-EG`, `ar-AE`, `ar-LB`, `ar-MA`), Bengali (`bn-BD`),
 *   Urdu (`ur-PK`), Persian (`fa-IR`), Turkish (`tr-TR`), Hindi (`hi-IN`), and English (`en-US`).
 * - Protective monthly hard cap (`16,500` sec = 4.58 hrs) prevents any F0 overage; never upgrades to S0 paid.
 */

import {
  type AsrRequest,
  type AsrResult,
  type Env,
  type ProviderHealthSnapshot,
  type WordStamp,
  normalizeLangShort,
} from "./types";

const MAX_AZURE_REST_BYTES = 2_600_000; // <= 60s of 16 kHz mono 16-bit PCM WAV (~1.92 MB)
const AZURE_MONTHLY_FREE_GUARD_SEC = 16_500; // 4.58 hrs safety margin under F0's 5 hr (18,000 s) monthly cap

const AZURE_LOCALE_MAP: Record<string, string> = {
  ar: "ar-SA",
  "ar-sa": "ar-AE",
  "ar-eg": "ar-EG",
  "ar-lb": "ar-LB",
  "ar-ma": "ar-MA",
  ur: "ur-PK",
  fa: "fa-IR",
  bn: "bn-BD",
  tr: "tr-TR",
  hi: "hi-IN",
  en: "en-US",
  fr: "fr-FR",
  es: "es-ES",
  id: "id-ID",
  ms: "ms-MY",
  de: "de-DE",
};

let azureCooldownUntilMs = 0;
let azureInFlightCount = 0; // F0 Free tier enforces strictly 1 concurrent real-time request!

export function mapToAzureLocale(sourceLang: string): string {
  const key = (sourceLang || "ar").toLowerCase().trim();
  if (AZURE_LOCALE_MAP[key]) return AZURE_LOCALE_MAP[key];
  if (AZURE_LOCALE_MAP[key.slice(0, 2)]) return AZURE_LOCALE_MAP[key.slice(0, 2)];
  return "ar-SA";
}

export function getAzureSpeechHealth(
  env: Env,
  azureMonthlyAudioSecUsed: number,
  azureMonthlyBudgetSec = AZURE_MONTHLY_FREE_GUARD_SEC,
): ProviderHealthSnapshot {
  const configured = Boolean(env.AZURE_SPEECH_KEY?.trim() && env.AZURE_SPEECH_REGION?.trim());
  const inCooldown = azureCooldownUntilMs > Date.now();
  const exhausted = azureMonthlyAudioSecUsed >= azureMonthlyBudgetSec;

  return {
    id: "azure_speech_f0",
    display_name: "Microsoft Azure AI Speech (F0 Free Real-Time)",
    configured,
    live_active: configured && !exhausted && !inCooldown,
    status: !configured
      ? "standby_unconfigured"
      : exhausted
        ? "quota_exhausted"
        : inCooldown
          ? "cooldown"
          : "ready",
    capabilities: {
      asr: true,
      direct_speech_to_english: false, // Short-audio REST does not support Speech Translation; Speech SDK required
      contextual_text_translation: false,
      word_timestamps: true,
    },
    models: {
      asr: ["azure-speech-f0-realtime-rest-v1"],
    },
    privacy: {
      zero_data_retention: true,
      trains_on_free_tier_data: false,
      requires_training_consent: false,
      policy_summary:
        "Microsoft Azure AI Speech does not use customer audio to train base Microsoft models. Note: standard Azure account signup requires a credit card for identity verification (Azure for Students offers a no-card path for eligible students).",
    },
    limits: {
      max_upload_bytes: MAX_AZURE_REST_BYTES,
      free_quota_summary:
        "5 audio hours/month free on F0 (real-time / <=60 s PCM WAV REST only; NO batch transcription in F0). Hard-guarded at 4.58 hrs/month; never upgrades to S0.",
    },
    cooldown_until_iso: inCooldown ? new Date(azureCooldownUntilMs).toISOString() : null,
  };
}

export function isAzureSpeechEligible(
  env: Env,
  req: AsrRequest,
  azureMonthlyAudioSecUsed: number,
  byokKey?: string,
  byokRegion?: string,
): boolean {
  const key = (byokKey || env.AZURE_SPEECH_KEY || "").trim();
  const region = (byokRegion || env.AZURE_SPEECH_REGION || "").trim();
  if (!key || !region) return false;
  if (!byokKey && azureMonthlyAudioSecUsed >= AZURE_MONTHLY_FREE_GUARD_SEC) return false;
  if (!byokKey && Date.now() < azureCooldownUntilMs) return false;
  if (!byokKey && azureInFlightCount >= 1) return false; // Enforce Azure F0 1-concurrent-request limit
  if (req.audioBytes.byteLength > MAX_AZURE_REST_BYTES) return false;
  if (req.declaredDurationSec > 60) return false;
  // Azure short-audio REST requires PCM WAV or OGG/OPUS (reject M4A/MP3 without transcode)
  const mime = (req.mimeType || "").toLowerCase();
  const fname = (req.filename || "").toLowerCase();
  const isWav = mime.includes("wav") || fname.endsWith(".wav");
  const isOgg = mime.includes("ogg") || fname.endsWith(".ogg") || fname.endsWith(".opus");
  return isWav || isOgg;
}

export async function runAzureSpeechF0Asr(
  env: Env,
  req: AsrRequest,
  byokKey?: string,
  byokRegion?: string,
): Promise<AsrResult> {
  const key = (byokKey || env.AZURE_SPEECH_KEY || "").trim();
  const region = (byokRegion || env.AZURE_SPEECH_REGION || "").trim().replace(/[^a-z0-9-]/gi, "");
  if (!key || !region) throw new Error("AZURE_SPEECH_UNCONFIGURED");

  const t0 = Date.now();
  const locale = mapToAzureLocale(req.sourceLanguage === "auto" ? "ar" : req.sourceLanguage);
  const isOgg = (req.mimeType || "").toLowerCase().includes("ogg") || (req.filename || "").toLowerCase().endsWith(".ogg");
  const contentType = isOgg ? "audio/ogg; codecs=opus" : "audio/wav; codecs=audio/pcm; samplerate=16000";

  const url = `https://${region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=${encodeURIComponent(locale)}&format=detailed`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45_000);
  if (!byokKey) azureInFlightCount++;
  try {
    const bodyBytes = new Uint8Array(req.audioBytes.byteLength);
    bodyBytes.set(req.audioBytes);
    const resp = await fetch(url, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": key,
        "Content-Type": contentType,
        Accept: "application/json",
      },
      body: bodyBytes,
      signal: ctrl.signal,
    });

    if (!resp.ok) {
      if (!byokKey) {
        if (resp.status === 401 || resp.status === 403) {
          azureCooldownUntilMs = Date.now() + 600_000;
        } else if (resp.status === 429) {
          const waitSec = Number(resp.headers.get("retry-after") || "120") || 120;
          azureCooldownUntilMs = Date.now() + Math.min(3600, waitSec) * 1000;
        } else if (resp.status >= 500) {
          azureCooldownUntilMs = Date.now() + 30_000;
        }
      }
      const errTxt = await resp.text().catch(() => "");
      throw new Error(`AZURE_F0_${resp.status}: ${errTxt.slice(0, 180)}`);
    }

    const data = (await resp.json()) as {
      RecognitionStatus?: string;
      DisplayText?: string;
      Offset?: number;
      Duration?: number;
      NBest?: Array<{
        Display?: string;
        Lexical?: string;
        Words?: Array<{ Word?: string; Offset?: number; Duration?: number }>;
      }>;
    };

    const best = data.NBest?.[0];
    const displayText = (best?.Display || data.DisplayText || "").trim();
    const words: WordStamp[] = (best?.Words || [])
      .filter((w) => typeof w.Word === "string" && w.Word.trim())
      .map((w) => {
        const start = Number(((w.Offset ?? 0) / 10_000_000).toFixed(3));
        const dur = Number(((w.Duration ?? 2_000_000) / 10_000_000).toFixed(3));
        return {
          word: (w.Word || "").trim(),
          start,
          end: Number((start + Math.max(0.08, dur)).toFixed(3)),
        };
      });

    const segStart = Number(((data.Offset ?? 0) / 10_000_000).toFixed(3));
    const segDur = Number(((data.Duration ?? 0) / 10_000_000).toFixed(3));
    const segEnd = Math.max(
      segStart + 0.35,
      segDur > 0 ? segStart + segDur : words.length ? words[words.length - 1].end : req.declaredDurationSec || 2,
    );

    const segments = displayText
      ? [{ start: segStart, end: Number(segEnd.toFixed(3)), text: displayText, words }]
      : [];

    return {
      provider: "azure_speech_f0",
      model: `azure-f0-realtime (${locale})`,
      detectedLanguage: normalizeLangShort(locale.slice(0, 2)),
      durationSec: Math.max(req.declaredDurationSec || 1, segEnd),
      segments,
      latencyMs: Date.now() - t0,
      estNeurons: 0,
      byokUsed: Boolean(byokKey),
    };
  } finally {
    if (!byokKey) azureInFlightCount = Math.max(0, azureInFlightCount - 1);
    clearTimeout(timer);
  }
}

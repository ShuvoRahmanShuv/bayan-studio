/**
 * Bayan Studio V9.0.0 — Alibaba Cloud Model Studio (Singapore ap-southeast-1) Provider
 *
 * Verified live 2026-12-22:
 * - Region: Singapore (`ap-southeast-1`, International workspace endpoint)
 * - `Stop-on-Exhaust` (`AllocationQuota.FreeTierOnly`, HTTP 403 hard stop at $0) enabled on all 12 free-quota models
 * - Active free-quota ASR models (expiring 2027-03-23, 1M free quota each):
 *   - `qwen-audio-3.1-asr-flash`
 *   - `qwen-audio-3.1-asr-flash-message`
 * - Zero PAYG fallback: strictly blocks calls on `AllocationQuota.FreeTierOnly` / 403 / 429!
 */

import {
  type AsrRequest,
  type AsrResult,
  type Env,
  type ProviderHealthSnapshot,
  normalizeLangShort,
  uint8ToBase64,
} from "./types";

const DEFAULT_QWEN_BASE = "https://ws-81qcpmw73r69ma0f.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1";
let qwenCooldownUntilMs = 0;
let qwenFreeQuotaExhausted = false;

export function getQwenHealth(env: Env): ProviderHealthSnapshot {
  const configured = Boolean(env.QWEN_API_KEY?.trim());
  const now = Date.now();
  const inCooldown = qwenCooldownUntilMs > now;
  return {
    id: "alibaba_qwen_ap_se1",
    display_name: "Alibaba Cloud Qwen (Singapore)",
    configured,
    live_active: configured && !qwenFreeQuotaExhausted && !inCooldown,
    status: !configured
      ? "standby_unconfigured"
      : qwenFreeQuotaExhausted
        ? "quota_exhausted"
        : inCooldown
          ? "cooldown"
          : "ready",
    capabilities: {
      asr: true,
      direct_speech_to_english: false,
      contextual_text_translation: false, // Verified 2026-12-22: only Speech/Embedding models carry free quota on this workspace
      word_timestamps: false,
    },
    models: {
      asr: ["qwen-audio-3.1-asr-flash", "qwen-audio-3.1-asr-flash-message"],
      text_translation: [],
    },
    privacy: {
      zero_data_retention: false,
      trains_on_free_tier_data: false,
      requires_training_consent: false,
      policy_summary: "Alibaba Cloud Model Studio International (ap-southeast-1) with Stop-on-Exhaust enabled (403 hard stop when free quota expires; never bills PAYG).",
    },
    limits: {
      max_upload_bytes: 8 * 1024 * 1024,
      free_quota_summary: "1M free quota per Speech ASR model in Singapore (ap-southeast-1), expires 2027-03-23, Stop-on-Exhaust enforced.",
    },
    cooldown_until_iso: inCooldown ? new Date(qwenCooldownUntilMs).toISOString() : null,
  };
}

export function isQwenAsrEligible(env: Env, byteLength: number): boolean {
  if (!env.QWEN_API_KEY?.trim()) return false;
  if (qwenFreeQuotaExhausted) return false;
  if (Date.now() < qwenCooldownUntilMs) return false;
  if (byteLength > 8 * 1024 * 1024) return false;
  return true;
}

/**
 * Calls Alibaba Cloud Model Studio Singapore OpenAI-compatible audio chat endpoint (`qwen-audio-3.1-asr-flash`)
 * strictly using a model with Stop-on-Exhaust (`Free Quota Only`) enabled!
 */
export async function runQwenSingaporeAsr(env: Env, req: AsrRequest): Promise<AsrResult> {
  const apiKey = (env.QWEN_API_KEY || "").trim();
  if (!apiKey) throw new Error("QWEN_UNCONFIGURED");
  if (qwenFreeQuotaExhausted) throw new Error("QWEN_FREE_QUOTA_EXHAUSTED");

  const t0 = Date.now();
  const baseUrl = (env.QWEN_BASE_URL || DEFAULT_QWEN_BASE).replace(/\/+$/, "");
  const model = "qwen-audio-3.1-asr-flash";
  const b64 = uint8ToBase64(req.audioBytes);
  const isWav = Boolean(req.mimeType && req.mimeType.includes("wav"));
  const fmt = isWav ? "wav" : "mp4";
  const mime = isWav ? "audio/wav" : "audio/mp4";
  const dataUri = `data:${mime};base64,${b64}`;
  const langHint = normalizeLangShort(req.whisperLang || req.sourceLanguage || "");

  const callDashScope = async (inputAudio: Record<string, string>, includeAsrOpts: boolean): Promise<Response> => {
    const payload: Record<string, unknown> = {
      model,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "input_audio",
              input_audio: inputAudio,
            },
          ],
        },
      ],
      stream: false,
    };
    if (includeAsrOpts) {
      payload.asr_options = {
        enable_itn: true,
        ...(langHint && langHint !== "auto" ? { language: langHint } : {}),
      };
    }
    return fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
  };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45_000);
  try {
    // DashScope compatible-mode accepts Data URI without redundant format; fallback once to raw base64 + format if 400
    let resp = await callDashScope({ data: dataUri }, true);
    let text = await resp.text();
    if (resp.status === 400) {
      resp = await callDashScope({ data: b64, format: fmt }, false);
      text = await resp.text();
    }
    if (!resp.ok) {
      if (resp.status === 403 && /FreeTierOnly|AllocationQuota/i.test(text)) {
        qwenFreeQuotaExhausted = true;
        throw new Error("QWEN_FREE_QUOTA_EXHAUSTED: Stop-on-Exhaust halted inference at $0.");
      }
      if (resp.status === 429) {
        qwenCooldownUntilMs = Date.now() + 60_000;
      } else if (resp.status >= 500 || resp.status === 401 || resp.status === 403) {
        qwenCooldownUntilMs = Date.now() + 120_000;
      }
      throw new Error(`QWEN_${resp.status}: ${text.slice(0, 260)}`);
    }

    const parsed = JSON.parse(text) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const transcript = String(parsed.choices?.[0]?.message?.content || "").trim();
    const dur = Math.max(1, Number(req.declaredDurationSec || 10));
    const segments = transcript
      ? [{ start: 0, end: dur, text: transcript, words: [] }]
      : [];

    return {
      provider: "alibaba_qwen_ap_se1",
      model,
      detectedLanguage: normalizeLangShort(req.whisperLang || req.sourceLanguage || "ar"),
      durationSec: dur,
      segments,
      latencyMs: Date.now() - t0,
      estNeurons: 0,
    };
  } finally {
    clearTimeout(timer);
  }
}

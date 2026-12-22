/**
 * Bayan Studio v8.4 — Provider Circuit Breaker, Cooldown & Failure Classification
 *
 * Prevents cascading latency and repeated hits to rate-limited or failing free AI providers:
 * - Classifies errors: quota_exhausted, rate_limited, temporary_5xx, timeout, auth_error, consent_required, unsupported_language, invalid_request.
 * - Opens a bounded cooldown circuit (KV-backed + in-isolate memory) when a provider hits 429, auth error, or >= 3 consecutive 5xx/timeouts.
 * - Respects upstream Retry-After headers (clamped to 15..300 s).
 * - Never triggers paid fallback and never logs media, transcripts, or credentials.
 */
import type { Env, ProviderId } from "./types";

export type FailureCategory =
  | "quota_exhausted"
  | "rate_limited"
  | "temporary_5xx"
  | "timeout"
  | "auth_error"
  | "consent_required"
  | "unsupported_language"
  | "invalid_request"
  | "unknown";

export interface FallbackEvent {
  stage: "asr" | "translation";
  from_provider: string;
  to_provider: string;
  reason: string;
  category: FailureCategory;
}

interface BreakerState {
  consecutiveFailures: number;
  openUntilMs: number;
  lastCategory: FailureCategory | null;
  lastReason: string | null;
}

const isolateBreakers = new Map<ProviderId, BreakerState>();

function getState(id: ProviderId): BreakerState {
  let s = isolateBreakers.get(id);
  if (!s) {
    s = { consecutiveFailures: 0, openUntilMs: 0, lastCategory: null, lastReason: null };
    isolateBreakers.set(id, s);
  }
  return s;
}

export function classifyProviderError(err: unknown): {
  category: FailureCategory;
  retryable: boolean;
  cooldownSec: number;
  shortReason: string;
} {
  const msg = err instanceof Error ? err.message : String(err || "unknown");
  const retryMatch = msg.match(/retry[-_\s]?after[=:\s]+(\d+)/i);
  const parsedRetry = retryMatch ? Math.min(300, Math.max(15, Number(retryMatch[1]) || 60)) : null;

  if (/CONSENT_REQUIRED/i.test(msg)) {
    return { category: "consent_required", retryable: false, cooldownSec: 0, shortReason: "consent_required" };
  }
  if (/OPENROUTER_PAID_MODEL_BLOCKED|PAID_MODEL_BLOCKED/i.test(msg)) {
    return { category: "invalid_request", retryable: false, cooldownSec: 0, shortReason: "paid_model_blocked" };
  }
  if (/TARGET_LANGUAGE_MISMATCH|DEVANAGARI_CONTAMINATION|UNSUPPORTED_LANGUAGE/i.test(msg)) {
    return {
      category: "unsupported_language",
      retryable: true,
      cooldownSec: 0,
      shortReason: msg.split(":")[0].slice(0, 48),
    };
  }
  if (/401|403|INVALID_API_KEY|UNAUTHENTICATED|UNAUTHORIZED/i.test(msg)) {
    return { category: "auth_error", retryable: false, cooldownSec: 300, shortReason: "auth_error" };
  }
  if (/QUOTA_EXHAUSTED|daily.*budget|neuron.*budget|exceeded.*quota/i.test(msg)) {
    return { category: "quota_exhausted", retryable: true, cooldownSec: parsedRetry ?? 180, shortReason: "quota_exhausted" };
  }
  if (/429|RATE_LIMIT|TOO_MANY_REQUESTS/i.test(msg)) {
    return { category: "rate_limited", retryable: true, cooldownSec: parsedRetry ?? 60, shortReason: "http_429_rate_limited" };
  }
  if (/AbortError|timeout|timed out|ETIMEDOUT/i.test(msg)) {
    return { category: "timeout", retryable: true, cooldownSec: 45, shortReason: "upstream_timeout" };
  }
  if (/5\d\d|BAD_GATEWAY|SERVICE_UNAVAILABLE|INTERNAL|network|fetch failed/i.test(msg)) {
    return { category: "temporary_5xx", retryable: true, cooldownSec: 60, shortReason: "upstream_5xx" };
  }
  if (/400|INVALID|UNCONFIGURED/i.test(msg)) {
    return { category: "invalid_request", retryable: false, cooldownSec: 0, shortReason: msg.split(":")[0].slice(0, 48) };
  }
  return { category: "unknown", retryable: true, cooldownSec: 30, shortReason: msg.slice(0, 48) };
}

export async function isProviderCircuitOpen(env: Env, providerId: ProviderId): Promise<{ open: boolean; untilIso: string | null }> {
  const now = Date.now();
  const st = getState(providerId);
  if (st.openUntilMs > now) {
    return { open: true, untilIso: new Date(st.openUntilMs).toISOString() };
  }
  if (env.QUOTA_KV) {
    try {
      const raw = await env.QUOTA_KV.get(`cb:open:${providerId}`);
      if (raw) {
        const until = Number(raw);
        if (Number.isFinite(until) && until > now) {
          st.openUntilMs = until;
          return { open: true, untilIso: new Date(until).toISOString() };
        }
      }
    } catch {
      /* fail open on KV transient error */
    }
  }
  return { open: false, untilIso: null };
}

export function recordProviderSuccess(providerId: ProviderId): void {
  const st = getState(providerId);
  st.consecutiveFailures = 0;
  st.openUntilMs = 0;
  st.lastCategory = null;
  st.lastReason = null;
}

export async function recordProviderFailure(
  env: Env,
  providerId: ProviderId,
  err: unknown,
  isByok = false,
): Promise<{ category: FailureCategory; shortReason: string; openedCircuit: boolean }> {
  const info = classifyProviderError(err);
  // Never trip shared circuit breaker because of a user's personal BYOK key error
  if (isByok) {
    return { category: info.category, shortReason: info.shortReason, openedCircuit: false };
  }
  const st = getState(providerId);
  st.lastCategory = info.category;
  st.lastReason = info.shortReason;

  let shouldOpen = false;
  if (info.category === "rate_limited" || info.category === "quota_exhausted" || info.category === "auth_error") {
    shouldOpen = info.cooldownSec > 0;
  } else if (info.category === "temporary_5xx" || info.category === "timeout") {
    st.consecutiveFailures += 1;
    if (st.consecutiveFailures >= 3) {
      shouldOpen = true;
    }
  }

  if (shouldOpen && info.cooldownSec > 0) {
    const until = Date.now() + info.cooldownSec * 1000;
    st.openUntilMs = Math.max(st.openUntilMs, until);
    st.consecutiveFailures = 0;
    if (env.QUOTA_KV) {
      try {
        await env.QUOTA_KV.put(`cb:open:${providerId}`, String(st.openUntilMs), {
          expirationTtl: Math.max(60, info.cooldownSec + 10),
        });
      } catch {
        /* non-fatal */
      }
    }
    return { category: info.category, shortReason: info.shortReason, openedCircuit: true };
  }

  return { category: info.category, shortReason: info.shortReason, openedCircuit: false };
}

export function jitterDelayMs(attempt: number, baseMs = 450, maxMs = 4000): number {
  const exp = Math.min(maxMs, baseMs * Math.pow(2, attempt));
  const jitter = Math.floor(Math.random() * Math.max(120, exp * 0.35));
  return Math.min(maxMs, exp + jitter);
}

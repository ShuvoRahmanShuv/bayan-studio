# Bayan Studio V8.4 — Universal Cross-Platform Release Plan

**Release Version:** `8.4.0` (`androidVersionCode: 840`, `msixVersion: 8.4.0.0`)  
**Status:** Release Candidate (awaiting owner final approval before production cutover)  
**Authoritative Version File:** `version.json`

## 1. Objectives & Scope
Bayan Studio V8.4 establishes universal cross-platform release parity across all five shipping surfaces while resolving reported real-world reliability issues:

1. **Single-Source Versioning & Update Detection:** Root `version.json` + `scripts/sync-version.mjs` synchronize Web, PWA (`manifest.webmanifest`, `sw.js`), Worker API (`wrangler.toml`, `/v1/version`), Android (`build.gradle`, APK/AAB), Windows direct installer (`desktop/package.json`, `desktop/main.cjs`), and Microsoft Store MSIX (`8.4.0.0`, preserving Partner Center Product ID `9MZNZZ27GZFW`). Non-disruptive update detection alerts users without interrupting active editing sessions.
2. **Immediate Website Navigation & `#install` Download Center:** Primary top navigation surfaces **Install**, **Studio**, and **Plans** immediately on desktop and mobile (`360px`/`390px`/`430px`), backed by a dedicated bottom-of-homepage `#install` Download Center with visually separated Android APK, Windows Direct `.exe` + Official Microsoft Store (`https://apps.microsoft.com/detail/9MZNZZ27GZFW`), and Web Studio options.
3. **Resilient Generation & Mobile Performance:** Per-chunk IndexedDB resume checkpoints, orphaned reload-job recovery, bounded mobile upload retries with jitter/offline awareness, immediate WAV chunk memory release, double-click submit lock, health-readiness await, and actionable disabled-state hints.
4. **100% Translation Segment Completeness:** Per-segment Unicode & coverage validation (`validateSegmentTranslationCompleteness`), targeted missing-segment retries (`<= 8` cues per pass), zero silent source-text substitution, preserved ASR transcripts on partial failures, and 1-click **Retry Missing Translations** in Studio.
5. **Automatic AI Provider Failover:** KV-backed circuit breakers (`worker/src/providers/circuitBreaker.ts`), error taxonomy, separate ASR vs. translation fallback chains, consent & zero-paid-fallback enforcement, and transparent `diagnostic_id` + `fallback_events` reporting.
6. **Zero-Silent-Failure Export & Download:** Honest export state machine (`preparing` → `rendering` → `encoding` → `muxing` → `finalizing` → `completed`), serialized IDB export writes, duplicate-render locks, 15s media load guard, synchronous `<a download>` MP4 links, Capacitor Android native subtitle share/save, and Windows Downloads folder launcher.

## 2. Release Approval Gate
- All preview artifacts deploy to `v8-4-preview.bayan-studio.pages.dev` and `releases/v8.4.0-candidate/`.
- Production (`bayan-studio.pages.dev`, `bayan-studio-api.bayan-studio.workers.dev`, GitHub Release `v8.4.0`, and Microsoft Partner Center `v8.4.0.0` submission) remains gated on explicit owner approval.
- Until approved and published, `#install` advertises only the verified, live `v8.3.0` GitHub Release downloads and live Microsoft Store listing (`9MZNZZ27GZFW`).

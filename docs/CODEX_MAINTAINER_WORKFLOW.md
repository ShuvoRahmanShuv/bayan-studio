# Codex Maintainer Workflow Proposal — Bayan Studio

**Purpose:** Practical, architecture-specific plan showing how OpenAI Codex (ChatGPT Pro + Codex, optional API credits, and conditional Codex Security) would reduce solo maintainer load across Bayan Studio's five codebases (`frontend/`, `worker/`, `desktop/`, `mobile/`, `backend/`) without replacing human judgment.

> **Governance Rule:** Codex operates strictly as a **human-in-the-loop engineering assistant**. **No** autonomous PR merging, **no** autonomous production deployments (Cloudflare Pages/Workers, GitHub Releases, Microsoft Partner Center), **no** secret/key modification, and **no** destructive Git or database operations happen without explicit review and authorization from `@ShuvoRahmanShuv`.

---

## Why Codex Fits Bayan Studio's Real Bottleneck

Bayan Studio is maintained by one primary maintainer across **five distinct runtimes**: TypeScript/Vite Web & PWA (`frontend/`), Cloudflare Workers + D1/KV (`worker/`), Electron `45.8.2` Windows x64 + Store MSIX (`desktop/`), Capacitor 7 + Java AndroidX Media3 (`mobile/`), and Python FastAPI + FFmpeg/`libass` (`backend/`).

Every bug fix or feature risks subtle cross-platform drift (e.g., Bangla conjunct rendering differences between Canvas WebCodecs, Android `StaticLayout`, and `libass`, or version mismatches across `version.json`). Codex directly lowers the cost of reviewing, triaging, securing, testing, and releasing across all five surfaces.

---

## 1. Pull Request Review Workflow

When external or maintainer PRs arrive against `main`:

- **Cross-Platform Parity Check:** Inspect diffs across `frontend/src/engine/subtitleSync.ts`, `frontend/src/overlay.ts`, `mobile/.../BayanSubtitleOverlay.java`, and `backend/app/ass_renderer.py` to flag divergent caption background geometry, timing rounding (`0.01 s`), or RTL BiDi handling.
- **TypeScript & Python Static Review:** Review `worker/src/providers/router.ts`, `circuitBreaker.ts`, `security.ts`, and `backend/app/` for unhandled async errors, missing null/undefined guards (such as the `glossaryTerms` default bug caught in v8.4), and strict Bengali/Arabic Unicode validation regressions.
- **Privacy & Cost-Boundary Enforcement:** Flag any PR that uploads video frames, logs `X-Bayan-BYOK-*` headers or transcripts, bypasses opt-in consent gates (`google_gemini_free_consented`, `openrouter_free_text`), or introduces unguarded paid model fallbacks.
- **CI & Test Verification:** Summarize `.github/workflows/ci.yml` and `.github/workflows/release-validation.yml` results, verify `node scripts/sync-version.mjs --check`, and draft focused TypeScript/pytest unit tests for new edge cases (especially `frontend/src/engine/` and `worker/src/providers/`, which currently rely on `tsc` + targeted scripts).
- **Human Gate:** Maintainer reviews Codex's findings and manually approves/merges every PR.

---

## 2. Issue Triage Workflow

Using `.github/ISSUE_TEMPLATE/{bug_report,feature_request,language_accuracy}.yml`:

- **Classification & Routing:** Label incoming reports by surface (`frontend`, `worker`, `desktop`, `mobile`, `backend`) and category (`bug`, `language-accuracy`, `export`, `security`, `enhancement`).
- **Duplicate & Regression Detection:** Compare stack traces, platform/version metadata (`v8.4.0`, Android `840`, Store MSIX `8.4.0.0`), and provider `diagnostic_id` patterns against existing issues and `docs/V8_4_TEST_RESULTS.md`.
- **Priority Scoring:** Escalate privacy-boundary bugs, data loss, Bangla/Arabic script corruption, MP4 export failures, and 4 GB RAM Android crashes ahead of cosmetic tweaks.
- **Actionable Maintainer Brief:** Produce a concise summary with likely root-cause file paths (e.g., `frontend/src/engine/videoBurnIn.ts` vs. `worker/src/providers/circuitBreaker.ts`) and reproduction commands.
- **Human Gate:** Maintainer validates reproduction steps and communicates publicly with reporters.

---

## 3. Release Engineering Workflow

Anchored to Bayan Studio's single-source release pipeline (`version.json` → `scripts/sync-version.mjs` → `scripts/build-release-candidates.ps1`):

- **Pre-Release Drift Check:** Audit `version.json`, `frontend/public/version.json`, `frontend/src/version.ts`, `frontend/public/sw.js`, `worker/wrangler.toml`, `mobile/android/app/build.gradle`, `desktop/package.json`, and `backend/app/main.py` via `node scripts/sync-version.mjs --check`.
- **Changelog & Release Notes Drafting:** Summarize verified commits between tags (`v8.x.y..HEAD`) without fabricating metrics or listing unverified builds as live.
- **Artifact & Integrity Audit:** Check that `releases/v<version>/` contains every expected platform package (`BayanStudio-Android.apk`, `BayanStudio-Android.aab`, `BayanStudio-Setup.exe`, `BayanStudio-v<version>.0-x64-Store.msix`, `SHA256SUMS.txt`, `RELEASE_MANIFEST.json`), confirm `elevate.exe` count is `0` inside the MSIX, verify Partner Center identity metadata matches `desktop/store/partner-center-identity.json`, and cross-check SHA-256 digests against `frontend/public/version.json`.
- **Deployment Readiness Checklist:** Flag stale static `#install` links or mismatches between live Microsoft Store version (`microsoftStore.liveStoreVersion`) and candidate MSIX version before promotion.
- **Human Gate:** Only the primary maintainer executes production Worker/Pages deploys, Git tag pushes, GitHub Release publication, and Partner Center submissions.

---

## 4. Security Maintenance Workflow (Including Conditional Codex Security)

- **Dependency Advisory Triage:** Analyze monthly `npm audit` and Python dependency reports across `frontend/`, `worker/`, `desktop/` (`electron-builder` build-host deps vs. shipped `app.asar`), and `mobile/` (`@capacitor/cli` build-host deps vs. APK), separating real runtime exposure from build-host-only `devDependencies`.
- **Security-Sensitive Code Review:** Audit changes touching `worker/src/security.ts` (HMAC guest tokens, CSRF, rate limits), `worker/src/auth.ts` (PBKDF2, session rotation), `worker/src/dailyQuota.ts` (atomic reservations), `worker/src/billing.ts` (Paddle HMAC replay guard), `desktop/main.cjs` (Electron `sandbox`, loopback `Host`, `path.sep`), `mobile/.../BayanMediaPlugin.java` (HTTPS allowlist, canonical path checks), and `backend/app/video_exporter.py`.
- **Secret & Policy Hygiene:** Verify zero committed provider keys, keystores, or unapproved third-party assets (`.agents/`, model weights).
- **Remediation & Regression Verification:** Draft minimal patches plus isolated negative tests (following the `v83_regression_harness` pattern) and verify zero breakage on benign flows.
- **Human Gate:** Rotation of live secrets (`wrangler secret put`), WAF changes, and incident disclosures remain strictly manual maintainer actions per `docs/INCIDENT_RESPONSE.md`.

---

## 5. Documentation Maintenance Workflow

- **Release-to-Docs Sync:** On each release tag, scan `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `docs/PRIVACY_AND_DATA_FLOW.md`, `docs/SECURITY_*.md`, `docs/CROSS_PLATFORM_RELEASE_ARCHITECTURE.md`, and `docs/AI_PROVIDER_FAILOVER.md` for stale version strings, outdated Electron/Android/Worker versions, or broken relative links.
- **Installation & Store Accuracy:** Keep direct download URLs, SHA-256 checksums, and Microsoft Store certification status accurate across README and `/docs/` pages.
- **Attribution & License Hygiene:** Flag any new npm/Python/Gradle dependency or model ID missing from `THIRD_PARTY_NOTICES.md`.
- **Human Gate:** Maintainer reviews documentation diffs and explicitly approves any legal/licensing text before publication.

---

## Near-Term Milestone Priorities Using Codex

1. **Automated TypeScript Unit Tests:** Build fast, zero-cost unit test coverage for `frontend/src/engine/subtitleSync.ts`, `frontend/src/engine/glossary.ts`, `worker/src/providers/types.ts`, and `worker/src/providers/circuitBreaker.ts` inside `.github/workflows/ci.yml`.
2. **Android Unit Testing:** Add JUnit/Robolectric tests for `BayanSubtitleOverlay.java` opacity normalization, RTL isolation, and Bengali line-breaking.
3. **CI/CD Stability & Supply-Chain Hygiene:** Keep `release-validation.yml` and `ci.yml` green on every PR and resolve build-host `devDependencies` advisories cleanly during minor/major upgrades.
4. **Contributor Onboarding:** Curate well-scoped `good first issue` tickets with clear acceptance criteria once repository licensing is approved and published by the owner.

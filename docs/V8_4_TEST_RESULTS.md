# Bayan Studio v8.4.0 — End-to-End Verification & Test Results

**Execution Dates:** December 21–22, 2026  
**Preview Environment Verified:** `https://v8-4-preview.bayan-studio.pages.dev` (latest immutable deployment `https://aea0b371.bayan-studio.pages.dev`)  
**Published Release Artifacts:** GitHub Release [`v8.4.0`](https://github.com/ShuvoRahmanShuv/bayan-studio/releases/tag/v8.4.0) (`releases/v8.4.0/`)  
**Live Production Status (`2026-12-22`):** **LIVE** at `v8.4.0` — Web/PWA `https://bayan-studio.pages.dev/` (`8b69833c`), Worker API `2a994ac3-8275-443b-8571-b286b3157946` (`100%` production traffic, rotated secrets), Microsoft Store Submission 2 (`8.4.0.0`, ID `1152921505702798393`) in certification (public Store remains on `8.2.0.0` until certified).

---

## 1. Version Sync, Builds & Static Analysis

| Check | Exact Command | Exit Code | Observed Result |
|---|---|---:|---|
| Single-source version sync | `node scripts/sync-version.mjs --check` | `0` | Verified `v8.4.0`, Android `versionCode 840`, MSIX `8.4.0.0` across all config targets |
| Worker TypeScript check | `cd worker && npm run typecheck` | `0` | `0` TypeScript errors |
| Frontend build + SEO validation | `cd frontend && npm run build` | `0` | Vite build `3.84 s`, `27` public HTML pages, `27` sitemap URLs, `0` warnings, `0` errors |
| Python backend regression | `cd backend && pytest tests/test_core_logic.py tests/test_api_workflow.py -q` | `0` | **`12 passed`** |
| Production dependency audit | `npm audit --omit=dev` (`frontend`, `worker`, `mobile`, `desktop`) | `0` | **`0 critical, 0 high, 0 moderate, 0 low`** across all 4 production dependency trees |
| Unit & security hygiene suite | `node --experimental-strip-types scratch/v84_unit_security_checks.mts` | `0` | `5/5` translation completeness, `8/8` circuit breaker taxonomy, `0` secrets across `125` files, Partner Center Store identity verified |

---

## 2. Live Preview HTTP Headers, Navigation, Mobile & WebCodecs Export E2E (`PASSED`)

**Command Executed:** `PREVIEW_URL=https://v8-4-preview.bayan-studio.pages.dev node scratch/v84_e2e_qa.mjs`  
**Exit Code:** `0` (`passed: true`, `errors: []`)

### A. HTTP & Security Headers (`v8-4-preview.bayan-studio.pages.dev`)
- `/` & `/pricing/`: `200 OK`, CSP present, HSTS `max-age=31536000; includeSubDomains`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `COOP/COEP: null` (crawler-safe).
- `/studio/`: `200 OK`, CSP present, `COOP: same-origin`, `COEP: credentialless`, `window.crossOriginIsolated === true`.
- `/version.json`: `200 OK`, `latestBuildVersion: "8.4.0"`, `latestApprovedVersion: "8.3.0"`, `androidVersionCode: 840`, `msixVersion: "8.4.0.0"`.
- `/sitemap.xml` & `/sitemap.txt`: `200 OK`.

### B. Desktop (`1440×900`) Homepage, Navigation & `#install` Download Center
- Top navigation visible immediately: `Install (#install)`, `Studio (/studio/)`, `Plans (#pricing)`, `Languages`, `Privacy`, `বাংলা`.
- Hero `Install Bayan Studio` CTA present; permanent Google Search Console meta tag preserved verbatim (`iuepT4r-_7xyEVTkhAefT85tP5vPMoj5BGlL0_KNF6s`).
- `0 px` horizontal overflow, `0` page errors, `0` CSP console violations.
- Clicking `Install` smoothly scrolled to `#install` without reloading (`navCount: 1`, `topRelativeToViewport: 72`, `headingTop: 228`, `headingInView: true`, `activeElId: "install-heading"`).
- `#install` verified links:
  - Android direct APK: `.../v8.3.0/BayanStudio-Android.apk` (zero `.aab` consumer links).
  - Windows Option 1 direct installer: `.../v8.3.0/BayanStudio-Setup.exe`.
  - Windows Option 2 official Microsoft Store: `https://apps.microsoft.com/detail/9MZNZZ27GZFW`.
- Plans click + Annual billing toggle updated displayed prices to `$2.25` and `$4.58`.

### C. Mobile Viewports (`360×800`, `390×844`, `430×932`)
- All 3 widths passed with `0 px` horizontal overflow, **Install** and **Studio** immediately visible in top header, working mobile menu drawer (after fixing the pre-existing `drawer.showModal()` bug on `<div id="mobile-nav-drawer">`), and `0` runtime errors.
- **Defect Caught & Fixed During Visual QA:** First visual screenshot inspection at `390×844` revealed right-edge clipping of the Android `#install` card caused by `grid-template-columns: 1fr` expanding around the wide SHA-256 hash. Fixed via `minmax(0, 1fr)` + `min-width: 0; max-width: 100%` + `overflow-wrap: anywhere` in `frontend/src/landing.css`, re-deployed to `v8-4-preview`, added automated bounding-box assertions (`maxCardRight <= viewportWidth`, `maxBtnRight <= viewportWidth`), and re-verified visually at `390×844`.

### D. Studio `/studio/` Real WebCodecs Bilingual MP4 Burn-In, Download & FFprobe Validation
- Loaded `v8.4.0 Studio` with `crossOriginIsolated: true`, actionable Generate button disabled hint, and daily quota display (`0 / 30 min today · Resets 06:00 AM BST (00:00 UTC)`).
- Rendered a real 4-second `1280×720` H.264/AAC fixture with Arabic + Bangla bilingual subtitles in **`4.48 s`** (`4477 ms`) via browser WebCodecs + `mp4-muxer`.
- Downloaded exported MP4 via synchronous `<a href="blob:..." download>` link (`1,551,203 bytes`).
- **Real `ffprobe` Output:**
  - Container: `mov,mp4,m4a,3gp,3g2,mj2` (`isomavc1mp41`, `probe_score: 100`)
  - Video: `h264` (`High@L3.2`), `1280×720`, `yuv420p`, `bt709`, `24 fps`, `4.000035 s`
  - Audio: `aac` (`LC`), `48000 Hz`, mono, `128 kbps`, `4.010667 s`
- Downloaded `.srt` sidecar (`327 bytes`) via `#download-export-btn` and verified genuine Bangla Unicode text (`ইমাম ইবনে তাইমিয়া`).
- Extracted `t = 1.2 s` verification frame (`06_v84_exported_mp4_frame_1s2.png`) via `ffmpeg` and inspected burned-in Arabic + Bangla captions visually.

---

## 3. Local V8.4.0 Worker Integration Verification

**Execution:** Isolated `npx wrangler dev --local --port 8789` (`Exit 0`)
- `GET /v1/health` → `200`, `version: "8.4.0"`
- `GET /v1/version` → `200`, `api_version: "8.4.0"`, `min_compatible_client: "8.0.0"`, `translation_completeness_enforced: true`
- `GET /v1/plans` → `200`, `5` plans returned
- `POST /v1/guest/session` → `200`, HMAC-signed guest token issued
- `GET /v1/projects` (unauthenticated) → `401`
- `POST /v1/events` (`installer_download_clicked`) → `200`; non-allowlisted event name → `400`

---

## 4. Universal Native Candidate Builds (`releases/v8.4.0-candidate/`)

**Command Executed:** `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-release-candidates.ps1` (**Exit `0`**)
- `BayanStudio-Android.apk` (`8,846,088 B`, SHA-256 `a21907a7f4dc3589d0c68728e0fe8c7cdd45234f3ce17a884148aae30239de55`): `apksigner verify --verbose` PASS (`v1=true`, `v2=true`, `1 signer`); `com.bayanstudio.app`, `versionCode 840`, `versionName 8.4.0`, `minSdk 23`, `targetSdk 35`.
- `BayanStudio-Android.aab` (`8,614,165 B`, SHA-256 `029504439a2b1bf32af39b891fdc6def6be2d34fa718321cdd127c37b38b0253`): signed release Play bundle built cleanly (`signReleaseBundle`).
- **Pipeline Bug Caught & Hardened:** `build-release-candidates.ps1` previously allowed Gradle to fall back to `app-release-unsigned.apk` when signing environment variables were not pre-populated in the calling shell. Hardened `scripts/build-release-candidates.ps1` to securely load `~/.bayan-studio-signing/bayan-release.jks` into process-scoped env vars (cleared in `finally`), exclude `*-unsigned.apk`, and enforce a mandatory `apksigner.jar verify` gate before staging.
- `BayanStudio-Setup.exe` (`122,968,048 B`, SHA-256 `ed974e1addb7582829942e2cef5e8a8d6730e66abd1147107e09c5e4ff2d5343`): Electron `45.8.2` x64 NSIS installer built cleanly (`0` Electron runtime High CVEs).
- `BayanStudio-v8.4.0.0-x64-Store.msix` (`165,276,600 B`, SHA-256 `c458889ebf8bfcf00075552105b552c572561a087047877b850901b0afbb2668`): Electron `45.8.2` Store MSIX verified Partner Center Identity `ShuvoRahmanShuv.BayanStudio`, Publisher `CN=B56CCAA0-88DD-452A-A0AF-E1D78ABDA2A5`, Version `8.4.0.0`, `45` assets, `elevate.exe` count `0`, unsigned for Store submission.

---

## 4B. Final Visual QA Pass — `Get Bayan Studio` Pen-Line Fix, 5×2 Viewport/Theme Matrix & Live Upstream Provider Checks (2026-12-21)

### A. Root Cause & Fix of `Get Bayan Studio` Pen-Line Alignment
- **Before Defect:** `<svg id="closing-flourish-svg">` was placed as a flex sibling inside `.install-center-head { display: flex; justify-content: space-between; }`, pushing the line `954 px` to the right edge on desktop (`H.left=133..689` vs `SVG.left=1087..1307`) and dropping it `109 px` below the lead paragraph on mobile (`H.bot=220` vs `SVG.top=329`).
- **Fix:** Wrapped `#install-heading` and `#closing-flourish-svg` inside `.install-heading-lockup { display: inline-grid; grid-template-columns: max-content; justify-items: start; }` directly above `.install-lead`, with `.install-flourish { width: 0; min-width: 100%; aspect-ratio: 320 / 18; margin-top: 6px; }` and a dedicated `IntersectionObserver` anchored to `.install-heading-lockup`. Left the 5-stage workflow line (`#pipeline-connector-svg`) completely untouched.
- **After Matrix (5 Viewports × Light & Dark = 10/10 Passed, `0` overflow, `0` clipped elements, `0` image errors, `0` JS errors, `step2=true/true`):**
  - `1440×900` (Light & Dark): `H.left=133..446`, `SVG.left=133..446` (`313 px = 313 px`), `6 px` below heading (`H.bot=273/274`, `SVG.top=279/280`).
  - `1366×768` (Light & Dark): `H.left=96..409`, `SVG.left=96..409` (`313 px = 313 px`), `6 px` below heading.
  - `430×932`, `390×844`, `360×800` (Light & Dark): `H.left=33..241`, `SVG.left=33..241` (`208 px = 208 px`), `6 px` below heading.
- **Reduced Motion & Animation Capture:** `prefers-reduced-motion: reduce` confirmed instant completed stroke (`strokeDashoffset: 0px`) on both `#closing-flourish-svg` and `#pipeline-connector-svg`. Recorded `get_bayan_studio_pen_line_animation.mp4` (`39,172 B`, H.264 `yuv420p` `bt709`) + 6-panel progression sheet `pen_line_progression_sheet.png` + side-by-side BEFORE/AFTER PNGs.
- **Additional Bugs Caught & Fixed:** Fixed `SHA-256` label 2-line wrapping (`white-space: nowrap; flex-shrink: 0`), removed `loading="lazy"` from off-screen horizontal filmstrip thumbs (`imgErr: 3 → 0` on mobile), added explicit live Microsoft Store `Store v8.2.0.0` disclosure in `#install`, updated `/changelog/` to label V8.4.0 as `Release Candidate` and distinguish live Store `8.2.0.0` from candidate `8.4.0.0`, fixed stale `v8.3`/`v8.2`/`v8.1` copy in `/docs/`, `/about/`, `signature-motion.ts`, `subtitleSync.ts`, and `README.md`.

### B. Real Upstream Provider Verification (Live `v8.3.0` Worker API, Real `arabic_msa_history.mp3` Fixture)
- **Groq Primary (`ar-msa → bn`):** `200 OK` (`5.52 s`), `groq_speech_api / whisper-large-v3-turbo` → `groq_speech_api / qwen/qwen3.8-27b`, `2/2` complete Bangla segments (`"ইমাম ইবনে তাইমিয়া ৬৬১ হিজরি সালে হরান শহরে জন্মগ্রহণ করেছিলেন।"`).
- **Cloudflare Workers AI ZDR Failover (`ar-msa → bn`):** `200 OK` (`10.88 s`, `zero_data_retention: true`), `cloudflare_workers_ai / @cf/openai/whisper-large-v3-turbo` → `cloudflare_workers_ai / @cf/meta/llama-3.3-70b-instruct-fp8-fast`, `2/2` complete Bangla segments (`"ইমাম ইবনে তাইমিয়ার জন্ম হয়েছিল হিজরি ৬৬১ সালে হারান শহরে"`).
- **Groq ASR + Cloudflare ZDR (`ar-msa → en`):** `200 OK` (`12.38 s`), `groq_speech_api / whisper-large-v3-turbo` → `cloudflare_workers_ai / @cf/meta/llama-4-scout-17b-16e-instruct`, `2/2` complete English segments (`"Imam Ibn Taymiyyah was born in the city of Harran in 661 AH"`).
- *(Note: Live Worker remains at `v8.3.0` until V8.4.0 promotion is approved; V8.4.0's new KV circuit-breaker & per-segment recovery code was verified via unit tests and local `wrangler dev`, and live quota-exhaustion failover against real V8.4.0 Worker will be smoke-tested immediately after Worker promotion.)*

---

## 5. V8.4 Worker Focused Local Verification & Windows / Store Readiness Pass (2026-12-21)

### A. Mocked & Local V8.4 Worker Tests (No Production Deployment Touched)
1. **Focused Router, Circuit-Breaker & Failover Suite (`v84_worker_reliability_test.mts`, Exit `0`, `5/5 PASSED` — Mocked Upstreams):**
   - `01_circuit_breaker_lifecycle_and_byok_isolation`: Verified BYOK errors never open shared circuits, `5xx` requires `3` consecutive failures to open, `429` (`Retry-After: 90`) immediately opens & persists `cb:open:<provider>` in KV, and `recordProviderSuccess` resets cleanly.
   - `02_translation_completeness_targeted_recovery_pass`: Simulated primary model dropping cue `#2` of `4`; verified `routeCompleteTextTranslation` re-requested ONLY missing `[2]` and reached `4/4` (`100%`) completeness.
   - `03_honest_partial_translation_zero_silent_source_copy`: Simulated stubborn untranslated Arabic cue `#2` for Bangla target; verified `coverage.complete === false`, `missing_ids: [2]`, `translated[2] === ""` (zero silent Arabic source echo).
   - `04_asr_groq_429_to_cloudflare_zdr_failover_and_open_circuit_skip`: Simulated Groq `429` → verified automatic failover to Cloudflare Workers AI ZDR with structured `FallbackEvent`, then verified Chunk 2 fast-skipped the open Groq circuit (`groqCalls: 1`, `cfCalls: 2`).
   - `05_global_free_quota_exhaustion_zero_paid_fallback`: Simulated all free budgets exhausted (`CF 9200/9200`, `Groq 26000/26000`) → verified hard `QUOTA_EXHAUSTED` with `0` external calls and `0` unconsented Gemini calls.
   - **Defensive Bug Caught & Fixed:** Guarded `buildTranslationSystemPrompt` in `worker/src/providers/types.ts` against omitted/undefined `glossaryTerms` (`glossaryTerms: GlossaryEntry[] = []`).
2. **Local Compiled V8.4 Worker HTTP & D1 Quota Suite (`wrangler dev --local` + `v84_worker_http_quota_test.mjs`, Exit `0`):**
   - Verified `GET /v1/version` (`api_version: "8.4.0"`, `translation_completeness_enforced: true`).
   - Verified failed upstream WAV chunk (`503 PROVIDER_UNAVAILABLE`) refunded 100% reserved quota (`seconds_charged_after_fail: 0`, `in_flight_after_fail: 0`).
   - Verified exhausted guest daily quota (`1800/1800 s` in local D1) returned **`429 DAILY_QUOTA_EXHAUSTED`** with `06:00 AM BST (Bangladesh, UTC+6)` reset label.
   - *(Distinct from real live upstream tests: Groq primary `ar-msa → bn`, Cloudflare ZDR failover `ar-msa → bn`, and Groq+Cloudflare `ar-msa → en` were verified live against the currently deployed `v8.3.0` Worker in Section 4B above; V8.4.0 Worker live smoke testing waits until owner approves promotion.)*

### C. Real-Upstream V8.4.0 Staging Worker Verification (2026-12-22 — `0%` Production Traffic)
- **Isolated Staging Endpoint:** `https://v84-staging-bayan-studio-api.bayan-studio.workers.dev` (Version ID `f84847f6-4b22-46ea-a207-9b5de56412f6`); verified live production `https://bayan-studio-api.bayan-studio.workers.dev/v1/health` stayed untouched at **`v8.3.0`**.
- **Command Executed:** `node scratch/v84_staging_real_upstream.mjs` (**Exit `0`, `5/5 PASSED`**, real 10 s `arabic_msa_history.mp3` fixture):
  1. `groq_primary_ar_to_bn`: `200 OK`, `3.71 s`, Groq `whisper-large-v3-turbo` → `qwen/qwen3.8-27b`, `coverage: 2/2 (complete: true)`, `diagnostic_id: diag_4e586dce441b`, Bangla output verified, single `12 s` charge.
  2. `idempotent_replay_zero_double_charge`: `200 OK`, `541 ms`, **`0 s` extra charge** (`12 s → 12 s`).
  3. `cloudflare_zdr_fallback_ar_to_bn`: `200 OK`, `7.63 s`, Cloudflare `@cf/openai/whisper-large-v3-turbo` → `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, **`zdr: true`**, `coverage: 2/2 (complete: true)`, Bangla output verified, `12 s` charge.
  4. `groq_primary_ar_to_en`: `200 OK`, `14.36 s`, Groq ASR → Cloudflare `llama-4-scout`, `coverage: 2/2 (complete: true)`, English output verified (`"Imam Ibn Taymiyyah was born in the city of Harran in 661 AH"`), `12 s` charge.
  5. `controlled_failure_zero_charge_zero_paid_fallback`: Invalid session BYOK Groq key → `401 BYOK_AUTH_FAILED`, **`0 s` extra charge** (`36 s → 36 s`), zero paid fallback.

### D. Electron `45.8.2` Isolated Runtime Launch, Studio Editor Scrolling Fix, Full NSIS Wizard Test & Updated SHA-256s (2026-12-22)
- **Studio Editor Scrolling Fix (`frontend/src/styles.css`, `frontend/src/main.ts`, `frontend/src/overlay.ts`, `MainActivity.java`):**
  - Fixed root causes of intermittent desktop/mobile/Android WebView scrolling stalls below Translation / Fix controls: removed nested `overflow-y: auto` + `overscroll-behavior: contain` scroll-chain traps on `<= 1180px`, added missing `min-height: 0` + `flex-shrink: 0` on desktop inspector panes/tabs, changed `.studio-body` to `overscroll-behavior-y: auto`, fixed `touch-action` (`pan-y pinch-zoom` / `auto`) so 1-finger and 2-finger swipes never stall, added `112px` mobile bottom clearance above `#mobile-bottom-nav`, added `WindowInsetsCompat.Type.ime()` in `MainActivity.java`, and eliminated 60 fps paused overlay DOM teardown (`pausedOverlayMutations350ms: 22 → 0`).
  - **Website & Mobile Touch Verification (`v84_scroll_repro.mjs`, Exit `0`, `passed: true`):** Verified across `1366×768`, `1440×900`, `390×844`, and `360×800` — desktop wheel (`1920 px`), mobile single-finger Translation swipe (`+658 / +653 px`), two-finger swipe (`+294 / +293 px`), open Edit `<textarea>` swipe (`+304 / +293 px`), Style tab swipe (`+576 / +575 px`), Timeline vertical swipe (`+268 / +263 px`), and full bottom clearance (`lastElBottom: 689 <= bottomNavTop: 785`).
  - **Android APK & Emulator Verification (`Pixel_7`, `emulator-5554`):** Installed rebuilt signed `BayanStudio-Android.apk` (`versionCode=840`, `versionName=8.4.0`, synced with `studio-CBCKR9bX.css`/`studio-zCXcMHiZ.js` and `MainActivity.java` IME insets), verified clean cold start (`MainActivity`, `Status: ok`, `TotalTime: 7048 ms`, `LOGCAT_ERROR_HITS=0`, `APP_STILL_ALIVE=True`, `EMU_SHUTDOWN=OK`). **Honest boundary:** headless `-no-window` emulator framebuffers could not confirm interactive Android System WebView touch swipes visually (`swiftshader_indirect` showed a `Pixel Launcher` ANR dialog; `-gpu host` rendered a blank headless framebuffer), so **physical Samsung Galaxy A24 verification of the rebuilt V8.4.0 APK (`9fb8dd3e...`) remains required**.
- **Full Isolated NSIS Installer Wizard Test (`run_isolated_nsis_test.ps1` via Windows UAC under temporary user `BayanV84Test`, Exit `0`, `passed: true`):**
  - Created `BayanV84Test`, ran rebuilt `BayanStudio-Setup.exe /S /D=C:\Users\Public\BayanV84NsisTest\CustomInstallDir` (`installExitCode: 0`, `installedExeVersion: 8.4.0.0`, Desktop & Start Menu shortcuts created), launched installed app as `BayanV84Test` (`Chrome/156.0.8078.159`, `http://127.0.0.1:63302/studio/?v=8.4.0`), ran `Uninstall Bayan Studio.exe /S` (`uninstallExitCode: 0`, EXE and both shortcuts removed), and cleaned up `BayanV84Test`, profile, and staging folder (`tempAccountCleaned=true`, `tempProfileCleaned=true`, `tempStageCleaned=true`).
  - **HP Account Preservation:** `C:\Users\HP\AppData\Local\Programs\Bayan Studio\Bayan Studio.exe` was already absent prior to launching the isolated NSIS test (`hpV4Before.exists: false`, `hpV4After.exists: false`) and the installer never touched the `HP` account or `HP` `HKCU`.
- **Rebuilt Candidate SHA-256 Integrity (`4/4` Exact Match against `SHA256SUMS.txt` & `RELEASE_MANIFEST.json`, `v8-4-preview` deployed at `aea0b371.bayan-studio.pages.dev`):**
  - `BayanStudio-Android.apk` (`8,846,443 B`): `9fb8dd3eb89bcf066185998d925ae221f7dbe0b2fefcc3a487be8cad4d34f0be` (`apksigner` PASS)
  - `BayanStudio-Android.aab` (`8,614,533 B`): `d72f759a0b43ed79ea2ba8fb362f168bd8d2c39d5816b7bb080431c41e9c7f65`
  - `BayanStudio-Setup.exe` (`122,968,495 B`): `9669f72ef2d3774470bf3409f0432e64493be97a9f4ace5d1061c43e14cf498d`
  - `BayanStudio-v8.4.0.0-x64-Store.msix` (`165,277,701 B`): `b6770074a5ca141318f69ef79f375dd6af013abf7348e4b268f05dc90d84a197` (`ShuvoRahmanShuv.BayanStudio`, `8.4.0.0`, `45` assets, `SIG=False`, `ELEVATE=0`, `MARKER=True`)

---

## 6. Post-Promotion Status & Remaining Verification Items (`2026-12-22`)

1. **Completed on `2026-12-22`:** Provider secrets (Groq, Gemini, OpenRouter) rotated and old exposed Dec 9 Cloudflare tokens revoked; `v8.4.0` merged to `main` and tagged; GitHub Release `v8.4.0` published with SHA-256 verified artifacts; Worker `2a994ac3` and Pages `8b69833c` deployed live; isolated UAC NSIS wizard test passed (`BayanV84Test`); Microsoft Partner Center **Submission 2** (`1152921505702798393`, `8.4.0.0` x64) submitted.
2. **Microsoft Store Certification (Pending Microsoft):** Public Store listing `9MZNZZ27GZFW` serves `8.2.0.0` until Microsoft certifies and publishes `8.4.0.0`; update `microsoftStore.liveStoreVersion` in `version.json` afterward.
3. **Physical Android Device Check (Pending):** Rebuilt `v8.4.0` APK (`9fb8dd3e...`) passed cold-start emulator check and desktop/mobile touch scrolling tests; physical Samsung Galaxy A24 (4 GB RAM) end-to-end export/scroll test remains open.

# Bayan Studio — Open-Source Usage, Maintenance & Ecosystem Impact Evidence

**Retrieval Date:** `2026-12-22` (UTC `2026-12-22`)  
**Repository:** [https://github.com/ShuvoRahmanShuv/bayan-studio](https://github.com/ShuvoRahmanShuv/bayan-studio)  
**Maintainer:** Shuvo Rahman Shuv ([`@ShuvoRahmanShuv`](https://github.com/ShuvoRahmanShuv))  
**Current Live Version:** `v8.4.0` (Android `versionCode 840`, Store MSIX `8.4.0.0` in certification)

> **Honesty & Data-Integrity Notice:** Bayan Studio is an **early-stage, actively maintained** public project (`13` days old on GitHub as of `2026-12-22`). All metrics below are taken directly from live public GitHub API responses, live production API endpoints, and committed release records. Raw HTTP download counts and D1 job counters include automated crawlers, release verification checks, and maintainer QA runs — **they do not represent unique end users.** Unavailable analytics are explicitly marked as unavailable.

---

## 1. Verified GitHub Repository Metrics (`2026-12-22`)

**Sources:** `https://api.github.com/repos/ShuvoRahmanShuv/bayan-studio`, `/contributors`, `/issues?state=all`, `https://api.github.com/users/ShuvoRahmanShuv`, and local Git log (`HEAD` = `000fb22`).

| Metric | Observed Value | Metric Definition / Notes |
| --- | --- | --- |
| **Visibility & Default Branch** | Public (`main`) | Verified via GitHub API (`private: false`). |
| **Repository Created** | `2026-12-09T07:42:38Z` | 13 calendar days old at retrieval date. |
| **GitHub License Metadata** | `null` (Pending Owner Approval) | Root `LICENSE` is intentionally withheld from publication until owner approves license scope & historical cleanup (`docs/oss/LICENSING_AUDIT.md`). |
| **Stars** | `1` | Exact GitHub API `stargazers_count`. |
| **Forks** | `0` | Exact GitHub API `forks_count`. |
| **Watchers / Subscribers** | `1` | Exact GitHub API `subscribers_count`. |
| **Open Issues / Total Issues & PRs** | `0` open / `0` total | No external issues or pull requests filed to date. |
| **Contributors** | `1` (`ShuvoRahmanShuv`) | Solo creator & primary maintainer (`39` commits on `main`; `43` commits across all local/remote refs under the same email `ShuvoRahmanShuv@users.noreply.github.com`). |
| **Maintainer GitHub Account** | Created `2025-03-24T05:53:46Z` | `9` public repositories, `2` followers, `4` following. |
| **Published Releases** | `11` (`v4.0.0` – `v8.4.0`) | All `11` non-draft, non-prerelease tags remain archived on GitHub Releases. |

---

## 2. Verified Release Download Counts (`2026-12-22`)

**Source:** `https://api.github.com/repos/ShuvoRahmanShuv/bayan-studio/releases?per_page=30`

**Important Limitation:** GitHub's `download_count` reports **raw HTTP asset fetches**, including automated bots/crawlers, mirror indexers, and maintainer checksum verification downloads. It must not be treated as unique active users.

| Release Tag | Published Date (UTC) | APK | AAB | EXE | MSIX | SHA256SUMS | Manifest | Release Total |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `v8.4.0` | `2026-12-22` | `3` | `1` | `3` | `1` | `2` | `1` | `11` |
| `v8.3.0` | `2026-12-21` | `6` | `2` | `4` | — | `5` | — | `17` |
| `v8.2.0` | `2026-12-16` | `3` | `2` | `4` | — | `2` | — | `11` |
| `v8.1.1` | `2026-12-16` | `2` | `2` | `2` | — | `2` | — | `8` |
| `v8.1.0` | `2026-12-15` | `2` | `2` | `2` | — | `2` | — | `8` |
| `v8.0.0` | `2026-12-14` | `3` | `2` | `2` | — | `2` | — | `9` |
| `v6.2.0` | `2026-12-09` | `12` | `2` | `13` | — | `3` | — | `30` |
| `v6.0.0` | `2026-12-09` | `5` | `2` | `4` | — | `2` | — | `13` |
| `v5.2.0` | `2026-12-09` | `2` | `2` | — | — | `2` | — | `6` |
| `v5.1.0` | `2026-12-09` | `8` | `2` | `7` | — | `4` | — | `21` |
| `v4.0.0` | `2026-12-09` | `5` | `2` | `3` | — | `2` | — | `12` |
| **Total (`11` releases)** | — | **`51`** | **`21`** | **`44`** | **`1`** | **`28`** | **`1`** | **`146`** |

---

## 3. Verified Live Production Deployments & API Telemetry (`2026-12-22`)

| Surface / Endpoint | Observed Status | Source & Key Verified Fields |
| --- | --- | --- |
| **Public Website (`https://bayan-studio.pages.dev/`)** | `HTTP 200` | Live HEAD check `2026-12-22`. |
| **Web Studio (`https://bayan-studio.pages.dev/studio/`)** | `HTTP 200` | Live HEAD check `2026-12-22`. |
| **Public Version Manifest (`https://bayan-studio.pages.dev/version.json`)** | `HTTP 200` | `latestBuildVersion: "8.4.0"`, `latestApprovedVersion: "8.4.0"`, `androidVersionCode: 840`, `msixVersion: "8.4.0.0"`, `liveStoreVersion: "8.2.0.0"`. |
| **Worker API Health (`https://bayan-studio-api.bayan-studio.workers.dev/v1/health`)** | `HTTP 200` | `version: "8.4.0"`, `asr_provider: "groq_speech_api"`, `turnstile_required: false`, `byok_supported: true`, `video_uploaded: false`, `audio_only: true`. Active ZDR: Groq + Cloudflare Workers AI; opt-in only: Gemini + OpenRouter; standby unconfigured: Azure F0. |
| **Worker API Version (`/v1/version`)** | `HTTP 200` | `api_version: "8.4.0"`, `min_compatible_client: "8.0.0"`, `translation_completeness_enforced: true`. |
| **Worker API Stats (`/v1/stats`, UTC `2026-12-22`)** | `HTTP 200` | `d1_connected: true`, `r2_enabled: false`, `total_jobs_recorded: 155` *(includes maintainer QA, staging/smoke checks, and real-audio benchmarks — NOT unique external users)*, `total_saved_projects: 8`. Today's provider counts (`2026-12-22`): Groq `16` req / `8.25 min`, Cloudflare Workers AI `10` req / `1.28 min`, opt-in Gemini `4` req, opt-in OpenRouter `4` req. |
| **Worker API Plans (`/v1/plans`)** | `HTTP 200` | `checkout_live: false`, `zero_paid_fallback_guarantee: true`, `guest: 30 min/day`, `free: 60 min/day`, reset `06:00 AM BST (Bangladesh, UTC+6)`. |
| **Microsoft Store (`https://apps.microsoft.com/detail/9MZNZZ27GZFW`)** | **Live per Partner Center (`8.2.0.0`); automated `HEAD` returned `HTTP 403`** | Submission 2 (`1152921505702798393`, `BayanStudio-v8.4.0.0-x64-Store.msix`) submitted `2026-12-22` and in certification per `PROJECT_STATE.md`. Automated PowerShell `HEAD` check received `403 Forbidden` (typical Store bot protection); not independently re-verified via authenticated Partner Center dashboard during this audit. |

---

## 4. Public Demonstrations & Milestones

Recorded in `PROJECT_STATE.md` and `campaign/launch-v6.2/` (not independently re-scraped via logged-in social sessions during this run):
- **LinkedIn Launch Post (`v6.2`):** `https://www.linkedin.com/feed/update/urn:li:activity:7536483487013322752/` (16:9 launch video demo).
- **Facebook Launch Reel (`v6.2`):** `https://www.facebook.com/reel/2067051567332104` (9:16 vertical demo).
- **Release Milestones:** `v4.0.0`–`v6.2.0` (`2026-12-09`) → `v8.0.0` (`2026-12-14`) → `v8.1.0` (`2026-12-15`) → `v8.1.1`/`v8.2.0` (`2026-12-16`) → `v8.3.0` (`2026-12-21`) → `v8.4.0` (`2026-12-22`).

---

## 5. Unavailable Metrics (Explicitly Disclosed)

| Metric | Status | Reason |
| --- | --- | --- |
| **Website Unique Visitors / Pageviews** | Unavailable | No third-party ad/analytics tracker is embedded (privacy design); Cloudflare Web Analytics / Google Search Console dashboards require authenticated owner access. |
| **Microsoft Store Installs / Impressions** | Unavailable | Requires authenticated Microsoft Partner Center analytics export. |
| **Unique End-User Count** | Unavailable | Guest Mode requires no account and Bayan Studio avoids invasive fingerprinting. |
| **External User Testimonials / Downstream Dependents** | None recorded (`0`) | No external downstream repositories or public testimonials verified yet. |
| **GitHub Traffic / Clones (14-day)** | Unavailable | GitHub `/traffic/*` endpoints require authenticated repository push-access token (unauthenticated API returns `403`). |

---

## 6. Genuine Ecosystem Importance (Engineering Case, Not Hype)

Although Bayan Studio's adoption is currently small and early-stage, it addresses a specific, underserved gap in multilingual video accessibility software:

1. **Bangla (`বাংলা`, `bn-BD`) Reliability:** General-purpose LLM translation workflows frequently return English or mix Devanagari script when asked for Bangla, or silently echo untranslated source cues. Bayan Studio enforces Unicode script validation (`worker/src/providers/types.ts`, `backend/app/script_validator.py`), target-scoped glossaries (`frontend/src/engine/glossary.ts`), and 100% per-segment completeness checks with targeted missing-cue recovery (`partial_translation` fallback).
2. **Arabic, Urdu & Persian RTL Rendering Across 3 Engines:** Preserves cursive HarfBuzz/ICU shaping and BiDi isolation consistently across DOM preview, browser WebCodecs Canvas (`mp4-muxer`), AndroidX Media3 `Transformer` (`BayanSubtitleOverlay.java`), and Python FFmpeg/`libass` (`ass_renderer.py`).
3. **Low-RAM Android Accessibility:** Runs zero-JS-heap native audio chunking and hardware-accelerated Media3 subtitle burn-in so 3–4 GB RAM Android phones common in Bangladesh and across South Asia/MENA can generate subtitled MP4s without downloading gigabyte models.
4. **Hybrid Privacy & Zero-Upload Video Processing:** Original videos never leave the user's device across Web, PWA, Windows, and Android; only compact `<= 60 s` mono audio chunks cross HTTPS to authorized Zero-Data-Retention providers (or stay 100% local in Desktop Offline Mode).
5. **Free Core Access Without Forced Paywalls:** `30 min/day` Guest and `60 min/day` Free Account allowances (`checkout_live: false`, zero paid fallback), keeping core captioning and local MP4 export accessible to students, educators, and independent creators.
6. **Sustained Engineering Discipline:** Solo primary maintainer shipped `11` versioned releases across `5` codebases (`frontend`, `worker`, `desktop`, `mobile`, `backend`) with documented security threat modeling, D1 migrations, reproducible SHA-256 checksums, and Store packaging checks.

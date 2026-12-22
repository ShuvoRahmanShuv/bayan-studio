# Bayan Studio — Complete Licensing & Ownership Audit (Second Pass)

> **Status Update (`2026-12-22`, `v8.4.0`):** The owner has **explicitly approved the MIT License for original Bayan Studio-owned source code ONLY** (published at root [`LICENSE`](../../LICENSE) with exact inclusions/exclusions in [`docs/LICENSE_SCOPE.md`](../LICENSE_SCOPE.md); third-party dependencies, fonts, media/audio, AI models incl. NLLB-200 `CC-BY-NC-4.0`, hosted APIs, third-party skills, and documentation/branding/standalone assets unless separately authorized remain excluded). Historical `.agents/skills/` cleanup (`git filter-repo`), `edge-tts` demo narration replacement, and the 8 internal competitor APK analysis docs remain pending final owner authorization for history rewrite or removal. Commit/release counts below reflect the original `2026-12-16` (`v8.2.0`) forensic audit baseline; as of `2026-12-22` (`v8.4.0`), `main` has `40` commits before LICENSE publication and `11` published releases (`v4.0.0`–`v8.4.0`).

**First-Pass Audit:** 2026-12-16  
**Second-Pass Forensic Audit:** 2026-12-16  
**Audited Repository:** `ShuvoRahmanShuv/bayan-studio` (`HEAD` at `7318a0c` + working tree and Git index audit)  
**Scope:** Git authorship, original source code purity, all 329 `.agents/skills/` files, Git history/remote exposure, npm/Python/Android dependencies, fonts, media assets, AI models, hosted APIs, and internal docs.

---

## 1. Authorship, Original Source Ownership & Code Purity Verification

### Git History Verification
- Inspected all **27 commits** (`b007b24` through `7318a0c`) across all branches and tags (`v4.0.0`–`v8.2.0`).
- `git shortlog -sne --all` and `git log --format="%cn <%ce> | %an <%ae>" | sort -u` confirm **one sole author and committer**:
  - `ShuvoRahmanShuv <ShuvoRahmanShuv@users.noreply.github.com>` (`27` commits).
- **External contributors:** `0`. No external pull requests have been merged.

### Original Code Purity Check Against `.agents/skills/`
- Automated line-by-line comparison (`audit_pass2_purity.py`) compared every non-trivial code line (`>= 48` chars) across all Bayan Studio source files (`frontend/src/`, `worker/src/`, `desktop/`, `mobile/android/app/src/main/java/`, `backend/app/`) against all non-vendor code files inside `.agents/skills/` (`motionmaxxing`, `reanimate`, `apple-design-hig`, `unslop`):
  - **Result:** `CODE_OVERLAP_WITH_AGENTS_COUNT = 0`.
- Confirmed `frontend/src/signature-motion.ts`, `landing.ts`, `landing.css`, `design-tokens.css`, and `styles.css` are original Bayan Studio implementations inspired by documented design principles (properly credited in `DESIGN.md`), with **zero** code copied from GSAP, `motionmaxxing`, `reanimate`, `unslop`, or `apple-design-hig`.

### What Shuvo Rahman Can Legally License Under MIT
| Path | Ownership & License Eligibility |
| --- | --- |
| `frontend/src/`, `frontend/index.html`, `frontend/studio/index.html`, `frontend/public/sw.js`, `frontend/public/manifest.webmanifest`, `frontend/scripts/generate_seo_pages.mjs` | Original application source — **MIT defensible**. |
| `frontend/public/brand/`, `frontend/public/icons/`, `desktop/icon.ico`, Android `ic_launcher*` / `splash.png` | Original "Dual-Track Playhead `B`" vector & raster brand artwork (`docs/V51_BRAND_IDENTITY.md`) — **MIT defensible** (trademark rights in "Bayan Studio" remain separate from copyright). |
| `worker/src/`, `worker/migrations/` | Original Cloudflare Worker API, AI router, D1 schema — **MIT defensible**. |
| `backend/app/`, `backend/tests/` | Original Python FastAPI/FFmpeg local backend and tests — **MIT defensible**. |
| `desktop/main.cjs`, `desktop/preload.cjs` | Original Electron main/preload shell — **MIT defensible**. |
| `mobile/android/app/src/main/java/com/bayanstudio/app/` (`MainActivity.java`, `BayanMediaPlugin.java`, `BayanSubtitleOverlay.java`) | Original Capacitor plugin and Media3 OpenGL subtitle overlay — **MIT defensible**. |
| `scripts/build-release-candidates.ps1`, `START_BAYAN_STUDIO.bat`, original documentation in `docs/`, `README.md`, `DESIGN.md`, `PROJECT_STATE.md` | Original build scripts & documentation — **MIT defensible** (subject to Section 5 hygiene notes on internal competitor research docs). |

### Why MIT Was Chosen
- Matches existing `desktop/package.json` and `README.md` intent, is universally recognized by OSI and GitHub Licensee, and is compatible with all runtime dependencies across all five workspaces.
- The root `LICENSE` file contains unmodified OSI MIT text (`Copyright (c) 2026 Shuvo Rahman`) so GitHub Licensee detects `MIT` once committed and pushed; scope exclusions live in `README.md` and `THIRD_PARTY_NOTICES.md`.
- Boilerplate Capacitor/Gradle scaffold files in `mobile/android/` (`gradlew`, `gradlew.bat`, `gradle-wrapper.jar` Apache-2.0; Capacitor test templates MIT) are permissive framework tooling and attributed in `THIRD_PARTY_NOTICES.md`.

---

## 2. Second-Pass Forensic Audit & Remediation of `.agents/skills/` (`329` Files, `29.68 MB`)

### 2.1 Complete Upstream Source & License Inventory
Every tracked file under `.agents/` was inspected before removal from Git tracking:

| Skill / Upstream Source | Commit | Files | Bytes | Upstream License & Redistribution Findings |
| --- | --- | ---: | ---: | --- |
| `Tejashmakwana/motionmaxxing` (`motionmaxxing`) | `8c8ec0f2a6f6` | `105` | `26,159,843` | Skill code is **Apache-2.0**, **BUT** bundles `51` vendor/media/font files including **GSAP 3.12.5** (`runtime/vendor/gsap.min.js`, GreenSock Standard "No Charge" License — **NOT an open-source license**), unofficial third-party brand showcase GIFs/MP4s/JPGs (**Spotify**, **Cluely**, **Wispr Flow**), Three.js r186 (MIT + TinyEXR/OpenEXR BSD-3-Clause), opentype.js 1.3.4 (MIT), and Inter font (SIL OFL-1.1). |
| `dickwu/apple-design-skill` (`apple-design-hig`) | `244c4464ceac` | `168` | `1,612,620` | Skill tooling is **MIT** (`Peilin Wu`), **BUT** embeds **`124` Apple Human Interface Guidelines `.md` pages** (`references/hig/*`) reproduced from `developer.apple.com`, which upstream `NOTICE.md` explicitly warns are **not MIT-licensed**. |
| `heydamir/unslop` (`unslop`) | `896748a3220f` | `17` | `1,458,497` | **CC-BY-4.0** (Damir Sokolovsky, `@heydamir`) — non-OSI content license with 5 `.webp` reference images, 3 `.mjs` scripts, 8 `.md` files, 1 `.yaml`. |
| `emilkowalski/skills` (`13` dirs: `animate`, `animation-performance`, `apple-design`, `break-ui`, `choreograph`, `find-animation-opportunities`, `fix-layout-shift`, `gestures`, `improve-animations`, `interrupt-ui`, `learn-taste`, `mobile-native`, `review-animations`) | `8191efe18fc8` | `20` | `227,118` | Upstream repo is **MIT**, **BUT** `skills` CLI `installMode: "copy"` copied subdirectories without the upstream `LICENSE` / copyright notice required by MIT Section 2. |
| `NiazMorshed2007/reanimate` (`reanimate`) | `3f7a55a2986a` | `19` | `222,481` | **MIT License** (`Copyright (c) 2026 Niaz Morshed`, `LICENSE` included). |
| **Total** | — | **`329`** | **`29,680,559`** | **0 runtime/build dependencies in Bayan Studio; local AI development resource only.** |

### 2.2 Action Executed (Working Tree & Git Index)
1. Verified zero imports, build hooks, or script references to `.agents/` across `frontend/`, `worker/`, `desktop/`, `mobile/`, `backend/`, `scripts/`, and `.github/`.
2. Recorded a full pre-removal SHA-256 manifest of all `329` files on disk.
3. Executed `git rm -r --cached .agents` (exit `0`; `329` staged deletions in Git index; `0` tracked `.agents/` files remain).
4. Added `.agents/` to `.gitignore` (`git check-ignore -v` confirms `.agents/` is ignored).
5. Re-hashed all files under `.agents/` on local disk: **`329 / 329` files verified bit-for-bit identical (`0` missing, `0` modified, `0` hash mismatches)**.
6. `skills-lock.json` (`142` lines) contains only JSON metadata (repo slugs, commit SHAs, hashes) and zero third-party copyrighted content; kept intact.

### 2.3 Git History & Remote Exposure Analysis
Inspection of `git log --all -- .agents`, `git ls-remote origin`, and every tag revealed:
- **Exact introduction commits (`2` total):**
  - `e907948` (`2026-12-12`, `feat(v7.2)`) introduced `188` files (`apple-design-hig` + `emilkowalski/skills`).
  - `e04d029` (`2026-12-14`, `feat(v8.0)`) introduced `141` files (`motionmaxxing` + `reanimate` + `unslop`).
- **Already pushed to GitHub (`100%` of all `329` files):**
  - Remote `refs/heads/main` is **already** at `7318a0c` (`v8.2.0`) — local `refs/remotes/origin/main` was simply stale at `6440fa2` (`v8.1.1`).
  - Remote branches `refs/heads/main`, `refs/heads/feat/v8.1-bangla-caption-bg`, and `refs/heads/feat/v8.1.1-workflow-pen-fix` ALL contain all `329` files.
  - Remote Git tags **`v8.0.0`**, **`v8.1.0`**, **`v8.1.1`**, and **`v8.2.0`** ALL contain all `329` files in GitHub's auto-generated source `.zip`/`.tar.gz` archives (`v4.0.0`–`v6.2.0` contain `0`).
  - **Published native release binaries** (`BayanStudio-Setup.exe`, `BayanStudio-Android.apk`, `BayanStudio-Android.aab`) do **not** include `.agents/` (they package `frontend/dist/` only).
- **Local-only `.agents/` files:** `0`.

### 2.4 Is HEAD Removal Sufficient, or Is Historical Git Remediation Needed?
- **What HEAD removal alone fixes:** Once committed and pushed, `main` HEAD, future clones (`--depth 1`), future release source tarballs (`v8.3.0+`), and GitHub's default file browser will contain **zero** `.agents/` files, making the current codebase clean under MIT.
- **What HEAD removal alone does NOT fix:** Commits `e907948` and `e04d029`, remote branches `feat/v8.1-*`, and GitHub source tarballs for tags `v8.0.0`–`v8.2.0` will continue serving GSAP `gsap.min.js`, `124` Apple HIG `.md` pages, Spotify/Cluely/Wispr showcase clips, and license-stripped `emilkowalski/skills` files permanently unless purged from Git history.
- **Recommendation (Requires Explicit Owner Authorization — NOT Executed Here):**
  - Because `bayan-studio` currently has **`0` forks and `0` external contributors**, a one-time history purge using `git filter-repo --path .agents --invert-paths` (plus pruning/rewriting `feat/v8.1-*` branches and force-updating tags `v8.0.0`–`v8.2.0`, followed by asking GitHub Support to clear cached views if desired) has **zero disruption to external collaborators** right now and completely eliminates ongoing historical redistribution of non-OSI GSAP and Apple HIG text.
  - Waiting until after forks or external contributors exist would make history cleanup much harder. **Do not rewrite history or force-push until you explicitly approve the rewrite plan.**

---

## 3. Dependency License Audit (Verified From Lockfiles & Environments)

| Workspace | Scope / Count | Verified License Profile | Notes |
| --- | --- | --- | --- |
| **`frontend/`** | `137` locked npm pkgs (`@huggingface/transformers@4.3.2` Apache-2.0, `mp4-muxer@5.2.2` MIT; dev `vite` MIT, `typescript` Apache-2.0) | Permissive + `14` optional Node `@img/sharp-*` (`LGPL-3.0-or-later`) | Verified **`0`** `sharp`/`libvips` binaries in `frontend/dist/`. |
| **`worker/`** | `2` dev-only npm pkgs (`@cloudflare/workers-types` MIT OR Apache-2.0, `typescript` Apache-2.0) | `0` runtime npm deps | Pure TypeScript compiled by Wrangler. |
| **`desktop/`** | `320` locked npm pkgs (`electron@35.7.5` MIT, `electron-builder@26.18.0` MIT) | MIT/ISC/BSD/Apache + 3 dev WTFPL helpers | Packaged `.exe` includes Electron's `LICENSES.chromium.html` & `LICENSE.electron.txt`. |
| **`mobile/`** | `98` locked npm pkgs (`@capacitor/*` MIT) + Android Gradle (`androidx.media3:*:1.5.1`, `androidx.*`, `guava` Apache-2.0; `gradle-wrapper.jar` Apache-2.0) | MIT + Apache-2.0 (+ test-only `junit` EPL-1.0) | Fully compatible with MIT source. |
| **`backend/`** | `55` installed Python distributions (`fastapi`/`pydantic`/`faster-whisper`/`ctranslate2`/`onnxruntime` MIT; `uvicorn`/`httpx`/`numpy`/`av` BSD-3-Clause; `python-multipart`/`huggingface-hub`/`tokenizers` Apache-2.0; `certifi`/`tqdm` MPL-2.0; dev-only `pytest` MIT & `edge-tts` `LGPL-3.0-only AND MIT`) | Permissive + MPL-2.0 + PyAV LGPL FFmpeg wheels + dev-only LGPL `edge-tts` | `ffmpeg`/`ffprobe`/`libass` invoked strictly as external subprocesses (`shutil.which`). `edge-tts` is never imported by `backend/app/`. |

---

## 4. AI Models, Hosted Services, Fonts & Bundled Media

- **OpenAI Whisper** (`tiny`..`large-v3-turbo`, ONNX & CT2): **MIT** (downloaded on demand, not in Git).
- **Opus-MT Arabic → English** (`Helsinki-NLP/opus-mt-ar-en` / `Xenova`): **Apache-2.0 / CC-BY-4.0** (downloaded on demand, not in Git).
- **Meta NLLB-200 Distilled 600M & 1.3B** (`Xenova` / `JustFrederik`): **CC-BY-NC-4.0 (Non-Commercial — NOT OSI, NOT MIT)**. Never committed in Git (`models/` is gitignored). Explicitly excluded from MIT in `README.md`, `THIRD_PARTY_NOTICES.md`, `desktop/main.cjs`, and the in-app AI Models UI (`License: CC-BY-NC-4.0`). Commercial deployments must disable NLLB-200.
- **Hosted Cloud APIs** (Groq, Cloudflare Workers AI, Azure F0 standby, opt-in Gemini, opt-in OpenRouter `:free`): Remote HTTPS APIs governed by provider ToS and upstream model licenses, not MIT.
- **Webfonts (7 Google Fonts families loaded over HTTPS):** `Amiri`, `IBM Plex Mono`, `IBM Plex Sans Arabic`, `Instrument Sans`, `Newsreader`, `Noto Naskh Arabic`, `Noto Sans Bengali` — all **SIL OFL-1.1**, all 7 attributed in `THIRD_PARTY_NOTICES.md`.
- **Tracked Binaries Outside `.agents/` (`56` files audited):**
  - `39` original Bayan Studio brand icons, favicons, OG cards, and Android launcher/splash PNGs (`MIT` defensible).
  - `1` `mobile/android/gradle/wrapper/gradle-wrapper.jar` (**Apache-2.0**, attributed in `THIRD_PARTY_NOTICES.md`).
  - `16` homepage showcase media files (`frontend/public/media/demo1..demo5.{mp4,webm,jpg}`, `hero-bg*.{mp4,webm,jpg}`): original visual plates & Bayan Studio `libass` subtitle renders; **remaining caveat below** on `demo1..demo5` spoken audio tracks.

---

## 5. Remaining Files With Unresolved Copyright, Redistribution, or Policy Concerns

After untracking `.agents/` (`329` files), **zero** third-party code libraries remain inappropriately claimed as MIT in the working tree. Only three non-code caveats remain for owner decision:

1. **Historical Git Exposure of `.agents/` (`e907948`, `e04d029`, tags `v8.0.0`–`v8.2.0`, remote `feat/v8.1-*`):**
   - Still live on GitHub until removed via an authorized `git filter-repo` history cleanup (or explicitly accepted as archived historical commits with HEAD cleaned).
2. **Homepage Demo Narration Audio (`frontend/public/media/demo1..demo5.{mp4,webm}`):**
   - Spoken demo audio was synthesized via `edge-tts` (unofficial client for Microsoft Edge Read Aloud). Microsoft's service terms do not grant an open-source redistribution license for Edge Read Aloud audio. Low risk for non-commercial demos, **but** replacing those 5 short audio tracks with CC0/MIT human recordings or open-weight TTS (e.g., Apache-2.0/MIT voices) would make `frontend/public/media/` 100% cleanly MIT/CC0-licensable.
3. **Internal Competitor APK Reverse-Engineering Docs in `docs/` (`8` files):**
   - `docs/AI_ENGINE_REPORT.md`, `docs/REVERSE_ENGINEERING_REPORT.md`, `docs/SPEECH_PIPELINE_REPORT.md`, `docs/UNKNOWN_AND_LIMITATIONS.md`, `docs/REFERENCE_FEATURE_MATRIX.md`, `docs/COMPETITOR_RESEARCH.md`, `docs/FINAL_PRODUCT_GAP_ANALYSIS.md`, and `docs/TECHNICAL_ARCHITECTURE.md` contain static JADX/REA analysis of a third-party Play Store APK (`com.pixsterstudio.captions`) and `docs/REVERSE_ENGINEERING_REPORT.md` exposes local path `C:\Users\HP\Downloads\CaptionsAI_APK`.
   - Although Bayan Studio's code is clean-room and copies zero proprietary code, keeping competitor decompilation notes inside a public open-source repo can invite avoidable policy or DMCA scrutiny during external review. Recommend reviewing and archiving those internal research notes outside the public Git repo.

---

## 6. Final Legal Defensibility Verdict for Root MIT `LICENSE`

- **For the current working tree (once staged `.agents/` removal + `LICENSE` + `THIRD_PARTY_NOTICES.md` are committed):** **YES — DEFENSIBLE**, with accurate scope boundaries. Every line of original Bayan Studio source code (`0` overlap with `.agents/skills/`) and original brand artwork is owned solely by Shuvo Rahman (`27/27` commits), all runtime dependencies are permissively compatible and attributed, NLLB-200 (`CC-BY-NC-4.0`) is never bundled and explicitly carved out, and `.agents/` is untracked and gitignored.
- **For the full remote Git history on GitHub:** **NOT YET COMPLETELY CLEAN** until either (a) the staged changes are pushed AND historical commits `e907948`/`e04d029` (plus tags `v8.0.0`–`v8.2.0` and `feat/v8.1-*`) are rewritten with your explicit authorization, or (b) you consciously accept historical tags remaining archived while `main` HEAD is clean.

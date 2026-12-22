# Security Policy

> **Honest Disclosure:** Bayan Studio has undergone internal code/security audits documented under `docs/`, but has **not** received external third-party security certification or formal penetration-test sign-off. No internet-connected software is immune to unknown vulnerabilities.

## Supported Versions

Security fixes are maintained on the current stable release line:

| Component | Supported Version | Status |
| --- | --- | --- |
| Web / PWA / Windows Desktop (`Electron 45.8.2`) / Android App (`versionCode 840`) | `8.4.x` | Supported (active) |
| Cloudflare Worker API (`worker/`) | `8.4.x` | Supported (active) |
| Optional Local Python Backend (`backend/`) | `8.4.x` (`main`) | Supported (active) |
| Microsoft Store Public Listing (`9MZNZZ27GZFW`) | `8.2.0.0` → `8.4.0.0` | Transitioning (Submission 2 submitted `2026-12-22`, in certification) |
| Releases `< 8.4.0` (`4.x` – `8.3.0`) | Archived | No security backports |

---

## Reporting a Vulnerability

**Please do not report security vulnerabilities, leaked credentials, or privacy boundary bypasses in public GitHub issues.**

To report a security issue privately:

1. Prefer **GitHub Private Vulnerability Reporting** via the **Security → Advisories → Report a vulnerability** tab on `https://github.com/ShuvoRahmanShuv/bayan-studio` (once enabled on repository settings).
2. If private advisories are unavailable, submit a private report through the maintainer contact form at `https://bayan-studio.pages.dev/contact/` (select category **Bug** and avoid pasting live user secrets or sensitive personal data; request a private channel for full reproduction details).

Please include:

- Affected component (`frontend/`, `worker/`, `desktop/`, `mobile/`, or `backend/`) and version.
- Clear reproduction steps or proof-of-concept description.
- Expected security/privacy boundary vs. observed behavior.

### Response Expectations

Bayan Studio is maintained by a solo primary maintainer (`@ShuvoRahmanShuv`). You can expect:

- Initial acknowledgement within **5 business days**.
- Triage and remediation status update within **14 days** for confirmed vulnerabilities.
- Coordinated disclosure after a fix is built and verified.

---

## Security & Privacy Design Boundaries

The following security properties are **in scope** for vulnerability reports:

- **Local Video Boundary:** Original video files must never be uploaded to Bayan Studio servers or external AI APIs.
- **Consent Gates:** Opt-in providers (`google_gemini_free_consented`, `openrouter_free_text`) must never receive audio or subtitle text unless explicit consent is supplied or a user provides their own personal BYOK key.
- **BYOK Credential Handling:** `X-Bayan-BYOK-*` request headers must never be written to D1/KV, logged, echoed in error responses, cached in `chunk_cache`, or allowed to trip shared circuit breakers.
- **Guest Identity, Auth & IDOR Isolation:** HMAC-SHA256 signed guest tokens, CSRF `Origin` + `X-Bayan-Requested-With` checks, PBKDF2-SHA256 (100,000 iterations) password hashing, SHA-256 hashed session tokens, `job_owners` ownership checks on `GET /v1/jobs/:jobId`, strict `user_id` scoping on `user_projects`, session rotation on password change, `POST /v1/auth/logout-all`, and cascading deletion (`DELETE /v1/auth/account`).
- **Upload & Quota Guards:** Streaming bounded byte caps, binary audio magic-byte validation (`415`), filename sanitization, sliding-window rate limits & lockouts, and atomic daily quota reservations.
- **Desktop, Mobile & Local Backend Sandboxing:** Electron `45.8.2` (`sandbox: true`, `webSecurity: true`, `contextIsolation: true`, `nodeIntegration: false`, loopback `Host` DNS-rebinding guard, `path.sep` traversal fix, `will-navigate` lock); Android (`allowBackup="false"`, `usesCleartextTraffic="false"`, scoped `file_paths.xml`, HTTPS endpoint allowlist, canonical-path containment); Python sidecar loopback `Host` guard and OS system-directory export protection.
- **Release Integrity:** Native release binaries ship with `SHA256SUMS.txt` and `RELEASE_MANIFEST.json` on GitHub Releases; Microsoft Store MSIX packages exclude `elevate.exe` and comply with Store Policy 10.2.2.

### Out of Scope

- Vulnerabilities inside third-party hosted infrastructure or AI providers (Cloudflare, Groq, Google Gemini, OpenRouter, Microsoft Azure, Hugging Face Hub) — please report those directly to the respective vendor.
- Denial-of-service or rate-limit testing against the live free-tier deployment at `bayan-studio.pages.dev` or `bayan-studio-api.bayan-studio.workers.dev`. Please test locally using `wrangler dev`.

---

## Primary Maintainer Security & Maintenance Responsibilities

`@ShuvoRahmanShuv` is responsible for dependency vulnerability audits, secret rotation via Cloudflare Worker Secrets, remediation & regression verification, PR/code review, build and release integrity (`SHA256SUMS.txt`), CI/CD maintenance, documentation accuracy, and incident response per [docs/INCIDENT_RESPONSE.md](docs/INCIDENT_RESPONSE.md).

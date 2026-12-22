# Bayan Studio v8.4.0 — Security Incident Response, Rotation & Operations Runbook

**Effective Date:** December 22, 2026 (`v8.4.0` live)  
**Vulnerability Reporting Contact:** GitHub Private Security Advisories at `https://github.com/ShuvoRahmanShuv/bayan-studio/security/advisories/new` (see `SECURITY.md`).

---

## 1. Safe Logging & Telemetry Policy

- **Permitted in logs / D1 `security_audit_logs`:** UTC date, allowlisted `event_type`, SHA-256 truncated `actor_hash` and `ip_hash`, route path, HTTP status code, and short non-PII error codes.
- **Strictly Prohibited:** Passwords, password hashes, raw session tokens, signed guest tokens, email addresses, API keys (`X-Bayan-BYOK-*` or server secrets), raw audio/video bytes, or user subtitle transcripts.

---

## 2. Owner Security Monitoring Dashboard

Query live security health using the server-only `ADMIN_DASHBOARD_KEY` (never expose in frontend code or commit to Git):

```powershell
# PowerShell — Admin Security Summary (rate-limited: 5 wrong attempts = 30-min lockout)
Invoke-RestMethod -Uri "https://bayan-studio-api.bayan-studio.workers.dev/v1/admin/security" `
  -Headers @{ "X-Bayan-Admin-Key" = $env:BAYAN_ADMIN_KEY }
```

Tracks in real time:
- Failed login spikes (`auth_login_failed`) and active brute-force lockouts (`auth_login_locked`)
- CSRF / disallowed origin rejections (`csrf_rejected`, `origin_rejected`)
- Invalid guest tokens & IDOR denials (`guest_token_invalid`, `idor_denied`)
- Malicious upload rejections (`upload_rejected`)
- Quota & concurrency trips (`quota_exhausted`, `concurrency_rejected`, `rate_limit_triggered`)
- Invalid Paddle webhook attempts (`webhook_invalid`) and admin actions (`admin_action`, `admin_auth_failed`)

---

## 3. Secret Rotation Runbook (Mandatory Post-Exposure Procedure)

Never paste replacement keys into chat, `.env` files inside Git, or command-line arguments. Rotate using interactive stdin via `wrangler secret put`:

1. **Generate fresh keys in provider consoles & revoke old keys:**
   - Groq Console → API Keys (revoke old key, mint new `GROQ_API_KEY`)
   - Google AI Studio → API Keys (revoke old key, mint new `GEMINI_API_KEY`)
   - OpenRouter → Keys (revoke old key, mint new `OPENROUTER_API_KEY`)
   - Cloudflare Dashboard → My Profile → API Tokens (revoke old `cfat_*` token)
   - Generate fresh 32-byte random hex strings locally for `GUEST_TOKEN_SECRET` and `ADMIN_DASHBOARD_KEY`
2. **Apply interactively in Cloudflare Worker Secrets (from `worker/`):**
   ```powershell
   npx wrangler secret put GROQ_API_KEY
   npx wrangler secret put GEMINI_API_KEY
   npx wrangler secret put OPENROUTER_API_KEY
   npx wrangler secret put GUEST_TOKEN_SECRET
   npx wrangler secret put ADMIN_DASHBOARD_KEY
   ```
3. **Verify without printing values:** Confirm `GET /v1/providers` reports `configured: true` and `GET /v1/health` returns `status: "ok"`.

---

## 4. Incident Severity Triage & Containment

| Severity | Examples | Immediate Containment (First 15 Minutes) |
|---|---|---|
| **SEV-1 (Critical)** | Exposed Worker secret, unauthorized D1 data access, active quota-drain attack | 1) Immediately revoke compromised secret in provider console & rotate via `wrangler secret put`. 2) Lower `GROQ_DAILY_AUDIO_SEC_BUDGET` / `DAILY_NEURON_BUDGET` or enable `TURNSTILE_SECRET_KEY` to halt abuse. 3) Revoke compromised user sessions via D1 `DELETE FROM auth_sessions WHERE user_id = ?`. |
| **SEV-2 (High)** | Brute-force spike, sustained `429` attack, CSP regression, broken auth | 1) Inspect `/v1/admin/security`. 2) Verify lockouts are firing; tighten Cloudflare WAF rule on `bayan-studio-api` if distributed botnet. 3) Roll back faulty Worker/Pages release using §5. |
| **SEV-3 (Medium)** | Upstream provider outage (Groq 5xx/429), single-dependency CVE | 1) Confirm automatic Cloudflare ZDR failover is active (`GET /v1/health`). 2) Schedule dependency patch and regression test run. |

---

## 5. Backup, Restore & Rollback Procedures

- **Cloudflare D1 Backup (Before Every Production Migration):**
  ```powershell
  # Export SQL snapshot locally to a private non-repo folder (NEVER commit to Git)
  npx wrangler d1 export bayan-studio-db --remote --output "$env:USERPROFILE\.bayan-studio-backups\d1_$(Get-Date -Format yyyyMMdd_HHmmss).sql"
  ```
- **Worker Rollback:**
  ```powershell
  Set-Location worker
  npx wrangler deployments list
  npx wrangler rollback <DEPLOYMENT_ID>
  ```
- **Cloudflare Pages Rollback:** Cloudflare Dashboard → Workers & Pages → `bayan-studio` → Deployments → select the previous verified production deployment (e.g., `v8.3.0` or `v8.2.0` `673b7611`) → **Rollback to this deployment**.
- **Native Releases Rollback:** All prior GitHub Releases (`v4.0.0` through `v8.3.0`) remain permanently preserved with `SHA256SUMS.txt` on GitHub Releases alongside live `v8.4.0`.

---

## 6. Dependency Update Cadence

- Run `npm audit` monthly across `frontend/`, `worker/`, `desktop/`, and `mobile/`, plus `pip-audit` / `pytest` on `backend/`.
- Never upgrade major Electron/Capacitor versions directly into a production release without rebuilding and smoke-testing both NSIS `.exe` / MSIX and signed Android APK/AAB candidates.

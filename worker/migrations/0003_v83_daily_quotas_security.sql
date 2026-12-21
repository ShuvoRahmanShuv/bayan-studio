-- Bayan Studio v8.3.0 — Non-Destructive Additive Migration
-- Customer-First Daily Quotas, Usage Reservations, Strict Ownership Isolation,
-- Sliding-Window Rate Limits & Enterprise Security Audit Telemetry.
-- Preserves ALL V6 & V7 tables and existing user/project rows completely intact.

-- 1. Companion plan daily-allowance & pre-launch pricing config (avoids destructive ALTER on plan_configs)
CREATE TABLE IF NOT EXISTS plan_daily_configs (
  plan_id TEXT PRIMARY KEY,
  daily_audio_minutes INTEGER NOT NULL,
  target_daily_audio_minutes INTEGER NOT NULL,
  monthly_fair_use_minutes INTEGER NOT NULL,
  max_concurrent_jobs INTEGER NOT NULL DEFAULT 1,
  one_time_price_usd REAL NOT NULL DEFAULT 0,
  credit_pack_minutes INTEGER NOT NULL DEFAULT 0,
  cloud_pool_tier TEXT NOT NULL DEFAULT 'shared_free',
  updated_at TEXT NOT NULL
);

INSERT OR REPLACE INTO plan_configs
  (plan_id, display_name, monthly_audio_minutes, daily_chunks, max_job_duration_sec, max_saved_projects, cloud_sync_allowed, monthly_price_usd, annual_price_usd, active_for_checkout, updated_at)
VALUES
  ('guest', 'Guest (No Account)', 900, 35, 660, 0, 0, 0, 0, 0, '2026-12-21T00:00:00.000Z'),
  ('free', 'Free Account', 1800, 70, 900, 30, 1, 0, 0, 0, '2026-12-21T00:00:00.000Z'),
  ('credit_pack', 'Credit Pack (One-Time · Planned)', 300, 150, 1800, 50, 1, 1.99, 1.99, 0, '2026-12-21T00:00:00.000Z'),
  ('creator', 'Creator (Planned)', 1500, 160, 1800, 150, 1, 2.99, 26.99, 0, '2026-12-21T00:00:00.000Z'),
  ('pro', 'Pro Studio (Planned)', 3600, 320, 3600, 500, 1, 5.99, 54.99, 0, '2026-12-21T00:00:00.000Z');

INSERT OR REPLACE INTO plan_daily_configs
  (plan_id, daily_audio_minutes, target_daily_audio_minutes, monthly_fair_use_minutes, max_concurrent_jobs, one_time_price_usd, credit_pack_minutes, cloud_pool_tier, updated_at)
VALUES
  ('guest', 30, 150, 900, 1, 0, 0, 'shared_free', '2026-12-21T00:00:00.000Z'),
  ('free', 60, 300, 1800, 2, 0, 0, 'shared_free', '2026-12-21T00:00:00.000Z'),
  ('credit_pack', 150, 150, 300, 2, 1.99, 300, 'dedicated_prelaunch', '2026-12-21T00:00:00.000Z'),
  ('creator', 150, 150, 1500, 2, 0, 0, 'dedicated_prelaunch', '2026-12-21T00:00:00.000Z'),
  ('pro', 300, 300, 3600, 3, 0, 0, 'dedicated_prelaunch', '2026-12-21T00:00:00.000Z');

-- 2. Server-authoritative UTC daily audio usage ledger (shared by signed guests & registered users)
CREATE TABLE IF NOT EXISTS daily_usage_ledger (
  identity_key TEXT NOT NULL,
  utc_date TEXT NOT NULL,
  identity_type TEXT NOT NULL DEFAULT 'guest',
  audio_seconds_used REAL NOT NULL DEFAULT 0,
  audio_seconds_reserved REAL NOT NULL DEFAULT 0,
  jobs_completed INTEGER NOT NULL DEFAULT 0,
  jobs_failed INTEGER NOT NULL DEFAULT 0,
  in_flight_jobs INTEGER NOT NULL DEFAULT 0,
  translation_only_reqs INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (identity_key, utc_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_ledger_date ON daily_usage_ledger (utc_date, identity_type);

-- 3. Secondary hashed-IP daily ceiling for anonymous guests (blocks cookie-clearing quota bypass)
CREATE TABLE IF NOT EXISTS ip_daily_usage (
  ip_hash TEXT NOT NULL,
  utc_date TEXT NOT NULL,
  guest_audio_seconds REAL NOT NULL DEFAULT 0,
  translate_reqs INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (ip_hash, utc_date)
);

-- 4. Idempotent job/chunk reservation table (guarantees failed jobs refund & retries never double-count)
CREATE TABLE IF NOT EXISTS usage_reservations (
  reservation_key TEXT PRIMARY KEY,
  identity_key TEXT NOT NULL,
  utc_date TEXT NOT NULL,
  audio_seconds REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'reserved',
  created_at_ms INTEGER NOT NULL,
  settled_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_usage_res_identity ON usage_reservations (identity_key, utc_date, status);

-- 5. Optional one-time Pay-As-You-Go credit balance (never expires; pre-launch)
CREATE TABLE IF NOT EXISTS user_credit_balances (
  user_id TEXT PRIMARY KEY,
  credit_seconds_remaining REAL NOT NULL DEFAULT 0,
  total_purchased_seconds REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
);

-- 6. Strict ownership map for GET /v1/jobs/:jobId (remediates unauthenticated IDOR)
CREATE TABLE IF NOT EXISTS job_owners (
  job_id TEXT PRIMARY KEY,
  owner_key TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_job_owners_owner ON job_owners (owner_key);

-- 7. Sliding-window rate limiting & brute-force lockouts
CREATE TABLE IF NOT EXISTS security_rate_limits (
  bucket_key TEXT PRIMARY KEY,
  window_start_ms INTEGER NOT NULL,
  hit_count INTEGER NOT NULL DEFAULT 0,
  locked_until_ms INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sec_rl_locked ON security_rate_limits (locked_until_ms);

-- 8. Privacy-safe aggregate security audit log (zero PII, zero transcripts, zero passwords/keys)
CREATE TABLE IF NOT EXISTS security_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  utc_date TEXT NOT NULL,
  event_type TEXT NOT NULL,
  actor_hash TEXT,
  ip_hash TEXT,
  path TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  detail_json TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sec_audit_date ON security_audit_logs (utc_date, event_type);

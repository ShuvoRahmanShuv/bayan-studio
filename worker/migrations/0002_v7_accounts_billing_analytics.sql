-- Bayan Studio V7 — Non-Destructive Additive Migration
-- Preserves all V6 tables and existing rows intact while adding:
-- 1. Optional user accounts, PBKDF2-SHA256 auth sessions & password reset tokens
-- 2. Strictly per-user isolated cloud-synced subtitle projects (opt-in only; zero video storage)
-- 3. Centrally configurable plan configs & server-enforced account fair-use quotas
-- 4. Paddle Billing Merchant-of-Record subscription state & idempotent webhook log (sandbox-ready)
-- 5. Privacy-safe first-party product analytics & beta feedback storage (zero media/transcript PII)

CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  email_verified INTEGER NOT NULL DEFAULT 0,
  plan_id TEXT NOT NULL DEFAULT 'free',
  cloud_sync_enabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_login_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_users_plan ON users (plan_id);

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  user_agent_hash TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions (user_id, expires_at);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_exp ON auth_sessions (expires_at);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_pwd_reset_user ON password_reset_tokens (user_id, expires_at);

CREATE TABLE IF NOT EXISTS user_projects (
  project_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  source_language TEXT NOT NULL DEFAULT 'auto',
  target_language TEXT NOT NULL DEFAULT 'en',
  duration_sec REAL NOT NULL DEFAULT 0,
  caption_count INTEGER NOT NULL DEFAULT 0,
  asr_provider TEXT,
  translation_provider TEXT,
  style_json TEXT NOT NULL DEFAULT '{}',
  segments_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (project_id, user_id),
  FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_user_projects_owner ON user_projects (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS plan_configs (
  plan_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  monthly_audio_minutes INTEGER NOT NULL,
  daily_chunks INTEGER NOT NULL,
  max_job_duration_sec INTEGER NOT NULL,
  max_saved_projects INTEGER NOT NULL,
  cloud_sync_allowed INTEGER NOT NULL DEFAULT 1,
  monthly_price_usd REAL NOT NULL DEFAULT 0,
  annual_price_usd REAL NOT NULL DEFAULT 0,
  active_for_checkout INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO plan_configs
  (plan_id, display_name, monthly_audio_minutes, daily_chunks, max_job_duration_sec, max_saved_projects, cloud_sync_allowed, monthly_price_usd, annual_price_usd, active_for_checkout, updated_at)
VALUES
  ('guest', 'Guest (No Account)', 15, 15, 660, 0, 0, 0, 0, 0, '2026-12-11T00:00:00.000Z'),
  ('free', 'Free Account', 30, 30, 660, 20, 1, 0, 0, 0, '2026-12-11T00:00:00.000Z'),
  ('creator', 'Creator (Planned)', 300, 120, 1800, 100, 1, 9, 84, 0, '2026-12-11T00:00:00.000Z'),
  ('pro', 'Pro Studio (Planned)', 1200, 400, 3600, 500, 1, 24, 228, 0, '2026-12-11T00:00:00.000Z');

CREATE TABLE IF NOT EXISTS account_usage (
  user_id TEXT NOT NULL,
  utc_month TEXT NOT NULL,
  audio_seconds REAL NOT NULL DEFAULT 0,
  chunk_count INTEGER NOT NULL DEFAULT 0,
  translation_reqs INTEGER NOT NULL DEFAULT 0,
  exports_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, utc_month),
  FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS billing_subscriptions (
  subscription_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'paddle',
  environment TEXT NOT NULL DEFAULT 'sandbox',
  customer_id TEXT,
  plan_id TEXT NOT NULL,
  status TEXT NOT NULL,
  current_period_end TEXT,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_billing_sub_user ON billing_subscriptions (user_id);

CREATE TABLE IF NOT EXISTS billing_webhook_events (
  event_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  processed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS product_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  utc_date TEXT NOT NULL,
  event_name TEXT NOT NULL,
  user_hash TEXT,
  plan_id TEXT,
  meta_json TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_product_events_date ON product_events (utc_date, event_name);

CREATE TABLE IF NOT EXISTS feedback_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL,
  message TEXT NOT NULL,
  contact_email TEXT,
  page_path TEXT,
  created_at TEXT NOT NULL
);

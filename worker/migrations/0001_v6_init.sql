-- Bayan Studio v6 — Cloudflare D1 Free-Tier Schema
-- Stores lightweight job status, cross-isolate idempotency text cache,
-- multi-provider free quota accounting, per-session fairness, and optional
-- subtitle-only project metadata. Video and audio binaries are NEVER stored in D1.

CREATE TABLE IF NOT EXISTS jobs (
  job_id TEXT PRIMARY KEY,
  session_hash TEXT NOT NULL,
  source_language TEXT NOT NULL,
  target_language TEXT NOT NULL,
  duration_sec REAL NOT NULL DEFAULT 0,
  chunks_completed INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'processing',
  provider_used TEXT NOT NULL DEFAULT 'cloudflare_workers_ai',
  asr_model TEXT NOT NULL DEFAULT '',
  translation_model TEXT,
  fallback_used INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_jobs_session_updated ON jobs (session_hash, updated_at DESC);

CREATE TABLE IF NOT EXISTS chunk_cache (
  idem_key TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  provider TEXT NOT NULL,
  asr_model TEXT NOT NULL,
  translation_model TEXT,
  detected_language TEXT NOT NULL,
  duration_sec REAL NOT NULL DEFAULT 0,
  payload_json TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chunk_cache_expires ON chunk_cache (expires_at);

CREATE TABLE IF NOT EXISTS daily_usage (
  utc_date TEXT NOT NULL,
  provider TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0,
  audio_seconds REAL NOT NULL DEFAULT 0,
  neurons_estimated REAL NOT NULL DEFAULT 0,
  error_count INTEGER NOT NULL DEFAULT 0,
  total_latency_ms INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (utc_date, provider)
);

CREATE TABLE IF NOT EXISTS session_usage (
  utc_date TEXT NOT NULL,
  session_hash TEXT NOT NULL,
  chunk_count INTEGER NOT NULL DEFAULT 0,
  audio_seconds REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (utc_date, session_hash)
);

CREATE TABLE IF NOT EXISTS saved_projects (
  project_id TEXT NOT NULL,
  session_hash TEXT NOT NULL,
  title TEXT NOT NULL,
  source_language TEXT NOT NULL,
  target_language TEXT NOT NULL,
  duration_sec REAL NOT NULL DEFAULT 0,
  caption_count INTEGER NOT NULL DEFAULT 0,
  style_json TEXT NOT NULL DEFAULT '{}',
  segments_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (project_id, session_hash)
);

CREATE INDEX IF NOT EXISTS idx_saved_projects_session ON saved_projects (session_hash, updated_at DESC);

CREATE TABLE IF NOT EXISTS user_preferences (
  session_hash TEXT PRIMARY KEY,
  preferred_target_lang TEXT NOT NULL DEFAULT 'en',
  preferred_caption_mode TEXT NOT NULL DEFAULT 'translated',
  theme TEXT NOT NULL DEFAULT 'dark',
  updated_at TEXT NOT NULL
);

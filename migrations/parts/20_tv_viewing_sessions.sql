CREATE TABLE IF NOT EXISTS tv_viewing_sessions (
  session_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  channel_name TEXT NOT NULL DEFAULT '',
  device_type TEXT NOT NULL DEFAULT 'desktop',
  status TEXT NOT NULL DEFAULT 'active',
  local_date TEXT NOT NULL,
  started_at TEXT NOT NULL,
  started_at_ms INTEGER NOT NULL,
  last_slice_at_ms INTEGER NOT NULL,
  last_sequence INTEGER NOT NULL DEFAULT 0,
  eligible_seconds INTEGER NOT NULL DEFAULT 0,
  points_earned INTEGER NOT NULL DEFAULT 0,
  processed_keys_json TEXT NOT NULL DEFAULT '[]',
  ended_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)
;

CREATE INDEX IF NOT EXISTS idx_tv_sessions_uid_created ON tv_viewing_sessions(uid, started_at DESC)
;

CREATE INDEX IF NOT EXISTS idx_tv_sessions_status ON tv_viewing_sessions(status)
;

CREATE INDEX IF NOT EXISTS idx_tv_sessions_local_date ON tv_viewing_sessions(local_date)
;

CREATE TABLE IF NOT EXISTS game_sessions (
  session_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  game_id TEXT NOT NULL DEFAULT '',
  local_date TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ended',
  score INTEGER NOT NULL DEFAULT 0,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)
;

CREATE INDEX IF NOT EXISTS idx_game_sessions_uid_created ON game_sessions(uid, created_at DESC)
;

CREATE INDEX IF NOT EXISTS idx_game_sessions_status ON game_sessions(status)
;

CREATE INDEX IF NOT EXISTS idx_game_sessions_local_date ON game_sessions(local_date)
;

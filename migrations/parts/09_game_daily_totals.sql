CREATE TABLE IF NOT EXISTS game_daily_totals (
  uid TEXT NOT NULL,
  local_date TEXT NOT NULL,
  sessions_count INTEGER NOT NULL DEFAULT 0,
  points_earned INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (uid, local_date)
)
;

CREATE INDEX IF NOT EXISTS idx_game_daily_totals_local_date ON game_daily_totals(local_date)
;

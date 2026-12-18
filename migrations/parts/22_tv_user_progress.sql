CREATE TABLE IF NOT EXISTS tv_user_progress (
  uid TEXT PRIMARY KEY,
  local_date TEXT NOT NULL,
  active_seconds_today INTEGER NOT NULL DEFAULT 0,
  blocks_awarded_today INTEGER NOT NULL DEFAULT 0,
  points_awarded_today INTEGER NOT NULL DEFAULT 0,
  remainder_seconds INTEGER NOT NULL DEFAULT 0,
  total_eligible_seconds INTEGER NOT NULL DEFAULT 0,
  total_points_earned INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
)
;

CREATE INDEX IF NOT EXISTS idx_tv_progress_local_date ON tv_user_progress(local_date)
;

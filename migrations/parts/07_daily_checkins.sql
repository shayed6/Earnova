CREATE TABLE IF NOT EXISTS daily_checkins (
  checkin_id TEXT NOT NULL UNIQUE,
  uid TEXT NOT NULL,
  local_date TEXT NOT NULL,
  streak_count INTEGER NOT NULL DEFAULT 1,
  reward_points INTEGER NOT NULL,
  bonus_type TEXT NOT NULL DEFAULT 'daily',
  created_at TEXT NOT NULL,
  PRIMARY KEY (uid, local_date)
)
;

CREATE INDEX IF NOT EXISTS idx_daily_checkins_uid_created ON daily_checkins(uid, created_at DESC)
;

CREATE INDEX IF NOT EXISTS idx_daily_checkins_local_date ON daily_checkins(local_date)
;

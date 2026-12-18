CREATE TABLE IF NOT EXISTS wallets (
  uid TEXT PRIMARY KEY,
  available_points INTEGER NOT NULL DEFAULT 0 CHECK (available_points >= 0),
  pending_points INTEGER NOT NULL DEFAULT 0 CHECK (pending_points >= 0),
  redeemed_points INTEGER NOT NULL DEFAULT 0 CHECK (redeemed_points >= 0),
  lifetime_earned_points INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_earned_points >= 0),
  qualifying_earned_points INTEGER NOT NULL DEFAULT 0 CHECK (qualifying_earned_points >= 0),
  today_earned_points INTEGER NOT NULL DEFAULT 0 CHECK (today_earned_points >= 0),
  last_earned_date TEXT NOT NULL DEFAULT '',
  rewarded_videos_today INTEGER NOT NULL DEFAULT 0 CHECK (rewarded_videos_today >= 0),
  rewarded_video_date TEXT NOT NULL DEFAULT '',
  precision_version INTEGER NOT NULL DEFAULT 2,
  updated_at TEXT NOT NULL
)
;

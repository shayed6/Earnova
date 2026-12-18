CREATE TABLE IF NOT EXISTS tv_reward_ledger (
  ledger_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  session_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  channel_name TEXT NOT NULL DEFAULT '',
  blocks_awarded INTEGER NOT NULL DEFAULT 0,
  eligible_seconds_added INTEGER NOT NULL DEFAULT 0,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  local_date TEXT NOT NULL,
  created_at TEXT NOT NULL
)
;

CREATE INDEX IF NOT EXISTS idx_tv_ledger_uid_created ON tv_reward_ledger(uid, created_at DESC)
;

CREATE INDEX IF NOT EXISTS idx_tv_ledger_local_date ON tv_reward_ledger(local_date)
;

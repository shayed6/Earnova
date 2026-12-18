CREATE TABLE IF NOT EXISTS ad_reward_records (
  record_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'ssv_network',
  provider_transaction_id TEXT NOT NULL UNIQUE,
  placement_id TEXT NOT NULL DEFAULT '',
  reward_points INTEGER NOT NULL,
  local_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'verified',
  created_at TEXT NOT NULL
)
;

CREATE INDEX IF NOT EXISTS idx_ad_reward_records_uid_created ON ad_reward_records(uid, created_at DESC)
;

CREATE INDEX IF NOT EXISTS idx_ad_reward_records_status ON ad_reward_records(status)
;

CREATE INDEX IF NOT EXISTS idx_ad_reward_records_local_date ON ad_reward_records(local_date)
;

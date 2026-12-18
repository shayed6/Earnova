CREATE TABLE IF NOT EXISTS reward_campaigns (
  campaign_id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  config_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)
;

CREATE INDEX IF NOT EXISTS idx_reward_campaigns_status ON reward_campaigns(status)
;

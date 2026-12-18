CREATE TABLE IF NOT EXISTS video_campaigns (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  title_bn TEXT NOT NULL DEFAULT '',
  platform TEXT NOT NULL DEFAULT 'youtube',
  url TEXT NOT NULL DEFAULT '',
  duration_sec INTEGER NOT NULL DEFAULT 30,
  points INTEGER NOT NULL DEFAULT 500000,
  active INTEGER NOT NULL DEFAULT 1,
  extra_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
)
;

CREATE INDEX IF NOT EXISTS idx_video_campaigns_active ON video_campaigns(active)
;

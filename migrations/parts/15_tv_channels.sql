CREATE TABLE IF NOT EXISTS tv_channels (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  logo_url TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT 'Bangladesh',
  language TEXT NOT NULL DEFAULT 'Bengali',
  category TEXT NOT NULL DEFAULT 'Other',
  stream_type TEXT NOT NULL DEFAULT 'external_only',
  official_website TEXT NOT NULL DEFAULT '',
  authorized_embed_url TEXT NOT NULL DEFAULT '',
  rights_reference TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending_verification',
  permission_status TEXT NOT NULL DEFAULT 'pending_verification',
  allowed_territories_json TEXT NOT NULL DEFAULT '["GLOBAL"]',
  supported_devices_json TEXT NOT NULL DEFAULT '["desktop","mobile","tv"]',
  is_active INTEGER NOT NULL DEFAULT 0,
  is_featured INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 10,
  last_verified_at TEXT,
  last_check_status TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)
;

CREATE INDEX IF NOT EXISTS idx_tv_channels_status ON tv_channels(permission_status, is_active)
;

CREATE TABLE IF NOT EXISTS tv_settings (
  key TEXT PRIMARY KEY,
  settings_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
)
;

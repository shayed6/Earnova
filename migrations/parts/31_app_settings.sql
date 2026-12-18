CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  settings_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
)
;

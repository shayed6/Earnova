CREATE TABLE IF NOT EXISTS tv_advertisements (
  placement_id TEXT PRIMARY KEY,
  label TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL DEFAULT 'unconfigured',
  configuration_json TEXT,
  width INTEGER NOT NULL DEFAULT 300,
  height INTEGER NOT NULL DEFAULT 250,
  is_enabled INTEGER NOT NULL DEFAULT 0,
  display_priority INTEGER NOT NULL DEFAULT 1,
  tv_safe_non_intrusive INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
)
;

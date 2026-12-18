CREATE TABLE IF NOT EXISTS tv_playback_events (
  event_id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL,
  device_type TEXT NOT NULL,
  event_type TEXT NOT NULL,
  placement_id TEXT,
  error_reason TEXT,
  uid TEXT,
  session_id TEXT NOT NULL,
  created_at TEXT NOT NULL
)
;

CREATE INDEX IF NOT EXISTS idx_tv_events_created ON tv_playback_events(created_at DESC)
;

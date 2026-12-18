CREATE TABLE IF NOT EXISTS notifications (
  notification_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  title TEXT NOT NULL,
  title_bn TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  body_bn TEXT NOT NULL DEFAULT '',
  read INTEGER NOT NULL DEFAULT 0,
  type TEXT NOT NULL DEFAULT 'system',
  created_at TEXT NOT NULL
)
;

CREATE INDEX IF NOT EXISTS idx_notifications_uid_created ON notifications(uid, created_at DESC)
;

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  log_id TEXT PRIMARY KEY,
  admin_uid TEXT NOT NULL,
  admin_email TEXT NOT NULL DEFAULT 'single_owner_admin',
  action TEXT NOT NULL,
  target_path TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
)
;

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created ON admin_audit_logs(created_at DESC)
;

CREATE TABLE IF NOT EXISTS fraud_alerts (
  alert_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  alert_type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium',
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  resolved_at TEXT,
  created_at TEXT NOT NULL
)
;

CREATE INDEX IF NOT EXISTS idx_fraud_alerts_uid_created ON fraud_alerts(uid, created_at DESC)
;

CREATE INDEX IF NOT EXISTS idx_fraud_alerts_status ON fraud_alerts(status)
;

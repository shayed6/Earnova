CREATE TABLE IF NOT EXISTS recharge_requests (
  request_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  operator TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  amount_bdt INTEGER NOT NULL,
  points_required INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  client_idempotency_key TEXT,
  provider_reference TEXT,
  admin_note TEXT,
  processed_by TEXT,
  processed_at TEXT,
  completed_at TEXT,
  rejected_at TEXT,
  created_at TEXT NOT NULL
)
;

CREATE INDEX IF NOT EXISTS idx_recharge_requests_uid_created ON recharge_requests(uid, created_at DESC)
;

CREATE INDEX IF NOT EXISTS idx_recharge_requests_status ON recharge_requests(status)
;

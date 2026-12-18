CREATE TABLE IF NOT EXISTS withdrawal_requests (
  withdrawal_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  method_id TEXT NOT NULL,
  method_label TEXT NOT NULL DEFAULT '',
  account_number TEXT NOT NULL,
  points_required INTEGER NOT NULL,
  gross_bdt REAL NOT NULL,
  fee_bdt REAL NOT NULL DEFAULT 0,
  net_bdt REAL NOT NULL,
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

CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_uid_created ON withdrawal_requests(uid, created_at DESC)
;

CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_status ON withdrawal_requests(status)
;

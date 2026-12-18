CREATE TABLE IF NOT EXISTS wallet_transactions (
  transaction_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  type TEXT NOT NULL,
  points INTEGER NOT NULL,
  status TEXT NOT NULL,
  source TEXT NOT NULL,
  reference_id TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  description_bn TEXT NOT NULL DEFAULT '',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  local_date TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
)
;

CREATE INDEX IF NOT EXISTS idx_wallet_transactions_uid_created ON wallet_transactions(uid, created_at DESC)
;

CREATE INDEX IF NOT EXISTS idx_wallet_transactions_status ON wallet_transactions(status)
;

CREATE INDEX IF NOT EXISTS idx_wallet_transactions_local_date ON wallet_transactions(local_date)
;

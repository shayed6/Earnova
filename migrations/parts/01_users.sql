CREATE TABLE IF NOT EXISTS users (
  uid TEXT PRIMARY KEY,
  display_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT 'Bangladesh',
  language TEXT NOT NULL DEFAULT 'en',
  referral_code TEXT NOT NULL DEFAULT '',
  referred_by TEXT NOT NULL DEFAULT '',
  referred_by_uid TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  role TEXT NOT NULL DEFAULT 'user',
  email_verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)
;

CREATE INDEX IF NOT EXISTS idx_users_referral_code ON users(referral_code)
;

CREATE INDEX IF NOT EXISTS idx_users_status ON users(status)
;

CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at DESC)
;

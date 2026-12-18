CREATE TABLE IF NOT EXISTS referrals (
  referral_id TEXT NOT NULL UNIQUE,
  referrer_uid TEXT NOT NULL,
  referred_uid TEXT PRIMARY KEY,
  referred_name TEXT NOT NULL DEFAULT '',
  referral_code TEXT NOT NULL,
  referral_code_used TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  qualifying_points INTEGER NOT NULL DEFAULT 0,
  qualification_threshold INTEGER NOT NULL DEFAULT 0,
  reward_points INTEGER NOT NULL DEFAULT 0,
  qualified_at TEXT,
  rewarded_at TEXT,
  created_at TEXT NOT NULL
)
;

CREATE INDEX IF NOT EXISTS idx_referrals_referrer_created ON referrals(referrer_uid, created_at DESC)
;

CREATE INDEX IF NOT EXISTS idx_referrals_status ON referrals(status)
;

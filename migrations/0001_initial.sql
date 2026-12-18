-- Rewardly (earnova) Cloudflare D1 Initial Schema
-- Replaces Cloud Firestore collections with relational SQLite tables & strict integrity constraints.
-- Point amounts use integer x100000 units (1 point = 100,000 units; 0.02 points = 2,000 units).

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
);

CREATE INDEX IF NOT EXISTS idx_users_referral_code ON users(referral_code);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at DESC);

CREATE TABLE IF NOT EXISTS wallets (
  uid TEXT PRIMARY KEY,
  available_points INTEGER NOT NULL DEFAULT 0 CHECK (available_points >= 0),
  pending_points INTEGER NOT NULL DEFAULT 0 CHECK (pending_points >= 0),
  redeemed_points INTEGER NOT NULL DEFAULT 0 CHECK (redeemed_points >= 0),
  lifetime_earned_points INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_earned_points >= 0),
  qualifying_earned_points INTEGER NOT NULL DEFAULT 0 CHECK (qualifying_earned_points >= 0),
  today_earned_points INTEGER NOT NULL DEFAULT 0 CHECK (today_earned_points >= 0),
  last_earned_date TEXT NOT NULL DEFAULT '',
  rewarded_videos_today INTEGER NOT NULL DEFAULT 0 CHECK (rewarded_videos_today >= 0),
  rewarded_video_date TEXT NOT NULL DEFAULT '',
  precision_version INTEGER NOT NULL DEFAULT 2,
  updated_at TEXT NOT NULL
);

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
);

CREATE INDEX IF NOT EXISTS idx_wallet_transactions_uid_created ON wallet_transactions(uid, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_transactions_status ON wallet_transactions(status);
CREATE INDEX IF NOT EXISTS idx_wallet_transactions_local_date ON wallet_transactions(local_date);

CREATE TABLE IF NOT EXISTS quiz_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  name_bn TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  extra_json TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_quiz_categories_active ON quiz_categories(active, sort_order);

-- answer_key is stored strictly server-side in D1 and NEVER selected for public client endpoints.
CREATE TABLE IF NOT EXISTS quiz_questions (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT 'easy',
  prompt TEXT NOT NULL DEFAULT '',
  prompt_bn TEXT NOT NULL DEFAULT '',
  options_json TEXT NOT NULL DEFAULT '[]',
  options_bn_json TEXT NOT NULL DEFAULT '[]',
  points INTEGER NOT NULL DEFAULT 25000,
  time_limit_sec INTEGER NOT NULL DEFAULT 30,
  active INTEGER NOT NULL DEFAULT 1,
  custom_points_override INTEGER NOT NULL DEFAULT 0,
  answer_key INTEGER NOT NULL DEFAULT 0,
  extra_json TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_quiz_questions_active ON quiz_questions(active, category_id);

CREATE TABLE IF NOT EXISTS quiz_attempts (
  attempt_id TEXT NOT NULL UNIQUE,
  uid TEXT NOT NULL,
  question_id TEXT NOT NULL,
  category_id TEXT NOT NULL DEFAULT '',
  question_prompt TEXT NOT NULL DEFAULT '',
  selected_index INTEGER NOT NULL,
  is_correct INTEGER NOT NULL,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  local_date TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  PRIMARY KEY (uid, question_id)
);

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_uid_created ON quiz_attempts(uid, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_local_date ON quiz_attempts(local_date);

CREATE TABLE IF NOT EXISTS daily_checkins (
  checkin_id TEXT NOT NULL UNIQUE,
  uid TEXT NOT NULL,
  local_date TEXT NOT NULL,
  streak_count INTEGER NOT NULL DEFAULT 1,
  reward_points INTEGER NOT NULL,
  bonus_type TEXT NOT NULL DEFAULT 'daily',
  created_at TEXT NOT NULL,
  PRIMARY KEY (uid, local_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_checkins_uid_created ON daily_checkins(uid, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_daily_checkins_local_date ON daily_checkins(local_date);

CREATE TABLE IF NOT EXISTS game_sessions (
  session_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  game_id TEXT NOT NULL DEFAULT '',
  local_date TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ended',
  score INTEGER NOT NULL DEFAULT 0,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_game_sessions_uid_created ON game_sessions(uid, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_game_sessions_status ON game_sessions(status);
CREATE INDEX IF NOT EXISTS idx_game_sessions_local_date ON game_sessions(local_date);

CREATE TABLE IF NOT EXISTS game_daily_totals (
  uid TEXT NOT NULL,
  local_date TEXT NOT NULL,
  sessions_count INTEGER NOT NULL DEFAULT 0,
  points_earned INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (uid, local_date)
);

CREATE INDEX IF NOT EXISTS idx_game_daily_totals_local_date ON game_daily_totals(local_date);

CREATE TABLE IF NOT EXISTS ad_reward_records (
  record_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'ssv_network',
  provider_transaction_id TEXT NOT NULL UNIQUE,
  placement_id TEXT NOT NULL DEFAULT '',
  reward_points INTEGER NOT NULL,
  local_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'verified',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ad_reward_records_uid_created ON ad_reward_records(uid, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ad_reward_records_status ON ad_reward_records(status);
CREATE INDEX IF NOT EXISTS idx_ad_reward_records_local_date ON ad_reward_records(local_date);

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
);

CREATE INDEX IF NOT EXISTS idx_referrals_referrer_created ON referrals(referrer_uid, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_referrals_status ON referrals(status);

CREATE TABLE IF NOT EXISTS social_video_submissions (
  submission_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  platform TEXT NOT NULL,
  original_url TEXT NOT NULL,
  video_id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  creator_name TEXT NOT NULL DEFAULT '',
  verification_mode TEXT NOT NULL DEFAULT 'preview_only',
  status TEXT NOT NULL DEFAULT 'preview_only',
  verified_views INTEGER NOT NULL DEFAULT 0,
  credited_views INTEGER NOT NULL DEFAULT 0,
  remainder_views INTEGER NOT NULL DEFAULT 0,
  rewarded_milestones INTEGER NOT NULL DEFAULT 0,
  points_earned INTEGER NOT NULL DEFAULT 0,
  provider_reference TEXT,
  last_synced_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (platform, video_id)
);

CREATE INDEX IF NOT EXISTS idx_social_submissions_uid_created ON social_video_submissions(uid, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_social_submissions_created ON social_video_submissions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_social_submissions_status ON social_video_submissions(status);

CREATE TABLE IF NOT EXISTS social_view_snapshots (
  snapshot_id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL,
  video_id TEXT NOT NULL,
  platform TEXT NOT NULL,
  uid TEXT NOT NULL,
  previously_processed_views INTEGER NOT NULL DEFAULT 0,
  newly_verified_views INTEGER NOT NULL DEFAULT 0,
  rewarded_milestones INTEGER NOT NULL DEFAULT 0,
  remaining_views INTEGER NOT NULL DEFAULT 0,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  verified_at TEXT NOT NULL,
  provider_reference TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_social_snapshots_uid_created ON social_view_snapshots(uid, verified_at DESC);

CREATE TABLE IF NOT EXISTS social_reward_records (
  reward_id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL,
  video_id TEXT NOT NULL,
  platform TEXT NOT NULL,
  uid TEXT NOT NULL,
  previously_processed_views INTEGER NOT NULL DEFAULT 0,
  newly_verified_views INTEGER NOT NULL DEFAULT 0,
  rewarded_milestones INTEGER NOT NULL DEFAULT 0,
  remaining_views INTEGER NOT NULL DEFAULT 0,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  verified_at TEXT NOT NULL,
  provider_reference TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_social_rewards_uid_created ON social_reward_records(uid, verified_at DESC);

CREATE TABLE IF NOT EXISTS tv_channels (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  logo_url TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT 'Bangladesh',
  language TEXT NOT NULL DEFAULT 'Bengali',
  category TEXT NOT NULL DEFAULT 'Other',
  stream_type TEXT NOT NULL DEFAULT 'external_only',
  official_website TEXT NOT NULL DEFAULT '',
  authorized_embed_url TEXT NOT NULL DEFAULT '',
  rights_reference TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending_verification',
  permission_status TEXT NOT NULL DEFAULT 'pending_verification',
  allowed_territories_json TEXT NOT NULL DEFAULT '["GLOBAL"]',
  supported_devices_json TEXT NOT NULL DEFAULT '["desktop","mobile","tv"]',
  is_active INTEGER NOT NULL DEFAULT 0,
  is_featured INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 10,
  last_verified_at TEXT,
  last_check_status TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tv_channels_status ON tv_channels(permission_status, is_active);

CREATE TABLE IF NOT EXISTS tv_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_bn TEXT NOT NULL DEFAULT '',
  slug TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1
);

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
);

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
);

CREATE INDEX IF NOT EXISTS idx_tv_events_created ON tv_playback_events(created_at DESC);

CREATE TABLE IF NOT EXISTS tv_settings (
  key TEXT PRIMARY KEY,
  settings_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tv_viewing_sessions (
  session_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  channel_name TEXT NOT NULL DEFAULT '',
  device_type TEXT NOT NULL DEFAULT 'desktop',
  status TEXT NOT NULL DEFAULT 'active',
  local_date TEXT NOT NULL,
  started_at TEXT NOT NULL,
  started_at_ms INTEGER NOT NULL,
  last_slice_at_ms INTEGER NOT NULL,
  last_sequence INTEGER NOT NULL DEFAULT 0,
  eligible_seconds INTEGER NOT NULL DEFAULT 0,
  points_earned INTEGER NOT NULL DEFAULT 0,
  processed_keys_json TEXT NOT NULL DEFAULT '[]',
  ended_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tv_sessions_uid_created ON tv_viewing_sessions(uid, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_tv_sessions_status ON tv_viewing_sessions(status);
CREATE INDEX IF NOT EXISTS idx_tv_sessions_local_date ON tv_viewing_sessions(local_date);

CREATE TABLE IF NOT EXISTS tv_reward_ledger (
  ledger_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  session_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  channel_name TEXT NOT NULL DEFAULT '',
  blocks_awarded INTEGER NOT NULL DEFAULT 0,
  eligible_seconds_added INTEGER NOT NULL DEFAULT 0,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  local_date TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tv_ledger_uid_created ON tv_reward_ledger(uid, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tv_ledger_local_date ON tv_reward_ledger(local_date);

CREATE TABLE IF NOT EXISTS tv_user_progress (
  uid TEXT PRIMARY KEY,
  local_date TEXT NOT NULL,
  active_seconds_today INTEGER NOT NULL DEFAULT 0,
  blocks_awarded_today INTEGER NOT NULL DEFAULT 0,
  points_awarded_today INTEGER NOT NULL DEFAULT 0,
  remainder_seconds INTEGER NOT NULL DEFAULT 0,
  total_eligible_seconds INTEGER NOT NULL DEFAULT 0,
  total_points_earned INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tv_progress_local_date ON tv_user_progress(local_date);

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
);

CREATE INDEX IF NOT EXISTS idx_recharge_requests_uid_created ON recharge_requests(uid, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_recharge_requests_status ON recharge_requests(status);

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
);

CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_uid_created ON withdrawal_requests(uid, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_status ON withdrawal_requests(status);

CREATE TABLE IF NOT EXISTS reward_campaigns (
  campaign_id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  config_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reward_campaigns_status ON reward_campaigns(status);

CREATE TABLE IF NOT EXISTS video_campaigns (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  title_bn TEXT NOT NULL DEFAULT '',
  platform TEXT NOT NULL DEFAULT 'youtube',
  url TEXT NOT NULL DEFAULT '',
  duration_sec INTEGER NOT NULL DEFAULT 30,
  points INTEGER NOT NULL DEFAULT 500000,
  active INTEGER NOT NULL DEFAULT 1,
  extra_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_video_campaigns_active ON video_campaigns(active);

CREATE TABLE IF NOT EXISTS leaderboards (
  period TEXT PRIMARY KEY,
  entries_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  log_id TEXT PRIMARY KEY,
  admin_uid TEXT NOT NULL,
  admin_email TEXT NOT NULL DEFAULT 'single_owner_admin',
  action TEXT NOT NULL,
  target_path TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created ON admin_audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS fraud_alerts (
  alert_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  alert_type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium',
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  resolved_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_fraud_alerts_uid_created ON fraud_alerts(uid, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_fraud_alerts_status ON fraud_alerts(status);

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
);

CREATE INDEX IF NOT EXISTS idx_notifications_uid_created ON notifications(uid, created_at DESC);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  settings_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

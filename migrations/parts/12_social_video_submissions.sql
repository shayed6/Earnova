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
)
;

CREATE INDEX IF NOT EXISTS idx_social_submissions_uid_created ON social_video_submissions(uid, created_at DESC)
;

CREATE INDEX IF NOT EXISTS idx_social_submissions_created ON social_video_submissions(created_at DESC)
;

CREATE INDEX IF NOT EXISTS idx_social_submissions_status ON social_video_submissions(status)
;

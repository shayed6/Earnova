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
)
;

CREATE INDEX IF NOT EXISTS idx_social_snapshots_uid_created ON social_view_snapshots(uid, verified_at DESC)
;

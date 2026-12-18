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
)
;

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_uid_created ON quiz_attempts(uid, created_at DESC)
;

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_local_date ON quiz_attempts(local_date)
;

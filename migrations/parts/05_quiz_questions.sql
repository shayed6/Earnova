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
)
;

CREATE INDEX IF NOT EXISTS idx_quiz_questions_active ON quiz_questions(active, category_id)
;

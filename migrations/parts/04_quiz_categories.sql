CREATE TABLE IF NOT EXISTS quiz_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  name_bn TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  extra_json TEXT NOT NULL DEFAULT '{}'
)
;

CREATE INDEX IF NOT EXISTS idx_quiz_categories_active ON quiz_categories(active, sort_order)
;

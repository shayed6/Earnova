CREATE TABLE IF NOT EXISTS leaderboards (
  period TEXT PRIMARY KEY,
  entries_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
)
;

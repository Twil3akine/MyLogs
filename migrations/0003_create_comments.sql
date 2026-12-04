CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL,
  parent_id INTEGER REFERENCES comments(id) ON DELETE CASCADE,
  author TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_comments_path_created_at
  ON comments (path, created_at ASC, id ASC);

CREATE TABLE IF NOT EXISTS comment_rate_limits (
  ip_hash TEXT PRIMARY KEY,
  last_posted_at INTEGER NOT NULL
);

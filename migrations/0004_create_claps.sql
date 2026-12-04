CREATE TABLE IF NOT EXISTS page_claps (
  path TEXT NOT NULL,
  voter_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (path, voter_hash)
);

CREATE INDEX IF NOT EXISTS idx_page_claps_path
  ON page_claps (path);

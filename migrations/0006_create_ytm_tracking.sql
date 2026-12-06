CREATE TABLE ytm_now_playing (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  status TEXT NOT NULL CHECK (status IN ('playing', 'paused', 'stopped')),
  video_id TEXT,
  title TEXT,
  artists_json TEXT,
  album TEXT,
  image_url TEXT,
  youtube_url TEXT,
  progress_ms INTEGER,
  duration_ms INTEGER,
  updated_at INTEGER NOT NULL
);

CREATE TABLE ytm_play_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  track_key TEXT NOT NULL,
  video_id TEXT,
  title TEXT NOT NULL,
  artists_json TEXT NOT NULL,
  album TEXT,
  image_url TEXT,
  youtube_url TEXT,
  duration_ms INTEGER,
  played_at INTEGER NOT NULL
);

CREATE INDEX idx_ytm_play_history_played_at
  ON ytm_play_history(played_at DESC);

CREATE INDEX idx_ytm_play_history_track_key_played_at
  ON ytm_play_history(track_key, played_at DESC);

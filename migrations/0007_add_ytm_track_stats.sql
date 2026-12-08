CREATE TABLE ytm_track_stats (
  track_key TEXT PRIMARY KEY,
  play_count INTEGER NOT NULL,
  last_played_at INTEGER NOT NULL,
  latest_history_id INTEGER NOT NULL,
  video_id TEXT,
  title TEXT NOT NULL,
  artists_json TEXT NOT NULL,
  album TEXT,
  image_url TEXT,
  youtube_url TEXT,
  duration_ms INTEGER
);

CREATE INDEX idx_ytm_track_stats_top
  ON ytm_track_stats(play_count DESC, last_played_at DESC, track_key ASC);

CREATE INDEX idx_ytm_track_stats_recent
  ON ytm_track_stats(last_played_at DESC, latest_history_id DESC);

WITH counts AS (
  SELECT track_key, COUNT(*) AS play_count, MAX(played_at) AS last_played_at
  FROM ytm_play_history
  GROUP BY track_key
), latest AS (
  SELECT track_key, id, video_id, title, artists_json, album, image_url,
         youtube_url, duration_ms
  FROM (
    SELECT track_key, id, video_id, title, artists_json, album, image_url,
           youtube_url, duration_ms,
           ROW_NUMBER() OVER (
             PARTITION BY track_key ORDER BY played_at DESC, id DESC
           ) AS row_number
    FROM ytm_play_history
  )
  WHERE row_number = 1
)
INSERT INTO ytm_track_stats (
  track_key, play_count, last_played_at, latest_history_id, video_id, title,
  artists_json, album, image_url, youtube_url, duration_ms
)
SELECT counts.track_key, counts.play_count, counts.last_played_at, latest.id,
       latest.video_id, latest.title, latest.artists_json, latest.album,
       latest.image_url, latest.youtube_url, latest.duration_ms
FROM counts
JOIN latest ON latest.track_key = counts.track_key;

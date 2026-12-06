import { clampLimit, jsonResponse, parseArtists } from "./_shared";

interface TopTrackRow {
  track_key: string;
  video_id: string | null;
  title: string;
  artists_json: string;
  album: string | null;
  image_url: string | null;
  youtube_url: string | null;
  duration_ms: number | null;
  play_count: number;
  last_played_at: number;
  play_rank: number;
}

const MAX_TIED_ROWS = 100;

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const limit = clampLimit(url.searchParams.get("limit"), 10, 20);
  try {
    const rows = await env.PAGE_VIEWS_DB.prepare(
      `WITH counts AS (
         SELECT track_key,
                COUNT(*) AS play_count,
                MAX(played_at) AS last_played_at
         FROM ytm_play_history
         GROUP BY track_key
       ),
       ranked AS (
         SELECT track_key,
                play_count,
                last_played_at,
                RANK() OVER (ORDER BY play_count DESC) AS play_rank
         FROM counts
       ),
       top AS (
         SELECT track_key, play_count, last_played_at, play_rank
         FROM ranked
         WHERE play_rank <= ?1
         ORDER BY play_count DESC, last_played_at DESC
         LIMIT ?2
       )
       SELECT top.track_key,
              latest.video_id,
              latest.title,
              latest.artists_json,
              latest.album,
              latest.image_url,
              latest.youtube_url,
              latest.duration_ms,
              top.play_count,
              top.last_played_at,
              top.play_rank
       FROM top
       JOIN ytm_play_history AS latest
         ON latest.id = (
           SELECT candidate.id
           FROM ytm_play_history AS candidate
           WHERE candidate.track_key = top.track_key
           ORDER BY candidate.played_at DESC, candidate.id DESC
           LIMIT 1
         )
       ORDER BY top.play_count DESC, top.last_played_at DESC`,
    ).bind(limit, MAX_TIED_ROWS).all<TopTrackRow>();

    return jsonResponse({ items: (rows.results ?? []).map((row) => ({
      trackKey: row.track_key,
      videoId: row.video_id,
      title: row.title,
      artists: parseArtists(row.artists_json),
      album: row.album,
      imageUrl: row.image_url,
      youtubeUrl: row.youtube_url,
      durationMs: row.duration_ms,
      playCount: row.play_count,
      lastPlayedAt: row.last_played_at,
      rank: row.play_rank,
    })) });
  } catch (error) {
    console.error(JSON.stringify({
      message: "Failed to read YouTube Music top tracks",
      error: error instanceof Error ? error.message : String(error),
    }));
    return jsonResponse({ error: "Unable to read top tracks" }, 500);
  }
};

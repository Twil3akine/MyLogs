import { clampLimit, jsonResponse, parseArtists } from "./_shared";

interface HistoryRow {
  id: number;
  video_id: string | null;
  title: string;
  artists_json: string;
  album: string | null;
  image_url: string | null;
  youtube_url: string | null;
  duration_ms: number | null;
  played_at: number;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const limit = clampLimit(url.searchParams.get("limit"), 200, 500);
  try {
    const rows = await env.PAGE_VIEWS_DB.prepare(
      `WITH recent AS (
         SELECT track_key,
                MAX(played_at) AS latest_played_at
         FROM ytm_play_history
         WHERE played_at >= ?1
         GROUP BY track_key
         ORDER BY latest_played_at DESC
         LIMIT ?2
       )
       SELECT latest.id,
              latest.video_id,
              latest.title,
              latest.artists_json,
              latest.album,
              latest.image_url,
              latest.youtube_url,
              latest.duration_ms,
              latest.played_at
       FROM recent
       JOIN ytm_play_history AS latest
         ON latest.id = (
           SELECT candidate.id
           FROM ytm_play_history AS candidate
           WHERE candidate.track_key = recent.track_key
           ORDER BY candidate.played_at DESC, candidate.id DESC
           LIMIT 1
         )
       ORDER BY latest.played_at DESC`,
    ).bind(Date.now() - 7 * 24 * 60 * 60 * 1000, limit).all<HistoryRow>();

    return jsonResponse({ items: (rows.results ?? []).map((row) => ({
      id: row.id,
      videoId: row.video_id,
      title: row.title,
      artists: parseArtists(row.artists_json),
      album: row.album,
      imageUrl: row.image_url,
      youtubeUrl: row.youtube_url,
      durationMs: row.duration_ms,
      playedAt: row.played_at,
    })) });
  } catch (error) {
    console.error(JSON.stringify({
      message: "Failed to read YouTube Music history",
      error: error instanceof Error ? error.message : String(error),
    }));
    return jsonResponse({ error: "Unable to read recently played" }, 500);
  }
};

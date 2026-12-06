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
      `WITH week AS MATERIALIZED (
         SELECT id, track_key, video_id, title, artists_json, album,
                image_url, youtube_url, duration_ms, played_at
         FROM ytm_play_history
         WHERE played_at >= ?1
       ),
       dedup AS (
         SELECT id, video_id, title, artists_json, album,
                image_url, youtube_url, duration_ms, played_at,
                ROW_NUMBER() OVER (PARTITION BY track_key ORDER BY played_at DESC, id DESC) AS rn
         FROM week
       )
       SELECT id, video_id, title, artists_json, album,
              image_url, youtube_url, duration_ms, played_at
       FROM dedup
       WHERE rn = 1
       ORDER BY played_at DESC
       LIMIT ?2`,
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

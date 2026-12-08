import { clampLimit, jsonResponse, parseArtists, withEdgeCache } from "./_shared";

interface HistoryRow {
  latest_history_id: number;
  video_id: string | null;
  title: string;
  artists_json: string;
  album: string | null;
  image_url: string | null;
  youtube_url: string | null;
  duration_ms: number | null;
  last_played_at: number;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const limit = clampLimit(url.searchParams.get("limit"), 200, 500);
  const since = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const cacheUrl = new URL("/api/ytm/recently-played", url.origin);
  cacheUrl.searchParams.set("limit", String(limit));
  return withEdgeCache(context, cacheUrl,
    "public, max-age=30, s-maxage=120", async () => {
    try {
      const rows = await env.PAGE_VIEWS_DB.prepare(
        `SELECT latest_history_id, video_id, title, artists_json, album,
                image_url, youtube_url, duration_ms, last_played_at
         FROM ytm_track_stats INDEXED BY idx_ytm_track_stats_recent
         WHERE last_played_at >= ?1
         ORDER BY last_played_at DESC, latest_history_id DESC
         LIMIT ?2`,
      ).bind(since, limit).all<HistoryRow>();

      return jsonResponse({ items: (rows.results ?? []).map((row) => ({
        id: row.latest_history_id,
        videoId: row.video_id,
        title: row.title,
        artists: parseArtists(row.artists_json),
        album: row.album,
        imageUrl: row.image_url,
        youtubeUrl: row.youtube_url,
        durationMs: row.duration_ms,
        playedAt: row.last_played_at,
      })) });
    } catch (error) {
      console.error(JSON.stringify({
        message: "Failed to read YouTube Music history",
        error: error instanceof Error ? error.message : String(error),
      }));
      return jsonResponse({ error: "Unable to read recently played" }, 500);
    }
  });
};

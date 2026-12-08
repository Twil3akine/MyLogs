import { clampLimit, jsonResponse, parseArtists, withEdgeCache } from "./_shared";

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
}

const MAX_TIED_ROWS = 100;

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const limit = clampLimit(url.searchParams.get("limit"), 20, 50);
  const cacheUrl = new URL("/api/ytm/top-tracks", url.origin);
  cacheUrl.searchParams.set("limit", String(limit));
  return withEdgeCache(context, cacheUrl,
    "public, max-age=60, s-maxage=300", async () => {
    try {
      const rows = await env.PAGE_VIEWS_DB.prepare(
        `SELECT track_key, video_id, title, artists_json, album, image_url,
                youtube_url, duration_ms, play_count, last_played_at, latest_history_id
         FROM ytm_track_stats INDEXED BY idx_ytm_track_stats_top
         ORDER BY play_count DESC, last_played_at DESC, track_key ASC
         LIMIT ?1`,
      ).bind(MAX_TIED_ROWS).all<TopTrackRow>();
      let rank = 0;
      let previousPlayCount: number | undefined;
      const items = (rows.results ?? []).flatMap((row, index) => {
        if (row.play_count !== previousPlayCount) rank = index + 1;
        previousPlayCount = row.play_count;
        if (rank > limit) return [];
        return [{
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
          rank,
        }];
      });
      return jsonResponse({ items });
    } catch (error) {
      console.error(JSON.stringify({
        message: "Failed to read YouTube Music top tracks",
        error: error instanceof Error ? error.message : String(error),
      }));
      return jsonResponse({ error: "Unable to read top tracks" }, 500);
    }
  });
};

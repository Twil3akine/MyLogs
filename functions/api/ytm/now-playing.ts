import { jsonResponse, serializeNowPlaying, withEdgeCache, type YtmTrackRow } from "./_shared";

interface NowPlayingRow extends YtmTrackRow {
  status: "playing" | "paused" | "stopped";
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const cacheUrl = new URL("/api/ytm/now-playing", url.origin);
  return withEdgeCache(context, cacheUrl, "public, max-age=15, s-maxage=15", async () => {
    try {
      const { env } = context;
      const row = await env.PAGE_VIEWS_DB.prepare(
        `SELECT status, video_id, title, artists_json, album, image_url, youtube_url,
                progress_ms, duration_ms, updated_at
         FROM ytm_now_playing WHERE id = 1`,
      ).first<NowPlayingRow>();

      if (!row || row.status === "stopped") {
        return jsonResponse({ status: "not_playing", track: null });
      }

      const now = Date.now();
      const elapsed = Math.max(0, now - row.updated_at);
      if (row.status === "paused") {
        if (elapsed > 30 * 60 * 1000) return jsonResponse({ status: "not_playing", track: null });
        return jsonResponse({
          status: "paused",
          track: serializeNowPlaying(row, row.progress_ms ?? 0),
        });
      }

      if (elapsed > 600_000) return jsonResponse({ status: "not_playing", track: null });
      const duration = row.duration_ms;
      if (duration !== null && duration > 0) {
        const staleAfter = Math.min(Math.max(duration + 120_000, 120_000), 600_000);
        const projectedProgress = (row.progress_ms ?? 0) + elapsed;
        if (elapsed > staleAfter || projectedProgress > duration + 120_000) {
          return jsonResponse({ status: "not_playing", track: null });
        }
        return jsonResponse({
          status: "playing",
          track: serializeNowPlaying(row, Math.min(duration, projectedProgress)),
        });
      }

      return jsonResponse({
        status: "playing",
        track: serializeNowPlaying(row, (row.progress_ms ?? 0) + elapsed),
      });
    } catch (error) {
      console.error(JSON.stringify({
        message: "Failed to read YouTube Music now playing",
        error: error instanceof Error ? error.message : String(error),
      }));
      return jsonResponse({ error: "Unable to read now playing" }, 500);
    }
  });
};

import { jsonResponse, nowPlayingQuery, projectNowPlaying, withEdgeCache, type NowPlayingRow } from "./_shared";

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const cacheUrl = new URL("/api/ytm/now-playing", url.origin);
  return withEdgeCache(context, cacheUrl, "public, max-age=15, s-maxage=15", async () => {
    try {
      const { env } = context;
      const row = await nowPlayingQuery(env.PAGE_VIEWS_DB).first<NowPlayingRow>();
      return jsonResponse(projectNowPlaying(row, Date.now()));
    } catch (error) {
      console.error(JSON.stringify({
        message: "Failed to read YouTube Music now playing",
        error: error instanceof Error ? error.message : String(error),
      }));
      return jsonResponse({ error: "Unable to read now playing" }, 500);
    }
  });
};

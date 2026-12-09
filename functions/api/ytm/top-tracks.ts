import { clampLimit, jsonResponse, rankTopTracks, topTracksQuery, withEdgeCache, type TopTrackRow } from "./_shared";

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const limit = clampLimit(url.searchParams.get("limit"), 20, 50);
  const cacheUrl = new URL("/api/ytm/top-tracks", url.origin);
  cacheUrl.searchParams.set("limit", String(limit));
  return withEdgeCache(context, cacheUrl,
    "public, max-age=60, s-maxage=300", async () => {
    try {
      const rows = await topTracksQuery(env.PAGE_VIEWS_DB).all<TopTrackRow>();
      const items = rankTopTracks(rows.results ?? [], limit);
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

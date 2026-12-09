import { clampLimit, jsonResponse, recentlyPlayedQuery, serializeRecentlyPlayed, withEdgeCache, type HistoryRow } from "./_shared";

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
      const rows = await recentlyPlayedQuery(env.PAGE_VIEWS_DB, since, limit).all<HistoryRow>();
      return jsonResponse({ items: (rows.results ?? []).map(serializeRecentlyPlayed) });
    } catch (error) {
      console.error(JSON.stringify({
        message: "Failed to read YouTube Music history",
        error: error instanceof Error ? error.message : String(error),
      }));
      return jsonResponse({ error: "Unable to read recently played" }, 500);
    }
  });
};

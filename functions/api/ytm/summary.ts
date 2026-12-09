import {
  clampLimit,
  jsonResponse,
  nowPlayingQuery,
  projectNowPlaying,
  rankTopTracks,
  recentlyPlayedQuery,
  serializeRecentlyPlayed,
  topTracksQuery,
  withEdgeCache,
  type HistoryRow,
  type NowPlayingRow,
  type TopTrackRow,
} from "./_shared";

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const recentLimit = clampLimit(url.searchParams.get("recentLimit"), 20, 50);
  const topLimit = clampLimit(url.searchParams.get("topLimit"), 20, 50);
  const cacheUrl = new URL("/api/ytm/summary", url.origin);
  cacheUrl.searchParams.set("recentLimit", String(recentLimit));
  cacheUrl.searchParams.set("topLimit", String(topLimit));

  return withEdgeCache(context, cacheUrl, "public, max-age=15, s-maxage=15", async () => {
    try {
      const [nowPlaying, recentlyPlayed, topTracks] = await env.PAGE_VIEWS_DB.batch([
        nowPlayingQuery(env.PAGE_VIEWS_DB),
        recentlyPlayedQuery(env.PAGE_VIEWS_DB, Date.now() - 7 * 24 * 60 * 60 * 1000, recentLimit),
        topTracksQuery(env.PAGE_VIEWS_DB),
      ]);

      const latest = recentlyPlayed.results as HistoryRow[] | undefined;
      const popular = topTracks.results as TopTrackRow[] | undefined;
      return jsonResponse({
        nowPlaying: projectNowPlaying(nowPlaying.results?.[0] as NowPlayingRow | undefined ?? null, Date.now()),
        recentlyPlayed: { tracks: (latest ?? []).map(serializeRecentlyPlayed) },
        topTracks: { tracks: rankTopTracks(popular ?? [], topLimit) },
      });
    } catch (error) {
      console.error(JSON.stringify({
        message: "Failed to read YouTube Music summary",
        error: error instanceof Error ? error.message : String(error),
      }));
      return jsonResponse({ error: "Unable to read YouTube Music summary" }, 500);
    }
  });
};

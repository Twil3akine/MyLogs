export const jsonHeaders = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};

export function jsonResponse(body: object, status = 200) {
  return Response.json(body, { status, headers: jsonHeaders });
}

interface CacheContext {
  request: Request;
  waitUntil(promise: Promise<unknown>): void;
}

export async function withEdgeCache(
  context: CacheContext,
  canonicalUrl: URL,
  cacheControl: string,
  createResponse: () => Promise<Response>,
): Promise<Response> {
  const cacheKey = new Request(canonicalUrl.toString(), { method: "GET" });
  const edgeCache = typeof caches === "undefined" ? undefined : caches.default;
  if (edgeCache) {
    const cached = await edgeCache.match(cacheKey);
    if (cached) return cached;
  }

  const response = await createResponse();
  if (!response.ok) return response;

  const headers = new Headers(response.headers);
  headers.set("Cache-Control", cacheControl);
  const cacheable = new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
  if (edgeCache) {
    context.waitUntil(edgeCache.put(cacheKey, cacheable.clone()));
  }
  return cacheable;
}

export function parseArtists(value: string | null): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((artist): artist is string => typeof artist === "string")
      : [];
  } catch {
    return [];
  }
}

export function clampLimit(value: string | null, fallback: number, maximum: number): number {
  if (value === null || value.trim() === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(1, Math.min(maximum, Math.trunc(parsed)));
}

export interface YtmTrackRow {
  video_id: string | null;
  title: string | null;
  artists_json: string | null;
  album: string | null;
  image_url: string | null;
  youtube_url: string | null;
  progress_ms: number | null;
  duration_ms: number | null;
  updated_at: number;
}

export function serializeNowPlaying(row: YtmTrackRow, progressMs: number) {
  return {
    videoId: row.video_id,
    title: row.title,
    artists: parseArtists(row.artists_json),
    album: row.album,
    imageUrl: row.image_url,
    youtubeUrl: row.youtube_url,
    progressMs,
    durationMs: row.duration_ms,
    updatedAt: row.updated_at,
  };
}

export interface NowPlayingRow extends YtmTrackRow {
  status: "playing" | "paused" | "stopped";
}

export function projectNowPlaying(row: NowPlayingRow | null, now: number) {
  if (!row || row.status === "stopped") return { status: "not_playing" as const, track: null };

  const elapsed = Math.max(0, now - row.updated_at);
  if (row.status === "paused") {
    if (elapsed > 30 * 60 * 1000) return { status: "not_playing" as const, track: null };
    return { status: "paused" as const, track: serializeNowPlaying(row, row.progress_ms ?? 0) };
  }

  if (elapsed > 600_000) return { status: "not_playing" as const, track: null };
  const duration = row.duration_ms;
  if (duration !== null && duration > 0) {
    const staleAfter = Math.min(Math.max(duration + 120_000, 120_000), 600_000);
    const projectedProgress = (row.progress_ms ?? 0) + elapsed;
    if (elapsed > staleAfter || projectedProgress > duration + 120_000) {
      return { status: "not_playing" as const, track: null };
    }
    return {
      status: "playing" as const,
      track: serializeNowPlaying(row, Math.min(duration, projectedProgress)),
    };
  }

  return {
    status: "playing" as const,
    track: serializeNowPlaying(row, (row.progress_ms ?? 0) + elapsed),
  };
}

export interface HistoryRow {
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

export function serializeRecentlyPlayed(row: HistoryRow) {
  return {
    id: row.latest_history_id,
    videoId: row.video_id,
    title: row.title,
    artists: parseArtists(row.artists_json),
    album: row.album,
    imageUrl: row.image_url,
    youtubeUrl: row.youtube_url,
    durationMs: row.duration_ms,
    playedAt: row.last_played_at,
  };
}

export interface TopTrackRow extends HistoryRow {
  track_key: string;
  play_count: number;
}

export function rankTopTracks(rows: TopTrackRow[], limit: number) {
  let rank = 0;
  let previousPlayCount: number | undefined;
  return rows.flatMap((row, index) => {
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
}

export function nowPlayingQuery(db: D1Database) {
  return db.prepare(
    `SELECT status, video_id, title, artists_json, album, image_url, youtube_url,
            progress_ms, duration_ms, updated_at
     FROM ytm_now_playing WHERE id = 1`,
  );
}

export function recentlyPlayedQuery(db: D1Database, since: number, limit: number) {
  return db.prepare(
    `SELECT latest_history_id, video_id, title, artists_json, album,
            image_url, youtube_url, duration_ms, last_played_at
     FROM ytm_track_stats INDEXED BY idx_ytm_track_stats_recent
     WHERE last_played_at >= ?1
     ORDER BY last_played_at DESC, latest_history_id DESC
     LIMIT ?2`,
  ).bind(since, limit);
}

export function topTracksQuery(db: D1Database) {
  return db.prepare(
    `SELECT track_key, video_id, title, artists_json, album, image_url,
            youtube_url, duration_ms, play_count, last_played_at, latest_history_id
     FROM ytm_track_stats INDEXED BY idx_ytm_track_stats_top
     ORDER BY play_count DESC, last_played_at DESC, track_key ASC
     LIMIT ?1`,
  ).bind(100);
}

import { jsonResponse } from "./_shared";

const MAX_BODY_BYTES = 16 * 1024;

type YtmEvent = "now_playing" | "paused" | "stopped" | "scrobble";

interface IngestPayload {
  event?: unknown;
  videoId?: unknown;
  title?: unknown;
  artists?: unknown;
  album?: unknown;
  imageUrl?: unknown;
  youtubeUrl?: unknown;
  progressMs?: unknown;
  durationMs?: unknown;
  playedAt?: unknown;
  recordHistory?: unknown;
}

function constantTimeEqual(left: string, right: string): boolean {
  const leftBytes = new TextEncoder().encode(left);
  const rightBytes = new TextEncoder().encode(right);
  let difference = leftBytes.length ^ rightBytes.length;
  const length = Math.max(leftBytes.length, rightBytes.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (leftBytes[index] ?? 0) ^ (rightBytes[index] ?? 0);
  }
  return difference === 0;
}

function optionalString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function optionalInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.trunc(value)
    : null;
}

function isArtists(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= 50 && value.every(
    (artist) => typeof artist === "string" && artist.trim().length > 0 && artist.length <= 200,
  );
}

async function invalidateYtmCaches(requestUrl: string, recorded: boolean): Promise<void> {
  if (typeof caches === "undefined" || !caches.default) return;
  const origin = new URL(requestUrl).origin;
  const urls = [
    "/api/ytm/now-playing",
    "/api/ytm/summary?recentLimit=20&topLimit=20",
  ];
  if (recorded) {
    urls.push("/api/ytm/recently-played?limit=20", "/api/ytm/top-tracks?limit=20");
  }
  await Promise.all(urls.map((path) => caches.default.delete(new Request(new URL(path, origin), { method: "GET" }))));
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const configuredToken = env.YTM_INGEST_TOKEN;
  if (!configuredToken) return jsonResponse({ error: "Ingest token is not configured" }, 503);

  const authorization = request.headers.get("Authorization") ?? "";
  const match = /^Bearer (.+)$/.exec(authorization);
  if (!match || !constantTimeEqual(match[1], configuredToken)) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  const contentLength = Number(request.headers.get("Content-Length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return jsonResponse({ error: "Payload too large" }, 413);
  }

  let payload: IngestPayload;
  try {
    const body = await request.arrayBuffer();
    if (body.byteLength > MAX_BODY_BYTES) return jsonResponse({ error: "Payload too large" }, 413);
    payload = JSON.parse(new TextDecoder().decode(body)) as IngestPayload;
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  let event = payload.event;
  if (event === "play") event = "now_playing";
  if (event !== "now_playing" && event !== "paused" && event !== "stopped" && event !== "scrobble") {
    return jsonResponse({ error: "Invalid event" }, 400);
  }

  for (const [field, value, maximum] of [
    ["title", payload.title, 500],
    ["album", payload.album, 500],
    ["videoId", payload.videoId, 128],
    ["imageUrl", payload.imageUrl, 2048],
    ["youtubeUrl", payload.youtubeUrl, 2048],
  ] as const) {
    if (typeof value === "string" && value.length > maximum) {
      return jsonResponse({ error: `${field} is too long` }, 400);
    }
  }
  if (payload.artists !== undefined && (!Array.isArray(payload.artists) || payload.artists.length > 50 ||
      payload.artists.some((artist) => typeof artist === "string" && artist.length > 200))) {
    return jsonResponse({ error: "artists must contain at most 50 names of 200 characters or fewer" }, 400);
  }

  const now = Date.now();
  const db = env.PAGE_VIEWS_DB;

  try {
    if (event === "stopped") {
      await db.prepare(
        `INSERT INTO ytm_now_playing (id, status, updated_at)
         VALUES (1, 'stopped', ?1)
         ON CONFLICT(id) DO UPDATE SET status = 'stopped', updated_at = excluded.updated_at`,
      ).bind(now).run();
      context.waitUntil(invalidateYtmCaches(request.url, false));
      return jsonResponse({ ok: true, event, recorded: false, deduplicated: false });
    }

    if (typeof payload.title !== "string" || payload.title.trim().length === 0) {
      return jsonResponse({ error: "title is required" }, 400);
    }
    const artists = payload.artists === undefined ? [] : payload.artists;
    if (!isArtists(artists)) {
      return jsonResponse({ error: "artists must be an array of non-empty strings" }, 400);
    }

    const title = payload.title.trim();
    const videoId = optionalString(payload.videoId);
    const album = optionalString(payload.album);
    const youtubeUrl = optionalString(payload.youtubeUrl) ??
      (videoId ? `https://music.youtube.com/watch?v=${videoId}` : null);
    const imageUrl = typeof payload.imageUrl === "string" && payload.imageUrl.length > 0
      ? payload.imageUrl
      : videoId
        ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
        : null;
    const progressMs = optionalInteger(payload.progressMs);
    const durationMs = optionalInteger(payload.durationMs);
    const playedAt = optionalInteger(payload.playedAt) ?? now;
    const trackKey = videoId
      ? `yt:${videoId}`
      : `${title.toLocaleLowerCase()}::${artists.join(", ").toLocaleLowerCase()}`;
    const artistsJson = JSON.stringify(artists);

    if (event === "now_playing" || event === "paused") {
      await db.prepare(
        `INSERT INTO ytm_now_playing
           (id, status, video_id, title, artists_json, album, image_url, youtube_url,
            progress_ms, duration_ms, updated_at)
         VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
         ON CONFLICT(id) DO UPDATE SET
           status = excluded.status,
           video_id = excluded.video_id,
           title = excluded.title,
           artists_json = excluded.artists_json,
           album = excluded.album,
           image_url = excluded.image_url,
           youtube_url = excluded.youtube_url,
           progress_ms = excluded.progress_ms,
           duration_ms = excluded.duration_ms,
           updated_at = excluded.updated_at`,
      ).bind(
        event === "paused" ? "paused" : "playing",
        videoId,
        title,
        artistsJson,
        album,
        imageUrl,
        youtubeUrl,
        progressMs,
        durationMs,
        now,
      ).run();
    }

    let recorded = false;
    let deduplicated = false;
    if (event === "scrobble" || (event === "now_playing" && payload.recordHistory === true)) {
      const existing = await db.prepare(
        `SELECT id FROM ytm_play_history
         WHERE track_key = ?1 AND played_at BETWEEN ?2 AND ?3
         LIMIT 1`,
      ).bind(trackKey, playedAt - 90_000, playedAt + 90_000).first<{ id: number }>();

      if (existing) {
        deduplicated = true;
      } else {
        const inserted = await db.prepare(
          `INSERT INTO ytm_play_history
             (track_key, video_id, title, artists_json, album, image_url, youtube_url,
              duration_ms, played_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
           RETURNING id`,
        ).bind(
          trackKey,
          videoId,
          title,
          artistsJson,
          album,
          imageUrl,
          youtubeUrl,
          durationMs,
          playedAt,
        ).first<{ id: number }>();
        if (!inserted) throw new Error("History insert did not return an id");
        await db.prepare(
          `INSERT INTO ytm_track_stats
             (track_key, play_count, last_played_at, latest_history_id, video_id,
              title, artists_json, album, image_url, youtube_url, duration_ms)
           VALUES (?1, 1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
           ON CONFLICT(track_key) DO UPDATE SET
             play_count = ytm_track_stats.play_count + 1,
             last_played_at = MAX(ytm_track_stats.last_played_at, excluded.last_played_at),
             latest_history_id = CASE
               WHEN excluded.last_played_at > ytm_track_stats.last_played_at
                 OR (excluded.last_played_at = ytm_track_stats.last_played_at
                     AND excluded.latest_history_id > ytm_track_stats.latest_history_id)
               THEN excluded.latest_history_id ELSE ytm_track_stats.latest_history_id END,
             video_id = CASE
               WHEN excluded.last_played_at > ytm_track_stats.last_played_at
                 OR (excluded.last_played_at = ytm_track_stats.last_played_at
                     AND excluded.latest_history_id > ytm_track_stats.latest_history_id)
               THEN excluded.video_id ELSE ytm_track_stats.video_id END,
             title = CASE
               WHEN excluded.last_played_at > ytm_track_stats.last_played_at
                 OR (excluded.last_played_at = ytm_track_stats.last_played_at
                     AND excluded.latest_history_id > ytm_track_stats.latest_history_id)
               THEN excluded.title ELSE ytm_track_stats.title END,
             artists_json = CASE
               WHEN excluded.last_played_at > ytm_track_stats.last_played_at
                 OR (excluded.last_played_at = ytm_track_stats.last_played_at
                     AND excluded.latest_history_id > ytm_track_stats.latest_history_id)
               THEN excluded.artists_json ELSE ytm_track_stats.artists_json END,
             album = CASE
               WHEN excluded.last_played_at > ytm_track_stats.last_played_at
                 OR (excluded.last_played_at = ytm_track_stats.last_played_at
                     AND excluded.latest_history_id > ytm_track_stats.latest_history_id)
               THEN excluded.album ELSE ytm_track_stats.album END,
             image_url = CASE
               WHEN excluded.last_played_at > ytm_track_stats.last_played_at
                 OR (excluded.last_played_at = ytm_track_stats.last_played_at
                     AND excluded.latest_history_id > ytm_track_stats.latest_history_id)
               THEN excluded.image_url ELSE ytm_track_stats.image_url END,
             youtube_url = CASE
               WHEN excluded.last_played_at > ytm_track_stats.last_played_at
                 OR (excluded.last_played_at = ytm_track_stats.last_played_at
                     AND excluded.latest_history_id > ytm_track_stats.latest_history_id)
               THEN excluded.youtube_url ELSE ytm_track_stats.youtube_url END,
             duration_ms = CASE
               WHEN excluded.last_played_at > ytm_track_stats.last_played_at
                 OR (excluded.last_played_at = ytm_track_stats.last_played_at
                     AND excluded.latest_history_id > ytm_track_stats.latest_history_id)
               THEN excluded.duration_ms ELSE ytm_track_stats.duration_ms END`,
        ).bind(
          trackKey, playedAt, inserted.id, videoId, title, artistsJson, album,
          imageUrl, youtubeUrl, durationMs,
        ).run();
        recorded = true;
      }
    }

    context.waitUntil(invalidateYtmCaches(request.url, recorded));
    return jsonResponse({ ok: true, event, recorded, deduplicated });
  } catch (error) {
    console.error(JSON.stringify({
      message: "Failed to ingest YouTube Music event",
      event,
      error: error instanceof Error ? error.message : String(error),
    }));
    return jsonResponse({ error: "Unable to ingest event" }, 500);
  }
};

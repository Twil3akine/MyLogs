export const jsonHeaders = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};

export function jsonResponse(body: object, status = 200) {
  return Response.json(body, { status, headers: jsonHeaders });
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

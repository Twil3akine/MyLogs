import type { ImageMetadata } from "astro";

export type MediaType = "image" | "video" | "youtube" | "niconico" | "twitter";
export type ExplicitMediaType = "auto" | MediaType;

export type ResolvedMedia =
  | { kind: "image"; src: string | ImageMetadata }
  | { kind: "video"; src: string }
  | { kind: "youtube"; videoId: string; start?: number; isShort: boolean }
  | { kind: "niconico"; videoId: string; start?: number }
  | { kind: "twitter"; tweetUrl: string; tweetId: string };

export function formatCssSize(
  value?: number | string,
  options?: { percentUnit?: "vh" },
): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value === "number") return `${value}px`;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) return `${trimmed}px`;
  if (options?.percentUnit && /^\d+(?:\.\d+)?%$/.test(trimmed)) {
    return `${trimmed.slice(0, -1)}${options.percentUnit}`;
  }
  return trimmed;
}

const IMAGE_EXTENSIONS = /\.(avif|gif|jpe?g|png|svg|webp)$/i;
const VIDEO_EXTENSIONS = /\.(m4v|mov|mp4|ogv|webm)$/i;
const YOUTUBE_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/;
const NICONICO_ID_PATTERN = /^(?:sm|so|nm)\d+$/i;
const TWEET_ID_PATTERN = /^\d{1,25}$/;

function parseStartTime(raw: string | null): number | undefined {
  if (!raw) return undefined;
  if (/^\d+$/.test(raw)) {
    const seconds = Number(raw);
    return seconds > 0 ? seconds : undefined;
  }

  const match = raw.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
  if (!match) return undefined;

  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  const total = hours * 3600 + minutes * 60 + seconds;
  return total > 0 ? total : undefined;
}

export function parseYouTubeUrl(
  rawUrl: string,
): { videoId: string; start?: number; isShort: boolean } | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const segments = url.pathname.split("/").filter(Boolean);
  let videoId: string | undefined;
  let isShort = false;

  if (host === "youtu.be") {
    videoId = segments[0];
  } else if (
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "youtube-nocookie.com"
  ) {
    if (segments[0] === "watch") {
      videoId = url.searchParams.get("v") ?? undefined;
    } else if (segments[0] === "embed" || segments[0] === "live") {
      videoId = segments[1];
    } else if (segments[0] === "shorts") {
      videoId = segments[1];
      isShort = true;
    }
  }

  if (!videoId || !YOUTUBE_ID_PATTERN.test(videoId)) {
    return null;
  }

  const start = parseStartTime(
    url.searchParams.get("t") ?? url.searchParams.get("start"),
  );

  return { videoId, start, isShort };
}

export function parseNiconicoUrl(
  rawUrl: string,
): { videoId: string; start?: number } | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const segments = url.pathname.split("/").filter(Boolean);
  let videoId: string | undefined;

  if (host === "nico.ms") {
    videoId = segments[0];
  } else if (
    host === "nicovideo.jp" ||
    host === "sp.nicovideo.jp" ||
    host === "embed.nicovideo.jp"
  ) {
    if (segments[0] === "watch") {
      videoId = segments[1];
    }
  }

  if (!videoId || !NICONICO_ID_PATTERN.test(videoId)) {
    return null;
  }

  const start = parseStartTime(
    url.searchParams.get("from") ?? url.searchParams.get("t"),
  );

  return { videoId, start };
}

export function parseTwitterUrl(
  rawUrl: string,
): { tweetUrl: string; tweetId: string } | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  if (
    host !== "x.com" &&
    host !== "twitter.com" &&
    host !== "mobile.x.com" &&
    host !== "mobile.twitter.com" &&
    host !== "fxtwitter.com" &&
    host !== "vxtwitter.com"
  ) {
    return null;
  }

  const segments = url.pathname.split("/").filter(Boolean);
  const statusIndex = segments.findIndex(
    (segment) => segment.toLowerCase() === "status",
  );
  if (statusIndex < 1 || !segments[statusIndex + 1]) {
    return null;
  }

  const user = segments[statusIndex - 1];
  const tweetId = segments[statusIndex + 1];
  if (!TWEET_ID_PATTERN.test(tweetId)) {
    return null;
  }

  return {
    tweetUrl: `https://twitter.com/${user}/status/${tweetId}`,
    tweetId,
  };
}

function getPathname(rawSrc: string): string {
  try {
    return new URL(rawSrc).pathname;
  } catch {
    return rawSrc.split(/[?#]/)[0] ?? rawSrc;
  }
}

export function resolveMedia(
  src: string | ImageMetadata,
  explicitType: ExplicitMediaType = "auto",
): ResolvedMedia {
  if (typeof src !== "string") {
    if (explicitType !== "auto" && explicitType !== "image") {
      throw new Error(
        `Display: ImageMetadata src cannot be used with type="${explicitType}".`,
      );
    }
    return { kind: "image", src };
  }

  const youtube = parseYouTubeUrl(src);
  if (explicitType === "youtube") {
    if (!youtube) {
      throw new Error(`Display: Invalid YouTube URL "${src}".`);
    }
    return { kind: "youtube", ...youtube };
  }

  const niconico = parseNiconicoUrl(src);
  if (explicitType === "niconico") {
    if (!niconico) {
      throw new Error(`Display: Invalid Niconico URL "${src}".`);
    }
    return { kind: "niconico", ...niconico };
  }

  const twitter = parseTwitterUrl(src);
  if (explicitType === "twitter") {
    if (!twitter) {
      throw new Error(`Display: Invalid X/Twitter status URL "${src}".`);
    }
    return { kind: "twitter", ...twitter };
  }

  if (explicitType === "video") {
    return { kind: "video", src };
  }

  if (explicitType === "image") {
    return { kind: "image", src };
  }

  if (youtube) {
    return { kind: "youtube", ...youtube };
  }

  if (niconico) {
    return { kind: "niconico", ...niconico };
  }

  if (twitter) {
    return { kind: "twitter", ...twitter };
  }

  const pathname = getPathname(src);
  if (VIDEO_EXTENSIONS.test(pathname)) {
    return { kind: "video", src };
  }

  if (
    IMAGE_EXTENSIONS.test(pathname) ||
    src.startsWith("/") ||
    src.startsWith("./") ||
    src.startsWith("../")
  ) {
    return { kind: "image", src };
  }

  throw new Error(
    `Display: Could not determine media type for "${src}". Use <LinkCard href="..." /> for regular web links, or specify type="image" | "video" | "youtube" | "niconico" | "twitter" explicitly.`,
  );
}

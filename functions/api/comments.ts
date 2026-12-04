const TRACKED_PATH_PREFIXES = [
  "/article/",
  "/blog/",
  "/en/article/",
  "/en/blog/",
] as const;

const MAX_AUTHOR_LENGTH = 40;
const MAX_BODY_LENGTH = 1000;
const RATE_LIMIT_MS = 30 * 1000;

const jsonHeaders = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};

interface CommentRow {
  id: number;
  path: string;
  parent_id: number | null;
  author: string;
  body: string;
  created_at: string;
}

interface CommentPayload {
  path?: unknown;
  author?: unknown;
  body?: unknown;
  parentId?: unknown;
  website?: unknown;
}

function jsonResponse(body: object, status = 200, extraHeaders?: Record<string, string>) {
  return Response.json(body, {
    status,
    headers: extraHeaders ? { ...jsonHeaders, ...extraHeaders } : jsonHeaders,
  });
}

function isTrackedPath(path: string | null | undefined): path is string {
  if (
    !path ||
    path.length > 512 ||
    !path.endsWith("/") ||
    path.includes("//") ||
    path.includes("\\") ||
    path.includes("?") ||
    path.includes("#")
  ) {
    return false;
  }

  const prefix = TRACKED_PATH_PREFIXES.find((candidate) => path.startsWith(candidate));
  if (!prefix) {
    return false;
  }

  const slugSegments = path.slice(prefix.length, -1).split("/");
  return slugSegments.every(
    (segment) => segment.length > 0 && segment !== "." && segment !== "..",
  );
}

async function hashClientIp(request: Request): Promise<string> {
  const ip =
    request.headers.get("CF-Connecting-IP") ??
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ??
    "local";
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`mylogs-comment:${ip}`),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function serializeComment(row: CommentRow) {
  return {
    id: row.id,
    parentId: row.parent_id,
    author: row.author,
    body: row.body,
    createdAt: row.created_at,
  };
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const method = context.request.method;
  if (method !== "GET" && method !== "POST") {
    return new Response(
      JSON.stringify({ error: `Method ${method} not allowed` }),
      {
        status: 405,
        headers: { ...jsonHeaders, Allow: "GET, POST" },
      },
    );
  }

  const requestURL = new URL(context.request.url);

  if (method === "GET") {
    const path = requestURL.searchParams.get("path");
    if (!isTrackedPath(path)) {
      return jsonResponse({ error: "Invalid page path" }, 400);
    }

    try {
      const { results } = await context.env.PAGE_VIEWS_DB.prepare(
        `SELECT id, path, parent_id, author, body, created_at
         FROM comments
         WHERE path = ?1
         ORDER BY created_at ASC, id ASC`,
      )
        .bind(path)
        .all<CommentRow>();

      return jsonResponse({
        comments: (results ?? []).map(serializeComment),
      });
    } catch (error) {
      console.error(
        JSON.stringify({
          message: "Failed to read comments",
          path,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
      return jsonResponse({ error: "Unable to load comments" }, 500);
    }
  }

  // POST
  if (context.request.headers.get("Origin") !== requestURL.origin) {
    return jsonResponse({ error: "Forbidden" }, 403);
  }

  let payload: CommentPayload;
  try {
    payload = (await context.request.json()) as CommentPayload;
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  // Honeypot check
  if (typeof payload.website === "string" && payload.website.trim().length > 0) {
    return jsonResponse({ error: "Invalid request" }, 400);
  }

  const path = typeof payload.path === "string" ? payload.path : null;
  if (!isTrackedPath(path)) {
    return jsonResponse({ error: "Invalid page path" }, 400);
  }

  const rawAuthor = typeof payload.author === "string" ? payload.author.trim() : "";
  if (rawAuthor.length > MAX_AUTHOR_LENGTH) {
    return jsonResponse(
      { error: `Author must be ${MAX_AUTHOR_LENGTH} characters or fewer` },
      400,
    );
  }

  const rawBody = typeof payload.body === "string" ? payload.body.trim() : "";
  if (rawBody.length === 0 || rawBody.length > MAX_BODY_LENGTH) {
    return jsonResponse(
      { error: `Comment must be between 1 and ${MAX_BODY_LENGTH} characters` },
      400,
    );
  }

  let requestedParentId: number | null = null;
  if (payload.parentId !== undefined && payload.parentId !== null) {
    if (
      typeof payload.parentId !== "number" ||
      !Number.isSafeInteger(payload.parentId) ||
      payload.parentId <= 0
    ) {
      return jsonResponse({ error: "Invalid parent comment" }, 400);
    }
    requestedParentId = payload.parentId;
  }

  try {
    // Rate limit per IP hash
    const ipHash = await hashClientIp(context.request);
    const now = Date.now();
    const rateLimit = await context.env.PAGE_VIEWS_DB.prepare(
      "SELECT last_posted_at FROM comment_rate_limits WHERE ip_hash = ?1",
    )
      .bind(ipHash)
      .first<{ last_posted_at: number }>();

    if (rateLimit && now - rateLimit.last_posted_at < RATE_LIMIT_MS) {
      const retryAfterSec = Math.ceil(
        (RATE_LIMIT_MS - (now - rateLimit.last_posted_at)) / 1000,
      );
      return jsonResponse(
        { error: "Please wait a moment before posting again", retryAfter: retryAfterSec },
        429,
        { "Retry-After": String(retryAfterSec) },
      );
    }

    // Resolve parent comment (enforce max 1-level nesting)
    let resolvedParentId: number | null = null;
    if (requestedParentId !== null) {
      const parent = await context.env.PAGE_VIEWS_DB.prepare(
        "SELECT id, parent_id FROM comments WHERE id = ?1 AND path = ?2",
      )
        .bind(requestedParentId, path)
        .first<{ id: number; parent_id: number | null }>();

      if (!parent) {
        return jsonResponse({ error: "Parent comment not found" }, 400);
      }
      resolvedParentId = parent.parent_id ?? parent.id;
    }

    const inserted = await context.env.PAGE_VIEWS_DB.prepare(
      `INSERT INTO comments (path, parent_id, author, body)
       VALUES (?1, ?2, ?3, ?4)
       RETURNING id, path, parent_id, author, body, created_at`,
    )
      .bind(path, resolvedParentId, rawAuthor, rawBody)
      .first<CommentRow>();

    if (!inserted) {
      throw new Error("Comment insert did not return a row");
    }

    await context.env.PAGE_VIEWS_DB.prepare(
      `INSERT INTO comment_rate_limits (ip_hash, last_posted_at)
       VALUES (?1, ?2)
       ON CONFLICT(ip_hash) DO UPDATE SET last_posted_at = excluded.last_posted_at`,
    )
      .bind(ipHash, now)
      .run();

    return jsonResponse({ comment: serializeComment(inserted) }, 201);
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "Failed to create comment",
        path,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return jsonResponse({ error: "Unable to post comment" }, 500);
  }
};

const TRACKED_PATH_PREFIXES = [
  "/article/",
  "/blog/",
  "/en/article/",
  "/en/blog/",
] as const;

const jsonHeaders = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};

function jsonResponse(body: object, status = 200) {
  return Response.json(body, { status, headers: jsonHeaders });
}

function isTrackedPath(path: string | null): path is string {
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
  if (method === "POST" && context.request.headers.get("Origin") !== requestURL.origin) {
    return jsonResponse({ error: "Forbidden" }, 403);
  }

  const path = method === "GET"
    ? requestURL.searchParams.get("path")
    : context.request.headers.get("X-Page-Path");
  if (!isTrackedPath(path)) {
    return jsonResponse({ error: "Invalid page path" }, 400);
  }

  try {
    if (method === "GET") {
      const cacheKey = new URL("/api/views", requestURL.origin);
      cacheKey.searchParams.set("path", path);
      const cache = typeof caches === "undefined" ? undefined : caches.default;
      const keyRequest = new Request(cacheKey.toString(), { method: "GET" });
      if (cache) {
        const cached = await cache.match(keyRequest);
        if (cached) return cached;
      }
      const result = await context.env.PAGE_VIEWS_DB.prepare(
        "SELECT views FROM page_views WHERE path = ?1",
      )
        .bind(path)
        .first<{ views: number }>();

      const response = jsonResponse({ views: result?.views ?? 0 });
      response.headers.set("Cache-Control", "public, max-age=0, s-maxage=60");
      if (cache) context.waitUntil(cache.put(keyRequest, response.clone()));
      return response;
    }

    const result = await context.env.PAGE_VIEWS_DB.prepare(
      `INSERT INTO page_views (path, views)
       VALUES (?1, 1)
       ON CONFLICT(path) DO UPDATE SET
         views = page_views.views + 1
       RETURNING views`,
    )
      .bind(path)
      .first<{ views: number }>();

    if (!result) {
      throw new Error("Page view counter did not return a result");
    }

    return jsonResponse({ views: result.views });
  } catch (error) {
    console.error(
      JSON.stringify({
        message: `Failed to ${method === "GET" ? "read" : "update"} page view count`,
        path,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return jsonResponse(
      { error: `Unable to ${method === "GET" ? "read" : "update"} page view count` },
      500,
    );
  }
};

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

interface ClapPayload {
  path?: unknown;
  clapped?: unknown;
}

interface ClapSummaryRow {
  count: number;
  clapped: number | null;
}

function jsonResponse(body: object, status = 200) {
  return Response.json(body, { status, headers: jsonHeaders });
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

async function hashVoter(request: Request): Promise<string> {
  const ip =
    request.headers.get("CF-Connecting-IP") ??
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ??
    "local";
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`mylogs-clap:${ip}`),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

async function getClapSummary(db: D1Database, path: string, voterHash: string) {
  const row = await db
    .prepare(
      `SELECT
         COUNT(*) AS count,
         SUM(CASE WHEN voter_hash = ?2 THEN 1 ELSE 0 END) AS clapped
       FROM page_claps
       WHERE path = ?1`,
    )
    .bind(path, voterHash)
    .first<ClapSummaryRow>();

  return {
    count: Number(row?.count ?? 0),
    clapped: Number(row?.clapped ?? 0) > 0,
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
      const voterHash = await hashVoter(context.request);
      const summary = await getClapSummary(context.env.PAGE_VIEWS_DB, path, voterHash);
      return jsonResponse(summary);
    } catch (error) {
      console.error(
        JSON.stringify({
          message: "Failed to read claps",
          path,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
      return jsonResponse({ error: "Unable to read claps" }, 500);
    }
  }

  if (context.request.headers.get("Origin") !== requestURL.origin) {
    return jsonResponse({ error: "Forbidden" }, 403);
  }

  let payload: ClapPayload;
  try {
    payload = (await context.request.json()) as ClapPayload;
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  const path = typeof payload.path === "string" ? payload.path : null;
  if (!isTrackedPath(path)) {
    return jsonResponse({ error: "Invalid page path" }, 400);
  }

  if (typeof payload.clapped !== "boolean") {
    return jsonResponse({ error: "Invalid clapped value" }, 400);
  }

  try {
    const voterHash = await hashVoter(context.request);

    const writeStatement = payload.clapped
      ? context.env.PAGE_VIEWS_DB.prepare(
        "INSERT OR IGNORE INTO page_claps (path, voter_hash) VALUES (?1, ?2)",
      ).bind(path, voterHash)
      : context.env.PAGE_VIEWS_DB.prepare(
        "DELETE FROM page_claps WHERE path = ?1 AND voter_hash = ?2",
      ).bind(path, voterHash);

    const [, summaryResult] = await context.env.PAGE_VIEWS_DB.batch([
      writeStatement,
      context.env.PAGE_VIEWS_DB.prepare(
        `SELECT COUNT(*) AS count,
                SUM(CASE WHEN voter_hash = ?2 THEN 1 ELSE 0 END) AS clapped
         FROM page_claps WHERE path = ?1`,
      ).bind(path, voterHash),
    ]);
    const row = summaryResult.results?.[0] as ClapSummaryRow | undefined;
    const summary = {
      count: Number(row?.count ?? 0),
      clapped: Number(row?.clapped ?? 0) > 0,
    };
    return jsonResponse(summary);
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "Failed to update claps",
        path,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return jsonResponse({ error: "Unable to update claps" }, 500);
  }
};

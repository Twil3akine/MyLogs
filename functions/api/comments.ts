const TRACKED_PATH_PREFIXES = [
  "/article/",
  "/blog/",
  "/en/article/",
  "/en/blog/",
] as const;

const MAX_AUTHOR_LENGTH = 40;
const MAX_BODY_LENGTH = 1000;
const RATE_LIMIT_MS = 30 * 1000;
const MAX_REQUEST_BODY_BYTES = 8 * 1024;
const FLAG_CONFIDENCE_THRESHOLD = 0.65;
const MODERATION_MODEL = "@cf/google/gemma-4-26b-a4b-it";

const VALID_CATEGORIES = new Set([
  "none",
  "harassment",
  "hate",
  "sexual",
  "violence",
  "spam",
  "privacy",
  "other",
]);

const CATEGORY_LABELS_JA: Record<string, string> = {
  none: "問題なし",
  harassment: "暴言・ハラスメント",
  hate: "差別・ヘイト表現",
  sexual: "性的な内容",
  violence: "暴力・脅迫",
  spam: "スパム・宣伝",
  privacy: "個人情報・プライバシー侵害",
  other: "その他不適切な内容",
};

const jsonHeaders = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};

interface WorkersAiBinding {
  run: (
    model: string,
    input: {
      messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
      max_tokens?: number;
      temperature?: number;
      response_format?: { type: "json_object" };
    },
  ) => Promise<{ response?: string } | unknown>;
}

interface CommentsEnv extends Env {
  AI?: WorkersAiBinding;
  COMMENT_WEBHOOK_URL?: string;
}

interface CommentRow {
  id: number;
  path: string;
  parent_id: number | null;
  author: string;
  body: string;
  created_at: string;
  is_flagged: number;
  flag_category: string;
  flag_confidence: number;
}

interface CommentPayload {
  path?: unknown;
  author?: unknown;
  body?: unknown;
  parentId?: unknown;
  website?: unknown;
}

interface ModerationResult {
  checked: boolean;
  flagged: boolean;
  category: string;
  confidence: number;
  reason: string;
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
    flagged: row.is_flagged === 1,
    flagCategory: row.flag_category || "none",
    flagConfidence: Number(row.flag_confidence ?? 0),
  };
}

function parseLimit(value: string | null): number {
  if (value === null || value.trim() === "") return 100;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 100;
  return Math.max(1, Math.min(200, Math.trunc(parsed)));
}

function buildModerationFromObject(parsed: {
  flagged?: unknown;
  category?: unknown;
  risk_score?: unknown;
  confidence?: unknown;
  reason?: unknown;
}): ModerationResult {
  const scoreSource = parsed.risk_score ?? parsed.confidence;
  const rawRisk =
    typeof scoreSource === "number" && Number.isFinite(scoreSource)
      ? Math.max(0, Math.min(1, scoreSource))
      : typeof scoreSource === "string" && Number.isFinite(Number(scoreSource))
        ? Math.max(0, Math.min(1, Number(scoreSource)))
        : 0;

  const rawCategory =
    typeof parsed.category === "string" && VALID_CATEGORIES.has(parsed.category)
      ? parsed.category
      : "other";

  const isFlagged =
    rawRisk >= FLAG_CONFIDENCE_THRESHOLD ||
    ((parsed.flagged === true || parsed.flagged === "true") &&
      rawRisk >= FLAG_CONFIDENCE_THRESHOLD);
  const category = isFlagged ? (rawCategory === "none" ? "other" : rawCategory) : "none";
  const reason =
    typeof parsed.reason === "string" ? parsed.reason.trim().slice(0, 120) : "";

  return {
    checked: true,
    flagged: isFlagged,
    category,
    confidence: Math.round(rawRisk * 100) / 100,
    reason,
  };
}

function parseModerationResponse(result: unknown): ModerationResult | null {
  if (result === null || result === undefined) return null;

  if (typeof result === "object") {
    const obj = result as Record<string, unknown>;

    if (obj.response && typeof obj.response === "object") {
      return buildModerationFromObject(obj.response as Record<string, unknown>);
    }

    const textCandidate =
      typeof obj.response === "string"
        ? obj.response
        : Array.isArray(obj.choices) &&
            typeof (obj.choices[0] as { message?: { content?: unknown } } | undefined)?.message
              ?.content === "string"
          ? ((obj.choices[0] as { message: { content: string } }).message.content)
          : null;

    if (textCandidate) {
      const jsonMatch = textCandidate.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return buildModerationFromObject(
          JSON.parse(jsonMatch[0]) as Record<string, unknown>,
        );
      }
    }

    if ("flagged" in obj) {
      return buildModerationFromObject(obj);
    }

    return null;
  }

  if (typeof result === "string") {
    const jsonMatch = result.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    return buildModerationFromObject(
      JSON.parse(jsonMatch[0]) as Record<string, unknown>,
    );
  }

  return null;
}

async function moderateComment(
  ai: WorkersAiBinding | undefined,
  author: string,
  body: string,
): Promise<ModerationResult> {
  if (!ai) {
    return {
      checked: false,
      flagged: false,
      category: "none",
      confidence: 0,
      reason: "AIバインディング未設定のためスキップ",
    };
  }

  try {
    const result = await ai.run(MODERATION_MODEL, {
      temperature: 0,
      max_tokens: 1024,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: [
            "あなたは日本語・英語の個人ブログのコメントモデレーション判定器です。",
            "軽い冗談、ネットスラング、建設的な批判や感想（例: ちょっと浅い、暇つぶしになった）は問題なし（risk_score 0.0〜0.4）としてください。",
            "一方、明確な暴言・罵倒（例: ゴミ記事、死ね、勉強しろ等の人格攻撃）、差別・ヘイト、露骨な性的表現、脅迫、スパム・詐欺URL、個人情報晒しは適切に高い risk_score（0.65〜1.0）を付けて flagged: true にしてください。",
            "必ず生のJSONオブジェクト1つだけを返してください（Markdown記法禁止）:",
            '{"flagged": boolean, "category": "none"|"harassment"|"hate"|"sexual"|"violence"|"spam"|"privacy"|"other", "risk_score": 0.0〜1.0の数値(0.0=完全安全, 1.0=確実に不適切), "reason": "自然な日本語で30文字以内の簡潔な理由"}',
          ].join("\n"),
        },
        {
          role: "user",
          content: `Name: ${author || "(anonymous)"}\nComment: ${body}`,
        },
      ],
    });

    const parsed = parseModerationResponse(result);
    if (parsed) return parsed;

    const choice =
      typeof result === "object" &&
      result !== null &&
      "choices" in result &&
      Array.isArray((result as { choices?: unknown }).choices)
        ? ((result as { choices: Array<Record<string, unknown>> }).choices[0] ?? null)
        : null;
    const preview = choice
      ? JSON.stringify({
          finish_reason: choice.finish_reason,
          content: (choice.message as { content?: unknown } | undefined)?.content,
        }).slice(0, 100)
      : (JSON.stringify(result)?.slice(0, 100) ?? "empty");
    return {
      checked: false,
      flagged: false,
      category: "none",
      confidence: 0,
      reason: `応答解析失敗 (${preview})`,
    };
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    console.error(
      JSON.stringify({
        message: "Workers AI moderation failed (failing open)",
        error: errMsg,
      }),
    );
    return {
      checked: false,
      flagged: false,
      category: "none",
      confidence: 0,
      reason: `AI実行エラー (${errMsg.slice(0, 80)})`,
    };
  }
}

async function notifyDiscordWebhook(
  webhookUrl: string,
  origin: string,
  comment: CommentRow,
  moderation: ModerationResult,
) {
  const pageUrl = `${origin}${comment.path}`;
  const authorName = comment.author.trim() || "名無し";
  const preview =
    comment.body.length > 500 ? `${comment.body.slice(0, 500)}…` : comment.body;
  const categoryLabel =
    CATEGORY_LABELS_JA[moderation.category] ?? moderation.category;
  const confidencePercent = `${Math.round(moderation.confidence * 100)}%`;

  const aiSummary = !moderation.checked
    ? `未実施（${moderation.reason}）`
    : moderation.flagged
      ? `⚠️ 要確認：${categoryLabel}（不適切度 ${confidencePercent}）`
      : `✅ 問題なし（不適切度 ${confidencePercent}）`;

  const fields = [
    { name: "記事", value: comment.path, inline: true },
    { name: "名前", value: authorName, inline: true },
    { name: "ID", value: `#${comment.id}`, inline: true },
    { name: "AI診断", value: aiSummary, inline: false },
    ...(moderation.checked && moderation.reason
      ? [{ name: "判定理由", value: moderation.reason, inline: false }]
      : []),
    { name: "本文", value: preview, inline: false },
  ];

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        embeds: [
          {
            title: moderation.flagged
              ? "⚠️ 要確認コメント（デフォルト非表示）"
              : "新しいコメントが投稿されました",
            url: pageUrl,
            color: moderation.flagged ? 0xef4444 : 0x7a99cf,
            fields,
            timestamp: comment.created_at,
          },
        ],
      }),
    });
    if (!res.ok) {
      const errorText = await res.text().catch(() => "");
      console.error(
        JSON.stringify({
          message: "Discord webhook returned non-OK status",
          commentId: comment.id,
          status: res.status,
          body: errorText.slice(0, 300),
        }),
      );
    }
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "Failed to send comment webhook notification",
        commentId: comment.id,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }
}

export const onRequest: PagesFunction<CommentsEnv> = async (context) => {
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

    const limit = parseLimit(requestURL.searchParams.get("limit"));
    const afterIdValue = requestURL.searchParams.get("afterId");
    let afterId: number | null = null;
    if (afterIdValue !== null && afterIdValue !== "") {
      const parsed = Number(afterIdValue);
      if (!Number.isSafeInteger(parsed) || parsed <= 0) {
        return jsonResponse({ error: "Invalid afterId cursor" }, 400);
      }
      afterId = parsed;
    }

    try {
      const { results } = await context.env.PAGE_VIEWS_DB.prepare(
        `SELECT id, path, parent_id, author, body, created_at, is_flagged, flag_category, flag_confidence
         FROM comments
         WHERE path = ?1 AND (?2 IS NULL OR id > ?2)
         ORDER BY created_at ASC, id ASC
         LIMIT ?3`,
      )
        .bind(path, afterId, limit + 1)
        .all<CommentRow>();

      const page = results ?? [];
      const hasMore = page.length > limit;
      const comments = page.slice(0, limit);

      return jsonResponse({
        comments: comments.map(serializeComment),
        hasMore,
        nextAfterId: hasMore ? comments[comments.length - 1]?.id ?? null : null,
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

  const contentLength = Number(context.request.headers.get("Content-Length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BODY_BYTES) {
    return jsonResponse({ error: "Payload too large" }, 413);
  }

  let payload: CommentPayload;
  try {
    const body = await context.request.arrayBuffer();
    if (body.byteLength > MAX_REQUEST_BODY_BYTES) {
      return jsonResponse({ error: "Payload too large" }, 413);
    }
    payload = JSON.parse(new TextDecoder().decode(body)) as CommentPayload;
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
    // Resolve parent comment if provided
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

    const rateLimit = await context.env.PAGE_VIEWS_DB.prepare(
      `INSERT INTO comment_rate_limits (ip_hash, last_posted_at) VALUES (?1, ?2)
       ON CONFLICT(ip_hash) DO UPDATE SET last_posted_at = excluded.last_posted_at
       WHERE excluded.last_posted_at - comment_rate_limits.last_posted_at >= ?3`,
    ).bind(ipHash, now, RATE_LIMIT_MS).run();

    if (rateLimit.meta.changes === 0) {
      const previous = await context.env.PAGE_VIEWS_DB.prepare(
        "SELECT last_posted_at FROM comment_rate_limits WHERE ip_hash = ?1",
      ).bind(ipHash).first<{ last_posted_at: number }>();
      const retryAfterSec = Math.max(1, Math.ceil(
        (RATE_LIMIT_MS - (now - (previous?.last_posted_at ?? now))) / 1000,
      ));
      return jsonResponse(
        { error: "Please wait a moment before posting again", retryAfter: retryAfterSec },
        429,
        { "Retry-After": String(retryAfterSec) },
      );
    }

    // Run Cloudflare Workers AI moderation (fails open if unavailable)
    const moderation = await moderateComment(context.env.AI, rawAuthor, rawBody);

    const inserted = await context.env.PAGE_VIEWS_DB.prepare(
      `INSERT INTO comments (path, parent_id, author, body, is_flagged, flag_category, flag_confidence)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
       RETURNING id, path, parent_id, author, body, created_at, is_flagged, flag_category, flag_confidence`,
    )
      .bind(
        path,
        resolvedParentId,
        rawAuthor,
        rawBody,
        moderation.flagged ? 1 : 0,
        moderation.category,
        moderation.confidence,
      )
      .first<CommentRow>();

    if (!inserted) {
      throw new Error("Comment insert did not return a row");
    }

    context.waitUntil(context.env.PAGE_VIEWS_DB.prepare(
      "DELETE FROM comment_rate_limits WHERE last_posted_at < ?1",
    ).bind(now - 24 * 60 * 60 * 1000).run());

    const webhookUrl = context.env.COMMENT_WEBHOOK_URL?.trim();
    if (webhookUrl) {
      context.waitUntil(
        notifyDiscordWebhook(webhookUrl, requestURL.origin, inserted, moderation),
      );
    }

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

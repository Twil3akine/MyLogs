<script lang="ts">
  interface CommentItem {
    id: number;
    parentId: number | null;
    author: string;
    body: string;
    createdAt: string;
    flagged?: boolean;
    flagCategory?: string;
    flagConfidence?: number;
  }

  type BodyPart =
    | { type: "text"; value: string }
    | { type: "anchor"; num: number; raw: string };

  interface Props {
    path: string;
    lang?: "ja" | "en";
  }

  const MAX_AUTHOR_LENGTH = 40;
  const MAX_BODY_LENGTH = 1000;

  let { path, lang = "ja" }: Props = $props();

  const copy = $derived(
    lang === "en"
      ? {
          heading: "Comments",
          anonymous: "Anonymous",
          loading: "Loading comments...",
          loadMore: "Load more",
          loadingMore: "Loading...",
          empty: "No comments yet. Be the first to leave one.",
          unavailable: "Comments are available when running with Cloudflare Pages Functions.",
          loadError: "Failed to load comments.",
          reply: "Reply",
          nameLabel: "Name (optional)",
          namePlaceholder: "Anonymous",
          bodyLabel: "Comment",
          bodyPlaceholder: "Write a comment... (You can quote with >>1)",
          submit: "Post comment",
          submitting: "Posting...",
          bodyRequired: "Please enter a comment.",
          rateLimited: (sec?: number) =>
            sec
              ? `Please wait ${sec}s before posting again.`
              : "Please wait a moment before posting again.",
          postError: "Failed to post comment. Please try again.",
          flaggedNotice: (category: string, pct: number) =>
            `Hidden by AI check (${category}${pct > 0 ? ` · Risk ${pct}%` : ""})`,
          showComment: "Show",
          hideComment: "Hide",
          categories: {
            harassment: "Harassment",
            hate: "Hate speech",
            sexual: "Sexual content",
            violence: "Violence / Threats",
            spam: "Spam",
            privacy: "Personal info",
            other: "Potentially inappropriate",
          } as Record<string, string>,
        }
      : {
          heading: "コメント",
          anonymous: "名無し",
          loading: "コメントを読み込み中...",
          loadMore: "もっと見る",
          loadingMore: "読み込み中...",
          empty: "まだコメントはありません。",
          unavailable: "コメント機能は Cloudflare Pages 環境（または dev:pages）で動作します。",
          loadError: "コメントの読み込みに失敗しました。",
          reply: "返信",
          nameLabel: "名前（任意）",
          namePlaceholder: "名無し",
          bodyLabel: "コメント",
          bodyPlaceholder: "コメントを書く...（>>1 のように番号指定で返信できます）",
          submit: "書き込む",
          submitting: "投稿中...",
          bodyRequired: "コメントを入力してください。",
          rateLimited: (sec?: number) =>
            sec
              ? `連続投稿を防ぐため、あと ${sec} 秒お待ちください。`
              : "連続投稿を防ぐため、少し時間を空けてから再度お試しください。",
          postError: "コメントの投稿に失敗しました。時間をおいてお試しください。",
          flaggedNotice: (category: string, pct: number) =>
            `不適切な内容の可能性があるため非表示にしています（${category}${pct > 0 ? ` / 不適切度 ${pct}%` : ""}）`,
          showComment: "表示する",
          hideComment: "隠す",
          categories: {
            harassment: "暴言・ハラスメント",
            hate: "差別・ヘイト表現",
            sexual: "性的な内容",
            violence: "暴力・脅迫",
            spam: "スパム・宣伝",
            privacy: "個人情報",
            other: "その他不適切な内容",
          } as Record<string, string>,
        },
  );

  let comments = $state<CommentItem[]>([]);
  let hasMore = $state(false);
  let nextAfterId = $state<string | number | null>(null);
  let loadingMore = $state(false);
  let paginationError = $state("");
  let loading = $state(true);
  let unavailable = $state(false);
  let loadError = $state("");

  let author = $state("");
  let body = $state("");
  let website = $state("");
  let submitting = $state(false);
  let formError = $state("");
  let highlightedNum = $state<number | null>(null);
  let revealedIds = $state<Record<number, boolean>>({});
  let textareaEl = $state<HTMLTextAreaElement | null>(null);

  function toggleReveal(id: number) {
    revealedIds = { ...revealedIds, [id]: !revealedIds[id] };
  }

  function categoryLabel(category?: string) {
    if (!category || category === "none") return copy.categories.other;
    return copy.categories[category] ?? copy.categories.other;
  }

  let highlightTimer: number | undefined;

  function displayName(name: string) {
    return name.trim() || copy.anonymous;
  }

  function formatDate(iso: string) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return new Intl.DateTimeFormat(lang === "en" ? "en-US" : "ja-JP", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  }

  function parseBodyParts(text: string): BodyPart[] {
    const parts: BodyPart[] = [];
    const regex = />>(\d{1,5})/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: "text", value: text.slice(lastIndex, match.index) });
      }
      parts.push({
        type: "anchor",
        num: Number(match[1]),
        raw: match[0],
      });
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < text.length) {
      parts.push({ type: "text", value: text.slice(lastIndex) });
    }

    return parts;
  }

  function jumpToComment(event: MouseEvent, num: number) {
    const target = document.getElementById(`comment-${num}`);
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    highlightedNum = num;
    window.clearTimeout(highlightTimer);
    highlightTimer = window.setTimeout(() => {
      if (highlightedNum === num) highlightedNum = null;
    }, 1800);
  }

  function quoteComment(num: number) {
    const prefix = `>>${num}\n`;
    if (!body.startsWith(prefix)) {
      body = body.trim().length > 0 ? `${prefix}${body}` : prefix;
    }
    textareaEl?.focus();
    textareaEl?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  $effect(() => {
    const currentPath = path;
    let cancelled = false;

    async function fetchComments() {
      loading = true;
      unavailable = false;
      loadError = "";
      try {
        const query = new URLSearchParams({ path: currentPath, limit: "100" });
        const res = await fetch(`/api/comments?${query}`, { method: "GET" });
        if (res.status === 404) {
          if (!cancelled) unavailable = true;
          return;
        }
        if (!res.ok) {
          throw new Error(`Status ${res.status}`);
        }
        const data = (await res.json()) as {
          comments?: CommentItem[];
          hasMore?: boolean;
          nextAfterId?: string | number | null;
        };
        if (!cancelled) {
          comments = Array.isArray(data.comments) ? data.comments : [];
          hasMore = data.hasMore === true;
          nextAfterId = data.nextAfterId ?? null;
        }
      } catch {
        if (!cancelled) {
          loadError = copy.loadError;
        }
      } finally {
        if (!cancelled) {
          loading = false;
        }
      }
    }

    fetchComments();

    return () => {
      cancelled = true;
      window.clearTimeout(highlightTimer);
    };
  });

  async function loadMoreComments() {
    if (loadingMore || !hasMore || nextAfterId == null) return;
    loadingMore = true;
    paginationError = "";
    try {
      const query = new URLSearchParams({
        path,
        limit: "100",
        afterId: String(nextAfterId),
      });
      const res = await fetch(`/api/comments?${query}`);
      if (!res.ok) throw new Error(`Status ${res.status}`);
      const data = (await res.json()) as {
        comments?: CommentItem[];
        hasMore?: boolean;
        nextAfterId?: string | number | null;
      };
      const seen = new Set(comments.map((comment) => comment.id));
      comments = [
        ...comments,
        ...(Array.isArray(data.comments) ? data.comments.filter((comment) => !seen.has(comment.id)) : []),
      ];
      hasMore = data.hasMore === true;
      nextAfterId = data.nextAfterId ?? null;
    } catch {
      paginationError = copy.loadError;
    } finally {
      loadingMore = false;
    }
  }

  async function submitComment(event: SubmitEvent) {
    event.preventDefault();

    const currentAuthor = author.trim();
    const currentBody = body.trim();

    if (!currentBody) {
      formError = copy.bodyRequired;
      return;
    }

    submitting = true;
    formError = "";

    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path,
          author: currentAuthor,
          body: currentBody,
          parentId: null,
          website,
        }),
      });

      if (res.status === 429) {
        const data = (await res.json().catch(() => ({}))) as { retryAfter?: number };
        formError = copy.rateLimited(data.retryAfter);
        return;
      }

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        formError = data.error || copy.postError;
        return;
      }

      const data = (await res.json()) as { comment?: CommentItem };
      if (data.comment) {
        comments = [...comments, data.comment];
      }

      body = "";
      website = "";
    } catch {
      formError = copy.postError;
    } finally {
      submitting = false;
    }
  }
</script>

<section class="comments-section" aria-labelledby="comments-heading">
  <h2 id="comments-heading" class="comments-heading">
    {copy.heading}
    {#if !loading && !unavailable}
      <span class="comments-count">({comments.length})</span>
    {/if}
  </h2>

  {#if loading}
    <p class="comments-status">{copy.loading}</p>
  {:else if unavailable}
    <p class="comments-status">{copy.unavailable}</p>
  {:else}
    {#if loadError}
      <p class="comments-error" role="alert">{loadError}</p>
    {:else if comments.length === 0}
      <p class="comments-status">{copy.empty}</p>
    {:else}
      <ol class="comment-list">
        {#each comments as comment, index (comment.id)}
          {@const num = index + 1}
          {@const parts = parseBodyParts(comment.body)}
          {@const isFlagged = Boolean(comment.flagged)}
          {@const isRevealed = Boolean(revealedIds[comment.id])}
          {@const confidencePct = Math.round((comment.flagConfidence ?? 0) * 100)}
          <li
            id={`comment-${num}`}
            class="comment-item"
            class:highlighted={highlightedNum === num}
            class:flagged={isFlagged}
          >
            <div class="comment-meta">
              <span class="comment-num">{num}:</span>
              <span class="comment-author">{displayName(comment.author)}</span>
              <time class="comment-date" datetime={comment.createdAt}>
                {formatDate(comment.createdAt)}
              </time>
              <button
                type="button"
                class="comment-reply-btn"
                onclick={() => quoteComment(num)}
              >
                {copy.reply}
              </button>
            </div>
            {#if isFlagged}
              <div class="comment-flagged-bar">
                <span class="comment-flagged-text">
                  ⚠️ {copy.flaggedNotice(categoryLabel(comment.flagCategory), confidencePct)}
                </span>
                <button
                  type="button"
                  class="comment-reveal-btn"
                  onclick={() => toggleReveal(comment.id)}
                >
                  {isRevealed ? copy.hideComment : copy.showComment}
                </button>
              </div>
            {/if}
            {#if !isFlagged || isRevealed}
              <p class="comment-body">
                {#each parts as part}
                  {#if part.type === "anchor"}
                    <a
                      href={`#comment-${part.num}`}
                      class="comment-anchor"
                      onclick={(e) => jumpToComment(e, part.num)}
                    >
                      {part.raw}
                    </a>
                  {:else}
                    {part.value}
                  {/if}
                {/each}
              </p>
            {/if}
          </li>
        {/each}
      </ol>
    {/if}

    {#if hasMore}
      <div class="comments-pagination">
        {#if paginationError}<p class="comments-error" role="alert">{paginationError}</p>{/if}
        <button type="button" class="comment-load-more" onclick={loadMoreComments} disabled={loadingMore}>
          {loadingMore ? copy.loadingMore : copy.loadMore}
        </button>
      </div>
    {/if}

    <form class="comment-form" onsubmit={submitComment}>
      <div class="comment-honeypot" aria-hidden="true">
        <label>
          Website
          <input
            type="text"
            name="website"
            tabindex="-1"
            autocomplete="off"
            bind:value={website}
          />
        </label>
      </div>

      <label class="comment-field">
        <span class="comment-label">{copy.nameLabel}</span>
        <input
          type="text"
          class="comment-input"
          maxlength={MAX_AUTHOR_LENGTH}
          placeholder={copy.namePlaceholder}
          bind:value={author}
        />
      </label>

      <label class="comment-field">
        <span class="comment-label">{copy.bodyLabel}</span>
        <textarea
          bind:this={textareaEl}
          class="comment-textarea"
          rows="4"
          maxlength={MAX_BODY_LENGTH}
          required
          placeholder={copy.bodyPlaceholder}
          bind:value={body}
        ></textarea>
      </label>

      {#if formError}
        <p class="comments-error" role="alert">{formError}</p>
      {/if}

      <div class="comment-form-footer">
        <span class="comment-char-count">
          {body.length} / {MAX_BODY_LENGTH}
        </span>
        <button type="submit" class="comment-submit post-action" aria-busy={submitting} disabled={submitting}>
          {submitting ? copy.submitting : copy.submit}
        </button>
      </div>
    </form>
  {/if}
</section>

<style>
  .comments-section {
    margin-top: 3rem;
    padding-top: 2rem;
    border-top: 1px solid var(--theme-border);
  }

  .comments-heading {
    margin: 0 0 1.25rem;
    font-size: var(--font-size-section-title);
    line-height: 1.3;
  }

  .comments-count {
    font-family: var(--theme-font-mono);
    font-size: 0.9em;
    font-weight: 400;
    opacity: 0.65;
  }

  .comments-status {
    margin: 0 0 1.5rem;
    font-size: var(--font-size-small);
    opacity: 0.7;
  }

  .comments-error {
    margin: 0.5rem 0;
    padding: 0.55rem 0.75rem;
    border: 1px solid var(--theme-danger);
    border-radius: 6px;
    background: var(--theme-danger-bg);
    color: var(--theme-danger);
    font-size: var(--font-size-small);
  }

  .comment-list {
    list-style: none;
    margin: 0 0 1.75rem;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  .comment-item {
    padding: 0.75rem 0.9rem;
    border: 1px solid var(--theme-border);
    border-radius: var(--radius);
    background: var(--theme-bg);
    transition: background-color var(--transition), border-color var(--transition);
  }

  .comment-item.highlighted {
    border-color: var(--theme-accent);
    background: var(--theme-accent-bg);
  }

  .comment-item.flagged {
    border-color: color-mix(in srgb, var(--theme-warning), transparent 55%);
  }

  .comment-flagged-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.45rem 0.65rem;
    border-radius: 6px;
    background: var(--theme-warning-bg);
    font-size: 0.8rem;
  }

  .comment-flagged-bar + .comment-body {
    margin-top: 0.6rem;
  }

  .comment-flagged-text {
    color: var(--theme-text);
    opacity: 0.85;
  }

  .comment-reveal-btn {
    padding: 0.2rem 0.55rem;
    border: 1px solid var(--theme-border);
    border-radius: 5px;
    background: var(--theme-bg);
    color: var(--theme-text);
    font-size: 0.76rem;
    font-weight: 600;
    cursor: pointer;
    transition: border-color var(--transition), color var(--transition);
  }

  .comment-reveal-btn:hover {
    border-color: var(--theme-accent);
    color: var(--theme-accent);
  }

  .comment-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.25rem 0.6rem;
    margin-bottom: 0.4rem;
    font-size: 0.85rem;
  }

  .comment-num {
    font-family: var(--theme-font-mono);
    font-weight: 700;
    color: var(--theme-accent);
  }

  .comment-author {
    font-weight: 700;
  }

  .comment-date {
    font-family: var(--theme-font-mono);
    font-size: 0.78rem;
    opacity: 0.6;
  }

  .comment-reply-btn {
    margin-left: auto;
    padding: 0.1rem 0.45rem;
    border: none;
    border-radius: 4px;
    background: transparent;
    color: var(--theme-text);
    opacity: 0.6;
    font-size: 0.78rem;
    cursor: pointer;
    transition:
      opacity var(--transition),
      color var(--transition),
      background-color var(--transition);
  }

  .comment-reply-btn:hover {
    opacity: 1;
    color: var(--theme-accent);
    background: var(--theme-accent-bg);
  }

  .comment-body {
    margin: 0;
    font-size: var(--font-size-body);
    line-height: 1.7;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .comment-anchor {
    color: var(--theme-accent);
    font-family: var(--theme-font-mono);
    font-weight: 600;
    text-decoration: underline transparent;
    transition: text-decoration-color var(--transition);
  }

  .comment-anchor:hover {
    text-decoration-color: currentColor;
  }

  .comment-form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding: 1.15rem;
    border: 1px solid var(--theme-border);
    border-radius: var(--radius);
    background: color-mix(in srgb, var(--theme-bg), var(--theme-text) 2%);
  }

  .comment-field {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .comment-label {
    font-size: 0.82rem;
    font-weight: 600;
    opacity: 0.8;
  }

  .comment-input,
  .comment-textarea {
    width: 100%;
    box-sizing: border-box;
    padding: 0.6rem 0.75rem;
    border: 1px solid var(--theme-border);
    border-radius: 6px;
    background: var(--theme-bg);
    color: var(--theme-text);
    font-family: inherit;
    font-size: 0.92rem;
    line-height: 1.6;
    transition: border-color var(--transition);
  }

  .comment-input:focus,
  .comment-textarea:focus {
    outline: none;
    border-color: var(--theme-accent);
  }

  .comment-textarea {
    resize: vertical;
    min-height: 4.5rem;
  }

  .comment-form-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .comment-char-count {
    font-family: var(--theme-font-mono);
    font-size: 0.78rem;
    opacity: 0.6;
  }

  .comment-submit {
    border-radius: 6px;
  }

  .comment-load-more {
    padding: 0.55rem 1.1rem;
    border: 1px solid var(--theme-border);
    border-radius: 6px;
    background: var(--theme-bg);
    color: var(--theme-text);
    font-family: inherit;
    font-size: 0.88rem;
    font-weight: 600;
    cursor: pointer;
    transition:
      border-color var(--transition),
      background-color var(--transition),
      opacity var(--transition);
  }

  .comment-load-more:hover:not(:disabled) {
    border-color: var(--theme-accent);
    background: var(--theme-accent-bg);
  }

  .comment-load-more:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .comment-honeypot {
    position: absolute;
    left: -9999px;
    width: 1px;
    height: 1px;
    overflow: hidden;
  }
</style>

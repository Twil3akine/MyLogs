<script lang="ts">
  interface CommentItem {
    id: number;
    parentId: number | null;
    author: string;
    body: string;
    createdAt: string;
  }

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
          empty: "No comments yet. Be the first to leave one.",
          unavailable: "Comments are available when running with Cloudflare Pages Functions.",
          loadError: "Failed to load comments.",
          reply: "Reply",
          cancel: "Cancel",
          replyingTo: (name: string) => `Replying to ${name}`,
          nameLabel: "Name (optional)",
          namePlaceholder: "Anonymous",
          bodyLabel: "Comment",
          bodyPlaceholder: "Write a comment...",
          replyPlaceholder: "Write a reply...",
          submit: "Post comment",
          submitReply: "Post reply",
          submitting: "Posting...",
          bodyRequired: "Please enter a comment.",
          rateLimited: (sec?: number) =>
            sec
              ? `Please wait ${sec}s before posting again.`
              : "Please wait a moment before posting again.",
          postError: "Failed to post comment. Please try again.",
        }
      : {
          heading: "コメント",
          anonymous: "匿名",
          loading: "コメントを読み込み中...",
          empty: "まだコメントはありません。",
          unavailable: "コメント機能は Cloudflare Pages 環境（または dev:pages）で動作します。",
          loadError: "コメントの読み込みに失敗しました。",
          reply: "返信",
          cancel: "キャンセル",
          replyingTo: (name: string) => `${name} への返信`,
          nameLabel: "名前（任意）",
          namePlaceholder: "匿名",
          bodyLabel: "コメント",
          bodyPlaceholder: "コメントを書く...",
          replyPlaceholder: "返信を書く...",
          submit: "コメントを投稿",
          submitReply: "返信を投稿",
          submitting: "投稿中...",
          bodyRequired: "コメントを入力してください。",
          rateLimited: (sec?: number) =>
            sec
              ? `連続投稿を防ぐため、あと ${sec} 秒お待ちください。`
              : "連続投稿を防ぐため、少し時間を空けてから再度お試しください。",
          postError: "コメントの投稿に失敗しました。時間をおいてお試しください。",
        },
  );

  let comments = $state<CommentItem[]>([]);
  let loading = $state(true);
  let unavailable = $state(false);
  let loadError = $state("");

  // Main form state
  let author = $state("");
  let body = $state("");
  let website = $state("");
  let submitting = $state(false);
  let formError = $state("");

  // Inline reply state
  let replyTargetId = $state<number | null>(null);
  let replyTargetName = $state("");
  let replyAuthor = $state("");
  let replyBody = $state("");
  let replyWebsite = $state("");
  let replySubmitting = $state(false);
  let replyError = $state("");

  const topLevelComments = $derived(comments.filter((c) => c.parentId === null));

  const repliesByParent = $derived.by(() => {
    const map = new Map<number, CommentItem[]>();
    for (const item of comments) {
      if (item.parentId !== null) {
        const list = map.get(item.parentId) ?? [];
        list.push(item);
        map.set(item.parentId, list);
      }
    }
    return map;
  });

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

  $effect(() => {
    const currentPath = path;
    let cancelled = false;

    async function fetchComments() {
      loading = true;
      unavailable = false;
      loadError = "";
      try {
        const res = await fetch(
          `/api/comments?path=${encodeURIComponent(currentPath)}`,
          { method: "GET" },
        );
        if (res.status === 404) {
          if (!cancelled) unavailable = true;
          return;
        }
        if (!res.ok) {
          throw new Error(`Status ${res.status}`);
        }
        const data = (await res.json()) as { comments?: CommentItem[] };
        if (!cancelled) {
          comments = Array.isArray(data.comments) ? data.comments : [];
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
    };
  });

  function openReply(parent: CommentItem) {
    if (replyTargetId === parent.id) {
      closeReply();
      return;
    }
    replyTargetId = parent.id;
    replyTargetName = displayName(parent.author);
    replyBody = "";
    replyError = "";
    if (!replyAuthor && author) {
      replyAuthor = author;
    }
  }

  function closeReply() {
    replyTargetId = null;
    replyTargetName = "";
    replyBody = "";
    replyError = "";
  }

  async function submitComment(event: SubmitEvent, parentId: number | null) {
    event.preventDefault();

    const isReply = parentId !== null;
    const currentAuthor = (isReply ? replyAuthor : author).trim();
    const currentBody = (isReply ? replyBody : body).trim();
    const currentWebsite = isReply ? replyWebsite : website;

    if (!currentBody) {
      if (isReply) replyError = copy.bodyRequired;
      else formError = copy.bodyRequired;
      return;
    }

    if (isReply) {
      replySubmitting = true;
      replyError = "";
    } else {
      submitting = true;
      formError = "";
    }

    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path,
          author: currentAuthor,
          body: currentBody,
          parentId,
          website: currentWebsite,
        }),
      });

      if (res.status === 429) {
        const data = (await res.json().catch(() => ({}))) as { retryAfter?: number };
        const msg = copy.rateLimited(data.retryAfter);
        if (isReply) replyError = msg;
        else formError = msg;
        return;
      }

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        const msg = data.error || copy.postError;
        if (isReply) replyError = msg;
        else formError = msg;
        return;
      }

      const data = (await res.json()) as { comment?: CommentItem };
      if (data.comment) {
        comments = [...comments, data.comment];
      }

      if (isReply) {
        if (currentAuthor && !author) author = currentAuthor;
        closeReply();
      } else {
        body = "";
        website = "";
      }
    } catch {
      if (isReply) replyError = copy.postError;
      else formError = copy.postError;
    } finally {
      if (isReply) replySubmitting = false;
      else submitting = false;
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
    {:else if topLevelComments.length === 0}
      <p class="comments-status">{copy.empty}</p>
    {:else}
      <ol class="comment-list">
        {#each topLevelComments as comment (comment.id)}
          {@const replies = repliesByParent.get(comment.id) ?? []}
          <li class="comment-thread">
            <article class="comment-item">
              <div class="comment-meta">
                <span class="comment-author">{displayName(comment.author)}</span>
                <time class="comment-date" datetime={comment.createdAt}>
                  {formatDate(comment.createdAt)}
                </time>
              </div>
              <p class="comment-body">{comment.body}</p>
              <div class="comment-actions">
                <button
                  type="button"
                  class="comment-reply-btn"
                  onclick={() => openReply(comment)}
                >
                  {replyTargetId === comment.id ? copy.cancel : copy.reply}
                </button>
              </div>
            </article>

            {#if replies.length > 0}
              <ol class="reply-list">
                {#each replies as reply (reply.id)}
                  <li class="reply-item">
                    <div class="comment-meta">
                      <span class="comment-author">{displayName(reply.author)}</span>
                      <time class="comment-date" datetime={reply.createdAt}>
                        {formatDate(reply.createdAt)}
                      </time>
                    </div>
                    <p class="comment-body">{reply.body}</p>
                  </li>
                {/each}
              </ol>
            {/if}

            {#if replyTargetId === comment.id}
              <form
                class="comment-form comment-reply-form"
                onsubmit={(e) => submitComment(e, comment.id)}
              >
                <div class="reply-form-header">
                  <span>{copy.replyingTo(replyTargetName)}</span>
                  <button
                    type="button"
                    class="reply-cancel-btn"
                    onclick={closeReply}
                  >
                    {copy.cancel}
                  </button>
                </div>

                <div class="comment-honeypot" aria-hidden="true">
                  <label>
                    Website
                    <input
                      type="text"
                      name="website"
                      tabindex="-1"
                      autocomplete="off"
                      bind:value={replyWebsite}
                    />
                  </label>
                </div>

                <input
                  type="text"
                  class="comment-input"
                  maxlength={MAX_AUTHOR_LENGTH}
                  placeholder={copy.namePlaceholder}
                  aria-label={copy.nameLabel}
                  bind:value={replyAuthor}
                />

                <textarea
                  class="comment-textarea"
                  rows="3"
                  maxlength={MAX_BODY_LENGTH}
                  required
                  placeholder={copy.replyPlaceholder}
                  aria-label={copy.bodyLabel}
                  bind:value={replyBody}
                ></textarea>

                {#if replyError}
                  <p class="comments-error" role="alert">{replyError}</p>
                {/if}

                <div class="comment-form-footer">
                  <span class="comment-char-count">
                    {replyBody.length} / {MAX_BODY_LENGTH}
                  </span>
                  <button
                    type="submit"
                    class="comment-submit"
                    disabled={replySubmitting}
                  >
                    {replySubmitting ? copy.submitting : copy.submitReply}
                  </button>
                </div>
              </form>
            {/if}
          </li>
        {/each}
      </ol>
    {/if}

    <form class="comment-form" onsubmit={(e) => submitComment(e, null)}>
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
        <button type="submit" class="comment-submit" disabled={submitting}>
          {submitting ? copy.submitting : copy.submit}
        </button>
      </div>
    </form>
  {/if}
</section>

<style>
  .comments-section {
    margin-top: 3.5rem;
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
    margin: 0 0 2rem;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .comment-thread {
    padding-bottom: 1.25rem;
    border-bottom: 1px solid var(--theme-border);
  }

  .comment-thread:last-child {
    padding-bottom: 0;
    border-bottom: none;
  }

  .comment-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.25rem 0.75rem;
    margin-bottom: 0.35rem;
  }

  .comment-author {
    font-weight: 700;
    font-size: 0.95rem;
  }

  .comment-date {
    font-family: var(--theme-font-mono);
    font-size: 0.8rem;
    opacity: 0.6;
  }

  .comment-body {
    margin: 0;
    font-size: var(--font-size-body);
    line-height: 1.7;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .comment-actions {
    margin-top: 0.4rem;
  }

  .comment-reply-btn,
  .reply-cancel-btn {
    padding: 0.15rem 0.45rem;
    border: none;
    border-radius: 4px;
    background: transparent;
    color: var(--theme-text);
    opacity: 0.65;
    font-size: 0.8rem;
    cursor: pointer;
    transition: opacity 0.15s ease, color 0.15s ease, background-color 0.15s ease;
  }

  .comment-reply-btn:hover,
  .reply-cancel-btn:hover {
    opacity: 1;
    color: var(--theme-accent);
    background: var(--theme-accent-bg);
  }

  .reply-list {
    list-style: none;
    margin: 0.85rem 0 0 0.75rem;
    padding: 0 0 0 1rem;
    border-left: 2px solid var(--theme-border);
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  .comment-form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding: 1.15rem;
    border: 1px solid var(--theme-border);
    border-radius: 8px;
    background: color-mix(in srgb, var(--theme-bg), var(--theme-text) 2%);
  }

  .comment-reply-form {
    margin: 0.85rem 0 0 0.75rem;
  }

  .reply-form-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 0.82rem;
    opacity: 0.8;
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
    transition: border-color 0.15s ease;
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
    padding: 0.55rem 1.1rem;
    border: 1px solid var(--theme-accent);
    border-radius: 6px;
    background: var(--theme-accent);
    color: #ffffff;
    font-family: inherit;
    font-size: 0.88rem;
    font-weight: 600;
    cursor: pointer;
    transition: opacity 0.15s ease;
  }

  .comment-submit:hover:not(:disabled) {
    opacity: 0.9;
  }

  .comment-submit:disabled {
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

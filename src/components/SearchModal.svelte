<script lang="ts">
  interface PagefindResultData {
    url: string;
    meta?: { title?: string };
    excerpt?: string;
  }

  interface PagefindSearchResult {
    id: string;
    data: () => Promise<PagefindResultData>;
  }

  interface PagefindModule {
    init?: () => Promise<void>;
    search: (query: string) => Promise<{ results: PagefindSearchResult[] }>;
  }

  interface Props {
    lang?: "ja" | "en";
  }

  let { lang = "ja" }: Props = $props();

  const copy = $derived(
    lang === "en"
      ? {
          openLabel: "Search (⌘K)",
          placeholder: "Search articles & blog...",
          emptyPrompt: "Type to search articles and blog posts.",
          noResults: "No matching posts found.",
          unavailable: "Search index is generated on build (run bun run build or bun run dev:pages).",
          close: "Close",
        }
      : {
          openLabel: "検索 (⌘K)",
          placeholder: "記事やブログを検索...",
          emptyPrompt: "キーワードを入力して記事やブログを検索できます。",
          noResults: "一致する記事が見つかりませんでした。",
          unavailable: "検索インデックスはビルド後に利用できます（bun run build / dev:pages）。",
          close: "閉じる",
        },
  );

  let dialogEl = $state<HTMLDialogElement | null>(null);
  let inputEl = $state<HTMLInputElement | null>(null);
  let query = $state("");
  let results = $state<PagefindResultData[]>([]);
  let searching = $state(false);
  let unavailable = $state(false);
  let activeIndex = $state(0);

  let pagefindModule: PagefindModule | null = null;
  let debounceTimer: number | undefined;
  let searchSeq = 0;

  async function ensurePagefind(): Promise<PagefindModule | null> {
    if (pagefindModule) return pagefindModule;
    try {
      const modulePath = "/pagefind/pagefind.js";
      const mod = (await import(/* @vite-ignore */ modulePath)) as PagefindModule;
      if (typeof mod.init === "function") {
        await mod.init();
      }
      pagefindModule = mod;
      unavailable = false;
      return mod;
    } catch {
      unavailable = true;
      return null;
    }
  }

  function openModal() {
    if (!dialogEl || dialogEl.open) return;
    dialogEl.showModal();
    ensurePagefind();
    requestAnimationFrame(() => {
      inputEl?.focus();
    });
  }

  function closeModal() {
    if (dialogEl?.open) {
      dialogEl.close();
    }
  }

  function handleBackdropClick(event: MouseEvent) {
    if (event.target === dialogEl) {
      closeModal();
    }
  }

  async function runSearch(value: string) {
    const trimmed = value.trim();
    const currentSeq = ++searchSeq;

    if (!trimmed) {
      results = [];
      activeIndex = 0;
      searching = false;
      return;
    }

    searching = true;
    const pf = await ensurePagefind();
    if (!pf || currentSeq !== searchSeq) {
      if (currentSeq === searchSeq) searching = false;
      return;
    }

    try {
      const response = await pf.search(trimmed);
      const topResults = response.results.slice(0, 8);
      const loaded = await Promise.all(topResults.map((item) => item.data()));
      if (currentSeq === searchSeq) {
        results = loaded;
        activeIndex = 0;
      }
    } catch {
      if (currentSeq === searchSeq) {
        results = [];
      }
    } finally {
      if (currentSeq === searchSeq) {
        searching = false;
      }
    }
  }

  function handleInput() {
    window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      runSearch(query);
    }, 120);
  }

  function handleInputKeydown(event: KeyboardEvent) {
    if (results.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      activeIndex = (activeIndex + 1) % results.length;
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      activeIndex = (activeIndex - 1 + results.length) % results.length;
    } else if (event.key === "Enter") {
      const selected = results[activeIndex];
      if (selected?.url) {
        event.preventDefault();
        closeModal();
        window.location.href = selected.url;
      }
    }
  }

  $effect(() => {
    const onGlobalKeydown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (dialogEl?.open) {
          closeModal();
        } else {
          openModal();
        }
      }
    };

    window.addEventListener("keydown", onGlobalKeydown);
    return () => {
      window.removeEventListener("keydown", onGlobalKeydown);
      window.clearTimeout(debounceTimer);
    };
  });
</script>

<button
  type="button"
  class="search-trigger"
  aria-label={copy.openLabel}
  title={copy.openLabel}
  onclick={openModal}
>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
</button>

<dialog
  bind:this={dialogEl}
  class="search-dialog"
  aria-label={copy.openLabel}
  onclick={handleBackdropClick}
>
  <div class="search-panel">
    <div class="search-input-row">
      <svg
        class="search-input-icon"
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>

      <input
        bind:this={inputEl}
        type="search"
        class="search-input"
        placeholder={copy.placeholder}
        bind:value={query}
        oninput={handleInput}
        onkeydown={handleInputKeydown}
      />

      <button
        type="button"
        class="search-close-btn"
        aria-label={copy.close}
        onclick={closeModal}
      >
        ESC
      </button>
    </div>

    <div class="search-results">
      {#if unavailable}
        <p class="search-message">{copy.unavailable}</p>
      {:else if !query.trim()}
        <p class="search-message">{copy.emptyPrompt}</p>
      {:else if searching && results.length === 0}
        <p class="search-message">...</p>
      {:else if results.length === 0}
        <p class="search-message">{copy.noResults}</p>
      {:else}
        <ul class="search-list">
          {#each results as item, index (item.url)}
            <li>
              <a
                href={item.url}
                class="search-result-item"
                class:active={index === activeIndex}
                onmouseenter={() => (activeIndex = index)}
                onclick={closeModal}
              >
                <span class="search-result-title">
                  {item.meta?.title || item.url}
                </span>
                {#if item.excerpt}
                  <span class="search-result-excerpt">
                    {@html item.excerpt}
                  </span>
                {/if}
              </a>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  </div>
</dialog>

<style>
  .search-trigger {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--theme-text);
    cursor: pointer;
    transition: color var(--transition), background-color var(--transition);
  }

  .search-trigger:hover {
    color: var(--theme-accent);
    background: var(--theme-accent-bg);
  }

  .search-dialog {
    width: min(92vw, 600px);
    max-height: 78vh;
    margin: 10vh auto auto;
    padding: 0;
    border: 1px solid var(--theme-border);
    border-radius: 12px;
    background: var(--theme-bg);
    color: var(--theme-text);
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.35);
    overflow: hidden;
  }

  .search-dialog::backdrop {
    background: rgba(0, 0, 0, 0.55);
    backdrop-filter: blur(2px);
  }

  .search-panel {
    display: flex;
    flex-direction: column;
    max-height: 78vh;
  }

  .search-input-row {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    padding: 0.85rem 1rem;
    border-bottom: 1px solid var(--theme-border);
  }

  .search-input-icon {
    flex-shrink: 0;
    opacity: 0.6;
  }

  .search-input {
    flex: 1;
    min-width: 0;
    border: none;
    background: transparent;
    color: var(--theme-text);
    font-family: inherit;
    font-size: 1rem;
    outline: none;
  }

  .search-close-btn {
    padding: 0.2rem 0.45rem;
    border: 1px solid var(--theme-border);
    border-radius: 5px;
    background: transparent;
    color: var(--theme-text);
    opacity: 0.7;
    font-family: var(--theme-font-mono);
    font-size: 0.72rem;
    cursor: pointer;
    transition:
      opacity var(--transition),
      border-color var(--transition),
      color var(--transition);
  }

  .search-close-btn:hover {
    opacity: 1;
    border-color: var(--theme-accent);
    color: var(--theme-accent);
  }

  .search-results {
    overflow-y: auto;
    padding: 0.65rem;
  }

  .search-message {
    margin: 0;
    padding: 1.5rem 1rem;
    text-align: center;
    font-size: var(--font-size-small);
    opacity: 0.65;
  }

  .search-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .search-result-item {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.75rem 0.85rem;
    border: 1px solid transparent;
    border-radius: var(--radius);
    color: var(--theme-text);
    text-decoration: none;
    transition: background-color var(--transition), border-color var(--transition);
  }

  .search-result-item.active,
  .search-result-item:hover {
    border-color: var(--theme-accent);
    background: var(--theme-accent-bg);
  }

  .search-result-title {
    font-size: 0.95rem;
    font-weight: 600;
    line-height: 1.35;
  }

  .search-result-excerpt {
    font-size: 0.82rem;
    line-height: 1.5;
    opacity: 0.75;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .search-result-excerpt :global(mark) {
    background: var(--theme-accent-bg);
    color: var(--theme-accent);
    font-weight: 700;
    border-radius: 2px;
    padding: 0 0.15rem;
  }
</style>

<script lang="ts">
  interface Props {
    path: string;
    lang?: "ja" | "en";
  }

  let { path, lang = "ja" }: Props = $props();

  const copy = $derived(
    lang === "en"
      ? {
          clap: "Clap",
          clapped: "Clapped",
          ariaAdd: "Clap for this post",
          ariaRemove: "Remove clap",
          unavailableTitle: "Claps are enabled on Cloudflare Pages (or dev:pages).",
        }
      : {
          clap: "拍手してあげる",
          clapped: "拍手してあげた",
          ariaAdd: "この記事に拍手してあげる",
          ariaRemove: "拍手を取り消す",
          unavailableTitle: "拍手機能は Cloudflare Pages 環境（または dev:pages）で動作します。",
        },
  );

  let count = $state(0);
  let clapped = $state(false);
  let loaded = $state(false);
  let unavailable = $state(false);
  let pending = $state(false);

  $effect(() => {
    const currentPath = path;
    let cancelled = false;

    async function loadClaps() {
      loaded = false;
      unavailable = false;
      try {
        const res = await fetch(
          `/api/claps?path=${encodeURIComponent(currentPath)}`,
          { method: "GET" },
        );
        if (res.status === 404) {
          if (!cancelled) unavailable = true;
          return;
        }
        if (!res.ok) throw new Error(`Status ${res.status}`);

        const data = (await res.json()) as { count?: number; clapped?: boolean };
        if (!cancelled) {
          count = typeof data.count === "number" ? data.count : 0;
          clapped = Boolean(data.clapped);
          loaded = true;
        }
      } catch {
        if (!cancelled) unavailable = true;
      }
    }

    loadClaps();
    return () => {
      cancelled = true;
    };
  });

  async function toggleClap() {
    if (pending || unavailable || !loaded) return;

    const prevClapped = clapped;
    const prevCount = count;
    const nextClapped = !prevClapped;

    clapped = nextClapped;
    count = Math.max(0, prevCount + (nextClapped ? 1 : -1));
    pending = true;

    try {
      const res = await fetch("/api/claps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path, clapped: nextClapped }),
      });

      if (!res.ok) throw new Error(`Status ${res.status}`);

      const data = (await res.json()) as { count?: number; clapped?: boolean };
      if (typeof data.count === "number") count = data.count;
      if (typeof data.clapped === "boolean") clapped = data.clapped;
    } catch {
      clapped = prevClapped;
      count = prevCount;
    } finally {
      pending = false;
    }
  }
</script>

<div class="clap-wrap">
  <button
    type="button"
    class:clapped
    class:unavailable
    class="clap-button"
    aria-pressed={clapped}
    aria-label={clapped ? copy.ariaRemove : copy.ariaAdd}
    title={unavailable ? copy.unavailableTitle : undefined}
    disabled={pending || !loaded || unavailable}
    onclick={toggleClap}
  >
    <span class="clap-icon" aria-hidden="true">👏</span>
    <span class="clap-label">{clapped ? copy.clapped : copy.clap}</span>
    <span class="clap-count">{loaded ? count.toLocaleString() : "—"}</span>
  </button>
</div>

<style>
  .clap-wrap {
    margin-top: 2.5rem;
    display: flex;
    justify-content: flex-end;
  }

  .clap-button {
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
    padding: 0.6rem 1.15rem;
    border: 1px solid var(--theme-border);
    border-radius: 999px;
    background: var(--theme-bg);
    color: var(--theme-text);
    font-family: inherit;
    font-size: 0.92rem;
    font-weight: 600;
    cursor: pointer;
    transition:
      border-color 0.2s ease,
      background-color 0.2s ease,
      color 0.2s ease,
      transform 0.15s ease;
  }

  .clap-button:hover:not(:disabled) {
    border-color: var(--theme-accent);
    background: var(--theme-accent-bg);
  }

  .clap-button:active:not(:disabled) {
    transform: scale(0.96);
  }

  .clap-button.clapped {
    border-color: var(--theme-accent);
    background: var(--theme-accent-bg);
    color: var(--theme-accent);
  }

  .clap-button:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }

  .clap-icon {
    font-size: 1.1rem;
    line-height: 1;
    transition: transform 0.2s ease;
  }

  .clap-button.clapped .clap-icon {
    transform: scale(1.15);
  }

  .clap-count {
    padding-left: 0.45rem;
    border-left: 1px solid var(--theme-border);
    font-family: var(--theme-font-mono);
    font-size: 0.9rem;
  }
</style>

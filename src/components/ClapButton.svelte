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
    class="clap-button post-action"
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

  .clap-icon {
    font-size: 1.1rem;
    line-height: 1;
    transition: transform var(--transition);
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

<script lang="ts">
  interface Track {
    videoId: string;
    title: string;
    artists: string[];
    album: string | null;
    imageUrl: string;
    youtubeUrl: string;
    durationMs: number | null;
  }

  interface NowPlayingTrack extends Track {
    progressMs: number | null;
    updatedAt: number;
  }

  interface RecentTrack extends Track {
    id: string;
    playedAt: number;
  }

  interface TopTrack extends Track {
    trackKey: string;
    playCount: number;
    lastPlayedAt: number;
    rank?: number;
  }

  interface Props {
    lang?: "ja" | "en";
  }

  let { lang = "ja" }: Props = $props();

  const copy = $derived(
    lang === "en"
      ? {
          title: "YouTube Music",
          nowPlaying: "Now playing",
          recent: "Recently played",
          recentPeriod: "Last 7 days",
          top: "Top tracks",
          topPeriod: "All time",
          playing: "Playing",
          paused: "Paused",
          notPlaying: "Not playing right now",
          live: "Live",
          partial: "Partial",
          unavailable: "Unavailable",
          noRecent: "No recent tracks yet.",
          noTop: "No top tracks yet.",
          plays: (count: number) => `${count} ${count === 1 ? "play" : "plays"}`,
          minutesAgo: (n: number) => `${n}m ago`,
          hoursAgo: (n: number) => `${n}h ago`,
          daysAgo: (n: number) => `${n}d ago`,
          justNow: "Just now",
        }
      : {
          title: "YouTube Music",
          nowPlaying: "再生中",
          recent: "最近再生した曲",
          recentPeriod: "過去7日間",
          top: "よく聴く曲",
          topPeriod: "今まで",
          playing: "再生中",
          paused: "一時停止中",
          notPlaying: "現在は再生していません",
          live: "Live",
          partial: "一部取得",
          unavailable: "取得できません",
          noRecent: "最近再生した曲はありません。",
          noTop: "再生履歴はまだありません。",
          plays: (count: number) => `${count}回`,
          minutesAgo: (n: number) => `${n}分前`,
          hoursAgo: (n: number) => `${n}時間前`,
          daysAgo: (n: number) => `${n}日前`,
          justNow: "たった今",
        },
  );

  let nowPlaying = $state<{ status: "playing" | "paused" | "not_playing"; track: NowPlayingTrack | null } | null>(null);
  let recentTracks = $state<RecentTrack[]>([]);
  let topTracks = $state<TopTrack[]>([]);
  let progressMs = $state(0);
  let endpointSuccess = $state([false, false, false]);
  let loaded = $state(false);

  const overallStatus = $derived.by(() => {
    if (endpointSuccess.every(Boolean)) return "live";
    if (endpointSuccess.some(Boolean)) return "partial";
    return "unavailable";
  });

  const progressPercent = $derived.by(() => {
    const duration = nowPlaying?.track?.durationMs ?? 0;
    return duration > 0 ? Math.min(100, Math.max(0, (progressMs / duration) * 100)) : 0;
  });

  function formatDuration(ms: number | null | undefined): string {
    const seconds = Math.max(0, Math.floor((ms ?? 0) / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function formatPlayedAt(timestamp: number): string {
    const elapsed = Math.max(0, Date.now() - timestamp);
    const minutes = Math.floor(elapsed / 60_000);
    if (minutes < 1) return copy.justNow;
    if (minutes < 60) return copy.minutesAgo(minutes);
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return copy.hoursAgo(hours);
    const days = Math.floor(hours / 24);
    if (days < 7) return copy.daysAgo(days);
    return new Intl.DateTimeFormat(lang === "ja" ? "ja-JP" : "en-US", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(timestamp);
  }

  function artistLine(artists: string[]): string {
    return artists.join(", ");
  }

  $effect(() => {
    let disposed = false;
    let inFlight = false;
    let requestController: AbortController | undefined;
    let pollTimer: number | undefined;
    let lastNowPlayingRefreshAt = 0;
    let lastListsRefreshAt = 0;
    let initialDataLoaded = false;
    const listRefreshCooldownMs = 2 * 60_000;

    const refreshLists = async (signal: AbortSignal) => {
      lastListsRefreshAt = Date.now();
      const results = await Promise.allSettled([
        fetch("/api/ytm/recently-played?limit=20", { signal }).then(async (response) => {
          if (!response.ok) throw new Error("recently-played request failed");
          return (await response.json()) as { items: RecentTrack[] };
        }),
        fetch("/api/ytm/top-tracks?limit=20", { signal }).then(async (response) => {
          if (!response.ok) throw new Error("top-tracks request failed");
          return (await response.json()) as { items: TopTrack[] };
        }),
      ]);

      if (disposed) return;
      endpointSuccess[1] = results[0].status === "fulfilled";
      endpointSuccess[2] = results[1].status === "fulfilled";
      if (results[0].status === "fulfilled") {
        const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
        recentTracks = results[0].value.items.filter((track) => track.playedAt >= cutoff);
      }
      if (results[1].status === "fulfilled") topTracks = results[1].value.items;
      loaded = true;
    };

    const refreshNowPlaying = async (refreshListsOnTrackChange: boolean, signal?: AbortSignal) => {
      if (inFlight || document.hidden) return;
      inFlight = true;
      if (!signal) {
        requestController = new AbortController();
        signal = requestController.signal;
      }
      lastNowPlayingRefreshAt = Date.now();
      const previousVideoId = nowPlaying?.track?.videoId ?? null;

      try {
        const response = await fetch("/api/ytm/now-playing", { signal });
        if (!response.ok) throw new Error("now-playing request failed");
        const result = (await response.json()) as { status: "playing" | "paused" | "not_playing"; track: NowPlayingTrack | null };

        if (disposed) return;
        endpointSuccess[0] = true;
        nowPlaying = result;
        progressMs = Math.max(0, result.track?.progressMs ?? 0);
        if (
          refreshListsOnTrackChange &&
          previousVideoId !== (result.track?.videoId ?? null) &&
          Date.now() - lastListsRefreshAt >= listRefreshCooldownMs
        ) {
          await refreshLists(signal);
        }
      } catch {
        if (!disposed) endpointSuccess[0] = false;
      } finally {
        inFlight = false;
      }
    };

    const startPolling = () => {
      if (pollTimer === undefined && !document.hidden) {
        pollTimer = window.setInterval(() => refreshNowPlaying(true), 30_000);
      }
    };

    const stopPolling = () => {
      if (pollTimer !== undefined) {
        window.clearInterval(pollTimer);
        pollTimer = undefined;
      }
    };

    const loadInitialData = async () => {
      if (document.hidden || initialDataLoaded) return;
      initialDataLoaded = true;
      requestController?.abort();
      requestController = new AbortController();
      const { signal } = requestController;
      try {
        const response = await fetch("/api/ytm/summary?recentLimit=20&topLimit=20", { signal });
        if (response.ok) {
          const result = (await response.json()) as {
            nowPlaying: { status: "playing" | "paused" | "not_playing"; track: NowPlayingTrack | null };
            recentlyPlayed: { tracks: RecentTrack[] };
            topTracks: { tracks: TopTrack[] };
          };
          if (disposed) return;
          nowPlaying = result.nowPlaying;
          progressMs = Math.max(0, result.nowPlaying.track?.progressMs ?? 0);
          const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
          recentTracks = result.recentlyPlayed.tracks.filter((track) => track.playedAt >= cutoff);
          topTracks = result.topTracks.tracks;
          endpointSuccess = [true, true, true];
          loaded = true;
          return;
        }
      } catch {
        if (disposed || signal.aborted) return;
      }

      if (disposed) return;
      const fallback = await Promise.allSettled([
        fetch("/api/ytm/now-playing", { signal }).then(async (res) => {
          if (!res.ok) throw new Error("now-playing request failed");
          return (await res.json()) as { status: "playing" | "paused" | "not_playing"; track: NowPlayingTrack | null };
        }),
        fetch("/api/ytm/recently-played?limit=20", { signal }).then(async (res) => {
          if (!res.ok) throw new Error("recently-played request failed");
          return (await res.json()) as { items: RecentTrack[] };
        }),
        fetch("/api/ytm/top-tracks?limit=20", { signal }).then(async (res) => {
          if (!res.ok) throw new Error("top-tracks request failed");
          return (await res.json()) as { items: TopTrack[] };
        }),
      ]);
      if (disposed) return;
      endpointSuccess = fallback.map((result) => result.status === "fulfilled");
      if (fallback[0].status === "fulfilled") {
        nowPlaying = fallback[0].value;
        progressMs = Math.max(0, fallback[0].value.track?.progressMs ?? 0);
      }
      if (fallback[1].status === "fulfilled") {
        const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
        recentTracks = fallback[1].value.items.filter((track) => track.playedAt >= cutoff);
      }
      if (fallback[2].status === "fulfilled") topTracks = fallback[2].value.items;
      loaded = true;
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopPolling();
        return;
      }
      if (!initialDataLoaded) {
        void loadInitialData();
        startPolling();
        return;
      }
      if (Date.now() - lastNowPlayingRefreshAt >= 15_000) {
        void refreshNowPlaying(true);
      }
      startPolling();
    };

    void loadInitialData();
    startPolling();
    const progressTimer = window.setInterval(() => {
      const track = nowPlaying?.track;
      if (document.hidden || nowPlaying?.status !== "playing" || !track?.durationMs) return;
      progressMs = Math.min(track.durationMs, progressMs + 1_000);
    }, 1_000);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      disposed = true;
      requestController?.abort();
      stopPolling();
      window.clearInterval(progressTimer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  });
</script>

<section class="ytm-summary" aria-label={copy.title}>
  <header class="summary-header">
    <div class="brand">
      <span class="brand-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="12" fill="var(--ytm-red)" />
          <circle cx="12" cy="12" r="7.2" fill="none" stroke="#fff" stroke-width="1.15" />
          <path d="M10.5 8.8v6.4l5.2-3.2-5.2-3.2Z" fill="#fff" />
        </svg>
      </span>
      <span class="brand-title">{copy.title}</span>
    </div>
    <span class="status-pill" class:status-live={overallStatus === "live"} class:status-partial={overallStatus === "partial"} class:status-unavailable={overallStatus === "unavailable"}>
      <span class="status-dot"></span>
      {overallStatus === "live" ? copy.live : overallStatus === "partial" ? copy.partial : copy.unavailable}
    </span>
  </header>

  <div class="panels">
    <article class="panel now-panel">
      <div class="panel-heading">
        <h3>{copy.nowPlaying}</h3>
        {#if nowPlaying?.status === "playing" || nowPlaying?.status === "paused"}
          <span class="play-state">{nowPlaying.status === "playing" ? copy.playing : copy.paused}</span>
        {/if}
      </div>
      {#if nowPlaying?.track && (nowPlaying.status === "playing" || nowPlaying.status === "paused")}
        <div class="now-track">
          <img class="cover cover-large" src={nowPlaying.track.imageUrl} alt="" loading="lazy" />
          <div class="track-copy">
            <a class="track-title" href={nowPlaying.track.youtubeUrl} target="_blank" rel="noopener noreferrer">{nowPlaying.track.title}</a>
            <p class="artists">{artistLine(nowPlaying.track.artists)}</p>
            {#if nowPlaying.track.album}<p class="album">{nowPlaying.track.album}</p>{/if}
          </div>
        </div>
        <div class="progress-area" aria-label={`${formatDuration(progressMs)} / ${formatDuration(nowPlaying.track.durationMs)}`}>
          <div class="progress-track"><span style={`width: ${progressPercent}%`}></span></div>
          <div class="duration-row"><span>{formatDuration(progressMs)}</span><span>{formatDuration(nowPlaying.track.durationMs)}</span></div>
        </div>
      {:else}
        <div class="idle-state">
          <span class="idle-icon" aria-hidden="true">♪</span>
          <p>{nowPlaying?.status === "not_playing" ? copy.notPlaying : overallStatus === "unavailable" ? copy.unavailable : copy.notPlaying}</p>
        </div>
      {/if}
    </article>

    <article class="panel list-panel">
      <div class="panel-heading"><h3>{copy.recent}</h3><span class="period-label">{copy.recentPeriod}</span></div>
      {#if recentTracks.length}
        <ol class="track-list">
          {#each recentTracks as track (track.id)}
            <li class="list-track">
              <img class="cover" src={track.imageUrl} alt="" loading="lazy" />
              <div class="list-track-copy">
                <a class="track-title" href={track.youtubeUrl} target="_blank" rel="noopener noreferrer">{track.title}</a>
                <p class="artists">{artistLine(track.artists)}</p>
              </div>
              <time class="time-label" datetime={new Date(track.playedAt).toISOString()}>{formatPlayedAt(track.playedAt)}</time>
            </li>
          {/each}
        </ol>
      {:else}
        <p class="empty-state">{loaded && endpointSuccess[1] ? copy.noRecent : copy.unavailable}</p>
      {/if}
    </article>

    <article class="panel list-panel top-panel">
      <div class="panel-heading"><h3>{copy.top}</h3><span class="period-label">{copy.topPeriod}</span></div>
      {#if topTracks.length}
        <ol class="track-list top-list">
          {#each topTracks as track, index (track.trackKey)}
            <li class="list-track">
              <span class="rank">#{track.rank ?? index + 1}</span>
              <img class="cover" src={track.imageUrl} alt="" loading="lazy" />
              <div class="list-track-copy">
                <a class="track-title" href={track.youtubeUrl} target="_blank" rel="noopener noreferrer">{track.title}</a>
                <p class="artists">{artistLine(track.artists)}</p>
              </div>
              <span class="plays-pill">{copy.plays(track.playCount)}</span>
            </li>
          {/each}
        </ol>
      {:else}
        <p class="empty-state">{loaded && endpointSuccess[2] ? copy.noTop : copy.unavailable}</p>
      {/if}
    </article>
  </div>
</section>

<style>
  .ytm-summary {
    --ytm-red: #ff0033;
    margin: 2.5rem 0;
    color: var(--theme-text);
  }

  .summary-header,
  .brand,
  .panel-heading,
  .now-track,
  .list-track,
  .duration-row {
    display: flex;
    align-items: center;
  }

  .summary-header {
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1rem;
  }

  .brand { display: inline-flex; align-items: center; gap: 0.55rem; }
  .brand-icon { display: inline-flex; align-items: center; flex: 0 0 auto; }
  .brand-icon svg { display: block; width: 1.35rem; height: 1.35rem; }
  .brand-title { display: inline-block; margin: 0; font-size: 1.1rem; font-weight: 700; line-height: 1; color: var(--theme-text); }

  .status-pill,
  .play-state,
  .plays-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    border-radius: 999px;
    white-space: nowrap;
  }

  .status-pill { padding: 0.25rem 0.65rem; border: 1px solid var(--theme-border); font-size: 0.75rem; }
  .status-dot { width: 0.45rem; height: 0.45rem; border-radius: 50%; background: currentColor; }
  .status-live { color: color-mix(in srgb, var(--theme-success) 55%, var(--theme-text)); background: var(--theme-success-bg); }
  .status-partial { color: color-mix(in srgb, var(--theme-warning) 55%, var(--theme-text)); background: var(--theme-warning-bg); }
  .status-unavailable { color: var(--theme-text); opacity: 0.7; }

  .panels { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.9rem; }
  .panel { min-width: 0; padding: 1rem; border: 1px solid var(--theme-border); border-radius: 14px; background: var(--theme-bg); }
  .now-panel { grid-column: 1 / -1; }
  .panel-heading { justify-content: space-between; gap: 0.75rem; margin-bottom: 0.9rem; }
  .panel-heading h3 { margin: 0; font-size: var(--font-size-body); }
  .period-label, .time-label { color: var(--theme-text); opacity: 0.62; font-size: 0.75rem; white-space: nowrap; }
  .play-state { padding: 0.2rem 0.55rem; color: var(--ytm-red); background: color-mix(in srgb, var(--ytm-red) 8%, transparent); font-size: 0.72rem; }

  .now-track { gap: 1rem; }
  .cover { flex: 0 0 2.85rem; width: 2.85rem; height: 2.85rem; margin: 0; object-fit: cover; border-radius: 7px; background: var(--theme-border); }
  .cover-large { flex-basis: 5rem; width: 5rem; height: 5rem; border-radius: 9px; }
  .track-copy, .list-track-copy { min-width: 0; flex: 1; }
  .track-title { display: block; overflow: hidden; color: var(--theme-text); font-weight: 600; text-decoration: none; text-overflow: ellipsis; white-space: nowrap; transition: color var(--transition); }
  .track-title:hover { color: var(--ytm-red); }
  .artists, .album { overflow: hidden; margin: 0.15rem 0 0; color: var(--theme-text); opacity: 0.68; font-size: 0.78rem; text-overflow: ellipsis; white-space: nowrap; }
  .album { opacity: 0.5; }

  .progress-area { margin-top: 1rem; }
  .progress-track { height: 4px; overflow: hidden; border-radius: 999px; background: var(--theme-border); }
  .progress-track span { display: block; height: 100%; border-radius: inherit; background: var(--ytm-red); transition: width 0.9s linear; }
  .duration-row { justify-content: space-between; margin-top: 0.3rem; color: var(--theme-text); opacity: 0.62; font-variant-numeric: tabular-nums; font-size: 0.7rem; }

  .idle-state { display: flex; min-height: 6rem; flex-direction: column; align-items: center; justify-content: center; color: var(--theme-text); opacity: 0.65; }
  .idle-state p, .empty-state { margin: 0; font-size: 0.82rem; }
  .idle-icon { color: var(--ytm-red); font-size: 1.5rem; line-height: 1.5; }
  .track-list { display: flex; flex-direction: column; gap: 0.8rem; margin: 0; padding: 0; list-style: none; }
  .list-track { min-width: 0; gap: 0.65rem; }
  .list-track-copy .track-title { font-size: 0.82rem; }
  .list-track-copy .artists { font-size: 0.72rem; }
  .time-label { margin-left: auto; font-variant-numeric: tabular-nums; }
  .rank { width: 1.75rem; flex: 0 0 1.75rem; color: var(--ytm-red); font-size: 0.75rem; font-weight: 700; text-align: center; }
  .top-list .cover { width: 2.5rem; height: 2.5rem; flex-basis: 2.5rem; }
  .plays-pill { padding: 0.2rem 0.5rem; border: 1px solid var(--theme-border); color: var(--theme-text); opacity: 0.75; font-size: 0.68rem; }
  .empty-state { padding: 1.2rem 0.25rem; color: var(--theme-text); opacity: 0.62; text-align: center; }

  @media (max-width: 640px) {
    .ytm-summary { margin: 2rem 0; }
    .panels { grid-template-columns: minmax(0, 1fr); }
    .now-panel { grid-column: auto; }
    .panel { padding: 0.9rem; }
  }

  @media (prefers-reduced-motion: reduce) {
    .progress-track span { transition: none; }
  }
</style>

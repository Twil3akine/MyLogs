#!/usr/bin/env bun

type Event = "now_playing" | "paused" | "stopped" | "scrobble";

const args = Bun.argv.slice(2);
const [eventArg, ...options] = args;
const allowedEvents = new Set<Event>(["now_playing", "paused", "stopped", "scrobble"]);

if (!eventArg || !allowedEvents.has(eventArg as Event)) {
  console.error("Usage: bun scripts/ytm-push.ts <now_playing|paused|stopped|scrobble> [--endpoint URL] [--json JSON]");
  process.exit(2);
}

let endpoint = process.env.YTM_INGEST_ENDPOINT ?? "http://127.0.0.1:8788/api/ytm/ingest";
let payload: Record<string, unknown> = { event: eventArg };
for (let index = 0; index < options.length; index += 1) {
  const option = options[index];
  if (option === "--endpoint" && options[index + 1]) {
    endpoint = options[++index];
  } else if (option === "--json" && options[index + 1]) {
    try {
      payload = JSON.parse(options[++index]) as Record<string, unknown>;
    } catch {
      console.error("--json must contain valid JSON");
      process.exit(2);
    }
    payload.event ??= eventArg;
  } else {
    console.error(`Unknown or incomplete option: ${option}`);
    process.exit(2);
  }
}

const token = process.env.YTM_INGEST_TOKEN ?? process.env.YTM_TRACKER_TOKEN;
if (!token) {
  console.error("Set YTM_INGEST_TOKEN or YTM_TRACKER_TOKEN before running this script");
  process.exit(2);
}

try {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const responseText = await response.text();
  let responseBody: unknown = responseText;
  try {
    responseBody = JSON.parse(responseText);
  } catch {
    // Keep non-JSON responses as text for diagnostics.
  }
  console.log(JSON.stringify({ status: response.status, ok: response.ok, body: responseBody }, null, 2));
  if (!response.ok) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}

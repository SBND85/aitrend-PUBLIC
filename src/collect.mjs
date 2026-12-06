import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { sources } from "./sources.mjs";
import { parseFeed } from "./parse.mjs";

const headers = {
  "user-agent": "aitrend-public/1.0",
  accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5",
};

async function readSource(source, fetchImpl, now) {
  const response = await fetchImpl(source.url, { headers, signal: AbortSignal.timeout(12_000), redirect: "follow" });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`HTTP ${response.status}`);
  }
  const text = await response.text();
  return parseFeed(text.slice(0, 500_000), source, now);
}

export async function collectFeeds({ fetchImpl = fetch, list = sources, now = Date.now() } = {}) {
  const items = [];
  const seen = new Set();
  let failedSources = 0;
  const queue = [...list];
  async function worker() {
    while (queue.length) {
      const source = queue.shift();
      try {
        for (const item of await readSource(source, fetchImpl, now)) {
          if (seen.has(item.url)) continue;
          seen.add(item.url);
          items.push(item);
        }
      } catch {
        failedSources += 1;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, list.length) }, () => worker()));
  items.sort((a, b) => b.published_at - a.published_at);
  return { finishedAt: Date.now(), startedAt: now, added: items.length, failedSources, items };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await collectFeeds();
  writeFileSync(new URL("../data/live.json", import.meta.url), JSON.stringify(result));
  console.log(`collected ${result.added} items, ${result.failedSources} sources failed`);
}

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { categories } from "./categories.mjs";
import { dateRange, kstDate, recentDates } from "./dates.mjs";
import sampleCatalog from "../data/sample.json" with { type: "json" };

const PAGE = 20;

export function itemId(url) {
  return createHash("sha256").update(url).digest("hex");
}

function youtubeThumb(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    if (url.hostname === "img.youtube.com" || /^i\d*\.ytimg\.com$/.test(url.hostname)) return url.href;
  } catch { /* Ignore untrusted image URLs. */ }
  return null;
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (/[?&](token|sig|signature|key|auth|email)=/i.test(url.search)) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function expandSample(now, catalog = sampleCatalog) {
  return catalog.flatMap((item) => {
    const url = safeUrl(item.url);
    if (!url || !categories.includes(item.category) || !item.title) return [];
    const ageHours = Math.min(24 * 6, Math.max(1, Number(item.ageHours) || 1));
    const viewCount = Number.isFinite(item.view_count) ? item.view_count : null;
    return [{
      id: itemId(url),
      kind: item.kind === "video" ? "video" : "article",
      url,
      title: String(item.title).slice(0, 300),
      title_ko: null,
      source_id: String(item.source_id || "sample"),
      source_name: String(item.source_name || "Sample"),
      category: item.category,
      published_at: now - ageHours * 3_600_000,
      fetched_at: now,
      thumbnail: youtubeThumb(item.thumbnail),
      view_count: viewCount,
      views_per_hour: viewCount === null ? null : Math.round(viewCount / ageHours),
      duration: null,
      hot_score: viewCount === null ? 1 : viewCount / ageHours,
      sample: true,
    }];
  });
}

export function normalizeLive(raw, now = Date.now()) {
  const items = Array.isArray(raw?.items) ? raw.items : [];
  return {
    meta: raw ? {
      startedAt: Number(raw.startedAt) || now,
      finishedAt: Number(raw.finishedAt) || now,
      added: Number(raw.added) || items.length,
      failedSources: Number(raw.failedSources) || 0,
    } : null,
    items: items.flatMap((item) => {
      const url = safeUrl(item.url);
      if (!url || !categories.includes(item.category) || !item.title) return [];
      const published = Math.min(Number(item.published_at) || now, now);
      return [{
        ...item,
        id: itemId(url),
        url,
        title: String(item.title).slice(0, 300),
        title_ko: null,
        published_at: published,
        thumbnail: youtubeThumb(item.thumbnail),
        sample: false,
      }];
    }),
  };
}

export function loadLive(file) {
  if (!file || !existsSync(file)) return { meta: null, items: [] };
  try {
    return normalizeLive(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    return { meta: null, items: [] };
  }
}

export function queryItems({ now = Date.now(), date, category = "all", cursor = 0, liveItems = [], sampleItems } = {}) {
  const dates = recentDates(now);
  const selected = dates.includes(date) ? date : dates[0];
  const range = dateRange(selected);
  const samples = sampleItems ?? expandSample(now);
  const live = liveItems.filter((item) => item.published_at >= range[0] && item.published_at < range[1]);
  const chosen = live.length ? live : samples.filter((item) => item.published_at >= range[0] && item.published_at < range[1]);
  const filtered = category === "all" ? chosen : chosen.filter((item) => item.category === category);
  const sorted = [...filtered].sort((a, b) => b.published_at - a.published_at || b.hot_score - a.hot_score);
  const start = Number.isInteger(cursor) && cursor > 0 ? cursor : 0;
  const counts = { all: chosen.length };
  for (const key of categories) counts[key] = chosen.filter((item) => item.category === key).length;
  return {
    date: selected,
    today: dates[0],
    dates,
    items: sorted.slice(start, start + PAGE),
    total: sorted.length,
    nextCursor: start + PAGE < sorted.length ? start + PAGE : null,
    counts,
    sample: live.length === 0,
  };
}

export function kstToday(now) {
  return kstDate(now);
}

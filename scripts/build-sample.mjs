import { readFileSync, writeFileSync } from "node:fs";
import { categories } from "../src/categories.mjs";

const now = Date.now();
const live = JSON.parse(readFileSync(new URL("../data/live.json", import.meta.url), "utf8"));
const picked = [];
for (const category of categories) {
  const rows = live.items
    .filter((item) => item.category === category)
    .sort((a, b) => b.published_at - a.published_at);
  const chosen = [];
  for (const item of rows) {
    const published = Math.min(item.published_at, now);
    const ageHours = Math.max(1, Math.round((now - published) / 3_600_000));
    if (ageHours > 24 * 6) continue;
    if (/[?&](token|sig|signature|key|auth|email)=/i.test(item.url)) continue;
    chosen.push({
      kind: item.kind,
      url: item.url,
      title: item.title,
      source_id: item.source_id,
      source_name: item.source_name,
      category: item.category,
      ageHours,
      view_count: item.view_count,
      thumbnail: typeof item.thumbnail === "string" && /^https:\/\/(?:i\d*\.ytimg\.com|img\.youtube\.com)\//.test(item.thumbnail) ? item.thumbnail : null,
    });
    if (chosen.length === 4) break;
  }
  picked.push(...chosen);
}
writeFileSync(new URL("../data/sample.json", import.meta.url), `${JSON.stringify(picked, null, 2)}\n`);
console.log(`wrote ${picked.length} sample items`);

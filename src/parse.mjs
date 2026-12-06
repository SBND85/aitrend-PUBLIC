const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const AI = /\b(ai|gpt|llm|openai|anthropic|claude|gemini|llama)\b|machine learning|neural|딥러닝|인공지능|생성형|멀티모달/i;

export function decode(value) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (all, entity) => {
      if (entity[0] === "#") {
        const code = entity[1].toLowerCase() === "x" ? Number.parseInt(entity.slice(2), 16) : Number.parseInt(entity.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : all;
      }
      return ENTITIES[entity] ?? all;
    })
    .replace(/\s+/g, " ")
    .trim();
}

function inner(block, name) {
  const match = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return match ? decode(match[1]) : "";
}

function linkOf(block) {
  const tags = block.match(/<link\b[^>]*>/gi) ?? [];
  const alternate = tags.find((tag) => /rel="alternate"/i.test(tag)) ?? tags.find((tag) => /href="/i.test(tag));
  const href = alternate?.match(/\bhref="([^"]+)"/i);
  if (href) return decode(href[1]);
  const text = inner(block, "link");
  return text.startsWith("http") ? text : "";
}

function publishedAt(block) {
  const raw = inner(block, "pubDate") || inner(block, "published") || inner(block, "updated") || inner(block, "dc:date");
  const time = Date.parse(raw);
  return Number.isFinite(time) ? time : null;
}

export function parseFeed(xml, source, now = Date.now()) {
  const blocks = xml.split(/<(?:item|entry)\b/i).slice(1);
  const items = [];
  for (const block of blocks) {
    if (items.length >= source.maxItems) break;
    const title = inner(block, "title").slice(0, 300);
    const url = linkOf(block);
    const published = publishedAt(block);
    if (!title || !url || published === null || published > now + 36 * 3_600_000) continue;
    let parsed;
    try { parsed = new URL(url); } catch { continue; }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") continue;
    if (/[?&](token|sig|signature|key|auth|email)=/i.test(parsed.search)) continue;
    if (source.aiFilter && !AI.test(title)) continue;
    const publishedAtValue = Math.min(published, now);
    const views = block.match(/\bviews="(\d+)"/i);
    const thumb = block.match(/<media:thumbnail\b[^>]*\burl="(https:[^"]+)"/i);
    const viewCount = views ? Number(views[1]) : null;
    const hours = Math.max(1, (now - publishedAtValue) / 3_600_000);
    items.push({
      kind: source.kind === "video" ? "video" : "article",
      url: parsed.href,
      title,
      title_ko: null,
      source_id: source.id,
      source_name: source.name,
      category: source.category,
      published_at: publishedAtValue,
      fetched_at: now,
      thumbnail: thumb ? decode(thumb[1]) : null,
      view_count: viewCount,
      views_per_hour: viewCount === null ? null : Math.round(viewCount / hours),
      duration: null,
      hot_score: viewCount === null ? 1 : viewCount / hours,
      sample: false,
    });
  }
  return items;
}

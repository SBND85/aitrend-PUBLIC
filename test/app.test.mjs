import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { parseFeed } from "../src/parse.mjs";
import { categories } from "../src/categories.mjs";
import { handle } from "../src/server.mjs";
import { expandSample, queryItems } from "../src/store.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const now = Date.parse("2026-12-06T10:00:00Z");

test("parses rss and atom titles without keeping markup", () => {
  const rss = `<?xml version="1.0"?><rss><channel><item><title><![CDATA[GPT &amp; tools]]></title><link>https://example.com/a?utm=1</link><pubDate>Sat, 06 Dec 2026 00:00:00 GMT</pubDate></item></channel></rss>`;
  const atom = `<?xml version="1.0"?><feed><entry><title>Claude research</title><link rel="alternate" href="https://example.com/b"/><published>2026-12-06T00:00:00Z</published></entry></feed>`;
  const source = { id: "example", name: "Example", category: "product", maxItems: 5 };
  assert.equal(parseFeed(rss, source, now)[0].title, "GPT & tools");
  assert.equal(parseFeed(atom, source, now)[0].url, "https://example.com/b");
});

test("sample week covers every category and hides summaries", () => {
  const items = expandSample(now);
  assert.ok(items.length >= categories.length);
  for (const category of categories) assert.ok(items.some((item) => item.category === category), category);
  const today = queryItems({ now, sampleItems: items, liveItems: [] });
  assert.equal(today.sample, true);
  assert.ok(today.items.length > 0);
  assert.equal("summary" in today.items[0], false);
  assert.equal(today.items.some((item) => item.title_ko), false);
});

test("http api and homepage respond", async () => {
  const server = createServer((request, response) => handle(request, response, { now, live: { meta: null, items: [] } }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  try {
    const health = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(health.status, 200);
    const items = await fetch(`http://127.0.0.1:${port}/api/items`);
    const body = await items.json();
    assert.equal(body.sample, true);
    assert.ok(body.counts.all > 0);
    const page = await fetch(`http://127.0.0.1:${port}/`);
    const html = await page.text();
    assert.match(html, /AI 트렌드/);
    assert.doesNotMatch(html, /메일/);
  } finally {
    server.close();
  }
});

test("public tree has no home paths, tokens, or filled database ids", () => {
  const blocked = [
    /\/Users\/[A-Za-z0-9._-]+/,
    /\/home\/[a-z0-9._-]+\/Mac/,
    /\b(?:ghp_|gho_|ghs_|github_pat_)[A-Za-z0-9_]+/,
    /database_id"\s*:\s*"(?!00000000-0000-0000-0000-000000000000)[0-9a-f-]{36}"/,
    /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
  ];
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      if (entry === "node_modules" || entry === "live.json") continue;
      const file = path.join(dir, entry);
      if (statSync(file).isDirectory()) walk(file);
      else files.push(file);
    }
  };
  walk(root);
  assert.ok(files.some((file) => file.endsWith(`${path.sep}README.md`)));
  assert.ok(files.some((file) => file.endsWith(`${path.sep}LICENSE`)));
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const pattern of blocked) assert.equal(pattern.test(text), false, `${file} matched ${pattern}`);
  }
});

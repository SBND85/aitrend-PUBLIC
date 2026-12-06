# aitrend

여섯 갈래 AI 소식을 제목만 모아 보는 트렌드 앱.

A small trend reader for AI headlines. It groups public articles and videos into six categories, keeps the original titles, and does not write summaries. The page is in Korean. Dates follow Korea Standard Time.

## Run

Node.js 20 or newer. There are no package dependencies.

```bash
npm test
npm start
```

Open http://127.0.0.1:8787

`npm start` serves a bundled sample edition immediately. Those headlines come from public feeds and are replayed across the current week, so the reader is not empty offline. Cards from that edition are marked 샘플.

To replace a day with current public RSS and Atom items:

```bash
npm run collect
```

Refresh the page after it finishes. Collection writes `data/live.json`, which is ignored by git. Days with no fresh items keep the sample edition.

`PORT` and `HOST` change the local server. The default host is `127.0.0.1` and the default port is `8787`.

## Categories

| Tab | What it shows |
| --- | --- |
| 제품/서비스 | Product announcements |
| 모델/연구 | Models and research |
| 개발/도구 | Developer tools |
| 업계/비즈니스 | Industry coverage |
| 국내 | Korean AI press |
| 영상 | Public YouTube videos |

Use the chips to filter a day, and the date control to move through the last seven days. Opening a card marks it read in this browser.

## Feeds

`src/sources.mjs` lists the public feeds. `npm run collect` reads them with a browser-like timeout and keeps titles, links, dates, and public video view counts. No API key is required. `npm run sample` rebuilds `data/sample.json` from a fresh `data/live.json`.

## Optional deploy notes

This repository runs locally with Node. `wrangler.jsonc.example` and `.dev.vars.example` are placeholders for your own Cloudflare account. Replace the database id before use. Do not commit `.dev.vars`. The example worker does not serve the reader.

The public tree has no mail archive, no production host, and no filled-in secrets.

import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { categories } from "./categories.mjs";
import { loadLive, queryItems } from "./store.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "public");
const liveFile = path.join(root, "data", "live.json");
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
};

function send(response, status, body, type = "application/json; charset=utf-8") {
  response.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  response.end(body);
}

function publicFile(pathname) {
  const relative = pathname === "/" ? "index.html" : decodeURIComponent(pathname).replace(/^\/+/, "");
  if (!relative || relative.includes("\0")) return null;
  const file = path.resolve(publicDir, relative);
  if (file !== publicDir && !file.startsWith(`${publicDir}${path.sep}`)) return null;
  if (!existsSync(file) || !statSync(file).isFile()) return null;
  return file;
}

export function handle(request, response, { now = Date.now(), live = loadLive(liveFile) } = {}) {
  const url = new URL(request.url, "http://127.0.0.1");
  if (url.pathname === "/api/health") {
    send(response, 200, JSON.stringify({ ok: true, items: live.items.length, sample: true, now: new Date(now).toISOString() }));
    return;
  }
  if (url.pathname === "/api/items") {
    const category = url.searchParams.get("category") || "all";
    const cursor = Number(url.searchParams.get("cursor"));
    const payload = queryItems({
      now,
      date: url.searchParams.get("date") || undefined,
      category: category === "all" || categories.includes(category) ? category : "all",
      cursor: Number.isInteger(cursor) ? cursor : 0,
      liveItems: live.items,
    });
    payload.lastRun = live.meta;
    send(response, 200, JSON.stringify(payload));
    return;
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    send(response, 405, JSON.stringify({ ok: false }));
    return;
  }
  const file = publicFile(url.pathname);
  if (!file) {
    send(response, 404, JSON.stringify({ ok: false }));
    return;
  }
  response.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
  if (request.method === "HEAD") response.end();
  else createReadStream(file).pipe(response);
}

export function start(port = Number(process.env.PORT) || 8787, host = process.env.HOST || "127.0.0.1") {
  const server = createServer((request, response) => {
    try {
      handle(request, response);
    } catch {
      if (!response.headersSent) send(response, 500, JSON.stringify({ ok: false }));
      else response.end();
    }
  });
  server.listen(port, host);
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = start();
  server.on("listening", () => {
    const address = server.address();
    console.log(`AI trend reader at http://${address.address}:${address.port}`);
  });
}

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

const root = resolve("dist");
const basePath = process.env.BLOODPROBE_BASE_PATH ?? "/";
const base = `/${basePath.split("/").filter(Boolean).join("/")}/`.replace(/^\/\/$/, "/");
const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".mp4": "video/mp4", ".webp": "image/webp" };

createServer(async (request, response) => {
  const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
  if (!pathname.startsWith(base)) { response.writeHead(404).end(); return; }
  const relative = decodeURIComponent(pathname.slice(base.length)).replace(/^\/+/, "");
  const target = resolve(root, relative || "index.html");
  if (target !== root && !target.startsWith(`${root}${sep}`)) { response.writeHead(404).end(); return; }
  const file = pathname.endsWith("/") ? resolve(target, "index.html") : target;
  try {
    const body = await readFile(file);
    response.writeHead(200, { "content-type": mime[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(4173, "127.0.0.1");

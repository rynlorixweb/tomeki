// Run the built Worker with a filesystem-backed ASSETS binding. The Android SPA uses a separate output directory.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { Readable } from "node:stream";
import worker from "../.output/server/index.mjs";

const { values } = parseArgs({
  options: {
    port: { type: "string", default: "4173" },
    host: { type: "string", default: "127.0.0.1" },
  },
});
const root = resolve(".output/public");
const contentTypes = {
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
  ".html": "text/html",
  ".json": "application/json",
};
const ASSETS = {
  async fetch(request) {
    const path = resolve(root, "." + decodeURIComponent(new URL(request.url).pathname));
    if (!path.startsWith(root + sep)) return new Response(null, { status: 404 });
    try {
      return new Response(await readFile(path), {
        headers: { "Content-Type": contentTypes[extname(path)] ?? "application/octet-stream" },
      });
    } catch {
      return new Response(null, { status: 404 });
    }
  },
};
createServer(async (req, res) => {
  try {
    const hasBody = !["GET", "HEAD"].includes(req.method);
    const request = new Request(new URL(req.url, "http://" + req.headers.host), {
      method: req.method,
      headers: req.headers,
      ...(hasBody ? { body: Readable.toWeb(req), duplex: "half" } : {}),
    });
    const response = await worker.fetch(
      request,
      { ASSETS },
      { waitUntil: (p) => Promise.resolve(p).catch(console.error) },
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body && req.method !== "HEAD") Readable.fromWeb(response.body).pipe(res);
    else res.end();
  } catch (error) {
    console.error(error);
    res.writeHead(500);
    res.end("Preview failed");
  }
}).listen(Number(values.port), values.host, () =>
  console.log(`Preview at http://${values.host}:${values.port}`),
);

// Entry shell — http server + routing only, no logic. Binds loopback-only:
// see CLAUDE.md, the allowlist is the only thing standing between this proxy
// and being an open relay.
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { fetchIdx, RateLimitedError } from "./idx-client.js";
import { isAllowed, ENDPOINTS } from "./allowlist.js";
import { serveStatic } from "./static-server.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__dirname, "..", "public");
const HOST = "127.0.0.1";
const PORT = 8000;

async function handleApi(u, res) {
  const path = u.searchParams.get("path") ?? "";
  if (!path.startsWith("/")) {
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "path must start with /" }));
    return;
  }

  let target;
  try {
    target = new URL(path, "https://idx.co.id");
  } catch {
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "malformed path" }));
    return;
  }
  if (!isAllowed(target.pathname)) {
    res.writeHead(403, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "path not allowlisted" }));
    return;
  }

  try {
    const { status, body } = await fetchIdx(target.pathname + target.search);
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(body);
  } catch (e) {
    if (e instanceof RateLimitedError) {
      res.writeHead(429, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "rate limited", retryAfterSeconds: Math.ceil(e.retryAfterMs / 1000) }));
      return;
    }
    res.writeHead(502, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: e.message }));
  }
}

export async function requestHandler(req, res) {
  let u;
  try {
    u = new URL(req.url, `http://${HOST}`);
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain" });
    res.end("malformed request");
    return;
  }

  if (u.pathname === "/endpoints") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(ENDPOINTS));
    return;
  }

  if (u.pathname === "/api") {
    await handleApi(u, res);
    return;
  }

  await serveStatic(PUBLIC_DIR, u.pathname, res);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createServer(requestHandler).listen(PORT, HOST, () => console.log(`http://${HOST}:${PORT}`));
}

// Entry shell — http server + routing only, no logic. Binds loopback-only:
// see CLAUDE.md, the allowlist is the only thing standing between this proxy
// and being an open relay.
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { fetchIdx } from "./idx-client.js";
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

  const target = new URL(path, "https://idx.co.id");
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
    res.writeHead(502, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: e.message }));
  }
}

createServer(async (req, res) => {
  const u = new URL(req.url, `http://${HOST}`);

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
}).listen(PORT, HOST, () => console.log(`http://${HOST}:${PORT}`));

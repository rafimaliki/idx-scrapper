// The only file that talks to idx.co.id. See docs/idx-api.md before touching this —
// idx.co.id fingerprints the TLS handshake, so this must stay a TLS-impersonating
// client. Native fetch/http gets a 403 no matter what headers it sends.
//
// A fresh Impit instance per request, not one shared across the server's lifetime:
// verified live that a long-lived session making repeated requests eventually gets
// Cloudflare's JS "managed challenge" instead of a plain 200/403, even though the TLS
// fingerprint never changed. A new session per request avoids the behavioral flag.
import { Impit } from "impit";

const BASE = "https://idx.co.id";

export async function fetchIdx(pathWithQuery) {
  const impit = new Impit({ browser: "chrome" });
  const r = await impit.fetch(BASE + pathWithQuery);
  const body = await r.text();
  return { status: r.status, body };
}

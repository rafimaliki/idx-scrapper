// The only file that talks to idx.co.id. See docs/idx-api.md before touching this —
// idx.co.id fingerprints the TLS handshake, so this must stay a TLS-impersonating
// client. Native fetch/http gets a 403 no matter what headers it sends.
import { Impit } from "impit";

const BASE = "https://idx.co.id";
const impit = new Impit({ browser: "chrome" });

export async function fetchIdx(pathWithQuery) {
  const r = await impit.fetch(BASE + pathWithQuery);
  const body = await r.text();
  return { status: r.status, body };
}

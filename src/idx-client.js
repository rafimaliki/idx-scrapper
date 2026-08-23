// The only file that talks to idx.co.id. See docs/idx-api.md before touching this —
// idx.co.id fingerprints the TLS handshake, so this must stay a TLS-impersonating
// client. Native fetch/http gets a 403 no matter what headers it sends.
//
// A fresh Impit instance per request, not one shared across the server's lifetime:
// verified live that a long-lived session making repeated requests eventually gets
// Cloudflare's JS "managed challenge" instead of a plain 200/403, even though the TLS
// fingerprint never changed. A new session per request avoids the behavioral flag.
import { Impit } from "impit";
import { cooldownRemainingMs, triggerCooldown, throttled } from "./rate-limiter.js";

const BASE = "https://idx.co.id";

export class RateLimitedError extends Error {
  constructor(retryAfterMs) {
    super("idx.co.id proxy is cooling down after a block/challenge response");
    this.retryAfterMs = retryAfterMs;
  }
}

// Real /primary/* endpoints always return JSON. Cloudflare's block and JS-challenge
// pages are always HTML — that's a more robust tell than any particular status code,
// since the challenge has shown up as both 403 and 429 in the wild.
export async function fetchIdx(pathWithQuery) {
  const remaining = cooldownRemainingMs();
  if (remaining > 0) throw new RateLimitedError(remaining);

  return throttled(async () => {
    const impit = new Impit({ browser: "chrome" });
    const r = await impit.fetch(BASE + pathWithQuery);
    const contentType = r.headers.get("content-type") ?? "";
    const body = await r.text();

    if (!contentType.includes("application/json")) {
      triggerCooldown();
      throw new RateLimitedError(cooldownRemainingMs());
    }

    return { status: r.status, body };
  });
}

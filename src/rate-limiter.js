// Gate in front of idx-client's calls to idx.co.id: paces outgoing requests and, once
// a response looks like a Cloudflare block/challenge, stops sending real requests for a
// while instead of hammering it further. See docs/idx-api.md — session reuse and raw
// request volume have both been observed to trigger it; this defends against both.
//
// ponytail: in-memory, single-process. Fine for a local dev proxy; a multi-process
// deployment would need a shared store instead.
const MIN_INTERVAL_MS = 1000;
const COOLDOWN_MS = 5 * 60 * 1000; // conservative guess — actual Cloudflare duration is unverified

let lastRequestAt = 0;
let cooldownUntil = 0;
let queue = Promise.resolve();

export function cooldownRemainingMs() {
  return Math.max(0, cooldownUntil - Date.now());
}

export function triggerCooldown() {
  cooldownUntil = Date.now() + COOLDOWN_MS;
}

export function throttled(fn) {
  const run = queue.then(async () => {
    const wait = Math.max(0, lastRequestAt + MIN_INTERVAL_MS - Date.now());
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastRequestAt = Date.now();
    return fn();
  });
  queue = run.catch(() => {});
  return run;
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { cooldownRemainingMs, triggerCooldown, throttled } from "../src/rate-limiter.js";

test("no cooldown initially", () => {
  assert.equal(cooldownRemainingMs(), 0);
});

test("triggerCooldown starts a countdown", () => {
  triggerCooldown();
  const remaining = cooldownRemainingMs();
  assert.ok(remaining > 0 && remaining <= 5 * 60 * 1000);
});

test("throttled() serializes calls at least ~1s apart", async () => {
  const first = Date.now();
  await throttled(() => Date.now());
  const second = await throttled(() => Date.now());
  assert.ok(second - first >= 900, `expected >=900ms apart, got ${second - first}ms`);
});

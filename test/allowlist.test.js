import { test } from "node:test";
import assert from "node:assert/strict";
import { isAllowed, ENDPOINTS } from "../src/allowlist.js";

test("allows every listed endpoint path", () => {
  for (const e of ENDPOINTS) {
    assert.equal(isAllowed(e.path), true);
  }
});

test("rejects a path not on the list", () => {
  assert.equal(isAllowed("/primary/Home/GetTopLoser"), false);
});

test("rejects an unrelated host's path smuggled through", () => {
  assert.equal(isAllowed("/etc/passwd"), false);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { requestHandler } from "../src/server.js";

function fakeRes() {
  return {
    statusCode: null,
    body: null,
    writeHead(status) {
      this.statusCode = status;
    },
    end(body) {
      this.body = body;
    },
  };
}

test("a malformed request URL gets 400, not a crash", async () => {
  const res = fakeRes();
  await requestHandler({ url: "//" }, res);
  assert.equal(res.statusCode, 400);
});

test("a malformed /api path gets 400, not a crash", async () => {
  const res = fakeRes();
  await requestHandler({ url: "/api?path=%2F%2F" }, res);
  assert.equal(res.statusCode, 400);
});

test("a non-allowlisted /api path is rejected before hitting idx.co.id", async () => {
  const res = fakeRes();
  await requestHandler({ url: "/api?path=/primary/Home/GetTopLoser" }, res);
  assert.equal(res.statusCode, 403);
});

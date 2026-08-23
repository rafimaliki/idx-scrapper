import { test } from "node:test";
import assert from "node:assert/strict";
import { formatValue } from "../public/js/charts.js";

test("abbreviates large magnitudes", () => {
  assert.equal(formatValue(1227466284000), "1227.5B");
  assert.equal(formatValue(6243279400), "6.2B");
  assert.equal(formatValue(349663900), "349.7M");
  assert.equal(formatValue(4200), "4.2K");
});

test("keeps small values as fixed decimals", () => {
  assert.equal(formatValue(3.157894), "3.16");
  assert.equal(formatValue(0), "0.00");
});

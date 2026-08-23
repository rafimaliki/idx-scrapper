import { test } from "node:test";
import assert from "node:assert/strict";
import { lastNWeekdays } from "../src/history-fetcher.js";

function isWeekend(yyyymmdd) {
  const y = Number(yyyymmdd.slice(0, 4));
  const m = Number(yyyymmdd.slice(4, 6)) - 1;
  const d = Number(yyyymmdd.slice(6, 8));
  const day = new Date(y, m, d).getDay();
  return day === 0 || day === 6;
}

test("returns exactly N dates, oldest to newest, no weekends, no duplicates", () => {
  const dates = lastNWeekdays(21);
  assert.equal(dates.length, 21);
  assert.equal(new Set(dates).size, 21);
  assert.ok(dates.every((d) => !isWeekend(d)));
  assert.ok(dates.every((d, i) => i === 0 || d > dates[i - 1]));
});

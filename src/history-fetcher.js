// Assembles a daily closing-price series for an index by calling GetIndexSummary once
// per trading day — IDX has no date-range/batch param (see docs/idx-api.md). Cached in
// memory since a past day's close never changes; only today's is still "live".
import { fetchIdx, RateLimitedError } from "./idx-client.js";

const CACHE_TTL_MS = 4 * 60 * 60 * 1000; // ponytail: fixed TTL, tune if usage shows it's wrong
const cache = new Map();

function toYYYYMMDD(d) {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}

// Oldest -> newest, weekends skipped (no Indonesian holiday calendar — a holiday just
// costs one wasted request that comes back with no matching row, not an error).
export function lastNWeekdays(n) {
  const dates = [];
  const d = new Date();
  while (dates.length < n) {
    const day = d.getDay();
    if (day !== 0 && day !== 6) dates.push(toYYYYMMDD(d));
    d.setDate(d.getDate() - 1);
  }
  return dates.reverse();
}

export async function fetchIndexHistory(indexCode, days) {
  const key = `${indexCode}:${days}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached.series;

  const series = [];
  for (const date of lastNWeekdays(days)) {
    try {
      const { status, body } = await fetchIdx(`/primary/TradingSummary/GetIndexSummary?length=50&start=0&date=${date}`);
      if (status !== 200) continue;
      const row = JSON.parse(body).data?.find((r) => r.IndexCode === indexCode);
      if (row) series.push({ date: row.Date.slice(0, 10), close: row.Close });
    } catch (e) {
      if (e instanceof RateLimitedError) break; // stop, keep whatever we already have
    }
  }

  cache.set(key, { fetchedAt: Date.now(), series });
  return series;
}

import { barChart } from "./charts.js";

// Backoff on a real block/challenge is server-side (src/rate-limiter.js). This just
// skips polling while the tab isn't visible, to keep baseline request volume down.
const REFRESH_MS = 60_000;

async function fetchJson(path, query) {
  const res = await fetch(`/api?path=${encodeURIComponent(`${path}?${query}`)}`);
  if (!res.ok) {
    const info = await res.json().catch(() => ({}));
    throw new Error(info.retryAfterSeconds ? `rate limited, retry in ${info.retryAfterSeconds}s` : `status ${res.status}`);
  }
  return res.json();
}

async function loadMover(slotId, path, query, field, unit) {
  const slot = document.getElementById(slotId);
  try {
    const data = await fetchJson(path, query);
    const items = data.map((d) => ({ label: d.Code, value: Number(d[field]) }));
    slot.replaceChildren(barChart(items, unit));
  } catch (e) {
    slot.textContent = `error: ${e.message}`;
  }
}

async function loadStat(id, path, query) {
  const el = document.getElementById(id);
  try {
    const data = await fetchJson(path, query);
    el.textContent = data.recordsTotal ?? "—";
    el.title = "";
  } catch (e) {
    el.textContent = e.message.startsWith("rate limited") ? "LIMITED" : "ERR";
    el.title = e.message;
  }
}

async function refreshAll() {
  document.getElementById("last-updated").textContent = "loading…";
  await Promise.all([
    loadMover("chart-value", "/primary/Home/GetTopValue", "resultCount=5", "Value", ""),
    loadMover("chart-gainer", "/primary/Home/GetTopGainer", "resultCount=5", "Percent", "%"),
    loadMover("chart-volume", "/primary/Home/GetTopVolume", "resultCount=5", "Volume", ""),
    loadStat("stat-summary", "/primary/TradingSummary/GetIndexSummary", "length=10&start=0"),
    loadStat("stat-stock", "/primary/StockData/GetSecuritiesStock", "start=0&length=5"),
    loadStat("stat-company", "/primary/ListedCompany/GetCompanyProfiles", "start=0&length=5"),
  ]);
  document.getElementById("last-updated").textContent = new Date().toLocaleTimeString();
}

document.getElementById("refresh").addEventListener("click", refreshAll);
refreshAll();
setInterval(() => {
  if (!document.hidden) refreshAll();
}, REFRESH_MS);

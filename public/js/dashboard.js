import { barChart, divergingBarChart, lineChart, formatValue } from "./charts.js";

// Backoff on a real block/challenge is server-side (src/rate-limiter.js). This just
// skips polling while the tab isn't visible, to keep baseline request volume down.
const REFRESH_MS = 60_000;

// IDX-IC sector classification — the 11 sector indices inside GetIndexSummary's
// response, picked out by code since plenty of non-sector indices also start "IDX".
// The chart is now full-width, wide enough for a readable name directly on the bar;
// fullLabel (shown on hover) spells out the ones still abbreviated.
const SECTORS = [
  ["IDXENERGY", "Energy", "Energy"],
  ["IDXBASIC", "Basic Mat.", "Basic Materials"],
  ["IDXINDUST", "Industrials", "Industrials"],
  ["IDXNONCYC", "Non-Cyclic.", "Consumer Non-Cyclicals"],
  ["IDXCYCLIC", "Cyclicals", "Consumer Cyclicals"],
  ["IDXHEALTH", "Healthcare", "Healthcare"],
  ["IDXFINANCE", "Financials", "Financials"],
  ["IDXPROPERT", "Property", "Properties & Real Estate"],
  ["IDXTECHNO", "Technology", "Technology"],
  ["IDXINFRA", "Infra", "Infrastructure"],
  ["IDXTRANS", "Transport", "Transportation & Logistics"],
];

const BENCHMARKS = ["COMPOSITE", "LQ45", "IDX30", "IDX80", "KOMPAS100", "JII", "ISSI"];

async function fetchJson(path, query) {
  const res = await fetch(`/api?path=${encodeURIComponent(`${path}?${query}`)}`);
  if (!res.ok) {
    const info = await res.json().catch(() => ({}));
    throw new Error(info.retryAfterSeconds ? `rate limited, retry in ${info.retryAfterSeconds}s` : `status ${res.status}`);
  }
  return res.json();
}

function percentChange(row) {
  return (row.Change / row.Previous) * 100;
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

function setHeroChange(changeValue, percentValue) {
  const el = document.getElementById("ihsg-change");
  const positive = changeValue >= 0;
  el.className = `hero-change ${positive ? "pos" : "neg"}`;
  el.textContent = `${positive ? "▲" : "▼"} ${positive ? "+" : ""}${changeValue.toFixed(2)} (${positive ? "+" : ""}${percentValue.toFixed(2)}%)`;
  // The overview panel's top rule doubles as a market-direction cue.
  document.getElementById("overview-panel").style.setProperty("--sec", positive ? "var(--pos)" : "var(--neg)");
}

function renderBenchmarkTable(byCode) {
  const wrap = document.getElementById("benchmark-table");
  const table = document.createElement("table");
  table.className = "index-table";
  const thead = document.createElement("thead");
  thead.innerHTML = "<tr><th>Index</th><th>Close</th><th>Change</th><th>%</th></tr>";
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  for (const code of BENCHMARKS) {
    const row = byCode.get(code);
    const tr = document.createElement("tr");
    if (!row) {
      tr.innerHTML = `<td>${code}</td><td colspan="3" class="num">no data</td>`;
      tbody.appendChild(tr);
      continue;
    }
    const pct = percentChange(row);
    const sign = pct >= 0 ? "pos" : "neg";
    const nameCell = document.createElement("td");
    nameCell.textContent = code;
    const closeCell = document.createElement("td");
    closeCell.className = "num";
    closeCell.textContent = row.Close.toFixed(2);
    const changeCell = document.createElement("td");
    changeCell.className = `num ${sign}`;
    changeCell.textContent = `${row.Change >= 0 ? "+" : ""}${row.Change.toFixed(2)}`;
    const pctCell = document.createElement("td");
    pctCell.className = `num ${sign}`;
    pctCell.textContent = `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`;
    tr.append(nameCell, closeCell, changeCell, pctCell);
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  wrap.replaceChildren(table);
}

async function loadIndexSummary() {
  const sectorSlot = document.getElementById("chart-sector");
  try {
    const data = await fetchJson("/primary/TradingSummary/GetIndexSummary", "length=50&start=0");
    const byCode = new Map(data.data.map((row) => [row.IndexCode, row]));

    const composite = byCode.get("COMPOSITE");
    if (composite) {
      document.getElementById("ihsg-close").textContent = composite.Close.toFixed(2);
      setHeroChange(composite.Change, percentChange(composite));
      document.getElementById("ihsg-value").textContent = formatValue(composite.Value);
      document.getElementById("ihsg-volume").textContent = formatValue(composite.Volume);
    }

    const sectorItems = SECTORS.map(([code, label, fullLabel]) => {
      const row = byCode.get(code);
      return row ? { label, fullLabel, value: percentChange(row) } : null;
    })
      .filter(Boolean)
      .sort((a, b) => b.value - a.value);
    sectorSlot.replaceChildren(divergingBarChart(sectorItems, "%"));

    renderBenchmarkTable(byCode);
  } catch (e) {
    sectorSlot.textContent = `error: ${e.message}`;
  }
}

async function loadHistory() {
  const slot = document.getElementById("chart-history");
  try {
    const res = await fetch("/history?index=COMPOSITE&days=21");
    if (!res.ok) {
      const info = await res.json().catch(() => ({}));
      throw new Error(info.retryAfterSeconds ? `rate limited, retry in ${info.retryAfterSeconds}s` : `status ${res.status}`);
    }
    const { series } = await res.json();
    if (series.length < 2) {
      slot.textContent = series.length ? "not enough data yet" : "no data";
      return;
    }

    const items = series.map((p) => ({ label: p.date.slice(5), fullLabel: p.date, value: p.close }));
    slot.replaceChildren(lineChart(items));

    const change = series[series.length - 1].close - series[0].close;
    const pct = (change / series[0].close) * 100;
    const badge = document.getElementById("history-badge");
    badge.className = `badge ${change >= 0 ? "ok" : "err"}`;
    badge.textContent = `${change >= 0 ? "+" : ""}${change.toFixed(2)} (${change >= 0 ? "+" : ""}${pct.toFixed(2)}%) over ${series.length}d`;
  } catch (e) {
    slot.textContent = `error: ${e.message}`;
  }
}

async function refreshAll() {
  document.getElementById("last-updated").textContent = "loading…";
  await Promise.all([
    loadIndexSummary(),
    loadHistory(),
    loadMover("chart-value", "/primary/Home/GetTopValue", "resultCount=5", "Value", ""),
    loadMover("chart-gainer", "/primary/Home/GetTopGainer", "resultCount=5", "Percent", "%"),
    loadMover("chart-volume", "/primary/Home/GetTopVolume", "resultCount=5", "Volume", ""),
  ]);
  document.getElementById("last-updated").textContent = new Date().toLocaleTimeString();
}

document.getElementById("refresh").addEventListener("click", refreshAll);
refreshAll();
setInterval(() => {
  if (!document.hidden) refreshAll();
}, REFRESH_MS);

const endpointSelect = document.getElementById("endpoint");
const queryInput = document.getElementById("query");
const fetchBtn = document.getElementById("fetch");
const statusBadge = document.getElementById("status");
const timingBadge = document.getElementById("timing");
const result = document.getElementById("result");
const count = document.getElementById("count");

let endpoints = [];

async function loadEndpoints() {
  const res = await fetch("/endpoints");
  endpoints = await res.json();
  count.textContent = `${endpoints.length} LOADED`;
  endpointSelect.innerHTML = endpoints
    .map((e) => `<option value="${e.path}">${e.label}</option>`)
    .join("");
  applyDefaultQuery();
}

function applyDefaultQuery() {
  const chosen = endpoints.find((e) => e.path === endpointSelect.value);
  queryInput.value = chosen?.defaultQuery ?? "";
}

async function runFetch() {
  const path = `${endpointSelect.value}?${queryInput.value}`;
  fetchBtn.disabled = true;
  statusBadge.className = "badge muted";
  statusBadge.textContent = "…";
  result.textContent = "loading";

  const started = performance.now();
  try {
    const res = await fetch(`/api?path=${encodeURIComponent(path)}`);
    const elapsed = Math.round(performance.now() - started);
    const body = await res.text();

    statusBadge.className = `badge ${res.ok ? "ok" : "err"}`;
    statusBadge.textContent = res.status;
    timingBadge.textContent = `${elapsed}ms`;

    try {
      result.textContent = JSON.stringify(JSON.parse(body), null, 2);
    } catch {
      result.textContent = body;
    }
  } catch (e) {
    statusBadge.className = "badge err";
    statusBadge.textContent = "ERR";
    result.textContent = e.message;
  } finally {
    fetchBtn.disabled = false;
  }
}

endpointSelect.addEventListener("change", applyDefaultQuery);
fetchBtn.addEventListener("click", runFetch);
loadEndpoints();

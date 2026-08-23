// Downloads link straight to idx.co.id, not through /api: a real browser navigating
// there has a legitimate TLS fingerprint on its own — only the JSON search calls below
// need this proxy. See docs/idx-api.md.
const state = {
  page: 1,
  pageSize: 10,
  year: new Date().getFullYear(),
  period: "tw1",
  reportType: "rdf",
  emitenType: "s",
  code: "",
};

const els = {
  year: document.getElementById("f-year"),
  period: document.getElementById("f-period"),
  reportType: document.getElementById("f-report-type"),
  emitenType: document.getElementById("f-emiten-type"),
  code: document.getElementById("f-code"),
  search: document.getElementById("search"),
  tableWrap: document.getElementById("table-wrap"),
  count: document.getElementById("count"),
  prev: document.getElementById("prev"),
  next: document.getElementById("next"),
  pageIndicator: document.getElementById("page-indicator"),
};

els.year.value = state.year;

let totalPages = 1;

async function search() {
  state.year = Number(els.year.value) || new Date().getFullYear();
  state.period = els.period.value;
  state.reportType = els.reportType.value;
  state.emitenType = els.emitenType.value;
  state.code = els.code.value.trim().toUpperCase();

  els.tableWrap.textContent = "loading…";

  const query = new URLSearchParams({
    indexFrom: state.page - 1,
    pageSize: state.pageSize,
    year: state.year,
    reportType: state.reportType,
    EmitenType: state.emitenType,
    periode: state.period,
    kodeEmiten: state.code,
    SortColumn: "",
    SortOrder: "asc",
  });

  try {
    const path = `/primary/ListedCompany/GetFinancialReport?${query}`;
    const res = await fetch(`/api?path=${encodeURIComponent(path)}`);
    if (!res.ok) {
      const info = await res.json().catch(() => ({}));
      throw new Error(info.retryAfterSeconds ? `rate limited, retry in ${info.retryAfterSeconds}s` : `status ${res.status}`);
    }
    const data = await res.json();
    totalPages = Math.max(1, Math.ceil((data.ResultCount ?? 0) / state.pageSize));
    els.count.textContent = `${data.ResultCount ?? 0} RESULTS`;
    renderTable(data.Results ?? []);
  } catch (e) {
    els.tableWrap.textContent = `error: ${e.message}`;
    els.count.textContent = "0 RESULTS";
    totalPages = 1;
  }
  els.pageIndicator.textContent = `page ${state.page} / ${totalPages}`;
}

function td(text) {
  const cell = document.createElement("td");
  cell.textContent = text;
  return cell;
}

function renderTable(rows) {
  if (!rows.length) {
    els.tableWrap.textContent = "No reports match these filters.";
    return;
  }

  const table = document.createElement("table");
  table.className = "report-table";
  const thead = document.createElement("thead");
  thead.innerHTML = "<tr><th>Code</th><th>Company</th><th>Period</th><th>Files</th></tr>";
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  for (const row of rows) {
    const tr = document.createElement("tr");
    tr.append(td(row.KodeEmiten), td(row.NamaEmiten), td(`${row.Report_Period} ${row.Report_Year}`));

    const filesCell = document.createElement("td");
    filesCell.className = "files";
    for (const a of row.Attachments ?? []) {
      const link = document.createElement("a");
      link.href = "https://idx.co.id" + encodeURI(a.File_Path);
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = a.File_Type.replace(".", "").toUpperCase();
      filesCell.append(link, " ");
    }
    tr.appendChild(filesCell);
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  els.tableWrap.replaceChildren(table);
}

els.search.addEventListener("click", () => {
  state.page = 1;
  search();
});
els.prev.addEventListener("click", () => {
  if (state.page > 1) {
    state.page--;
    search();
  }
});
els.next.addEventListener("click", () => {
  if (state.page < totalPages) {
    state.page++;
    search();
  }
});

search();

// Single source of truth for which idx.co.id paths this proxy will forward.
// Add an endpoint here — server.js and the frontend both read from this list.
export const ENDPOINTS = [
  { path: "/primary/Home/GetTopValue", label: "Top Value", defaultQuery: "resultCount=7" },
  { path: "/primary/Home/GetTopGainer", label: "Top Gainer", defaultQuery: "resultCount=7" },
  { path: "/primary/Home/GetTopVolume", label: "Top Volume", defaultQuery: "resultCount=7" },
  { path: "/primary/TradingSummary/GetIndexSummary", label: "Index Summary", defaultQuery: "length=10&start=0" },
  { path: "/primary/StockData/GetSecuritiesStock", label: "Securities Stock", defaultQuery: "start=0&length=5" },
  { path: "/primary/ListedCompany/GetCompanyProfiles", label: "Company Profiles", defaultQuery: "start=0&length=5" },
  {
    path: "/primary/ListedCompany/GetFinancialReport",
    label: "Financial Report",
    defaultQuery: "indexFrom=0&pageSize=10&year=2025&reportType=rdf&EmitenType=s&periode=tw1&kodeEmiten=&SortColumn=&SortOrder=asc",
  },
  { path: "/primary/Helper/GetEmiten", label: "Emiten List", defaultQuery: "emitenType=s" },
];

const ALLOWED_PATHS = new Set(ENDPOINTS.map((e) => e.path));

export function isAllowed(pathname) {
  return ALLOWED_PATHS.has(pathname);
}

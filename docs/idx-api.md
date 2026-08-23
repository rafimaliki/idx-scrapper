Scope: touching `src/idx-client.js`, adding/removing an allowlisted endpoint, or debugging a 403/503 from idx.co.id.

# IDX API access

Verified live 2026-08-23. Every claim below was executed, not assumed.

## The core problem

`idx.co.id` sits behind Cloudflare bot management, which fingerprints the **TLS/HTTP2
handshake** (JA3/JA4). Any client whose fingerprint isn't a real browser gets `403
Forbidden` with an empty body — regardless of headers, cookies, or User-Agent. Confirmed
403 from PowerShell, Python `requests`/`urllib`, `curl.exe`, and Node native `fetch`,
even against the plain homepage.

**The fix is TLS impersonation. Nothing else.** `impit` (`browser: "chrome"`) is the
verified working library for Node — it's a native Rust/reqwest binding, no child
process. `got-scraping` also works but has a larger dep tree. `cycletls` hangs (spawns a
Go sidecar) — don't use it.

## Do not retry these (each tested and disproven)

- Cookie warm-up request to `/id` before the real call — cold session returns 200 anyway.
- Copying `__cf_bm`, `_cfuvid`, `EGRUM`, `auth.strategy` cookies out of a browser —
  they're bound to the originating client's fingerprint and do nothing replayed elsewhere.
- `Referer` header, `EGRUM: isAjax:true` header.
- Full `Sec-Fetch-*` / browser-shaped `User-Agent` headers alone — not sufficient without
  TLS impersonation.
- Adding a proxy config — no proxy is involved, the 403 comes from Cloudflare's edge.

## CORS

IDX sends no `Access-Control-Allow-Origin`. A browser page cannot call these endpoints
directly even once TLS is solved. The backend proxy (`src/idx-client.js` +
`src/server.js`) is mandatory, not a convenience.

## Verified endpoints

```
200  /primary/Home/GetTopValue?resultCount=7
200  /primary/Home/GetTopGainer?resultCount=7
200  /primary/Home/GetTopVolume?resultCount=7
200  /primary/TradingSummary/GetIndexSummary?length=10&start=0
200  /primary/StockData/GetSecuritiesStock?start=0&length=5
200  /primary/ListedCompany/GetCompanyProfiles?start=0&length=5
200  /primary/ListedCompany/GetFinancialReport?indexFrom=0&pageSize=10&year=2025&reportType=rdf&EmitenType=s&periode=tw1&kodeEmiten=&SortColumn=&SortOrder=asc
200  /primary/Helper/GetEmiten?emitenType=s

503  /primary/Home/GetTopLoser
503  /primary/Home/GetTopFrequency
503  /primary/Home/GetIndexData
```

**`503` means the path doesn't exist** (IDX's own router, HTML error page) — it is not a
block. A real block is `403` with an empty body. Don't conflate them when debugging.

Rate limiting: 10 rapid sequential requests (fresh process) all returned 200, no
per-request throttling observed at that volume — not stress-tested beyond that, be
reasonable. The only throttling behavior actually found is session-scoped, not
request-count-scoped: see "Verified: session reuse triggers the JS challenge on its
own" below. This proxy adds no rate limiting or backoff of its own.

### Response shapes — there are two

`Home/*` returns a bare array:

```json
[{"Code":"BUMI","Price":196.0,"Change":6.0,"Percent":3.157,
  "Volume":6243279400.0,"Value":1227466284000.0,"Frequency":91475.0}]
```

Everything else returns a DataTables envelope:

```json
{"draw":0,"recordsTotal":962,"recordsFiltered":962,"data":[ ... ]}
```

### Known quirk

`GetSecuritiesStock` **ignores `length`** — `?start=0&length=5` returns all 962 rows
(132 KB). Paginate client-side or expect the full payload.

## Financial & annual reports

`GetFinancialReport` was found by fetching the Nuxt page
`https://idx.co.id/id/perusahaan-tercatat/laporan-keuangan-dan-tahunan` and grepping its
`/_nuxt/*.js` chunks for `/primary/` — the initial HTML is client-rendered and has no
API calls embedded. Params, read straight out of the component source:

| Param | Meaning | Values seen |
|---|---|---|
| `reportType` | statement vs annual report | `rdf` = financial statement, `rda` = annual report |
| `periode` | which period | `tw1`/`tw2`/`tw3` = quarters 1-3, `audit` = annual/audited |
| `EmitenType` | security type | `s` stock, `o` bond, `etf`, `dd`, `eba`, `so`, `*` all |
| `year`, `kodeEmiten`, `indexFrom`, `pageSize`, `SortColumn`, `SortOrder` | as named | `kodeEmiten` blank = all companies |

Each result's `Attachments[]` gives the actual files — `File_Path` is a path under
`/Portals/0/StaticData/ListedCompanies/...` (PDF/XLSX/ZIP per report).

**File downloads are not proxied — they link straight to idx.co.id.** TLS
fingerprinting only ever blocked *this proxy's* server-to-server requests; a user's own
browser navigating to a link has a real TLS fingerprint already and was never blocked
(verified: `GET` on a `File_Path` directly, `200`, correct content-type, no challenge).
`public/reports.js` builds attachment links as `https://idx.co.id` + `encodeURI(File_Path)`
rather than routing them through `/api`. Don't "fix" this into a proxy route — it would
add binary-response handling for zero benefit.

`GetEmiten` (`/primary/Helper/GetEmiten?emitenType=s`) returns the full company code/name
list used to populate the site's own autocomplete — same access rules as everything else.

## If it starts 403ing again

1. Confirm it's a real block: `403` + empty body, not `503` + HTML.
2. If the body is an interstitial HTML page (`<title>Just a moment...</title>`,
   `cType: 'managed'`), that's Cloudflare's JS managed challenge, not a plain block —
   see the session-reuse note below before touching the impersonation profile.
3. Bump the impersonation target in `src/idx-client.js` (a newer `browser` value) —
   Cloudflare's fingerprint set moves, so an old profile eventually stops matching.
4. If the JS challenge persists with a fresh session and a current profile, TLS
   impersonation alone is no longer enough — escalate to a real browser
   (Playwright/Puppeteer), issuing the API call via the page's own request context.
5. `node-libcurl` against a curl-impersonate build is the middle option between the two.

### Verified: session reuse triggers the JS challenge on its own

Live-observed 2026-08-23: a single long-lived `Impit` session making ~12-15 requests
over ~20 minutes started getting the managed-challenge interstitial on every request —
same TLS fingerprint, same `browser: "chrome"` profile, no code change. A brand new
process hitting the identical URL immediately after got a clean `200`. Restarting the
server (fresh `Impit` instance) cleared it instantly.

Conclusion: Cloudflare is scoring **session/velocity behavior**, not just the TLS
fingerprint. `src/idx-client.js` now creates a fresh `Impit` instance per request
instead of one shared across the server's lifetime — confirmed 6/6 consecutive requests
`200` afterward. If this proxy ever needs connection reuse for performance, recycle the
session every N requests or M minutes rather than going back to one session forever.

## Open relay risk

The proxy forwards any path under the allowlist in `src/allowlist.js`. If the server
ever binds to anything other than `127.0.0.1`, every allowlisted path becomes reachable
by anyone — keep the allowlist tight and the bind address loopback-only unless a real
deployment need shows up.

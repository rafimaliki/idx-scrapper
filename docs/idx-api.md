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
reasonable. Two throttling signals have actually been found, both session/velocity
scored rather than a hard per-request count: see "Verified: session reuse triggers the
JS challenge on its own" below, and "Verified: cumulative volume triggers it too, as
429" further down. `src/rate-limiter.js` now sits in front of every call to idx.co.id —
see that section for what it does.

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

### `GetIndexSummary` is the highest-value endpoint here, and it's easy to undersell

`?length=50&start=0` returns **all 45 IDX indices in one call** — IHSG (`IndexCode:
"COMPOSITE"`), every benchmark (`LQ45`, `IDX30`, `IDX80`, `KOMPAS100`, `JII`, `ISSI`,
...), and, critically, **all 11 IDX-IC sector indices**: `IDXENERGY`, `IDXBASIC`,
`IDXINDUST`, `IDXNONCYC`, `IDXCYCLIC`, `IDXHEALTH`, `IDXFINANCE`, `IDXPROPERT`,
`IDXTECHNO`, `IDXINFRA`, `IDXTRANS`. Don't prefix-match `"IDX"` to find the sectors —
plenty of non-sector indices share that prefix (`IDX30`, `IDXHIDIV20`, `IDXBUMN20`,
`IDXSMC-LIQ`, ...). The 11 codes above are the complete, fixed list; `public/js/dashboard.js`
hardcodes them with display labels.

Each row is `{No, IndexSummaryID, Date, IndexCode, Previous, Highest, Lowest, Close,
NumberOfStock, Change, Volume, Value, Frequency, MarketCapital}` — no `Percent` field,
compute it as `Change / Previous * 100`. `NumberOfStock` is the index's constituent
count, not "stocks traded today" — don't label it that way in UI.

This single, already-allowlisted endpoint is what actually makes the Dashboard useful
for market analysis (market overview + sector performance + benchmarks) — before
reaching for a new endpoint, check whether the data is already sitting unused in a
response you're already fetching.

### Historical data exists, but costs one request per trading day

`GetIndexSummary` accepts a `date=YYYYMMDD` param — confirmed live: `date=20260701` and
`date=20260821` returned genuinely different `Close`/`Change`/`IndexSummaryID` values
for COMPOSITE, not the same row twice. Found via IDX's own "Historikal" tab on
`/id/data-pasar/ringkasan-perdagangan/ringkasan-indeks` — reverse-engineered its lazy
chunk (webpack chunk ids `[1,2,5,15]`, resolved via the id→hash manifest that lives in
the common `a5dd43c.js` runtime chunk fetched on every page — that manifest is the way
to find any lazy component's chunk without guessing).

There is **no date-range/batch parameter** — the "Historikal" tab itself is a
single-date table lookup, not a chart, and takes one date at a time. A real time series
(daily closes over N days) means **N separate requests**, one per trading day. IDX
trades ~5 days/week, so a 1-month series is ~21 requests, 6 months is ~125. At this
proxy's 1s/request pace (`src/rate-limiter.js`) that's minutes of sequential requests,
and — given the session/volume-triggered blocks already documented above — a real risk
of tripping another cooldown on a naive "just fetch the whole range" implementation.

If building a historical chart: default to a short range (days, not months), cache the
assembled series server-side so a repeat view is free, and treat a long range as
something the user opts into rather than the default — not something to fetch eagerly
on every page load.

`GetStockSummary` (`/primary/TradingSummary/GetStockSummary`, found via the
`ringkasan-saham` page, `4efca17.js`) returns today's OHLC-ish snapshot for every listed
stock in one call — likely accepts the same `date` param by the same pattern (not yet
confirmed live), which is the path to a per-stock historical chart like Google
Finance's, filtering the response to one `Code`.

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

1. Confirm it's a real block: `403` (or `429`) + empty/HTML body, not `503` + HTML.
2. If the body is an interstitial HTML page (`<title>Just a moment...</title>`,
   `cType: 'managed'`), that's Cloudflare's JS managed challenge, not a plain block —
   it's shown up as both `403` and `429`. See the session-reuse and cumulative-volume
   notes below before touching the impersonation profile.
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

### Verified: cumulative volume triggers it too, as 429

Live-observed 2026-08-23, later the same day: after several hours of development
traffic (many dozens of requests, fresh session per request the whole time — the fix
above was already in place), `/api` started returning `429` with the same "Just a
moment..." interstitial body as the 403 case. No `Retry-After` header was present —
Cloudflare gives no programmatic timer for when it clears. It cleared on its own after a
wait (exact duration not pinned down; don't stress-test this deliberately).

This is a **second, separate signal** from the session-reuse one: it wasn't one session
reused too long, since sessions were already fresh-per-request. It reads as an
IP-scoped, cumulative-volume score. Two conclusions:

- Both signals are session/velocity scored, not a fixed "N requests per minute" limit —
  so pacing alone doesn't fully protect against this one; backing off after it happens
  is what actually matters.
- `src/rate-limiter.js` now does two things in front of every `idx-client.js` call:
  paces requests to a minimum 1s apart, and — since a real `/primary/*` response is
  always JSON while every block/challenge page seen so far (403 *or* 429) has been HTML —
  treats **any non-JSON response as a block**, regardless of status code, and stops
  sending real requests to idx.co.id for a conservative 5-minute cooldown. Requests made
  during that cooldown fail fast locally with `429` + `retryAfterSeconds`, without
  touching idx.co.id again. That 5-minute figure is a guess, not a measured Cloudflare
  duration — tighten or loosen it in `src/rate-limiter.js` if real usage shows it's
  off.

## Open relay risk

The proxy forwards any path under the allowlist in `src/allowlist.js`. If the server
ever binds to anything other than `127.0.0.1`, every allowlisted path becomes reachable
by anyone — keep the allowlist tight and the bind address loopback-only unless a real
deployment need shows up.

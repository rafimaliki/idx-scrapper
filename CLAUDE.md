# idx-scrapper

Local proxy + web UI that fetches Indonesia Stock Exchange (idx.co.id) internal JSON
endpoints and renders them for a human. Node.js backend, vanilla frontend, no build step.

```
npm install
npm start        # http://localhost:8000
npm test
```

## Hard constraints

- **TLS impersonation, not headers** — idx.co.id fingerprints the TLS/HTTP2 handshake
  (Cloudflare JA3/JA4). Any client without a real-browser fingerprint gets `403` no
  matter what headers or cookies it sends. `src/idx-client.js` must go through `impit`
  (or an equivalent TLS-impersonating client) — never native `fetch`/`http` to
  idx.co.id. See `docs/idx-api.md` before touching this file.
- **Backend proxy is mandatory, not optional** — IDX sends no CORS headers, so the
  browser can never call idx.co.id directly. The frontend only ever talks to this
  server's own `/api` route.
- **Path allowlist on `/api`** — the proxy forwards to an upstream host; without an
  allowlist it's an open relay. `src/allowlist.js` is the single source of truth for
  which `/primary/*` paths are servable. Adding an endpoint means adding it there, not
  loosening the check.
- **Bind to `127.0.0.1`** — this is a local tool. Binding wider turns the allowlist gap
  into a real exposure; if that ever needs to change, it's a deliberate decision, not a
  default.
- **Report file downloads link directly to idx.co.id, never through `/api`** — TLS
  fingerprinting only blocks server-to-server requests; a user's real browser navigating
  to a link was never blocked. Don't add a binary-proxy route for this.
- **`idx-client.js` creates a new `Impit` session per request, never a shared one** —
  verified live: a long-lived session making repeated requests eventually draws
  Cloudflare's JS "managed challenge" even with an unchanged TLS fingerprint. Don't
  hoist the client back to module scope for a "performance" win.
- **All calls to idx.co.id go through `src/rate-limiter.js`** — it paces requests and
  triggers a cooldown on any non-JSON response (the block/challenge page is always
  HTML, regardless of status code — verified as both `403` and `429`). Don't call
  `impit` directly from anywhere except `idx-client.js`.
- **Historical data costs one request per trading day — there's no range param.**
  `src/history-fetcher.js` fetches N weekdays sequentially and caches the assembled
  series (4h TTL). Keep default ranges short (days, not months) and treat a long range
  as something a user opts into, never the default — see docs/idx-api.md.

## Layout

```
idx-scrapper/
├── public/                served as-is, no build step. HTML = routes, at the root;
│   │                      css/ and js/ hold assets those routes load.
│   ├── index.html           Dashboard — the landing page, auto-refreshing market overview
│   ├── reports.html          Reports — financial/annual report browser
│   ├── explorer.html          API Explorer — manual endpoint playground, secondary
│   ├── how-it-works.html       the scraping mechanism, written up for a human
│   ├── css/
│   │   ├── style.css           shared tokens + components (panel, badge, btn, nav, fields)
│   │   ├── explorer.css        Explorer-only styles
│   │   ├── dashboard.css       Dashboard-only styles
│   │   ├── reports.css         Reports-only styles (table, pager)
│   │   └── how-it-works.css    How It Works-only styles (prose, diagram)
│   └── js/
│       ├── nav.js              shared nav, single source of truth for page links
│       ├── charts.js           hand-rolled SVG bar chart, no charting lib
│       ├── app.js              Explorer logic, talks only to /api
│       ├── dashboard.js        Dashboard logic, talks only to /api
│       └── reports.js          Reports logic — search via /api, downloads link direct
├── src/
│   ├── server.js            entry shell — http server + routing only, no logic
│   ├── idx-client.js         impit wrapper — the only file that talks to idx.co.id
│   ├── rate-limiter.js        throttle + cooldown gate in front of idx-client's calls
│   ├── history-fetcher.js      assembles a daily series from N single-day requests, cached
│   ├── allowlist.js          permitted /primary/* paths — edit here to add an endpoint
│   └── static-server.js      serves public/
├── docs/
│   └── idx-api.md            endpoint reference, response shapes, failure playbook
├── test/
│   └── allowlist.test.js, history-fetcher.test.js, ...
├── package.json
└── .gitignore
```

## Code rules

- **karpathy-guidelines** — surgical diffs, no speculative scope, state assumptions,
  leave a verifiable check.
- **ponytail (full)** — laziest thing that works. Mark shortcuts
  `// ponytail: <ceiling>, <upgrade path>`.
- **caveman (ultra)** — chat prose only. Code, comments, commits, and docs stay normal
  clear English.
- **editorial-brutalist** — load it before writing or editing any `public/css/*.css`
  file. `style.css` holds shared tokens/components; page-specific rules go in that
  page's own `<page>.css`, not into `style.css` — that split is what keeps it under the
  ceiling.
- **Font sizes come from the `--fs-*` scale in `style.css`** (`micro`/`body`/`heading`/
  `stat`/`hero`) — never a one-off `rem` value. Dashboard is fully migrated; the other
  pages (Explorer/Reports/How It Works) still have pre-scale one-offs — migrate a page
  when you're already touching its CSS, don't do it as a drive-by on an unrelated change.
  SVG chart text is the one exception: it's fixed in `px` inside the chart's own viewBox
  coordinate system (rem doesn't apply there), chosen to equal `--fs-micro`'s 12px.
- One responsibility per file. **300 lines soft / 500 hard** — past it, split along a
  seam (a group of functions that share state or a subject), not at a line count.
- SOLID, read honestly: one reason to change per file; add a new endpoint by adding a
  line to `allowlist.js`, not by editing a chain of `if`s; `idx-client.js` and
  `static-server.js` each take the narrowest input that does their job.

## Skills

`/feat` for feature work, `/git` for every git/gh operation. Both are repo-agnostic;
conventions here win over their defaults.

## Docs

| File | Read it when… |
|---|---|
| `docs/idx-api.md` | touching `src/idx-client.js`, adding an endpoint to `src/allowlist.js`, debugging a 403/503, or adding a report/file-listing feature |

## Definition of done

- `npm start` serves `http://localhost:8000`; `index.html` loads with the
  editorial-brutalist styling applied.
- A request through `/api` to a verified endpoint (e.g.
  `/api?path=/primary/Home/GetTopValue?resultCount=7`) returns `200` JSON.
- A path not in `src/allowlist.js` gets rejected by the proxy itself, before any
  request reaches idx.co.id.
- `npm test` passes.
- No file over the ceiling without a note in this list saying why.

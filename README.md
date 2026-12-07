# G-SYNC Monitor List

A fast, filterable viewer for NVIDIA's certified G-SYNC monitor list.

**Live:** https://cauze.github.io/gsync-monitors/

## How it works

- The page fetches NVIDIA's published JSON at runtime
  (`g-sync-monitors-specs-latest.json`). NVIDIA serves it with
  `Access-Control-Allow-Origin: *`, so no proxy is needed.
- If that request fails (offline, upstream change, CDN hiccup), the app falls
  back to a build-time snapshot committed at `public/data/monitors.json`.
- The footer shows which source was used. When the snapshot is used, a
  "retry live" button is offered. Append `?snapshot` to the URL to force the
  snapshot path (useful for testing).
- GitHub Actions rebuilds and redeploys daily, so the committed snapshot stays
  reasonably fresh even if the live fetch ever breaks.

## Features

- Filter by certification tier, manufacturer, panel type, resolution, size and HDR.
- Sort any column, including VRR range (by maximum refresh).
- VRR range visualised with a small range bar.
- Search across model and manufacturer.
- Filters live in the URL hash, so views are shareable.
- CSV export of the current result set.
- Single static page, no runtime framework, no external fonts or assets.

## Stack

- [Vite](https://vite.dev/) + TypeScript, plain DOM (no UI framework — the app is
  one table, so a framework would only add weight).
- `scripts/fetch-data.ts` normalises NVIDIA's payload into the shape the UI uses.
  The same normaliser runs in the browser for live data, so there is one
  implementation of the mapping rules.

## Local development

```bash
npm install
npm run data    # writes public/data/monitors.json (optional; committed)
npm run dev     # http://localhost:5173
```

```bash
npm run build   # type-check + production build to dist/
npm run preview # serve dist/
```

## Data mapping notes

- NVIDIA stores some fields as plain strings and others as `{ en: "..." }`
  objects; both are handled.
- Blank certification tier in NVIDIA's data means a native G-SYNC module and is
  displayed as **G-SYNC**.
- Panel types are grouped for filtering: IPS (incl. Nano IPS), VA (incl. MVA),
  TN, OLED (incl. QD-OLED/WOLED), Mini LED, Other.
- Resolution categories are derived from the pixel dimensions; a couple of
  typos in NVIDIA's data (`32560x1440`, `5140x1440`) are corrected.
- Entries listing several sizes (TVs) match a size filter if **any** size is in
  range.

## Deployment

`.github/workflows/deploy.yml` builds on every push to `main`, on demand, and
daily at 04:17 UTC:

1. `npm ci`
2. `npm run data` (best effort — a failure falls back to the committed snapshot)
3. `npm run build`
4. upload and deploy to GitHub Pages

The Vite `base` path is derived from `GITHUB_REPOSITORY`, so the build works for
project pages (`/<repo>/`) without configuration.

If the first deploy fails because Pages is not enabled, set
**Settings → Pages → Source** to **GitHub Actions** once.

## Local git identity

`.gitconfig` is intentionally git-ignored. It is wired in locally with:

```bash
git config --local include.path ../.gitconfig
```

## Licence

MIT — see [LICENSE](LICENSE).

The monitor data itself belongs to NVIDIA and is fetched from their public
G-SYNC list; it is not covered by this licence.

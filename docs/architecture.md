# Architecture

News Hub aggregates articles from curated news sources and shows them in a React dashboard with a category sidebar (Tech, World, Sport), a refresh button, and light/dark mode.

## Layout

```
news-hub/
├── package.json   # orchestration only: `npm run dev` starts server + client
├── client/        # Vite + React 19 + TypeScript
├── server/        # Node + Express + TypeScript
├── src-tauri/     # Tauri v2 desktop shell (Rust)
└── docs/
```

`client/` and `server/` are independent npm packages, each with its own `node_modules` and lockfile. Install a dependency in the package that uses it, not at the root.

## Data flow

```
Browser:  News sources (RSS/Atom) ──► server news.ts (rss-parser) ──► aggregate.ts ──► /api ──► client: filter + render
Desktop:  News sources (RSS/Atom) ──► client feeds.ts (plugin-http + DOMParser) ──► aggregate.ts ──► client: filter + render
```

`server/src/aggregate.ts` is the single, Node-free module holding the normalize / exclude / de-duplicate / source selection / per-feed 10-minute cache rules. `createNewsService(fetchSource)` takes the source fetcher as a parameter; the server (`news.ts`) and the desktop client (`client/src/feeds.ts`) each create one instance. Both import it, so the rules exist once.

1. **Fetching (server).** Sources are fetched server-side because news sites block cross-origin requests from the browser (this applies to the browser build only; see Desktop app). Feeds are parsed with `rss-parser`. HTML scraping is a fallback only for sources without a feed.
2. **Normalizing (server).** Each feed item is mapped to one shared article shape (title, link, source, category, published date, optional image/summary). Feed data is untrusted: missing or malformed fields are dropped or defaulted, and a failing source must not break the whole response.
3. **Serving (server).** `GET /api/news?lang=en|pt` returns the articles, category list and failed sources for that language (default `en`). Feeds of both languages are fetched together and each is cached in memory for 10 minutes, keeping its last successful stories if it fails; `?refresh=1` bypasses the cache (used by the Refresh button). Repeated `exclude=<language>/<topic>/<outlet>` parameters (`sourceKey` in `sources.ts`) name sources that are neither fetched nor included; unknown values are ignored with a warning.
4. **Rendering (client).** The client filters by category locally and calls relative `/api/...` URLs. In development, Vite proxies `/api/*` to `http://localhost:4000` (`client/vite.config.ts`).

## Server

- Express, entry point `server/src/index.ts`, port `PORT` env var (default 4000).
- ESM with `NodeNext` resolution: relative imports need `.js` extensions.
- Routes: `GET /api/health`, `GET /api/news`.
- Curated sources live in `server/src/sources.ts` (name, category, language, feed URL). Categories are derived per language from this list. Duplicate links keep the first source listed. `EXCLUDED_TOPICS` in the same file drops articles in a category whose title or link matches a pattern (e.g. rugby/NFL from Sport).
- `server/src/types.ts` holds the `Article`/`NewsResponse` types; the client imports them from there so both sides stay aligned.
- If `client/dist` exists (after `npm start` / `npm run build`), the server also serves the built client and falls back to `index.html` for any non-`/api` path.

## Desktop app (Tauri)

- `src-tauri/` wraps the built `client/` in a Tauri v2 window (macOS targets `app` and `dmg`, identifier `com.zak.newshub`). It runs without the Express server.
- `client/src/api.ts` `fetchNews` uses `feeds.ts` when `isTauri()` is true, otherwise `/api/news`. `feeds.ts` is loaded with a dynamic `import()` so the browser build never loads `@tauri-apps/plugin-http`.
- `feeds.ts` fetches through `@tauri-apps/plugin-http` (requests go through Rust, so cross-origin limits don't apply) and parses RSS 2.0, RDF and Atom with `DOMParser`. Feed bytes are decoded using the charset from `Content-Type` or the XML prolog.
- plugin-http only allows URLs listed in `src-tauri/capabilities/default.json`. **A new source in `server/src/sources.ts` needs its origin added there**, or it shows up in `failedSources`. Feeds that redirect to another host need that host listed too.
- The cache, Following and the source selection live in memory only. Today's removals are persisted in `localStorage`.
- `tauri dev` starts Vite on 5173 (`npm run dev:client`), so don't run it together with `npm run dev`.

## Client

- Vite dev server on port 5173.
- UI follows the Dribbble "InfoStream Dashboard" shot: left category sidebar, article grid, top bar with Eng/Pt language toggle, refresh and theme toggle.
- Business logic (fetching, filtering) is kept separate from presentational components.
- **Following** (`client/src/following.ts`): the + button on a card follows that story. The Following view shows followed stories plus related ones, found by TF-IDF cosine similarity of headline and summary words (`RELATED_THRESHOLD`). Runs entirely in the browser and is kept in memory per language: it survives Refresh, but not a reload or app restart.
- **Remove for today** (`client/src/removed.ts`, `components/RemovedList.tsx`): the − button on a card hides that article from every view and count, and unfollows it if followed. The Removed view lists removals of the current language with "Add back". Removals are saved in `localStorage` (`removedArticles`) and expire when the local calendar day changes; stored entries are validated on load, and read or write failures only log a warning.
- **Sources** (`client/src/disabledSources.ts`, `components/SourceList.tsx`): lists the current language's sources by topic, built from `server/src/sources.ts`, with a toggle per outlet per topic. A source that is off is hidden from every view and count at once, and the news is reloaded with it excluded (as `exclude` parameters, or passed to `feeds.ts` on desktop). The selection is currently kept in memory only, so a reload or app restart turns every source on.
- **Monitor** (`client/src/search.ts`, `components/MonitorSearch.tsx`): a search over the loaded news of the current language. Searches need at least `MIN_QUERY_LENGTH` (4) characters after trimming. An article matches when its headline or summary contains every query word at the start of a word (case- and accent-insensitive). The submitted search is kept until replaced and re-runs on refreshed news.

## Open decisions

- **API style:** CLAUDE.md describes the project as GraphQL, but the server is currently REST. Not yet decided.

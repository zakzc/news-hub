# Architecture

News Hub aggregates articles from curated news sources and shows them in a React dashboard with a category sidebar (Tech, World, Sport), a refresh button, and light/dark mode.

## Layout

```
news-hub/
├── package.json   # orchestration only: `npm run dev` starts server + client
├── client/        # Vite + React 19 + TypeScript
├── server/        # Node + Express + TypeScript
└── docs/
```

`client/` and `server/` are independent npm packages, each with its own `node_modules` and lockfile. Install a dependency in the package that uses it, not at the root.

## Data flow

```
News sources (RSS/Atom) ──► server: fetch + normalize ──► /api ──► client: filter + render
```

1. **Fetching (server).** Sources are fetched server-side because news sites block cross-origin requests from the browser. Feeds are parsed with `rss-parser`. HTML scraping is a fallback only for sources without a feed.
2. **Normalizing (server).** Each feed item is mapped to one shared article shape (title, link, source, category, published date, optional image/summary). Feed data is untrusted: missing or malformed fields are dropped or defaulted, and a failing source must not break the whole response.
3. **Serving (server).** `GET /api/news?lang=en|pt` returns the articles, category list and failed sources for that language (default `en`). All feeds are fetched together and cached in memory for 10 minutes; `?refresh=1` bypasses the cache (used by the Refresh button).
4. **Rendering (client).** The client filters by category locally and calls relative `/api/...` URLs. In development, Vite proxies `/api/*` to `http://localhost:4000` (`client/vite.config.ts`).

## Server

- Express, entry point `server/src/index.ts`, port `PORT` env var (default 4000).
- ESM with `NodeNext` resolution: relative imports need `.js` extensions.
- Routes: `GET /api/health`, `GET /api/news`.
- Curated sources live in `server/src/sources.ts` (name, category, language, feed URL). Categories are derived per language from this list. Duplicate links keep the first source listed. `EXCLUDED_TOPICS` in the same file drops articles in a category whose title or link matches a pattern (e.g. rugby/NFL from Sport).
- `server/src/types.ts` holds the `Article`/`NewsResponse` types; the client imports them from there so both sides stay aligned.
- If `client/dist` exists (after `npm start` / `npm run build`), the server also serves the built client and falls back to `index.html` for any non-`/api` path.

## Client

- Vite dev server on port 5173.
- UI follows the Dribbble "InfoStream Dashboard" shot: left category sidebar, article grid, top bar with Eng/Pt language toggle, refresh and theme toggle.
- Business logic (fetching, filtering) is kept separate from presentational components.
- **Following** (`client/src/following.ts`): the + button on a card follows that story. The Following view shows followed stories plus related ones, found by TF-IDF cosine similarity of headline and summary words (`RELATED_THRESHOLD`). Runs entirely in the browser, kept in memory per language, and cleared by Refresh.
- **Monitor** (`client/src/search.ts`, `components/MonitorSearch.tsx`): a search over the loaded news of the current language. Searches need at least `MIN_QUERY_LENGTH` (4) characters after trimming. An article matches when its headline or summary contains every query word at the start of a word (case- and accent-insensitive). The submitted search is kept until replaced and re-runs on refreshed news.

## Open decisions

- **API style:** CLAUDE.md describes the project as GraphQL, but the server is currently REST. Not yet decided.

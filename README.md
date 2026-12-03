# Zak's News Hub

A personal news dashboard that collects the latest headlines from curated, free news sources and shows them in one clean page. You can browse by category, switch between English and Brazilian news, follow a story to see all its coverage together, and monitor any subject with a search.

Built with **React + TypeScript** (Vite) on the front end and **Node + Express + TypeScript** on the back end.

## Features

- **Curated sources.** News is read from the free RSS feeds of reputable outlets, such as BBC, The Guardian, Al Jazeera, NPR, Ars Technica, Wired, Variety, g1, BBC News Brasil and Agência Brasil.
- **Categories.** A sidebar on the left filters by World, Tech, Sport and Entertainment (plus Brazil in Portuguese). Each category shows how many stories it has.
- **English / Portuguese.** The **Eng | Pt** switch in the top bar swaps between English-language sources and Brazilian sources.
- **Refresh.** The **Refresh** button fetches the latest news from every source.
- **Light and dark mode.** The first visit follows your system setting. The ☾ / ☀ button switches theme and remembers your choice.
- **Following.** Click **+** on any story to follow it. **Following** in the sidebar groups that story with related coverage from other outlets. It stays through Refresh, but not a reload or app restart.
- **Remove for today.** Click **−** on any story to hide it until midnight, even after a reload or app restart. **Removed** in the sidebar lists today's removals, each with **Add back**.
- **Monitor.** Search the news for a subject, such as "Ukraine" or "Copa". Searches need at least 4 characters. The search stays in place and re-runs every time you refresh.
- **Sport filter.** Rugby and American football are left out of Sport. The list of excluded topics can be edited.
- **Works on mobile.** The layout adapts to phone screens.

## Getting started

### Requirements

- [Node.js](https://nodejs.org/) **22.12 or newer** (20.19+ also works)
- npm (comes with Node)
- Git

### 1. Clone

```bash
git clone https://github.com/zakzc/news-hub.git
cd news-hub
```

### 2. Install

The project has two parts, `client/` and `server/`, and each has its own dependencies. Install all three folders:

```bash
npm install
npm --prefix client install
npm --prefix server install
```

### 3. Run

**Development** (code changes show up as you save):

```bash
npm run dev
```

Then open **http://localhost:5173**. This starts the server on port 4000 and the React app on port 5173, which forwards `/api` requests to the server.

**Production-style** (one build, served from one address):

```bash
npm start
```

Then open **http://localhost:4000**. This builds the client and server, then the server serves both the app and the API. Set the `PORT` environment variable to use a different port.

### 4. Desktop app (optional)

The same dashboard also runs as a macOS desktop app built with [Tauri](https://tauri.app/). The desktop app fetches the feeds itself, so it doesn't need the server. It needs [Rust](https://rustup.rs/) and the Xcode Command Line Tools.

```bash
npm run app:dev     # open the desktop app in development (don't run together with `npm run dev`)
npm run app:build   # build News Hub.app and a .dmg in src-tauri/target/release/bundle/
```

When you add a source to `server/src/sources.ts`, also add its site to `src-tauri/capabilities/default.json`, otherwise the desktop app can't load it.

### 5. Test

Tests use [Playwright](https://playwright.dev/). Install its browser once:

```bash
npx playwright install chromium
```

Then run:

```bash
npm test                                                  # all tests
npx playwright test e2e/dashboard.spec.ts -g "Monitor"    # only tests whose name matches
```

Playwright starts the server and client by itself. The dashboard tests use mocked news, so results don't depend on what's in the news that day.

## Using it

| To… | Do this |
|---|---|
| See one category | Click it in the left sidebar. **All** shows everything. |
| Switch language | Click **Eng** or **Pt** in the top bar. The category resets to All. |
| Get the latest news | Click **Refresh**. News is otherwise cached for 10 minutes. |
| Change theme | Click ☾ / ☀ in the top bar. |
| Follow a story | Click **+** in the card's top-right corner (it turns into ✓), then open **Following**. Click ✓ to unfollow. |
| Hide a story for today | Click **−** in the card's top-right corner. Removing a followed story also unfollows it. |
| Bring a removed story back | Open **Removed** and click **Add back**. The card returns if the story is still in the news. |
| Monitor a subject | Open **Monitor**, type at least 4 characters and press **Submit** or Enter. |
| Read a story | Click the card. The original article opens in a new tab. |

## Curating the sources

All sources are listed in **`server/src/sources.ts`**. Each line is one feed:

```ts
{ name: "BBC News", category: "World", language: "en", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
```

- **Add a source:** add a line with the feed's RSS/Atom URL. A new category name appears in the sidebar automatically.
- **Remove a source:** delete its line.
- **Language:** use `"en"` for the Eng view or `"pt"` for the Pt view.
- **Duplicates:** if two feeds carry the same story, it keeps the category of the source listed first. Put specific feeds (e.g. g1 Tecnologia) before general ones (e.g. the g1 front page).
- **Excluding topics:** `EXCLUDED_TOPICS` at the bottom of the file drops stories in a category whose headline or link matches a pattern. This is how rugby and American football are kept out of Sport.

Restart the server (or wait for the dev server to reload) to apply changes.

## How it works

```
News sites (RSS/Atom) ──► server: fetch, clean up, cache ──► /api/news ──► React app: filter, follow, search
```

- **The server fetches the news.** Browsers aren't allowed to load other sites' feeds directly. Feeds are read with `rss-parser`, and each item is checked and turned into one standard article shape. If a feed is down, the page names it and still shows everything else.
- **One API endpoint:** `GET /api/news?lang=en|pt` returns that language's articles and categories. Add `&refresh=1` to skip the 10-minute cache.
- **The desktop app skips the server.** Inside Tauri, the app downloads and reads the feeds itself (Tauri's HTTP plugin isn't limited by browser cross-origin rules). Both versions share the same cleanup rules in `server/src/aggregate.ts`.
- **Removals stay on your device.** Today's removed stories are saved in `localStorage`, per browser or app; nothing is sent to the server.
- **Following and Monitor run in the browser.** Following compares the significant words in headlines and summaries to find related stories. Monitor matches every word of the search, ignoring case and accents.

More detail is in [`docs/architecture.md`](docs/architecture.md).

## Project structure

```
news-hub/
├── client/            React app (Vite)
│   └── src/
│       ├── components/    Sidebar, ArticleCard, MonitorSearch, RemovedList
│       ├── feeds.ts       desktop-only feed fetching and parsing
│       ├── following.ts   related-story matching
│       ├── removed.ts     stories removed for today
│       └── search.ts      Monitor search
├── server/            Express API
│   └── src/
│       ├── sources.ts     curated feed list ← edit this to curate
│       ├── aggregate.ts   cleaning, de-duplication, caching (shared with the desktop app)
│       └── news.ts        server-side feed fetching
├── src-tauri/         Tauri desktop app (Rust)
├── e2e/               Playwright tests
└── docs/              architecture notes
```

## Credits

- News content belongs to the publishers listed in `server/src/sources.ts`. Every card links to the original article.
- Newspaper icon by [Freepik – Flaticon](https://www.flaticon.com/free-icon/newspaper_2965879).

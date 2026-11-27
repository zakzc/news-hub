# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

News Hub: a personal news dashboard that aggregates articles from curated sources and displays them in a web page. UI is modeled on the Dribbble "InfoStream Dashboard" shot. Required features: light/dark mode, a refresh button, and a left-sidebar category filter (e.g. Tech, World, Sport).

## Commands

From the repo root:
- `npm run dev` — runs server (port 4000) and client (Vite, port 5173) together via `concurrently`
- `npm run dev:server` / `npm run dev:client` — run one side only
- `npm start` — build client and server, then serve everything from Express on http://localhost:4000
- `npm run app:dev` — desktop app (Tauri) in dev mode; fetches feeds itself, no Express needed. Don't run together with `npm run dev` (port 5173)
- `npm run app:build` — build the macOS `.app` and `.dmg` into `src-tauri/target/release/bundle/`

In `client/`:
- `npm run build` — typecheck (`tsc -b`) then Vite build
- `npm run lint` — oxlint (config in `client/.oxlintrc.json`)

In `server/`:
- `npm run dev` — `tsx watch src/index.ts`
- `npm run build` / `npm start` — compile to `dist/` and run
- `npx tsc --noEmit` — typecheck only

Tests (Playwright, from the root, in `e2e/`; starts server and client automatically):
- `npm test` — run all tests
- `npx playwright test e2e/smoke.spec.ts -g "<test name>"` — run a single test

## Architecture

Two independent npm packages (`client/`, `server/`), each with its own `node_modules` and lockfile; the root `package.json` only holds orchestration scripts. Install dependencies inside the package that needs them.

- **server/** — Express + TypeScript (ESM, `NodeNext` module resolution, so relative imports need `.js` extensions). Fetching happens server-side because news sites block cross-origin browser requests. Normalization, exclusions, de-duplication, `lastGood` and the cache live in the Node-free `server/src/aggregate.ts` (`createNewsService(fetchSource)`), shared with the desktop client; `news.ts` only holds the `rss-parser` fetcher. Sources are fetched as RSS/Atom feeds via `rss-parser`; fall back to HTML scraping only for sources without a feed. `GET /api/news?lang=en|pt` returns normalized articles for one language (cached 10 min; `?refresh=1` re-fetches). Curated feeds are in `server/src/sources.ts`.
- **client/** — Vite + React 19 + TypeScript. The Vite dev server proxies `/api/*` to `http://localhost:4000` (`client/vite.config.ts`), so client code should call relative `/api/...` URLs, never the server's absolute origin. Article types are shared: the client imports them from `server/src/types.ts`. Features that run purely in the browser on already-loaded news: Following (`following.ts`, TF-IDF related stories) and Monitor search (`search.ts`, `components/MonitorSearch.tsx`); `api.ts`/`news.ts` hold fetching and filtering, kept separate from components.
- **src-tauri/** — Tauri v2 desktop shell. Inside Tauri, `client/src/api.ts` uses `client/src/feeds.ts` (`@tauri-apps/plugin-http` + `DOMParser`, then the shared `aggregate.ts`) instead of `/api/news`. Every feed origin must be listed in `src-tauri/capabilities/default.json`: add one whenever a source is added to `sources.ts`.

# Project context

This is a React + Typescript application. CLAUDE.md originally said GraphQL, but the server is currently REST (see "Open decisions" in docs/architecture.md).

# Instructions

- Always consult:
    - docs/architecture.md
- Make the smallest correct change.
- Prefer simple, idiomatic solutions.
- Reuse existing code, types, utilities, and dependencies.
- Follow existing project patterns; inspect relevant code before changing it.
- Avoid unnecessary abstractions, refactors, dependencies, and comments.
- Fix root causes, not symptoms.
- If it is not possible to answer or impossible to implement: inform that it is not possible, instead of giving me a non-sensical feedback. Give me the reason why you don’t know or why that is not possible to implement.

## Coding Standards

### TypeScript

- Use strict typing; avoid `any`.
- Prefer inference for obvious local types.
- Avoid unnecessary generics and type assertions.
- Keep nullability and async errors explicit.

### React

- Prefer simple components and local state.
- Avoid unnecessary effects, memoization, and state.
- Keep business logic separate from UI.

### Tests
- Always create relevant tests in Playwright. 

## Verification

- Run only the smallest relevant typecheck, test, lint, or build.
- Don’t run unrelated checks.
- Don’t add test files. I will test it myself.
- Always consider that APIs might return wrong values. Always check for presence and validity of variables and constants (use null checks, nullish coalescing and other appropriate tools). Errors should be handled gracefully.

## Output

- Be concise.
- Don’t repeat the request or summarize unchanged code.
- At the end of each process, list all the files that were changed.
- For each implementation make a progress.md file where you will keep track of what was done, is being done and needs doing.
- On creating spec.md files and making Open Questions, number the question to facilitate addressing them.

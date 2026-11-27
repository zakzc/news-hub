# Progress: Tauri desktop app (spec.md)

Previous work (Ponytail audit) is in `progress-ponytail-audit.md` / `spec-ponytail-audit.md`.

M0 — Shared aggregation module (server still green)

* [~] Open Questions 1–3 in `spec.md` answered (proceeded on the spec's defaults: desktop app, `com.zak.newshub`, extract `aggregate.ts`; confirm before M1 since the identifier is permanent)
* [x] `server/src/aggregate.ts` created with `FeedItem`, `FetchSource`, `createNewsService` and the moved normalize/cache/`lastGood` logic (`FetchSource` returns `FeedItem[]`; `toArticle` runs inside `aggregate.ts`, so M2's `feeds.ts` `fetchSource` should return `FeedItem[]`, not `Article[]` as the spec text says)
* [x] `server/src/news.ts` reduced to `rss-parser` + `fetchSource`, exporting `getNews` from `createNewsService`
* [x] `npx tsc --noEmit` in `server/` passes
* [x] `npx playwright test e2e/server.spec.ts` passes (live `/api/news` unchanged)

M1 — Tauri scaffold (uses running server for news)

* [x] `@tauri-apps/cli` added at root; scripts `tauri`, `app:dev`, `app:build`
* [x] `src-tauri/` generated via `npx tauri init` with `devUrl`, `frontendDist`, `beforeDevCommand`, `beforeBuildCommand` from spec (identifier `com.zak.newshub`, 1280x800, targets `app`,`dmg`)
* [x] `src-tauri/target` ignored by git
* [~] `npm run app:dev` opens a window showing the dashboard (news via Vite proxy while `npm run dev:server` runs) (app compiled in 1m47s and launched; Vite proxy returns 200; window contents not visually checked)

M2 — Client feed pipeline

* [x] `@tauri-apps/api` and `@tauri-apps/plugin-http` added to `client/`; `tauri-plugin-http` in `Cargo.toml`; plugin registered in `lib.rs` (`unsafe-headers` not needed: plugin source 2.9.0 only blocks fetch-spec forbidden headers, `User-Agent` isn't one)
* [x] `capabilities/default.json` allows every feed origin in `SOURCES` (19 hosts; redirect hosts unverified)
* [x] `client/src/feeds.ts`: `parseFeed` handles RSS 2.0, RDF and Atom (links, dates, media, enclosure)
* [x] `client/src/feeds.ts`: `fetchSource` with 10 s timeout, UA header, charset-aware decoding
* [x] `client/src/api.ts` branches on `isTauri()`; browser path unchanged
* [x] `npm run build` in `client/` passes; `npm run lint` in `client/` passes
* [~] `npm run app:dev` without the Express server: EN and PT load, Refresh works, images show, `failedSources` notice shows for a blocked feed (app compiles and launches; not exercised visually, run it and check)
* [x] `npm test` still passes (browser path)

M3 — Build and docs

* [~] `npm run app:build` produces `.app` and `.dmg`; built app loads news offline-from-server (both built: 16 MB `.app`, 5.5 MB `.dmg`, unsigned; launching the built app and checking news not done)
* [x] `docs/architecture.md`, `CLAUDE.md`, `README.md` updated (desktop build, `aggregate.ts`, commands, CORS note applies to browser only)

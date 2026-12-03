# Spec: Choose news sources

Status: Approved
Last updated: 2026-12-03

## Summary

**Goal:** Add a "Sources" item under "Your topics" that lists the news sources by topic, each with a check icon to turn it off or on. A source that is off is not fetched and produces no cards.

**Scope**
- "Sources" sidebar item and a list view for the current language, grouped by topic.
- One toggle per outlet per topic (✓ on, ✕ off), applied immediately and saved on the device.
- `/api/news` and the shared aggregation skip feeds that are off (browser and desktop app).

**Non-goals**
- Adding, editing, reordering or deleting sources in the app (still done in `server/src/sources.ts`).
- Turning an outlet off in all topics at once, or "select all / none" buttons.
- Hiding topics from the sidebar.
- Syncing the choice between devices, browsers or open tabs, or storing it on the server.
- Fetching only the current language's feeds (both languages are still fetched together).
- New dependencies or Tauri capability changes.

## Project notes

- This builds on `specs/remove-for-today/`, which is uncommitted as of 2026-12-03 and touches the same files (`App.tsx`, `Sidebar.tsx`, `news.ts`, `index.css`, `e2e/dashboard.spec.ts`). Commit it first so the two features stay separable.
- `docs/architecture.md` describes one cache for all feeds. R7 and R10 require changing it to a cache per feed.
- Project `CLAUDE.md` says both "Always create relevant tests in Playwright" and "Don't add test files". Tests go into the existing `e2e/dashboard.spec.ts` and `e2e/server.spec.ts`.

## Requirements

| ID | Requirement |
|---|---|
| R1 | The "Your topics" section SHALL show a "Sources" item below "Removed", without a count (inferred). |
| R2 | WHEN "Sources" is selected, the app SHALL show the heading "Sources" and a list, with no cards, of the current language's sources grouped under topic headings in sidebar order, with one row per outlet per topic. |
| R3 | Each row SHALL show the outlet name and a toggle named "Use <outlet> in <topic>" that shows ✓ and is pressed while on, and shows ✕ and is not pressed while off. All sources SHALL be on by default, including sources added to the curated list later. |
| R4 | WHEN a toggle is pressed, the app SHALL switch only that outlet in that topic and language, covering all its feeds there. |
| R5 | WHEN a source is turned off, the app SHALL hide its cards at once, without waiting for the network, from All, its topic, Following and Monitor, and from their counts and the match summary. |
| R6 | WHILE a followed story's source is off, the app SHALL hide that story but keep it followed, and SHALL show it again when the source is on (inferred). Stories related to it from sources that are on SHALL stay in Following (inferred). IF a source that is on carries the same story, THEN Following SHALL show it under that source. |
| R7 | WHILE a source is off, loading, refreshing or reloading the news SHALL NOT request its feeds. |
| R8 | WHEN a source is turned on, the app SHALL reload the news so its cards appear without pressing Refresh. |
| R9 | WHEN a source is turned off, the app SHALL reload the news, so a story also carried by a source that is on appears under that source (inferred). |
| R10 | WHEN the news is reloaded because of a toggle, feeds fetched less than 10 minutes ago SHALL NOT be requested again. Refresh SHALL request every source that is on (inferred). |
| R11 | The choice SHALL survive Refresh, language switching, page reload and app restart. |
| R12 | WHILE all sources of a topic (or, on All, of the language) are off, the topic SHALL stay in the sidebar with count 0 and its view SHALL show "All sources here are turned off. Turn them on in Sources." (inferred) |
| R13 | WHILE news is loading, or after loading failed, the Sources view SHALL still list the sources and its toggles SHALL work. |
| R14 | IF the reload after a toggle fails, THEN the app SHALL show the existing load error, keep the current news, keep the new choice and keep the cards of sources that are off hidden. |
| R15 | The "Some sources are unavailable" notice SHALL NOT name a source that is off. |
| R16 | IF the saved choice cannot be read, is not valid JSON, is not a list, or contains non-text entries, THEN the app SHALL load normally, apply the valid entries, ignore the rest and log a console warning. Entries matching no current source SHALL have no effect. |
| R17 | IF saving the choice fails, THEN it SHALL still apply for the current session and the app SHALL log a console warning. |
| R18 | IF `/api/news` receives an exclusion value that matches no source, THEN the server SHALL ignore it, log a warning and apply the valid ones. |
| R19 | IF no source of either language that is on has any articles and at least one of them failed, THEN loading SHALL fail as it does now. IF the sources that are on succeed with no articles, or none is on, THEN the result SHALL be empty and not an error (inferred). |

**Unchanged:** topic list and order in the sidebar, removing and adding back stories (the Removed list keeps entries from sources that are off, inferred), following, Monitor search, theme, 10-minute caching, a failing feed keeping its previous stories, `/api/news` without exclusions.

## Implementation

### Files

| File | Change |
|---|---|
| `server/src/sources.ts` | Add `sourceKey(language, category, name)`, returning `<language>/<category>/<name>`. |
| `server/src/aggregate.ts` | Replace the single cache with state per feed URL; `getNews` takes the excluded keys. |
| `server/src/index.ts` | Read repeated `exclude` query values, drop and warn on invalid ones. |
| `client/src/api.ts` | `fetchNews(language, refresh, excluded)`; send `exclude` params, or pass the set to `feeds.ts`. |
| `client/src/disabledSources.ts` (new) | Load, validate and save the choice; group `SOURCES` of a language by topic with unique outlet names. |
| `client/src/components/SourceList.tsx` (new) | Presentational grouped list. Props: groups, disabled keys, `onToggle(key)`. |
| `client/src/components/Sidebar.tsx` | Add the "Sources" item. |
| `client/src/news.ts` | Add `export const SOURCES_VIEW = 'Sources'` and `emptyMessage`. |
| `client/src/App.tsx` | Disabled state, toggle handler, filtering, Sources view, empty message. |
| `client/src/index.css` | Style the list and toggles (light and dark, 390 px width). |
| `e2e/dashboard.spec.ts`, `e2e/server.spec.ts` | New tests. |
| `docs/architecture.md`, `README.md` | Document the view, the API parameter, the per-feed cache and persistence. |

`news.ts` (server) and `feeds.ts` already export `getNews` from `createNewsService`; they should need no change.

### API

`GET /api/news?lang=en&exclude=<key>&exclude=<key>`, with `refresh=1` as today. The client sends every disabled key, of both languages, because both are fetched together.

### Aggregation

- `getNews(language, forceRefresh, excluded: ReadonlySet<string> = new Set())`.
- Per feed URL keep: last good articles, time of the last attempt, whether it failed, and the request in flight.
- A request fetches the feeds that are not excluded and are forced, never fetched or older than `CACHE_TTL_MS`; concurrent requests share the in-flight fetch of a feed.
- Merge, de-duplicate and sort only the feeds that are not excluded, in `SOURCES` order.
- When throwing "All feeds failed" (R19), the failed feeds stay stale so the next request retries them.
- `categories` still comes from all `SOURCES` of the language. `fetchedAt` is the oldest attempt among the feeds used, or now if none (inferred).

### Client data flow

- Storage key `disabledSources`: a JSON array of source keys. Storing what is off keeps new sources on.
- The list is built from `SOURCES` imported from `server/src/sources.ts`, so it needs no news response.
- `App` holds the disabled keys, initialized once from storage. The toggle handler computes the next value, sets it, saves it and calls `load` with that value, not with the not-yet-updated state. `latestRequest` already discards superseded responses.
- Every load (first, Refresh, language switch, toggle) passes the disabled keys.
- Visible articles exclude removed ids and disabled `sourceKey(article.language, article.category, article.source)`. Use them for counts, topic views and Monitor; filter the `followingArticles` result the same way.
- `SOURCES_VIEW` is excluded from the card empty notice. `emptyMessage` in `news.ts` selects the message; `allSourcesOff` in `disabledSources.ts` decides when all are off.
- A followed story whose source is off is replaced, for Following, by the loaded article with the same id, so it shows under another source that carries it (R6, R9).
- The "unavailable" notice also drops sources that are off on the client (`failuresToReport`), so R15 holds before the reload and when it fails.

## Tests

Playwright only. Dashboard tests mock `/api/news`; their articles must use real outlet names from `SOURCES`. Server tests call `createNewsService` with a fake `FetchSource` that records requested URLs.

| Req | Level | File | Asserts |
|---|---|---|---|
| R1 | e2e | `dashboard.spec.ts` | "Sources" is below "Removed" and shows no number. |
| R2 | e2e | `dashboard.spec.ts` | Heading, topic headings in order, one Guardian row in Entertainment, no cards; Pt lists Portuguese sources including Brazil. |
| R3 | e2e | `dashboard.spec.ts` | Names, ✓ and pressed by default; ✕ and not pressed after a click. |
| R4 | e2e | `dashboard.spec.ts` | The same outlet in another topic stays on. |
| R4 | unit | `server.spec.ts` | Excluding The Guardian in Entertainment skips both its feeds and no other. |
| R5 | e2e | `dashboard.spec.ts` | With the reload held open, cards, counts, Monitor summary and featured card already update. |
| R6 | e2e | `dashboard.spec.ts` | Followed story hidden, related one stays; followed again visible after turning on. |
| R7 | unit | `server.spec.ts` | Excluded URLs are never requested, also with force refresh. |
| R7 | e2e | `dashboard.spec.ts` | First load, Refresh, language switch and page reload send the `exclude` values. |
| R8 | e2e | `dashboard.spec.ts` | Turning on sends a request without that key and its cards appear. |
| R9 | e2e | `dashboard.spec.ts` | Turning off sends a request with that key. |
| R9 | unit | `server.spec.ts` | A duplicate link appears under the next source that is on. |
| R10 | unit | `server.spec.ts` | A second call fetches only newly included feeds; force fetches all included ones. |
| R11 | e2e | `dashboard.spec.ts` | Still off after Refresh, Pt and back, and reload. |
| R12 | e2e | `dashboard.spec.ts` | Message and count 0 for a topic and for All. |
| R13 | e2e | `dashboard.spec.ts` | With `/api/news` returning 502, the list shows and toggles. |
| R14 | e2e | `dashboard.spec.ts` | Failed reload: error shown, other cards kept, disabled cards hidden, toggle stays off. |
| R15 | unit | `server.spec.ts` | A failing feed that is excluded is not in `failedSources`. |
| R16 | e2e | `dashboard.spec.ts` | Seeded non-JSON, non-list, mixed values and a throwing `getItem`: app loads, valid keys apply, warning logged. |
| R17 | e2e | `dashboard.spec.ts` | With `setItem` throwing, the toggle works and a warning is logged. |
| R18 | e2e | `server.spec.ts` | `/api/news` with an unknown and a valid `exclude` answers 200 without the excluded source, or 502 offline. The warning is checked manually in the server log. |
| R19 | unit | `server.spec.ts` | All included fail: rejects, and the next call retries. Included succeed empty, or none included: empty result. |

Manual check (no automated desktop tests): in `npm run app:dev`, turn a source off, restart the app, confirm it is still off and has no cards.

## Constraints for implementation

- Write the test first and see it fail for the expected reason.
- No nested ternaries. Use `if` statements or a named function.
- Preserve graceful behavior on errors and breaking inputs.
- If the code contradicts this spec, stop and update the spec before continuing.
- Do not add behavior or dependencies that are not in this spec.

## Assumptions & Decisions

| Topic | Source | Statement | Evidence | Risk if wrong |
|---|---|---|---|---|
| Toggle unit | EXPLICIT | One outlet within one topic. | Clarification answer | n/a |
| Language | EXPLICIT | The view lists the current language only. | Clarification answer | n/a |
| Timing | EXPLICIT | Changes apply immediately. | Clarification answer | n/a |
| Not fetched | EXPLICIT | A source that is off is not reached. | Request | n/a |
| Outlet in a topic | OBSERVED | The Guardian has two Entertainment feeds; names repeat across topics and languages. | `server/src/sources.ts` | n/a |
| Cache | OBSERVED | One cache covers all feeds of both languages, so it cannot honor a changing selection cheaply. | `server/src/aggregate.ts` | n/a |
| Persistence | INFERRED | Saved in `localStorage` with no expiry. | "select which sources I want to see"; theme and removals use it | The user expected it to reset daily or per session. |
| Where the choice lives | INFERRED | Sent with each request; the server stores nothing. | The server has no storage or users (`server/src/index.ts`) | A shared setting across browsers would need server storage. |
| Source identity | INFERRED | Language, topic and outlet name, not feed URL. | Matches the toggle unit and article fields | Renaming an outlet or topic turns it back on. |
| Followed stories | INFERRED | Hidden, not unfollowed, unless a source that is on carries the same story (confirmed 2026-12-03). | Turning a source off is reversible | The user expected them to stay visible in Following. |
| Reload on turning off | INFERRED | Restores duplicates under another source. | De-duplication keeps the first source (`aggregate.ts`) | One extra request per toggle. |
| Empty result | INFERRED | No articles is an error only if a feed failed. | Today any empty result throws, which would be wrong for a small selection | A silently empty feed is no longer reported as an error. |

## Pitfalls

- Matching on outlet name alone would turn it off in every topic; always use the full source key.
- Filtering only on the client would still fetch the feeds and break R7; filtering only on the server would make R5 wait for the network.
- The first-load `useEffect` in `App.tsx` calls `fetchNews` directly and must pass the saved keys too, without re-running when they change.
- A toggle during the first load must not leave `loading` stuck: `load` supersedes it through `latestRequest`.
- Keep `localStorage` writes in event handlers, not inside a state updater (StrictMode runs updaters twice).
- Keys contain `/` and spaces: build the query with `URLSearchParams`, never by concatenation.
- The `exclude` query value may be a string, a list or something else; treat it as `unknown`.
- `aggregate.ts` and `sources.ts` are bundled into the desktop client: keep them Node-free and keep `.js` import extensions.
- New toggle names must not break substring queries in existing tests (`Refresh`, `Pt`, `Eng`, `Submit`).

## Change log

- 2026-12-03 (M1): added `emptyMessage`, `isSourceOff`, `allSourcesOff` and `failuresToReport`; documented followed stories that change source and client-side filtering of the unavailable notice.
- 2026-12-03 (M1): R6 amended, confirmed by the author: a followed story also carried by a source that is on is shown under that source.

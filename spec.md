# Spec: Tauri desktop app

# Feature

Add a Tauri v2 desktop build of News Hub in this repo (`src-tauri/`). The desktop build fetches feeds itself instead of calling the Express server. The browser version (`npm run dev`, `npm start`) keeps working unchanged.

**Scope**
- Tauri v2 scaffold at the repo root (`src-tauri/`) that wraps the existing `client/`.
- A client-side feed pipeline used only inside Tauri: fetch with `@tauri-apps/plugin-http`, parse with `DOMParser`, then the same normalize / exclude / de-duplicate / `lastGood` / 10-minute cache rules as the server.
- Server normalization and aggregation moved into a Node-free module that both sides import, so the rules exist once.
- Root scripts to run and build the desktop app.

**Non-goals**
- Mobile (iOS/Android) builds, code signing, notarization, auto-update, installers for other OSes.
- Node sidecar (the alternative; see Decisions).
- Changing the browser data flow, `/api/news` behavior, the UI, Following or Monitor.
- Persisting cache or Following to disk.
- HTML scraping (not implemented on the server either).

## The goal

Package News Hub as a Tauri desktop app that fetches and parses feeds in the webview through Tauri's HTTP plugin, so it runs without the Express server. Server and desktop share one normalization module, and the browser version is unchanged.

# Implementation

## Files

| File | Change |
|---|---|
| `server/src/aggregate.ts` (new) | Node-free logic moved out of `news.ts`: `FeedItem` type, `isHttpUrl`, `largestMedia`, `firstImgInHtml`, `imageOf`, `toArticle`, `fetchAll`/`lastGood`/cache/`inFlight`, `getNews`. Takes the source fetcher as a parameter. No `rss-parser`, no `node:` imports, no `console` dependence beyond `console.warn`. |
| `server/src/news.ts` | Keeps only the `rss-parser` instance and `fetchSource`. Exports `getNews` created from `aggregate.ts` with that fetcher. `index.ts` import unchanged. |
| `client/src/feeds.ts` (new) | Tauri fetcher: `fetchSource(source): Promise<Article[]>` using `fetch` from `@tauri-apps/plugin-http` and `parseFeed(xml): FeedItem[]` with `DOMParser`. Creates `getNews` from `aggregate.ts`. |
| `client/src/api.ts` | `fetchNews(lang, refresh)`: if `isTauri()` (from `@tauri-apps/api/core`), return the local `getNews(lang, refresh)`; otherwise the current `/api/news` call, unchanged. |
| `src-tauri/` (new, via `npx tauri init`) | `tauri.conf.json`, `Cargo.toml`, `src/lib.rs`, `src/main.rs`, `capabilities/default.json`, `icons/`, `.gitignore` (`/target`). |
| `src-tauri/Cargo.toml` | Add `tauri-plugin-http`. |
| `src-tauri/src/lib.rs` | `.plugin(tauri_plugin_http::init())`. |
| `src-tauri/capabilities/default.json` | `core:default` plus `http:default` with an `allow` list of every feed origin in `server/src/sources.ts`. |
| `package.json` (root) | Add `@tauri-apps/cli` devDependency and scripts `"tauri": "tauri"`, `"app:dev": "tauri dev"`, `"app:build": "tauri build"`. |
| `client/package.json` | Add `@tauri-apps/api`, `@tauri-apps/plugin-http`. |
| `docs/architecture.md`, `CLAUDE.md`, `README.md` | Document the desktop build, the shared `aggregate.ts`, and the new commands. |

## `tauri.conf.json` (key fields)

```json
{
  "productName": "News Hub",
  "identifier": "com.zak.newshub",
  "build": {
    "devUrl": "http://localhost:5173",
    "frontendDist": "../client/dist",
    "beforeDevCommand": "npm run dev:client",
    "beforeBuildCommand": "npm --prefix client run build"
  },
  "app": { "windows": [{ "title": "News Hub", "width": 1280, "height": 800 }], "security": { "csp": null } },
  "bundle": { "active": true, "targets": ["app", "dmg"] }
}
```

## Types

```ts
// server/src/aggregate.ts
// Field names match rss-parser's item so the server maps 1:1.
export interface FeedItem {
  title?: string
  link?: string
  isoDate?: string
  contentSnippet?: string
  content?: string
  contentEncoded?: string
  enclosure?: { url?: string; type?: string }
  mediaContent?: Media[]
  mediaThumbnail?: Media[]
}
export type Media = { $?: { url?: string; width?: string } }
export type FetchSource = (source: Source) => Promise<FeedItem[]>

export function createNewsService(fetchSource: FetchSource): {
  getNews(language: Language, forceRefresh: boolean): Promise<NewsResponse>
}
```

`Article`, `Language`, `NewsResponse` stay in `server/src/types.ts`. `Source`, `SOURCES`, `EXCLUDED_TOPICS` stay in `server/src/sources.ts`. The client already imports from `server/src/`, so it reuses them.

`createNewsService` owns `cache`, `inFlight` and `lastGood` in its closure. Each side creates one instance at module load.

## Data flow

```
Browser:  App → api.fetchNews → GET /api/news → server news.ts (rss-parser) → aggregate.ts
Tauri:    App → api.fetchNews → feeds.ts (plugin-http + DOMParser)        → aggregate.ts
```

`App.tsx` and the components don't change. Errors thrown by `getNews` (for example `"All feeds failed"`) reach the existing `setError` path. `failedSources` feeds the existing notice.

## `parseFeed(xml: string): FeedItem[]` (client)

- `new DOMParser().parseFromString(xml, 'application/xml')`. If a `parsererror` element is present, throw. The source then counts as failed and `lastGood` applies.
- Items: `item` elements (RSS 2.0 and RDF, e.g. DW) or `entry` elements (Atom).
- `link`: `<link>` text (RSS). For Atom, the `href` of `link[rel="alternate"]`, or of the first `link` with no `rel`.
- `isoDate`: first of `pubDate`, `dc:date`, `published`, `updated`, run through `new Date(...)`. Set it only if the date is valid, as `toISOString()`.
- `content`: `description` / `content` / `summary` text. `contentEncoded`: `content:encoded`.
- `contentSnippet`: text of `content` with HTML stripped (parse it as `text/html` and take `body.textContent`).
- `mediaContent` / `mediaThumbnail`: `media:content` / `media:thumbnail` elements mapped to `{ $: { url, width } }` from their attributes. `enclosure`: `{ url, type }` from attributes.
- Every field is optional. Missing elements give `undefined`, never `null` or `""`, so `toArticle`'s checks behave as they do on the server.

## `fetchSource` (client)

- `fetch(source.url, { signal: AbortSignal.timeout(10_000), headers: { 'User-Agent': 'NewsHub/1.0 (personal news reader)' } })`. Use the same timeout and UA as the server parser.
- A non-OK status throws.
- Decode the body as described in Pitfalls (charset), then `parseFeed`.

# Assumptions & Decisions

- **EXPLICIT**: Tauri, same repo (`src-tauri/`), browser version keeps working.
- **EXPLICIT**: Recommended approach: client-side fetch with `@tauri-apps/plugin-http` + `DOMParser`. Sidecar is the alternative, not built. New deps `@tauri-apps/cli`, `@tauri-apps/api`, `@tauri-apps/plugin-http`, `tauri-plugin-http` are part of this request.
- **OBSERVED**: The client already imports server types (`client/src/api.ts` → `../../server/src/types.ts`), and Vite/TS use `moduleResolution: bundler`. Importing `server/src/aggregate.ts` and `sources.ts` from the client follows that pattern.
- **OBSERVED**: `server/src/news.ts` mixes `rss-parser` with pure logic. `rss-parser` is Node-only (uses `http`, `xml2js`), so the client can't import `news.ts` as is.
- **OBSERVED**: All e2e dashboard tests mock `**/api/news*`. The browser path is unchanged, so they're unaffected.
- **OBSERVED**: Rust 1.100 and Xcode Command Line Tools are installed.
- **INFERRED**: Extract shared logic into `aggregate.ts` instead of copying it to the client.
  → Evidence: the rules (exclusions, de-dup, `lastGood`, cache, image choice) are about 120 lines and were recently fixed in the audit. Duplicates would drift.
  → Risk: touches working server code. The `e2e/server.spec.ts` checks must still pass after M0.
- **INFERRED**: "WebApp" in the request means a desktop app. Tauri does not produce web apps.
  → Evidence: Tauri's output is native bundles (`.app`, `.dmg`, `.msi`…).
  → Risk: if a hosted web app was meant, this whole spec is wrong (Open Question 1).
- **INFERRED**: Target macOS only for now.
  → Evidence: the dev machine is macOS. No other target was mentioned.
  → Risk: low. Other targets need building on those OSes.
- **INFERRED**: Fetch both languages per refresh, as the server does.
  → Evidence: `fetchAll` fetches all `SOURCES` and filters per language.
  → Risk: about 30 requests per refresh from the app. Acceptable for one user.
- **INFERRED**: Bundle identifier `com.zak.newshub`.
  → Evidence: none. It's required and permanent once shipped.
  → Risk: changing it later resets app data (Open Question 2).

**Repository contradiction:** `docs/architecture.md` says fetching is server-side "because news sites block cross-origin requests from the browser". In the desktop build, requests go through Rust (plugin-http), so cross-origin limits don't apply. The architecture doc must say this applies to the browser build only.

# Pitfalls

- **Charset.** Some PT feeds may not be UTF-8. Read `response.arrayBuffer()` and decode with `TextDecoder` using the charset from `Content-Type`, else from the XML prolog `encoding="..."`, else `utf-8`. Wrap it in try/catch: an unknown label throws a `RangeError`, so fall back to `utf-8`. `response.text()` alone garbles accents.
- **HTTP scope.** plugin-http rejects any URL not in `capabilities/default.json`. Every origin in `SOURCES` must be listed (`https://feeds.bbci.co.uk/*`, `https://www.theguardian.com/*`, …). Feeds that redirect to another host need that host listed too. The symptom is that source showing in `failedSources`. A new source in `sources.ts` also needs a capability entry. Note this beside `SOURCES`.
- **Forbidden headers.** `User-Agent` may be dropped unless plugin-http's `unsafe-headers` Cargo feature is on. If feeds return 403 without a UA, enable that feature. Verify, don't assume.
- **Namespaced XML.** `querySelector('media:content')` doesn't work in XML documents. Use `getElementsByTagName('media:content')` (qualified name) or `getElementsByTagNameNS` with the Media RSS namespace. The same applies to `dc:date` and `content:encoded`.
- **Atom `link`.** `<link>` is empty with an `href` attribute. Reading `textContent` gives `""` and `toArticle` drops every item.
- **HTML in `description`.** Strip it for `contentSnippet`, but don't execute it: parse as `text/html` with `DOMParser`, which doesn't run scripts. Never assign it to `innerHTML` in the live document.
- **Cache and concurrency.** Keep the `inFlight` sharing and the "don't cache all-failed" rule (throw when `byLink.size === 0`) inside `aggregate.ts`. Don't reimplement them in `feeds.ts`. The cache is per `createNewsService` instance, so create it once at module level, not inside a component.
- **Stale requests.** `App.tsx` already guards with `latestRequest` / `isStale`. Don't change `fetchNews`'s signature or rejection behavior.
- **`isTauri()` in tests/browser.** Import from `@tauri-apps/api/core`. It's safe in a normal browser. Import `@tauri-apps/plugin-http` only inside the Tauri branch (dynamic `import()` in `api.ts`) so the browser build never calls Tauri internals.
- **Shared module purity.** `aggregate.ts` is compiled by both `server` (`NodeNext`, needs `.js` import suffixes) and `client` (bundler). Use `./sources.js` / `./types.js` suffixes, type-only imports where possible, and no Node or DOM globals. `noUnusedLocals` / `erasableSyntaxOnly` are on in the client: no enums or parameter properties.
- **`toArticle` input.** The server's `Parser.Item & CustomItem` must map to `FeedItem` without `any` or casts. Keep `FeedItem` a structural subset of rss-parser's item.
- **CSP.** Article images come from many CDNs. Keep `"csp": null`, or a CSP with `img-src https: data:`. A strict CSP hides every image.
- **Dev ports.** `tauri dev` runs `npm run dev:client` on 5173. If `npm run dev` is already running, Vite fails or moves to another port and `devUrl` no longer matches. Run one or the other.
- **Root `.gitignore`.** Make sure `src-tauri/target` is ignored. It is several GB.

# Do NOT

- Make tests.
- Nest ternaries. Use `if` statements or a small function when there are more than two outcomes (e.g. Atom vs RSS link, date fallbacks, charset choice).
- Change `/api/news`, `App.tsx`, the components, Following or Monitor.
- Add an XML-parsing library to the client. `DOMParser` is enough.
- Add a Node sidecar.

# Open Questions

1. "WebApp using Tauri": do you mean the desktop app this spec describes? Tauri can't produce a hosted website. If you meant hosting the current app online, that's a different spec (deploy Express + client).
2. Bundle identifier: is `com.zak.newshub` OK? It can't change later without losing app data.
3. Is extracting `server/src/aggregate.ts` (touching server code) acceptable? The alternative is copying the normalization logic into `client/src/feeds.ts`, which leaves two copies to keep in sync.

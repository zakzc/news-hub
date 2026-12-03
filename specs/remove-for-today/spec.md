# Spec: Remove a card for the day

Status: Approved
Last updated: 2026-12-03

## Summary

**Goal:** Add a minus button to each news card that hides that article until local midnight. Add a "Removed" item under "Your topics" that lists today's removals and lets each one be added back.

**Scope**
- Minus button on every card (featured and grid) in All, category, Following and Monitor views.
- "Removed" sidebar item and a plain list view with one "Add back" button per item.
- Removals saved in `localStorage` until the local calendar day ends (browser and desktop app).
- Removing a followed story also unfollows it.

**Non-goals**
- Hiding related stories or whole topics: only the removed article is hidden.
- An "Add all back" button, permanent removal, or a removal history.
- A midnight timer, or syncing between open tabs, windows or devices.
- Persisting Following, the cache or the Monitor query.
- Any change to the server, `/api/news`, `aggregate.ts`, Tauri capabilities, or the top bar date.

## Project notes

- `docs/architecture.md` says Following is "cleared by Refresh". The code (`refresh()` in `client/src/App.tsx`) and the e2e test `refresh keeps Following` show it is kept. This spec follows the code; the doc line gets corrected.
- `docs/architecture.md` says nothing is persisted to disk for the cache and Following. This feature adds persisted data (removals), so the doc must say so.
- Project `CLAUDE.md` says both "Always create relevant tests in Playwright" and "Don't add test files". This spec adds tests to the existing `e2e/dashboard.spec.ts` and creates no test file.

## Requirements

| ID | Requirement |
|---|---|
| R1 | WHEN a news card is shown, the card SHALL show a minus button named "Remove for today" beside the follow button. |
| R2 | WHEN the minus button is pressed, the app SHALL hide that article, and only that article, from All, its category, Following and Monitor results. If it was the featured card, the next article with an image SHALL become featured. |
| R3 | WHILE an article is removed, the sidebar counts (All, category, Following, Monitor) and the Monitor match summary SHALL exclude it. |
| R4 | WHEN the minus button is pressed, the app SHALL NOT open the article. |
| R5 | WHEN a followed story is removed, the app SHALL unfollow it, so stories related only to it leave Following. |
| R6 | WHEN a story that is in Following only because it is related is removed, the app SHALL keep the followed story and its other related stories in Following. |
| R7 | The "Your topics" section SHALL show a "Removed" item below Monitor, with the number of articles removed today in the current language (0 when none). |
| R8 | WHEN "Removed" is selected, the app SHALL show the heading "Removed" and a plain list (no cards), most recently removed first (inferred), each entry with the headline as a link opening in a new tab (inferred), the source name and an "Add back" button. |
| R9 | WHILE nothing has been removed today in the current language, the Removed view SHALL show "Nothing removed today." and SHALL NOT show "No articles in this category." |
| R10 | WHEN "Add back" is pressed, the app SHALL delete that entry only, update the count, and show the article again in its views if it is in the loaded news. It SHALL NOT follow it again. |
| R11 | WHILE the local calendar day is unchanged, removals SHALL survive Refresh and a page reload or app restart. |
| R12 | WHEN the local calendar day changes, earlier removals SHALL no longer hide articles or appear in Removed. This applies at the next load or the next screen update, such as Refresh or a click (inferred). |
| R13 | The Removed list and its count SHALL cover only the current language, and switching back SHALL restore that language's list (inferred). |
| R14 | WHILE news is loading, or after loading news failed, the Removed view SHALL still list saved removals and "Add back" SHALL work (inferred). |
| R15 | WHILE a removed article is no longer in the loaded news, it SHALL stay listed until the day ends; "Add back" SHALL delete the entry (inferred). |
| R16 | IF the saved removals cannot be read, are not valid JSON, are not a list, or contain invalid entries, THEN the app SHALL load normally, keep the valid entries, ignore the rest and log a console warning. |
| R17 | IF saving removals fails, THEN the removal or "Add back" SHALL still apply for the current session and the app SHALL log a console warning. |

**Unchanged:** following and unfollowing with the plus button, category filtering, Refresh, language switching, Monitor search, theme, and opening an article from its card.

## Implementation

### Files

| File | Change |
|---|---|
| `client/src/removed.ts` (new) | `RemovedArticle` type, `localDay` day key, `toRemoved(article)`, `todaysRemovals`, `loadRemoved` (validates) and `saveRemoved` for `localStorage`. |
| `client/src/components/RemovedList.tsx` (new) | Presentational list and empty message. Props: entries and `onRestore(id)`. |
| `client/src/components/ArticleCard.tsx` | Add `onRemove: (article: Article) => void` and the minus button, a sibling of `.card-link` like `.follow-btn`. |
| `client/src/components/Sidebar.tsx` | Add `removedCount` prop and the `REMOVED` item below Monitor. |
| `client/src/news.ts` | Add `export const REMOVED = 'Removed'`. |
| `client/src/App.tsx` | Removed state, remove/restore handlers, filtering, Removed view. |
| `client/src/index.css` | Shared `.card-btn` style for both card buttons, positioned by `.follow-btn` and `.remove-btn`; widen the `.card-meta` right padding so two buttons don't cover it, style the list. |
| `e2e/dashboard.spec.ts` | New `removed` describe block; narrow the `followButton` helper (see Pitfalls). |
| `docs/architecture.md`, `README.md` | Document removal, its persistence, and correct the Following/Refresh line. |

### Types

```ts
// client/src/removed.ts
export interface RemovedArticle {
  id: string
  title: string
  link: string
  source: string
  language: Language
  removedOn: string // local calendar day, YYYY-MM-DD
}
```

- Storage key: `removedArticles`, a JSON array of `RemovedArticle`.
- Loading treats the stored value as `unknown` and checks every field; `link` must be an `http:`/`https:` URL (checked in `removed.ts`, since `aggregate.ts` is not changed), `language` must be `en` or `pt` and `removedOn` must look like `YYYY-MM-DD`.
- A missing key is the normal first-run case: empty list, no warning.
- Warnings name the operation and the storage key.

### State and data flow

- `App` holds `removed: RemovedArticle[]`, initialized once from storage.
- Each render derives today's entries from the current date. Do not freeze the day in state (the existing `today` subtitle state is not reusable for this).
- Removing: append the entry, drop the article from `followed`, save. Restoring: delete the entry, save. Saving writes only today's entries, which prunes old ones.
- `visibleArticles` = loaded articles minus today's removed ids. Use it for category counts, category filtering and Monitor search.
- Following: compute `followingArticles` from **all** loaded articles as now, then filter out removed ids.
- `filterByCategory(visibleArticles, REMOVED)` is already empty, so no card renders on the Removed view. Exclude `REMOVED` from the existing empty notice and render `RemovedList` for it, without adding another branch to the nested ternaries in `App.tsx`.
- The list shows today's entries for the current `language`, in reverse insertion order.

## Tests

All e2e in `e2e/dashboard.spec.ts` (Playwright is the only test runner), using the existing `mockNews` helpers. Day changes use Playwright's `page.clock`.

| Req | Level | Asserts |
|---|---|---|
| R1 | e2e | Every card, featured included, has "Remove for today" and still has the follow button. |
| R2 | e2e | The removed article is gone from All, its category, Following and Monitor; others remain; another image article becomes featured. |
| R3 | e2e | All, category, Following and Monitor counts and the match summary drop. |
| R4 | e2e | Pressing minus opens no new page. |
| R5 | e2e | Removing a followed story empties its group in Following; after "Add back" the follow button is not pressed. |
| R6 | e2e | Removing a related story leaves the followed one in Following. |
| R7 | e2e | "Removed" sits below Monitor, starts at 0, then counts removals. |
| R8 | e2e | Heading, list items newest first, link `href`/`target`, source, "Add back"; no `article` test ids. |
| R9 | e2e | Empty message shown; category empty message absent. |
| R10 | e2e | Restoring one of two entries returns only that card and updates the count. |
| R11 | e2e | Still removed after Refresh and after reload. |
| R12 | e2e | With the clock moved from 23:00 to 00:30 next day, the card is back and the list is empty, both after reload and after Refresh without reload. |
| R13 | e2e | Pt shows count 0 after an Eng removal; Eng shows it again. |
| R14 | e2e | With `/api/news` returning 502 after reload, the list shows and "Add back" works. |
| R15 | e2e | After Refresh drops the article from the response, it is still listed and can be deleted. |
| R16 | e2e | Seeded bad values (non-JSON, non-array, mix of valid and invalid including a `javascript:` link) via `addInitScript`: app loads, only valid entries listed, warning logged. |
| R17 | e2e | With `Storage.prototype.setItem` throwing, remove and restore still work and a warning is logged. |

Manual check (no automated desktop tests): in `npm run app:dev`, remove a card, restart the app, confirm it is still removed.

## Constraints for implementation

- Write the test first and see it fail for the expected reason.
- No nested ternaries. Use `if` statements or a named function.
- Preserve graceful behavior on errors and breaking inputs.
- If the code contradicts this spec, stop and update the spec before continuing.
- Do not add behavior or dependencies that are not in this spec.

## Assumptions & Decisions

| Topic | Source | Statement | Evidence | Risk if wrong |
|---|---|---|---|---|
| Duration | EXPLICIT | Removal lasts until local midnight and is saved in `localStorage`. | Clarification answer | n/a |
| Add back | EXPLICIT | One button per item, no "Add all". | Clarification answer | n/a |
| Followed story | EXPLICIT | Removing it unfollows; "Add back" does not follow again. | Clarification answer | n/a |
| Unit of removal | EXPLICIT | Only the card pressed is hidden. | Request: "remove that card" | n/a |
| Article identity | OBSERVED | `id` is the article link, stable across fetches. | `toArticle` in `server/src/aggregate.ts` | n/a |
| Storage | OBSERVED | `localStorage` is already used, with errors guarded. | `toggleTheme` in `client/src/App.tsx` | n/a |
| Per language | INFERRED | The list and count are per language. | Following works this way (`App.tsx`) | User expects one combined list. |
| Gone from feed | INFERRED | Only headline, link and source are saved; "Add back" cannot recreate a card that has left the feed. The headline link still opens it until then. | Request asks only to add back items removed by mistake | A restored item shows no card; fixing it means saving the whole article and re-inserting it. |
| Midnight while open | INFERRED | No timer; expiry shows at the next screen update. | Non-goal: smallest change | An idle app keeps hiding yesterday's cards until touched. |
| List order and link | INFERRED | Newest first; headline is a link. | Helps find a mistake quickly | Minor UI change. |
| Load error | INFERRED | Removed list is independent of the news request. | Data is local | Minor UI change. |

## Pitfalls

- `followButton` in `e2e/dashboard.spec.ts` is `card(page, title).getByRole('button')`. With two buttons per card it fails Playwright strict mode. Narrow it to the name `/follow this topic/i`; assertions stay the same.
- Build the day key from local date parts. `toISOString()` is UTC and would expire removals at the wrong hour.
- Filtering removed articles before `followingArticles` would change the TF-IDF document frequencies and could move unrelated stories in or out of Following. Filter its result.
- Unfollowing alone is not enough on removal: the story may still be related to another followed one, so the removed filter must also apply to Following.
- The minus button must not be nested inside `.card-link`, or it opens the article.
- `.follow-btn` is absolutely positioned at the top right; check the featured card, cards without images and the 390 px mobile layout.
- New button names must not collide with existing substring queries such as `Refresh`, `Pt` or `Submit`.
- Keep `localStorage` writes in the event handlers, not inside a state updater (StrictMode runs updaters twice).

## Change log

- 2026-12-03 (M0): the two card buttons share a new `.card-btn` style instead of `.remove-btn` copying `.follow-btn`; `removed.ts` also exports `toRemoved`.
- 2026-12-03 (M2): `removed.ts` also exports `todaysRemovals`, `loadRemoved` and `saveRemoved`, has its own link check, and validates the `removedOn` format.

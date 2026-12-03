# Progress: Remove a card for the day (spec.md)

Do one task at a time. Tick it only after its verification passes (for a failing-test task: it fails for the expected reason). Note deviations below.

Test command used below: `npx playwright test e2e/dashboard.spec.ts -g "removed"` (new tests go in a `removed` describe block).

## M0: Remove a card

Commit: `ed9655a`

* [x] T1 (R1, R2, R3, R4): failing tests for the minus button; `followButton` helper narrowed
* [x] T2 (R1, R2, R3, R4): minus button and filtering of removed articles (`removed.ts`, `ArticleCard.tsx`, `App.tsx`)
* [x] T3 (R5, R6): tests for removing followed and related stories (R6 passed at once, as T2 already filtered `followingArticles`; the "no re-follow" check moved to T5)
* [x] T4 (R5, R6): removing a story unfollows it (removals are in memory only until M2)

## M1: Removed list

Commit: `ed9655a`

* [x] T5 (R7, R8, R9, R10, R13): tests for the sidebar item, list, empty message, "Add back" and languages
* [x] T6 (R7, R8, R9, R10, R13): `REMOVED` sidebar item and `RemovedList` view with "Add back" (R7 "today" is only enforced once M2 adds day expiry)

## M2: Keep removals for the day

Commit: `ed9655a`

* [x] T7 (R11, R12, R14, R15): tests for Refresh, reload, day change, load error and gone-from-feed (the reload-expiry and gone-from-feed tests passed before T8, as in-memory removals already satisfied them)
* [x] T8 (R11, R12, R14, R15): removals loaded from and saved to `localStorage`, expiring by local day
* [x] T9 (R16, R17): tests for bad stored values and failing reads and writes
* [x] T10 (R16, R17): stored entries validated, read and write errors warned (own link check, see spec.md Types; a wrong seeded `id` in one new test was corrected, assertions unchanged)

## M3: Docs and final checks

Commit: `ed9655a` (partial: T14 open)

* [x] T11: update `docs/architecture.md` and `README.md` (removal, persistence, Following survives Refresh). Verify: read the diff
* [x] T12: typecheck and lint. Verify: `npm --prefix client run build && npm --prefix client run lint`
* [x] T13: full tests and security review (stored input, link validation, warnings). Verify: `npm test`
* [ ] T14 (R11): manual desktop check, remove a card and restart the app. Verify: `npm run app:dev`

## Deviations

None open (notes are on the task lines).

## Milestone reviews

* M0: `e2e/dashboard.spec.ts`, client build and lint pass. Security: no new input, storage, dependency or error path; the minus button only changes in-memory state.
* M1: all of `e2e/dashboard.spec.ts`, client build and lint pass. Security: no new input, storage or dependency; headlines render as text, and links are feed URLs already limited to `http`/`https` by `aggregate.ts`, opened with `noopener noreferrer`. Stored entries get their own validation in M2.
* M2: full `npm test` (78 passed), client build and lint pass. Security: stored entries are treated as `unknown` and every field is checked, only `http`/`https` links are accepted, read and write failures are caught and warned, no secrets or new dependencies. Desktop restart is still to be checked (T14).
* M3 (T11–T13, open until T14): `npm test` (78 passed), client build and lint, and server typecheck pass. Security: stored input is validated field by field, stored links are limited to `http`/`https`, headlines render as text (no `innerHTML`), warnings contain no secrets, and no package or `src-tauri` changes.

## Next

M3: Docs and final checks, T14 (manual desktop check).

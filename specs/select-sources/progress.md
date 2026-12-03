# Progress: Choose news sources (spec.md)

Do one task at a time. Tick it only after its verification passes (for a failing-test task: it fails for the expected reason). Note deviations below.

## M0: Skip sources in aggregation and API

Commit: `ed9655a`

* [x] T1 (R4, R7, R9, R10, R15, R19): `createNewsService` tests for source selection (the all-feeds-fail test passed before T2, as it covers existing behavior)
* [x] T2 (R4, R7, R9, R10, R15, R19): `sourceKey`, per-feed cache and exclusions in `aggregate.ts`
* [x] T3 (R18): test for `/api/news?exclude=`
* [x] T4 (R18): `exclude` parsed and validated in `server/src/index.ts` (warning seen in test output; manual check stays in T16)

## M1: Sources view and toggles

Commit: `ed9655a`

* [x] T5 (R1, R2, R3, R4): tests for the sidebar item, grouped list and toggles
* [x] T6 (R1, R2, R3, R4): Sources view with a toggle per outlet per topic
* [x] T7 (R5, R6, R7, R8, R9, R12): tests for hiding, Following, request parameters, reload and empty messages (two faulty new tests, on request count and a shifting locator, were corrected before T8)
* [x] T8 (R5, R6, R7, R8, R9, R12): exclusions sent on every load, cards filtered, empty message (two extra cases in spec.md Client data flow; the choice is in memory only until M2)

## M2: Persistence and errors

* [ ] T9 (R11, R13, R14): write failing tests for reload, load error and failed toggle reload. Verify: `npx playwright test e2e/dashboard.spec.ts -g "sources"`
* [ ] T10 (R11, R13, R14): load and save in `client/src/disabledSources.ts`, wire into `App.tsx`. Verify: `npx playwright test e2e/dashboard.spec.ts -g "sources"`
* [ ] T11 (R16, R17): write failing tests for bad stored values and failing reads and writes. Verify: `npx playwright test e2e/dashboard.spec.ts -g "sources"`
* [ ] T12 (R16, R17): validate stored values and warn on read and write errors. Verify: `npx playwright test e2e/dashboard.spec.ts -g "sources"`

## M3: Docs and final checks

* [ ] T13: update `docs/architecture.md` and `README.md`. Verify: read the diff
* [ ] T14: typecheck, lint and build. Verify: `npm run build && npm --prefix client run lint`
* [ ] T15: full tests and security review (query input, stored input, warnings). Verify: `npm test`
* [ ] T16 (R7, R11, R18): manual checks: desktop restart keeps a source off with no cards; an unknown `exclude` value logs a server warning. Verify: `npm run app:dev`, then `npm run dev`

## Deviations

None open (notes are on the task lines).

## Milestone reviews

* M0: full `npm test` (86 passed), server build, client build and lint pass. Security: `exclude` values are treated as `unknown` and matched against the known source keys, so they never reach a request URL; the warning escapes and truncates them; no new dependencies or secrets.
* M1: full `npm test` (95 passed), client build and lint, and server build pass. Security: no new external input or storage; outlet names come from the curated list and render as text, and exclusions are encoded with `URLSearchParams`; no new dependencies.

## Next

M2: Persistence and errors, starting at T9.

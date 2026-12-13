# Stage 8.1: targeted fixes after the Stage 8 audit

Base: Stage 8 (`sammi-ai-stage8.zip`, kept unchanged). Stage 6.2 and Stage 7 files are untouched (checked with `diff -rq`).

| # | Audit finding | Fix | Where | Test that fails without it |
|---|---|---|---|---|
| 1 | Autosave of a new design left the URL at `/studio?template=…` | After a NEW row is created the editor moves to `/studio/<id>` also for autosave, but only if the editor still shows that design and is still on `/studio` (never pulls the person back from another design) | `shouldNavigateAfterSave` (`designManagement.ts`), `SaveCoordinator.run` | `saveCoordinator.test.ts` › fix 1 (5 tests) |
| 2 | An error/conflict stayed when another design was shown and blocked its autosave | `SaveCoordinator.reset()` (status, failure mark, doubt about an earlier write) on every change of the open design | `useDesignSave.ts` (effect on `designId`) | › fix 2 |
| 3 | False conflict after a lost answer (reproduced on Stage 8 code: 2nd save → `DesignConflictError` although the 1st was applied) | A failed update is remembered as "unsure". Before the next save the server row is read: same revision → retry; revision+1 with identical content → it was our own write, continue from the new revision (or write nothing if nothing changed); anything else → real conflict | `reconcileAfterLostResponse`, `canonicalJson`, `readDesignState`, `SaveCoordinator` | › fix 3 (7 tests, incl. a real conflict still reported) |
| 4 | Manual Save without changes wrote to the DB (new revision, new "edited" time) | No request for a saved, unchanged design; the Save button is disabled then. A never-saved new design and "Save as copy" still work | `SaveCoordinator.request`, `useDesignSave.canSave`, `EditorPage.tsx` | › fix 4 (4 tests) |
| 5 | Reaching 200 designs gave a generic error | `DesignLimitError`: "You have reached the limit of 200 designs. Delete a design in My designs, then save again. Your changes are still open here and are not lost." + link to My designs; no retry loop. `duplicateDesign` shows the same text | `isDesignLimitError`, `createDesign`, `EditorPage.tsx` | › fix 5 (4 tests); `rls_checks.sql` now also asserts the exact error text |

Structure: the saving rules moved from the React hook into a plain class `SaveCoordinator` (`persistence/saveCoordinator.ts`) so they run in tests against a fake server. `useDesignSave` is now a thin adapter. No new tables, no new storage system, no migration change.

## Verification (what ran, what did not)
Ran: 327 unit tests, 0 failed (304 from Stage 8 + 23 new), with a minimal vitest-compatible runner (vitest itself is not installed in the sandbox). Each fix was reverted once in a scratch copy and the matching tests failed, then passed again after restoring (mutation check). Strict `tsc` (the project's flags) over `useDesignSave.ts`, `saveCoordinator.ts`, `designApi.ts`, `designRows.ts`, `designManagement.ts`, `editorStore.ts` and 3 test files, with typed stubs for react / react-router / react-query / zustand / supabase (so calls into those libraries are checked against MY stubs, not the real types); `tsc -p api/tsconfig.json`: 0 errors. That check found and fixed one type error in the new code.
Did NOT run: `npm install`, real-type `tsc` for the React components (`EditorPage.tsx`, `DesignsPage.tsx`, `AssetManager.tsx` contain JSX and were only read), `vite build`, Tailwind, the migration, `db:test`, any browser or real Supabase test. See `docs/SUPABASE_AND_SAVE_VERIFICATION.md`.

## Still open (not part of this fix list)
- A lost answer to the very first CREATE of a new design can still lead to a second row when the editor retries (the insert cannot be recognised as a repeat; fixing it needs a client-chosen id and a grant change). Nothing is lost; the extra "Untitled design" can be deleted.
- No trash/undelete, no retry with back-off, no offline queue.
- `user_assets` / storage caps from Stage 6.2 can be passed by a bulk insert (not changed).

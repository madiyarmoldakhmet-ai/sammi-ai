# Stage 8: design management and persistence

Base: Stage 6.2 + Stage 7 (the Stage 6.2 archive already contains all of Stage 7). Nothing was deleted; the original archive is untouched.

## What already existed (found before any change)
- Table `designs` (Stage 5): `spec` jsonb (DesignSpec v1), title, template_id, owner-only RLS, column-level grants.
- `editor/persistence/designApi.ts` (list/get/create/update/delete), `designRows.ts` (parsing and `validateForSave`).
- `EditorPage`: manual Save, `beforeunload` warning. `DesignsPage`: grid, Open, Delete. List silently capped at 50.
- Uploaded images are saved inside the design as `assetId` (a uuid) only; the file stays in the private bucket (Stage 6.2).
- AI Designer saves through the same `createDesign`. There is no second storage system, and Stage 8 adds none.

## What Stage 8 adds
| Requirement | Done |
|---|---|
| Save DesignSpec, garment, images/Asset IDs, name, dates | Already in `spec` + columns. Stage 8 reads `created_at` as well and shows the last-edited time. |
| Autosave | `useDesignSave`: saves 2.5 s after the last edit, also for a brand-new design (first save creates the row, later saves update it). |
| Protection from losing changes | Final save when leaving the editor or opening another design; `beforeunload` warning; a name typed while saving is kept. |
| No duplicates | One save at a time; the first save of a new design stores the id at once, so later saves update. |
| Overwrite protection (other tab/device) | `designs.revision`, raised by a DB trigger. The editor sends the revision it read; a mismatch gives a clear message, "Save as copy" and a reload link. |
| My Designs | Open, Rename (inline), Duplicate ("Copy of …"), Delete (confirm), edited date and time, limit notice. |
| Save as copy | Button in the editor. |
| Deleting an image must not silently break designs | Before the second click the app asks `designs_using_asset()` and says which designs use the image. Designs that still use a deleted image show an empty frame and a notice (Stage 6.2 behaviour). |
| Isolation | Unchanged owner-only RLS; the new function runs `security invoker`, so it only sees the caller's designs. |
| Cap | 200 designs per user, by an insert trigger (a bulk insert cannot exceed it). The list now shows up to 200 (it silently cut at 50 before). |
| CSS variables | Colour tokens moved to variables in `src/styles/index.css`; `tailwind.config.ts` reads them. Values are identical; no visual change intended. |

## Files
New: `supabase/migrations/20261209000000_design_management.sql`, `src/features/editor/persistence/designManagement.ts` (+ test), `useDesignSave.ts`, `src/features/editor/model/editorRevision.test.ts`, `api/_lib/designManagementMigration.test.ts`, this document.
Changed: `designApi.ts`, `designRows.ts`, `model/editorState.ts` (state `revision`, optional action fields), `EditorPage.tsx`, `DesignsPage.tsx`, `assets/AssetManager.tsx`, `supabase/tests/rls_checks.sql` (appended), `tailwind.config.ts`, `src/styles/index.css`, `README.md`, `docs/ARCHITECTURE.md`.

## Database
Migration is additive (no drop, no rewrite): column `revision`, trigger `designs_bump_revision`, trigger `designs_enforce_limit`, function `designs_using_asset(uuid)`. **Apply the migration before deploying this build:** the app now selects `revision`.

## Known limits
- Autosave also creates a row for a new design after its first edit (named "Untitled design"). Delete it in My Designs if unwanted.
- If someone edits a design in two tabs, the second tab gets a conflict message instead of a silent overwrite; merging is not offered.
- Edits made in the first second of the very first save of a new design, followed at once by leaving the editor, can be lost (the browser warning still applies when closing the tab).
- A design that is open in a browser that is closed without a network cannot be saved; there is no offline queue (no second storage system was added on purpose).
- No trash/undelete for designs: delete is permanent after one confirmation.
- The same "bulk insert passes a policy count" weakness exists in the Stage 6.2 `user_assets` insert policy (200 images) and the storage policy (400 files). Not changed here (separate approval); a trigger like `designs_enforce_limit` would fix it.
- Stage 7 documents `STAGE7_AI_DESIGNER.md` (line about "real 6.2 integration is not done") and `docs/stage7/VERIFICATION.md` are outdated; left as written.

## Verification: what ran and what did not
Ran (sandbox without network; vitest itself not installed, so a minimal vitest-compatible runner with real zod was used):
- 304 tests, 0 failed (278 from Stage 6.2 incl. Stage 7 + 26 new).
- `tsc` strict on `api/` (includes the new migration test and `designManagement.ts`): 0 errors, with stubs for `@vercel/node` and supabase-js.
- All `@/` and relative imports resolve; no unused imports in the changed files (scanned).
Did NOT run: `npm ci/install`, app `tsc` (React/Konva/react-query types absent), `vite build`, Tailwind build (the CSS-variable change is unverified), the migration, `npm run db:test` (new RLS checks), any browser test, real Supabase. The React code (`useDesignSave`, `EditorPage`, `DesignsPage`, `AssetManager`) is therefore reviewed, not executed.

## Run instructions
1. `npm install` (commit the generated `package-lock.json`).
2. `npm run typecheck && npm test && npm run build`.
3. `npm run db:start && npm run db:reset && npm run db:test` (expects `ALL RLS CHECKS PASSED`).
4. Hosted Supabase: apply `20261208000000_user_assets.sql` then `20261209000000_design_management.sql`, then deploy.
5. Manual check of the acceptance criterion: create a design, add an element and an uploaded image, wait for "All changes saved", close the tab, sign in again, My designs, Open, confirm everything is there, edit, and confirm autosave. Then open the same design in two tabs, save in both, and confirm the second shows the conflict message.

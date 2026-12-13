# Stage 7 verification report (what was and was NOT run)

Environment: sandbox WITHOUT network and WITHOUT installed npm dependencies (no vitest, vite, react-router, zustand, konva, supabase-js, @types/react, Postgres, Docker). Therefore `npm ci`, `npm test`, `npm run build`, `npm run db:test` and real AI calls could NOT be run.

## Executed
| Check | How | Result |
|---|---|---|
| Unit/integration tests, stages 0-6.1 + Stage 7 | all `*.test.ts` run with zod 3.25 and a **minimal vitest-compatible runner** (not vitest itself) via tsx | **212 passed, 0 failed** (19 files). Baseline before Stage 7 on the same runner: 158 passed. |
| Server typecheck (`api/`, incl. tests) | `tsc --strict --noUncheckedIndexedAccess` with hand-written stubs for `@vercel/node` and `@supabase/supabase-js` | 0 errors |
| App typecheck (`src/`) | `tsc` with the app's strict flags but **loose stubs** for react, react-router, react-query, zustand, konva | no errors in Stage 7 files except implicit-`any` on event handlers caused by the stubs; real `npm run typecheck` not run |
| UI bundle | esbuild bundled the AI Designer screen (all TSX imports resolve) | OK |
| Browser check | Chromium (Playwright), AI Designer screen without router/Supabase, **API responses intercepted with test fixtures**; Tailwind v4 used for CSS (project uses v3) and React 19 (project uses 18) | **35 of 35 checks passed**: not-configured states, loading, cancel, errors 429/503/422/502/network/malformed, refine request, manual edits, outdated-image notice, undo, open-in-editor hand-over, image-off mode, mobile/tablet/desktop without horizontal scroll, mobile section order. Screenshots: `docs/stage7/*.png` (the grey image is a test fixture, not an AI result) |

## NOT run / NOT verified
- **Any real call to Anthropic or OpenAI.** Request shapes follow the providers' documented APIs and are tested against fake `fetch` only. Verify with real keys: image generation end to end, `gpt-image-1` account access, Russian/Kazakh prompts, quality of interpretation, error codes from the real providers.
- `npm test` with real vitest, `npm run build` (typecheck + vite build): not run. Production build is therefore **not confirmed**.
- Migration `20261207000000_ai_designer.sql` and the new RLS checks in `supabase/tests/rls_checks.sql`: never executed (no Postgres). Check on a local Supabase: constraint name `ai_usage_kind_check`, storage policies, `storage.foldername`, signed URLs.
- Vercel deployment: importing `src/shared/schemas/designBrief.ts` from `api/` by relative path (bundling), 60 s function duration on your plan.
- Real Supabase Storage upload from the serverless function, signed URL display, "Continue from this" history, saving through `createDesign` + `linkGenerationToDesign`, the `/ai-designer` route inside the real app shell (auth guard, react-query), the editor opening the created design.
- Visual look in the real stack (Tailwind v3, React 18).
- Stage 6.2 integration: not done; interface only, tested with a test double.

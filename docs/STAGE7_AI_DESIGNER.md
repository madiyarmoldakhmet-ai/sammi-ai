# Stage 7: AI Designer

Text description (any language) -> structured **DesignBrief** -> real AI image + editable 2D design.
Stages 0-6.1 are unchanged in behavior. Stage 6.2 (user assets) is **not integrated**: only the interface is ready (see below).

## Pipeline
```
user text --POST /api/ai/interpret--> DesignBrief (validated, sanitized)
DesignBrief --POST /api/ai/visualize--> image model -> private Storage -> ai_generations row -> signed URL
DesignBrief --briefToDesignSpec (browser, deterministic)--> DesignSpec v1 --> /studio/:id (Stage 5 editor, unchanged)
```
- **Two models, two keys.** Text understanding: Anthropic Messages API (`ANTHROPIC_API_KEY`, `AI_MODEL`, already used by Stage 5 suggestions). Image generation: OpenAI Images API, `gpt-image-1` by default (`OPENAI_API_KEY`, optional `IMAGE_MODEL`). Anthropic models do not generate images, so a separate image provider is required.
- **No fakes.** Without a key the route answers `503 ai_not_configured` and the UI says so. The image shown is only ever what the image model returned.
- **Keys only on the server** (Vercel env vars, never `VITE_`). The browser calls our own `/api/ai/*` with the user's session token.

## Why two JSON formats
| | DesignBrief (new, `src/shared/schemas/designBrief.ts`) | DesignSpec v1 (existing, `src/shared/schemas/designSpec.ts`) |
|---|---|---|
| Meaning | what the AI understood (garment type, fit, silhouette, length, color, fabric, collar, sleeves, pockets, closure, pattern, details, style, asset refs) | what the 2D editor draws (template, base color/fabric, placed elements with normalized coordinates) |
| Stored | `ai_generations.brief` (with each image) | `designs.spec` |
| Changed in Stage 7 | new | **not changed** (still `schemaVersion: 1`) |

`briefToDesignSpec` maps one to the other and returns a **report**: *reproduced*, *approximated* (nearest garment/part), *not possible in the 2D editor* (stays in the brief and the AI image). Nothing is dropped silently. JSON Schema of the brief: `docs/design-brief.schema.json` (generated from the same constants as the Zod schema; a test fails on drift). Zod is the source of truth.

**Coordination note (Stage 6.2 / Stage 8):** if the team wants the *editor* DesignSpec to carry these semantic fields too, that is a DesignSpec v2 decision for all of us; Stage 7 deliberately did not make it. Stage 8 can read `designs.spec` (v1) and, via `ai_generations.design_id`, the brief and image of a design.

## API
All routes: `Authorization: Bearer <Supabase access token>`, JSON, errors as `{ "error": { "code", "message" } }`.

`GET /api/ai/status` -> `{ configured, features: { suggestions, interpretation, visualization } }` (each depends on its own provider).

`POST /api/ai/interpret` (limit 30/h/user) body `{ prompt: string(1..1000), previousBrief?: DesignBrief, libraryItems: {id,name,type:'part'|'fabric'|'image',source:'builtin'|'user'}[] (<=120) }` -> `{ brief }`. With `previousBrief`, `prompt` is a refinement ("make it green"): only that changes. Library ids/fabrics/asset refs not present in `libraryItems` are removed server-side.

`POST /api/ai/visualize` (limit 10/h/user) body `{ brief, designId?: uuid, prompt?: string }` -> `{ generation: { id, imagePath, imageUrl, imageUrlExpiresAt, provider, model, imagePrompt, createdAt } }`. The image prompt is built on the server **from the brief only**, and returned for transparency.

Error codes: `401 unauthenticated|invalid_session`, `400 invalid_body|invalid_design`, `413 body_too_large`, `422 ai_content_blocked`, `429 rate_limited`, `503 ai_not_configured|ai_busy|ai_quota_exhausted`, `502 ai_bad_output|ai_provider_error|ai_provider_auth`, `504 ai_unavailable`, `500 storage_failed|usage_check_failed|server_misconfigured`. A request counts against the hourly limit even if the provider then fails.

## Database changes (migration `20261207000000_ai_designer.sql`, additive)
- `ai_usage.kind` check now allows `'suggest' | 'interpret' | 'visualize'` (limits are counted **per kind**; Stage 5's count query now filters by kind).
- New `ai_generations` (owner-only RLS): `id, owner_id, design_id -> designs (on delete set null), prompt, brief jsonb, image_path, provider, model, created_at`. Insert only into the caller's own folder and for the caller's own design; only `design_id` is updatable; select/delete own.
- New private Storage bucket `ai-visuals` (8 MB, jpeg/png/webp), objects under `<user id>/<generation id>.<ext>`, owner-only policies. Browsers only get short-lived (1 h) signed URLs. Deleting a generation row does not delete its file yet (known gap).
- `designs` is untouched. `npm run db:test` includes new RLS checks (not run in this build environment).

## Files
Created: `src/shared/schemas/designBrief.ts`; `src/features/ai-designer/**` (page, components, `model/`: briefToSpec, briefEdit, designerState, useDesigner; `api/`; `assets/assetRegistry.ts`); `api/ai/interpret.ts`, `api/ai/visualize.ts`; `api/_lib/designerSchemas.ts`, `designerPrompt.ts`, `designerService.ts`, `imageProvider.ts`; migration; `scripts/designBriefJsonSchema.ts`, `scripts/printDesignBriefSchema.ts`; `docs/design-brief.schema.json`, this file; tests `ai-designer.test.ts`, `designBrief.test.ts`, `api/_lib/designer.test.ts`, `api/_lib/briefSchemaDocs.test.ts`.
Changed (small): `api/ai/status.ts` (per-feature status), `api/_lib/env.ts` (+`ImageEnv`), `api/_lib/usage.ts` (kind type + `.eq('kind')`), `api/_lib/ai.test.ts` (mock updated for the kind filter + one new test), `src/features/editor/ai/aiTypes.ts` (+`interpretation` in status), `src/features/editor/components/AiPanel.tsx` (the "Visualization is not available yet" text became a link to the AI Designer), `src/app/App.tsx` (+route `/ai-designer`), `src/app/Layout.tsx` (+nav link), `vercel.json` (`api/ai/*` maxDuration 30 -> 60 s for image generation), `.env.example`, `README.md`, `docs/ARCHITECTURE.md`, `supabase/tests/rls_checks.sql`.
Not touched: Stage 5 editor code, Stage 6.1 library files, `package.json` (no new dependencies).

## Asset integration and Stage 6.2
No parallel library. `src/features/ai-designer/assets/assetRegistry.ts` defines `AssetProvider { id, source, list(), plan() }`. The built-in provider is a thin wrapper over the Stage 6.1 library (`LIBRARY_ITEMS`, `planApply`). The Designer sends every registered asset (id, name, type, source) to the AI, and places the AI's choices through the provider's `plan()`, so all results are ordinary undoable editor actions.
For Stage 6.2: implement `AssetProvider` for user uploads (`type: 'image'`, `source: 'user'`, `id` = asset uuid; `plan()` returns an `addElement` that sets `assetId`, which DesignSpec v1 already has) and call `registerAssetProvider(...)`. A test registers such a provider and shows the asset reaching the AI request and the resulting spec. **This is only an interface test with a test double. Real 6.2 integration is not done and not claimed.** Items to verify when K1's ZIP arrives: asset id format, how uploaded images are drawn by `buildScene`, Storage bucket/RLS overlap, `LibrarySource` type widening, and whether user assets should be offered to the image model (today they are not sent to it).

## API key setup
1. Text AI (already used by Stage 5): `ANTHROPIC_API_KEY`, `AI_MODEL` (a current Claude model id from console.anthropic.com).
2. Image AI: create a key at platform.openai.com, make sure your organization has access to `gpt-image-1` (OpenAI may require organization verification), set `OPENAI_API_KEY`. Optional `IMAGE_MODEL` (must start with `gpt-image`).
3. Vercel: Project -> Settings -> Environment Variables (no `VITE_` prefix), redeploy. Locally: `.env` + `npx vercel dev`.
4. Apply the migration: `npx supabase db push` (hosted) or `npm run db:reset` (local).
5. Check `/api/ai/status` (signed in) or open `/ai-designer`: missing keys are reported in the page.
Cost note: image generation is billed by the provider per image; the 10/hour/user limit is a cost guard, adjust `HOURLY_LIMIT` in `api/ai/visualize.ts`.

## Known limits
- The 2D editor has 5 garments and 25 parts: hoodies, jackets, skirts, shorts, patterns, embroidery, fit/length/silhouette are approximated or only in the AI image (reported in the UI).
- Image text (letters on the garment) can be misspelled by the image model.
- "Cancel" stops waiting in the browser; the server request may still complete and still counts toward the limit.
- UI text is English like the rest of the app; the AI understands other languages (Russian/Kazakh examples included), the interface itself is not translated.
- The generated image is a concept reference; the editor does not display it yet (Stage 5 was not changed). It is linked to the design in the database.

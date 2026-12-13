# SAMMI AI Architecture (v2, approved direction: 2D editor)

## Layers
Browser SPA (React, Vite) → Supabase (Auth, Postgres+RLS, Storage, Realtime) and `/api/*` Vercel Functions (all secrets, AI, payments).
The service-role key and AI keys exist only in server env. Every table has RLS.

## DesignSpec (src/shared/schemas/designSpec.ts)
One Zod-validated JSON per design: `templateId`, `base` (color, material) and `views.front|back|side`, each with its own elements
(pocket, zipper, button, collar, sleeve, ...). Normalized 0..1 coordinates. Manual edits and AI patches both change it; the same schema validates on client and server.
Each view is edited and saved independently; `design_versions` snapshots the whole spec, per-view thumbnails live in `design_assets`.

## AI Designer (server only, async jobs in `ai_jobs`)
- `visualize`: prompt + spec → clothing visualization image (stored in Storage, not a provider URL)
- `edit`: rendered view + selection (element ids / mask) + instruction → edited visualization or spec patch
- `suggest`: spec + selection → improvement suggestions; nothing changes until the user accepts
- `alternatives`: N alternative styles (spec variants or images)
- `interpret`: chat message → validated spec patch
The client sends the selected element ids so the AI knows what the user is pointing at. Every result comes from a real provider call;
failures surface as errors, never canned output. Providers sit behind adapters.

## Payments
Provider-independent `PaymentProvider` interface (createPayment, verifyWebhook, refund) with an empty registry until a
Kazakhstan-compatible provider is chosen. Release 1 orders are created as `payment_status = unpaid`. Only a verified provider webhook may set `paid`.

## Release 1 scope
In: Auth, Design Studio (templates, components, colors/materials, move/resize, undo/redo, 3 views), AI Designer, Asset Library, Marketplace (catalog, partner products, cart, unpaid orders), Production Requests (design → organization → simple quote → accept/decline).
Deferred: payments, messaging, reviews, advanced admin.

## Roadmap
0 Foundation · 1 Auth, core schema, RLS · 2 Studio (multi-view, components, undo/redo, save) · 3 Asset Library · 4 AI Designer ·
5 Marketplace · 6 Production Requests · 7 Hardening. After release 1: payments, messaging, reviews, admin.

## Editor (Stage 5)
`DesignSpec` (+ optional `text`) is edited only through a pure reducer (`editorState.ts`) with snapshot history; Zustand holds the state.
`scene.ts` turns spec + view into renderer-independent primitives; Konva draws them interactively, `svg.ts` exports/thumbnails them.
AI suggestions are untrusted input: server validates model output with Zod, the client re-validates every part and id before applying.

## Asset Library (Stage 6.1)
`features/library` derives LibraryItems from the editor's own CATALOG and MATERIALS and adds categories. Using an item produces ordinary reducer actions (`planApply`), so history, validation and saving are unchanged. Previews are drawn by the same functions as the editor.

## AI Designer (Stage 7)
`DesignBrief` (semantic, `src/shared/schemas/designBrief.ts`) sits ABOVE DesignSpec v1 and is mapped to it by `briefToDesignSpec` (pure, with a report of what the editor cannot show). DesignSpec v1 and `designs` are unchanged.
Server: `/api/ai/interpret` (Anthropic) and `/api/ai/visualize` (image provider adapter, OpenAI `gpt-image-1`) -> private Storage `ai-visuals` + `ai_generations`. The roadmap's async `ai_jobs` table was not needed: both calls finish inside one request (60 s). Assets come only from the registry (`ai-designer/assets/assetRegistry.ts`): built-in Stage 6.1 library now, Stage 6.2 user images through the `user-uploads` `AssetProvider`. Details: `docs/STAGE7_AI_DESIGNER.md`.

## User assets (Stage 6.2)
`features/assets/`: `assetId.ts` (one parser for `part:`, `fabric:`, `asset:<uuid>`), `assets.ts` (limits, format sniffing, validation), `assetApi.ts` (Supabase table + private bucket), `placeImage.ts` (placement), `useUserAssets.ts` (list + picture loading), `userAssetProvider.ts` (AI Designer registry). Pictures are loaded as data URLs and enter the scene as an `image` node, so the Konva canvas, the SVG export and the thumbnails draw from one scene. Details: `docs/STAGE6_2_USER_ASSETS.md`.

## Design management (Stage 8)
One storage system: `designs` (spec jsonb + `revision`, owner-only RLS). All writes go through `editor/persistence/designApi.ts`; saving (manual, autosave, copy, on leaving) goes through `useDesignSave` and the pure `saveSnapshot` in `designManagement.ts`, which the AI Designer's `createDesign` also shares. The server raises `revision` on every update, and the editor sends it back to detect changes made elsewhere. Details: `docs/STAGE8_DESIGN_MANAGEMENT.md`.

## BUY marketplace (Stage 9)
Sellers are the existing `organizations` (active, owner/manager members). New tables: `product_categories`, `products`, `product_variants`, `product_images`, `cart_items`, `marketplace_settings` (migration `20261210000000_marketplace.sql`). The browser never supplies a price: `cart_set_item()` reads it, `cart_view()` recomputes every line live, `cart_items` has no client write access. Catalog search and facets are database functions running with the caller's rights (RLS decides visibility). Front-end code lives in `src/features/marketplace/`; pure rules (money, filters, cart, seller forms) are separate from React and tested. No checkout/payment yet. See `docs/STAGE9_MARKETPLACE.md`.

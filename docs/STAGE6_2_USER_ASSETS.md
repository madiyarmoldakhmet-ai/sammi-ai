# Stage 6.2: user assets

Base: Stage 7 (a superset of Stage 6.1). Built after a compatibility audit of the 13 files that differ between 6.1 and 7.

## What was added
| Area | Where |
|---|---|
| Asset ID parser (`part:`, `fabric:`, `asset:<uuid>`, `ASSET-<uuid>`, bare uuid) | `src/features/assets/assetId.ts` |
| Types, limits, format detection by content, validation, row parsing (`assets.ts`) | `src/features/assets/assets.ts` |
| Supabase API: list, get, upload (rollback on failure), rename, delete, download as data URL | `src/features/assets/assetApi.ts` |
| Hooks: user list, pictures a design uses, one picture | `src/features/assets/useUserAssets.ts` |
| Upload / rename / delete UI | `src/features/assets/AssetManager.tsx` |
| Placement of an image as an editor element | `src/features/assets/placeImage.ts` |
| AI Designer registry provider `user-uploads` | `userAssetProvider.ts`, `useUserAssetProvider.ts` |
| `image` scene node, safe source check, placeholder | `editor/model/{nodes,images,scene,svg}.ts` |
| Konva image rendering | `editor/components/EditorCanvas.tsx` |
| Thumbnails with images | `editor/components/ScenePreview.tsx` |
| Library: image items, source filter, category "My images", preview | `library/*` |
| Database | `supabase/migrations/20261208000000_user_assets.sql`, `supabase/tests/rls_checks.sql` |

## Rules
- Formats: PNG, JPEG, WebP, detected from the file's first bytes (the declared type and the name are not trusted). SVG is refused on purpose.
- Limits: 2 MB, 4096 x 4096 px, 80-character name, 200 images per user (table policy) and 400 files per user (storage policy). The same numbers are in `assets.ts` and the migration; `api/_lib/userAssetsMigration.test.ts` fails if they drift apart.
- Storage: private bucket `user-assets`, path `<owner uuid>/<asset uuid>.<png|jpg|webp>`; the table enforces the same path with a CHECK.
- Only the name of an asset can be changed after upload.
- A design refers to an image only by `assetId`. Deleting an image never changes a design: the element is drawn as an empty frame and the editor says so.
- Pictures enter the scene only as `data:image/(png|jpeg|webp);base64,...`. The SVG writer drops anything else, so an export needs no network and cannot contain external references.
- AI Designer: the model may use an uploaded image only through the registry list; it cannot add `logo/image` as a catalog part (it is not in the catalog). At most 120 items (built-in first) are sent, so with more than ~87 uploads the oldest are not offered.

## ASSET prefix
Canonical id: `asset:<uuid>`. Accepted aliases: `ASSET-<uuid>` (any case of the word `asset`) and a bare uuid (how DesignSpec and the AI brief store it). The UI shows a short label `ASSET-1A2B3C4D` (first 8 hex digits); a short label is a name for people and is NOT accepted as an id.
Built-in id segments may now contain digits, `-` and `_` after a first letter (they were letters only).

## Decisions made without the original Stage 6.2 spec (none of the archives contains it)
- The "ASSET-prefix" format above is my definition. If K1 used a different one, only `assetId.ts` needs to change.
- Konva "textures": fabric textures were already drawn (`segs`/`dots`). Stage 6.2 adds pictures; user images are not used as fabric textures.

## Not done / known limits
- `package-lock.json` is not in any archive; CI (`npm ci`) needs it. Run `npm install` once and commit it.
- Deleting an image does not warn about designs that use it (designs are not scanned).
- Renaming is not reflected in already-open AI Designer sessions until the list reloads.

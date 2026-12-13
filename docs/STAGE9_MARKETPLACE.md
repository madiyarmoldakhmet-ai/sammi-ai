# Stage 9: BUY marketplace

Base: Stage 8.1 (`sammi-ai-stage8-1.zip`, unchanged). Stage 6.2, 7 and 8.1 code was not rewritten: only `App.tsx` (routes) and `Layout.tsx` (menu links) got additions; no existing test was touched.

## 1. Audit before building (what existed)
- **No BUY code, tables or API existed.** No product, cart, catalog or seller code; no migration for them. `docs/ARCHITECTURE.md` only listed "Marketplace (catalog, partner products, cart, unpaid orders)" as scope.
- **Reusable, and reused:** Supabase auth/profiles, `organizations` (+ `organization_members`, roles owner/manager/staff, status active/suspended, `is_org_member`, `is_admin`, `set_updated_at`) from Stage 3, the business application flow (`listMyOrganizations`), shared UI (`Field`, `Notice`, `StatusBadge`…), the storage-policy pattern from Stage 6.2.
- **Decision:** a *seller is an existing organization*. No second account system, no second database, no Firebase.

## 2. What was built
| Area | Delivered |
|---|---|
| Catalog `/buy` | Products from Supabase; 2-level categories (seeded taxonomy); search (name + description); filters: category, price range, size, colour, in stock; sort (newest, price asc/desc); paging (24); photo cards with price and seller; loading, error + retry, empty catalog, "no match" states; filters live in the URL |
| Product `/buy/product/:id` | Photos gallery, description, size/colour picker with availability, price, stock label ("Only N left"), seller block with link to the shop, breadcrumb, add to cart (sign-in link for visitors) |
| Shop `/buy/shops/:slug` | Public shop profile and its published products |
| Cart `/cart` | Server-side cart; add/remove/change quantity; live totals; per-line status (price changed, not enough stock, out of stock, no longer available); "Accept new prices"; grouped by seller; empty state |
| Seller `/seller`, `/seller/products/new`, `/seller/products/:id` | Shop profile edit; product list with status; create (as draft), edit, variants + stock table, up to 8 photos, publish / unpublish / archive, delete with confirmation; owner/manager can edit, staff read-only |
| Backend | Migration `20261210000000_marketplace.sql`: 6 tables, RLS on all, column-level grants, guard triggers, cart functions, search/facets functions, public photo bucket with folder-scoped policies |

## 3. Security model (all enforced in the database)
- Prices and stock are never taken from the browser. A cart line stores only (variant, quantity); `cart_set_item()` reads price/stock itself; `cart_view()` recomputes every line live. `cart_items` has **no** client insert/update/delete grant or policy.
- Sellers: only owner/manager of an **active** organization can create/edit/delete its products, variants and photos; `organization_id` can never change; a product cannot be published without ≥1 variant and ≥1 photo; photos must live under `<org>/<product>/`; limits: 200 products/shop, 30 variants, 8 photos, 50 cart lines, 20 per line.
- Visitors see only published products of active shops. Members see their shop's drafts. Admins can read drafts (no moderation tools yet).
- Suspended shop: its products disappear from the catalog and carts show them as unavailable.

## 4. External integrations (NOT implemented, need a decision first)
- **Checkout, orders and payment.** Needs a payment provider (e.g. Stripe or a regional one), legal/tax decisions and an order model. The cart page says so openly and has no checkout button; no fake payment exists.
- Shipping rates / address handling, tax, e-mail notifications, product-photo moderation.

## 5. Assumptions and known limits
- **One platform currency, USD assumed** (`marketplace_settings.currency`). Confirm or change it (admin UPDATE) before real prices are entered.
- No stock reservation or decrement (there is no checkout yet). Checkout must decrement stock atomically.
- Search is `ILIKE` on name/description: no ranking, no typo tolerance, no index (fine for a small catalog).
- Categories are a seeded taxonomy; there is no admin screen. No admin moderation of products. No shop logo upload (the `logo_url` column is not editable here).
- The DB does not stop a seller from deleting the last photo/variant of a published product through the API (the screen prevents it); such a product just shows "No photo".
- Exact stock numbers are readable through the public API (the screen shows only "In stock / Only N left").
- Existing since Stage 3: `organizations.contact_email` is readable by anyone through the API (public pages never request it). Recommend a separate, approved change to column privileges.
- Cart needs sign-in (no guest cart). Photo upload is not atomic (a failed record insert removes the file; a failed cleanup can leave an orphan file).
- Responsive layout is written with responsive classes but was never viewed in a browser.

## 6. Verification (what ran and what did not)
**Ran (sandbox: no network, no Postgres, no browser; minimal vitest-compatible runner with real zod):**
- 409 unit tests, 0 failed (328 from Stage 8.1 + 81 new). Existing tests unchanged.
- Mutation check: reverting three rules (cart total, price precision, cart_items grant) each made a test fail.
- `tsc -p api/tsconfig.json`: 0 errors. Strict `tsc` (project flags) over every file in `src/features/marketplace/` (logic, API, hooks, 7 pages) and `Layout.tsx`, **against my own typed stubs** for React / router / react-query / UI (not the real types); an injected error in a page was detected.
- Static migration tests (`api/_lib/marketplaceMigration.test.ts`): SQL text vs TypeScript constants, error codes, photo-path regex, seeded categories, grants, RLS enabled, additive-only.
**Not run:** `npm install`, real-type `tsc`, `vite build`, the migration itself, `supabase/tests/rls_checks.sql` (the Stage 9 section is written but never executed: no database), any browser or real Supabase scenario. The SQL has therefore never been parsed by PostgreSQL. See `docs/STAGE9_VERIFICATION.md`.

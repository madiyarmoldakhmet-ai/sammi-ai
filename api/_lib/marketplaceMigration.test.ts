import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STATUS_TEXT, mapCartError } from '../../src/features/marketplace/cartLogic.js';
import { MAX_PRICE_CENTS } from '../../src/features/marketplace/money.js';
import { DESCRIPTION_MAX, IMAGE_TYPES, MAX_IMAGES, MAX_VARIANTS, TITLE_MAX, imageStoragePath, mapSellerError } from '../../src/features/marketplace/sellerLogic.js';

// Nothing here runs SQL. These tests read the migration text and make sure the app (TypeScript) and the database (SQL) say the
// same thing, so a change on one side that is forgotten on the other fails a test. Real behaviour is checked by supabase/tests/rls_checks.sql.
const sql = readFileSync(new URL('../../supabase/migrations/20261210000000_marketplace.sql', import.meta.url), 'utf8');
const rls = readFileSync(new URL('../../supabase/tests/rls_checks.sql', import.meta.url), 'utf8');
const lower = sql.toLowerCase();

const NEW_TABLES = ['marketplace_settings', 'product_categories', 'products', 'product_variants', 'product_images', 'cart_items'];

describe('marketplace migration: shape', () => {
  it('is additive: it never drops, truncates, deletes or rewrites existing objects', () => {
    expect(lower).not.toMatch(/\bdrop\s+(table|policy|column|trigger|function|type)/);
    expect(lower).not.toMatch(/\btruncate\b/);
    // the only rows the migration ever deletes are the signed-in user's OWN cart lines
    for (const m of lower.matchAll(/\bdelete\s+from\s+([a-z_.]+)/g)) expect(m[1]).toBe('public.cart_items');
    const alters = [...lower.matchAll(/alter table ([a-z_.]+) ([a-z ]+)/g)].map((m) => `${m[1]} ${m[2]}`);
    for (const a of alters) expect(a).toMatch(/^public\.[a-z_]+ enable row level security/);
  });
  it('every new table has row-level security enabled', () => {
    for (const t of NEW_TABLES) expect(lower).toContain(`alter table public.${t} enable row level security`);
  });
  it('every SECURITY DEFINER function pins an empty search_path', () => {
    const defs = sql.split(/\ncreate function /).slice(1).filter((d) => /security definer/i.test(d.split(/\n\$\$|as \$\$/)[0] ?? ''));
    expect(defs.length).toBeGreaterThanOrEqual(7);
    for (const d of defs) expect(d.split(/as \$\$/)[0]).toMatch(/set search_path = ''/);
  });
  it('seller rights come from the existing organizations: owner/manager of an ACTIVE organization, no new role system', () => {
    expect(sql).toContain("m.role in ('owner', 'manager') and o.status = 'active'");
    expect(lower).not.toContain('create table public.sellers');
    expect(lower).not.toMatch(/create table public\.(users|accounts|roles)/);
  });
});

describe('marketplace migration: prices and stock are never trusted from the client', () => {
  it('cart_items cannot be written by clients: no insert/update/delete grant, no write policy', () => {
    expect(sql).toContain('grant select on public.cart_items to authenticated');
    expect(lower).not.toMatch(/grant (insert|update|delete)[^;]*on public\.cart_items/);
    expect(lower).not.toMatch(/create policy \w+ on public\.cart_items for (insert|update|delete|all)/);
  });
  it('the price kept with a cart line is read by the database function (cart_set_item takes only a variant and a quantity)', () => {
    expect(sql).toContain('create function public.cart_set_item(p_variant uuid, p_quantity integer)');
    expect(sql).toMatch(/select pv\.stock, p\.price_cents, p\.title\s+into v_stock, v_price, v_title/);
    expect(sql).toContain('values (uid, p_variant, p_quantity, v_price, v_title)');
  });
  it('a seller can never move a product to another shop (organization_id is not in the update grant)', () => {
    const updateGrant = /grant update \(([^)]*)\) on public\.products/.exec(sql)?.[1] ?? '';
    expect(updateGrant).not.toContain('organization_id');
    expect(updateGrant).toContain('price_cents');
  });
  it('status can only reach "active" through the publish guard', () => {
    expect(sql).toContain('create trigger products_publish_guard before insert or update on public.products');
    expect(sql).toContain("raise exception 'product_needs_variant'");
    expect(sql).toContain("raise exception 'product_needs_image'");
  });
  it('cart functions and seller helpers are not executable by anon', () => {
    expect(sql).toMatch(/revoke execute on function[\s\S]*?cart_set_item\(uuid, integer\)[\s\S]*?from public, anon/);
    expect(sql).toMatch(/grant execute on function[\s\S]*?cart_view\(\)\s+to authenticated/);
  });
  it('the catalog functions run with the caller\'s rights, so row-level security decides what is visible', () => {
    for (const name of ['marketplace_products', 'marketplace_facets', 'cart_view']) {
      const def = sql.split(`create function public.${name}(`)[1]?.split('as $$')[0] ?? '';
      expect(def).toContain('security invoker');
      expect(def).not.toContain('security definer');
    }
  });
});

describe('marketplace migration: limits match the app', () => {
  it('title, price, description, variants and photos', () => {
    expect(sql).toContain(`char_length(btrim(title)) between 2 and ${TITLE_MAX}`);
    expect(sql).toContain(`price_cents between 1 and ${MAX_PRICE_CENTS}`);
    expect(sql).toContain(`char_length(description) <= ${DESCRIPTION_MAX}`);
    expect(sql).toContain(`>= ${MAX_VARIANTS} then`);
    expect(sql).toContain(`>= ${MAX_IMAGES} then`);
    expect(sql).toContain('>= 200 then');
    expect(sql).toContain('stock between 0 and 100000');
  });
  it('cart: 20 per line, 50 lines', () => {
    expect(sql).toContain('quantity between 1 and 20');
    expect(sql).toContain('p_quantity > 20');
    expect(sql).toContain('>= 50 then');
  });
  it('the photo bucket allows exactly the types and size the app allows', () => {
    for (const t of IMAGE_TYPES) expect(sql).toContain(`'${t}'`);
    expect(sql).toContain('3145728');
  });
});

describe('marketplace migration: photo paths', () => {
  it('the storage policy accepts exactly what the app builds, and rejects other shops\' folders and other types', () => {
    const re = /name ~ '(\^[^']*\\\.\(png\|jpg\|webp\)\$)'/.exec(sql)?.[1];
    expect(re).toBeDefined();
    const regex = new RegExp(re ?? '');
    const org = '11111111-1111-4111-8111-1111111111aa';
    const prod = '22222222-2222-4222-8222-222222222222';
    const file = '33333333-3333-4333-8333-333333333333';
    for (const mime of IMAGE_TYPES) expect(regex.test(imageStoragePath(org, prod, file, mime) ?? '')).toBe(true);
    expect(regex.test(`${org}/${prod}/${file}.svg`)).toBe(false);
    expect(regex.test(`${org}/${file}.png`)).toBe(false);
    expect(regex.test(`../${prod}/${file}.png`)).toBe(false);
    expect(regex.test(`${org}/${prod}/${file}.png/extra`)).toBe(false);
  });
  it('the database also requires "<organization id>/<product id>/" in product_images', () => {
    expect(sql).toContain("not like org::text || '/' || new.product_id::text || '/%'");
  });
});

describe('marketplace migration: every database error is explained to the person', () => {
  const raised = [...sql.matchAll(/raise exception '([a-z_]+)'/g)].map((m) => m[1] ?? '');
  const internal = new Set(['category_depth', 'product_not_found']); // cannot occur through the app's screens
  it('each raised message has a readable text in the cart or seller error mapping', () => {
    expect(raised.length).toBeGreaterThanOrEqual(12);
    for (const msg of new Set(raised)) {
      if (internal.has(msg)) continue;
      const generic = 'Could not';
      const cart = mapCartError({ message: msg });
      const seller = mapSellerError({ message: msg });
      expect(`${msg}: ${cart.startsWith(generic) && seller.startsWith(generic) ? 'UNMAPPED' : 'mapped'}`).toBe(`${msg}: mapped`);
    }
  });
  it('the custom error codes used by the cart are the ones the app recognises', () => {
    for (const code of ['MK404', 'MK409', 'MK422']) {
      expect(sql).toContain(`errcode = '${code}'`);
      expect(mapCartError({ code })).not.toBe('Could not update your cart. Please try again.');
    }
  });
  it('the cart status values in SQL are exactly the ones the app knows', () => {
    for (const status of Object.keys(STATUS_TEXT)) expect(sql).toContain(`'${status}'`);
    expect(Object.keys(STATUS_TEXT).sort()).toEqual(['insufficient_stock', 'ok', 'out_of_stock', 'price_changed', 'unavailable']);
  });
});

describe('marketplace migration: seeded categories', () => {
  const block = sql.split('from (values')[1]?.split(') as v')[0] ?? '';
  const children = [...block.matchAll(/\('([a-z-]+)', '([a-z0-9-]+)', '([^']+)', (\d+)\)/g)].map((m) => ({ parent: m[1] ?? '', slug: m[2] ?? '' }));
  const tops = [...(sql.split('insert into public.product_categories (slug, name, sort_order) values')[1]?.split(';')[0] ?? '').matchAll(/\('([a-z-]+)', '[^']+', \d+\)/g)].map((m) => m[1] ?? '');
  it('5 top-level and 13 second-level categories, unique slugs, every child has an existing parent', () => {
    expect(tops).toHaveLength(5);
    expect(children).toHaveLength(13);
    const all = [...tops, ...children.map((c) => c.slug)];
    expect(new Set(all).size).toBe(all.length);
    for (const c of children) expect(tops).toContain(c.parent);
    for (const slug of all) expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
  it('rls_checks.sql expects the same numbers', () => {
    expect(rls).toContain("<> 5 then raise exception 'FAIL: expected 5 seeded top-level categories'");
    expect(rls).toContain("<> 13 then raise exception 'FAIL: expected 13 seeded subcategories'");
  });
});

describe('rls_checks.sql covers the marketplace', () => {
  it('has a section for every role and every risk (it was NOT executed in the sandbox)', () => {
    for (const needle of [
      'seller added a product to ANOTHER shop', 'published without a variant', 'published without a photo', 'photo path of another shop accepted',
      'a 9th photo was accepted', 'staff changed a product', 'another shop changed a product', 'buyer created a product', 'forged price',
      'direct cart update was allowed', 'price change not reported', 'out of stock not reported', 'bob sees alice', 'suspended shop',
      'anon could call cart_view', 'a third category level', 'must be matched literally',
    ]) expect(rls).toContain(needle);
  });
  it('the marketplace section comes after the anonymous organizations count it would otherwise break', () => {
    expect(rls.indexOf('===== marketplace (Stage 9) =====')).toBeGreaterThan(rls.indexOf('===== anonymous ====='));
  });
});

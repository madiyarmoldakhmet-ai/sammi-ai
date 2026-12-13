import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASSET_EXTENSIONS, ASSET_MAX_BYTES, ASSET_MAX_DIMENSION, ASSET_MAX_PER_USER, ASSET_MIME_TYPES, ASSET_NAME_MAX } from '../../src/features/assets/assets.js';

// The browser rules (assets.ts) and the database rules (migration) must say the same thing. This test reads the SQL file.
const sql = readFileSync(new URL('../../supabase/migrations/20261208000000_user_assets.sql', import.meta.url), 'utf8');
const rls = readFileSync(new URL('../../supabase/tests/rls_checks.sql', import.meta.url), 'utf8');

describe('user_assets migration matches the app rules', () => {
  it('size, dimension, name and quota limits', () => {
    expect(sql).toContain(`byte_size    integer not null check (byte_size between 1 and ${ASSET_MAX_BYTES})`);
    expect(sql).toContain(`width        integer not null check (width between 1 and ${ASSET_MAX_DIMENSION})`);
    expect(sql).toContain(`height       integer not null check (height between 1 and ${ASSET_MAX_DIMENSION})`);
    expect(sql).toContain(`char_length(name) between 1 and ${ASSET_NAME_MAX}`);
    expect(sql).toContain(`< ${ASSET_MAX_PER_USER}\n  )`);
    expect(sql).toContain(`file_size_limit`);
    expect(sql).toContain(`values ('user-assets', 'user-assets', false, ${ASSET_MAX_BYTES},`);
  });
  it('the allowed types are exactly the app ones, in the table and in the bucket (never svg)', () => {
    const list = ASSET_MIME_TYPES.map((m) => `'${m}'`).join(', ');
    expect(sql).toContain(`check (mime_type in (${list}))`);
    expect(sql).toContain(`array[${list}]`);
    expect(sql.toLowerCase()).not.toContain('image/svg+xml\'');
  });
  it('the required storage path is the one the app builds', () => {
    for (const [mime, ext] of Object.entries(ASSET_EXTENSIONS)) {
      expect(sql).toContain(mime === 'image/webp' ? `else '${ext}' end` : `when '${mime}' then '${ext}'`);
    }
    expect(sql).toContain("storage_path = owner_id::text || '/' || id::text || '.' ||");
    expect(sql).toContain('(png|jpg|webp)$');
  });
  it('the table is owner-only: RLS on, no access for anon, only the name is updatable', () => {
    expect(sql).toContain('alter table public.user_assets enable row level security;');
    expect(sql).toContain('revoke all on public.user_assets from anon, authenticated;');
    expect(sql).toContain('grant update (name) on public.user_assets to authenticated;');
    expect(sql).not.toMatch(/grant [^;]*update[^;(]*on public\.user_assets/); // no table-wide update
    for (const op of ['select', 'insert', 'update', 'delete']) expect(sql).toContain(`create policy user_assets_${op}_own on public.user_assets`);
    expect(sql).not.toMatch(/to anon/);
  });
  it('is additive: it drops and alters nothing that exists', () => {
    expect(sql).not.toMatch(/\bdrop\s+(table|column|constraint|policy)/i);
    expect(sql).not.toMatch(/alter table public\.(designs|ai_usage|ai_generations|profiles)/i);
  });
  it('the RLS check script covers the new table and its files', () => {
    for (const needle of ['alice should see her asset', 'svg asset accepted', '201st asset accepted', 'bob can see alice assets', 'anon could read user assets', 'file stored in another user folder']) {
      expect(rls).toContain(needle);
    }
  });
});

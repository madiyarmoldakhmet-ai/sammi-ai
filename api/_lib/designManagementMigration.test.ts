import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DESIGN_MAX_PER_USER, isDesignLimitError } from '../../src/features/editor/persistence/designManagement.js';

// The app's rules (designManagement.ts) and the database (migration) must say the same thing. This test reads the SQL file.
const sql = readFileSync(new URL('../../supabase/migrations/20261209000000_design_management.sql', import.meta.url), 'utf8');
const rls = readFileSync(new URL('../../supabase/tests/rls_checks.sql', import.meta.url), 'utf8');
const stage5 = readFileSync(new URL('../../supabase/migrations/20261205000000_designs.sql', import.meta.url), 'utf8');

describe('design management migration', () => {
  it('is additive: it creates and alters, and never drops or rewrites existing objects', () => {
    expect(sql.toLowerCase()).not.toMatch(/\bdrop\s+(table|policy|column|trigger|function)/);
    expect(sql.toLowerCase()).not.toMatch(/\bdelete\s+from\b|\btruncate\b/);
    expect(sql).toContain('alter table public.designs add column revision integer not null default 1');
  });
  it('the server raises the revision, and clients cannot set it', () => {
    expect(sql).toContain('new.revision := old.revision + 1');
    expect(sql).toContain('before update on public.designs');
    // Stage 5 gives clients write access to named columns only; `revision` must not be added to any grant.
    expect(stage5).not.toContain('revision');
    expect(sql).not.toMatch(/grant\s+(insert|update)\s*\([^)]*revision/i);
  });
  it('the per-user cap in SQL is the number the app uses, enforced by an insert trigger (bulk inserts cannot pass it)', () => {
    expect(sql).toContain('before insert on public.designs');
    expect(sql).toContain(`>= ${DESIGN_MAX_PER_USER} then`);
  });
  it('the limit error is the one the app recognises (code check_violation, text "design limit reached")', () => {
    expect(sql).toContain("raise exception 'design limit reached' using errcode = 'check_violation'");
    expect(isDesignLimitError({ code: '23514', message: 'design limit reached' })).toBe(true);
    expect(rls).toContain("sqlerrm <> 'design limit reached'");
  });
  it('the usage function runs with the caller\'s rights (RLS applies) and is not open to anon', () => {
    expect(sql).toContain('security invoker');
    expect(sql).not.toContain('security definer');
    expect(sql).toContain('revoke all on function public.designs_using_asset(uuid) from public, anon');
    expect(sql).toContain('grant execute on function public.designs_using_asset(uuid) to authenticated');
  });
  it('the database checks (rls_checks.sql) cover revision, the cap, isolation and the usage function', () => {
    for (const needle of ['revision', 'designs_using_asset', 'Overshoot', 'One too many', 'bob']) expect(rls).toContain(needle);
  });
});

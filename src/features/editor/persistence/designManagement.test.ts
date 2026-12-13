import { describe, expect, it } from 'vitest';
import { createEmptyDesignSpec } from '@/shared/schemas/designSpec';
import {
  DESIGN_MAX_PER_USER, DesignConflictError, DesignGoneError, NEW_REVISION, TITLE_MAX_LENGTH, copyTitle, describeAssetUsage, saveSnapshot, shouldAutosave,
  validateTitle, type AutosaveInput, type SaveApi,
} from './designManagement';
import { parseDesignRow, validateForSave } from './designRows';

const spec = createEmptyDesignSpec('tee', '#E8E6E1');
const ID = '123e4567-e89b-12d3-a456-426614174000';

function fakeApi(over: Partial<SaveApi> = {}) {
  const calls: string[] = [];
  const api: SaveApi = {
    create: async (owner, title) => { calls.push(`create:${owner}:${title}`); return ID; },
    update: async (id, title, _spec, rev) => { calls.push(`update:${id}:${title}:${String(rev)}`); return (rev ?? 1) + 1; },
    ...over,
  };
  return { api, calls };
}

describe('validateTitle / copyTitle', () => {
  it('trims, and rejects empty and too long names', () => {
    expect(validateTitle('  Hoodie  ')).toEqual({ ok: true, title: 'Hoodie' });
    expect(validateTitle('   ').ok).toBe(false);
    expect(validateTitle('x'.repeat(TITLE_MAX_LENGTH + 1)).ok).toBe(false);
    expect(validateTitle('x'.repeat(TITLE_MAX_LENGTH)).ok).toBe(true);
  });
  it('names copies, does not stack prefixes and always fits the limit', () => {
    expect(copyTitle('Hoodie')).toBe('Copy of Hoodie');
    expect(copyTitle('Copy of Hoodie')).toBe('Copy of Hoodie');
    expect(copyTitle('   ')).toBe('Copy of Untitled design');
    const long = copyTitle('y'.repeat(200));
    expect(long.length <= TITLE_MAX_LENGTH).toBe(true);
    expect(validateTitle(long).ok).toBe(true);
  });
});

describe('saveSnapshot', () => {
  it('first save creates the row, with revision 1', async () => {
    const { api, calls } = fakeApi();
    const r = await saveSnapshot(api, 'u1', { designId: null, revision: null, title: ' Mine ', spec }, 'save');
    expect(r).toEqual({ id: ID, revision: NEW_REVISION, title: 'Mine', created: true });
    expect(calls).toEqual(['create:u1:Mine']);
  });
  it('a later save updates the same row (no duplicate) and sends the revision it knows', async () => {
    const { api, calls } = fakeApi();
    const r = await saveSnapshot(api, 'u1', { designId: ID, revision: 4, title: 'Mine', spec }, 'save');
    expect(r).toEqual({ id: ID, revision: 5, title: 'Mine', created: false });
    expect(calls).toEqual([`update:${ID}:Mine:4`]);
  });
  it('save as copy creates a NEW row named "Copy of ..." and never updates the original', async () => {
    const { api, calls } = fakeApi();
    const r = await saveSnapshot(api, 'u1', { designId: 'orig', revision: 4, title: 'Mine', spec }, 'copy');
    expect(r.created).toBe(true);
    expect(r.title).toBe('Copy of Mine');
    expect(calls).toEqual(['create:u1:Copy of Mine']);
  });
  it('save as copy of a design with no row yet is just a first save', async () => {
    const { api, calls } = fakeApi();
    const r = await saveSnapshot(api, 'u1', { designId: null, revision: null, title: 'Mine', spec }, 'copy');
    expect(r.title).toBe('Mine');
    expect(calls).toEqual(['create:u1:Mine']);
  });
  it('an invalid name is refused before any request is made', async () => {
    const { api, calls } = fakeApi();
    let message = '';
    try { await saveSnapshot(api, 'u1', { designId: ID, revision: 1, title: '  ', spec }, 'save'); } catch (e) { message = (e as Error).message; }
    expect(message).toContain('name');
    expect(calls).toEqual([]);
  });
  it('conflicts and deleted designs reach the caller as their own error types', async () => {
    const conflict = fakeApi({ update: async () => { throw new DesignConflictError(); } });
    const gone = fakeApi({ update: async () => { throw new DesignGoneError(); } });
    let a: unknown, b: unknown;
    try { await saveSnapshot(conflict.api, 'u1', { designId: ID, revision: 1, title: 'T', spec }, 'save'); } catch (e) { a = e; }
    try { await saveSnapshot(gone.api, 'u1', { designId: ID, revision: 1, title: 'T', spec }, 'save'); } catch (e) { b = e; }
    expect(a).toBeInstanceOf(DesignConflictError);
    expect(b).toBeInstanceOf(DesignGoneError);
  });
});

describe('shouldAutosave', () => {
  const base: AutosaveInput = { dirty: true, signedIn: true, ready: true, saving: false, failedForThisContent: false, conflict: false, titleValid: true };
  it('saves when there are unsaved changes and nothing blocks it', () => {
    expect(shouldAutosave(base)).toBe(true);
  });
  it('each blocker switches it off on its own', () => {
    for (const k of ['dirty', 'signedIn', 'ready', 'titleValid'] as const) expect(shouldAutosave({ ...base, [k]: false })).toBe(false);
    for (const k of ['saving', 'failedForThisContent', 'conflict'] as const) expect(shouldAutosave({ ...base, [k]: true })).toBe(false);
  });
});

describe('describeAssetUsage', () => {
  it('says plainly what deleting an image affects', () => {
    expect(describeAssetUsage([])).toBe('No saved design uses this image.');
    expect(describeAssetUsage([{ title: 'A' }])).toContain('1 saved design uses this image: “A”');
    const many = describeAssetUsage([{ title: 'A' }, { title: 'B' }, { title: 'C' }, { title: 'D' }, { title: 'E' }]);
    expect(many).toContain('5 saved designs use');
    expect(many).toContain('and 2 more');
    expect(many).toContain('empty frame');
  });
});

describe('design rows with revision', () => {
  const row = { id: ID, title: 'T', template_id: 'tee', spec, created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-02T10:00:00Z' };
  it('reads the revision, and treats a row without one as revision 1 (database not migrated yet)', () => {
    expect(parseDesignRow({ ...row, revision: 7 })?.revision).toBe(7);
    expect(parseDesignRow(row)?.revision).toBe(1);
    expect(parseDesignRow({ ...row, revision: 0 })).toBe(null);
  });
  it('keeps the dates for "last edited"', () => {
    const d = parseDesignRow(row);
    expect(d?.createdAt).toBe('2026-12-01T10:00:00Z');
    expect(d?.updatedAt).toBe('2026-12-02T10:00:00Z');
  });
  it('validateForSave still rejects an empty name and accepts a valid design', () => {
    expect(validateForSave('', spec).ok).toBe(false);
    expect(validateForSave('Ok', spec).ok).toBe(true);
  });
  it('the per-user limit is a sane number', () => {
    expect(DESIGN_MAX_PER_USER).toBe(200);
  });
});

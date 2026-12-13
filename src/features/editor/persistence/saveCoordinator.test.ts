import { describe, expect, it } from 'vitest';
import { createEmptyDesignSpec, type DesignSpec } from '@/shared/schemas/designSpec';
import {
  DesignConflictError, DesignGoneError, DesignLimitError, canonicalJson, isDesignLimitError, reconcileAfterLostResponse, shouldNavigateAfterSave,
  type DesignServerState,
} from './designManagement';
import { SaveCoordinator, type SaveStatus } from './saveCoordinator';

const specA = createEmptyDesignSpec('tee', '#E8E6E1');
const specB = createEmptyDesignSpec('tee', '#112233');
const specC = createEmptyDesignSpec('tee', '#445566');

/** A tiny fake of the server + the editor, enough to run the real SaveCoordinator end to end. */
function world(start: { designId: string | null; revision: number | null; spec?: DesignSpec; dirty?: boolean; route?: string | undefined; title?: string } = { designId: null, revision: null }) {
  const server = {
    rows: new Map<string, DesignServerState>(), created: 0, updates: 0, reads: 0,
    lose: false, // the NEXT update is applied but its answer is lost
    drop: false, // the NEXT update never reaches the server
    limit: false, // create is refused with the limit error
  };
  if (start.designId !== null) server.rows.set(start.designId, { revision: start.revision ?? 1, title: start.title ?? 'Mine', spec: start.spec ?? specA });
  const editor = { designId: start.designId, revision: start.revision, title: start.title ?? 'Mine', spec: start.spec ?? specA, dirty: start.dirty ?? true, route: start.route };
  const statuses: SaveStatus[] = [];
  const navs: string[] = [];
  const saved: string[] = [];
  const api = {
    create: async (_o: string, title: string, spec: DesignSpec) => {
      if (server.limit) throw new DesignLimitError();
      server.created += 1;
      const id = `d${server.created}`;
      server.rows.set(id, { revision: 1, title, spec });
      return id;
    },
    update: async (id: string, title: string, spec: DesignSpec, expected: number | null) => {
      const row = server.rows.get(id);
      if (!row) throw new DesignGoneError();
      if (server.drop) { server.drop = false; throw new Error('Could not save your design. Please try again.'); }
      if (expected !== null && expected !== row.revision) throw new DesignConflictError();
      server.updates += 1;
      server.rows.set(id, { revision: row.revision + 1, title, spec });
      if (server.lose) { server.lose = false; throw new Error('Could not save your design. Please try again.'); }
      return row.revision + 1;
    },
    read: async (id: string) => { server.reads += 1; return server.rows.get(id) ?? null; },
  };
  const coordinator = new SaveCoordinator({
    api,
    ownerId: () => 'u1',
    state: () => ({ designId: editor.designId, revision: editor.revision, title: editor.title, spec: editor.spec, dirty: editor.dirty }),
    route: () => editor.route,
    mounted: () => true,
    onStatus: (s) => { statuses.push(s); },
    onSaved: (r, snap) => {
      const still = editor.designId === snap.designId;
      if (still) { editor.designId = r.id; editor.revision = r.revision; editor.title = r.title; editor.dirty = editor.spec !== snap.spec; }
      saved.push(`${r.id}@${r.revision}`);
      return still;
    },
    navigate: (id) => { navs.push(id); editor.route = id; },
  });
  return { server, editor, coordinator, statuses, navs, saved };
}
const last = (s: SaveStatus[]) => s[s.length - 1];

describe('fix 1: autosave of a NEW design moves the URL to /studio/<id>', () => {
  it('a background (autosave) create navigates once, when the editor is on /studio', async () => {
    const w = world();
    w.coordinator.request('save', true);
    await w.coordinator.settled();
    expect(w.server.created).toBe(1);
    expect(w.navs).toEqual(['d1']);
    expect(w.editor.designId).toBe('d1');
  });
  it('the next autosave updates the same row (no second design) and does not navigate again', async () => {
    const w = world();
    w.coordinator.request('save', true);
    await w.coordinator.settled();
    w.editor.spec = specB; w.editor.dirty = true;
    w.coordinator.request('save', true);
    await w.coordinator.settled();
    expect(w.server.created).toBe(1);
    expect(w.server.updates).toBe(1);
    expect(w.navs).toEqual(['d1']);
    expect(w.server.rows.get('d1')?.revision).toBe(2);
  });
  it('a save that ends while the person is already on another design does not pull them back', () => {
    expect(shouldNavigateAfterSave({ created: true, mode: 'save', background: true, routeDesignId: 'other', resultId: 'd1', stillShowingSavedDesign: true, mounted: true })).toBe(false);
    expect(shouldNavigateAfterSave({ created: true, mode: 'save', background: true, routeDesignId: undefined, resultId: 'd1', stillShowingSavedDesign: false, mounted: true })).toBe(false);
    expect(shouldNavigateAfterSave({ created: true, mode: 'save', background: true, routeDesignId: undefined, resultId: 'd1', stillShowingSavedDesign: true, mounted: false })).toBe(false);
    expect(shouldNavigateAfterSave({ created: false, mode: 'save', background: true, routeDesignId: undefined, resultId: 'd1', stillShowingSavedDesign: true, mounted: true })).toBe(false);
  });
  it('save as copy navigates when asked for, not when it ran in the background', () => {
    const base = { created: true, mode: 'copy' as const, routeDesignId: 'orig', resultId: 'copy', stillShowingSavedDesign: true, mounted: true };
    expect(shouldNavigateAfterSave({ ...base, background: false })).toBe(true);
    expect(shouldNavigateAfterSave({ ...base, background: true })).toBe(false);
  });
  it('save as copy end to end: new row named "Copy of ...", original untouched, editor moves to the copy', async () => {
    const w = world({ designId: 'd0', revision: 4, title: 'Mine', route: 'd0' });
    w.coordinator.request('copy');
    await w.coordinator.settled();
    expect(w.server.rows.get('d0')?.revision).toBe(4);
    expect(w.server.rows.get('d1')?.title).toBe('Copy of Mine');
    expect(w.navs).toEqual(['d1']);
  });
});

describe('fix 2: an error belongs to one design', () => {
  it('after a conflict, showing another design clears the error and allows autosave again', async () => {
    const w = world({ designId: 'd0', revision: 1, route: 'd0' });
    w.server.rows.set('d0', { revision: 5, title: 'Mine', spec: specC }); // changed elsewhere
    w.coordinator.request('save');
    await w.coordinator.settled();
    const s = last(w.statuses);
    expect(s?.kind === 'error' && s.conflict).toBe(true);
    expect(w.coordinator.failedFor(w.editor.spec, w.editor.title)).toBe(true); // autosave would be blocked...
    w.coordinator.reset(); // ...until another design is shown
    expect(last(w.statuses)).toEqual({ kind: 'idle' });
    expect(w.coordinator.status).toEqual({ kind: 'idle' });
    expect(w.coordinator.failedFor(w.editor.spec, w.editor.title)).toBe(false);
    expect(w.coordinator.hasFailed).toBe(false);
  });
});

describe('fix 3: a write whose answer was lost is not reported as a conflict', () => {
  it('applied but unanswered, then more edits: continues from the server revision, no conflict, nothing lost', async () => {
    const w = world({ designId: 'd0', revision: 3, spec: specA, route: 'd0' });
    w.editor.spec = specB; w.server.lose = true;
    w.coordinator.request('save');
    await w.coordinator.settled();
    expect(last(w.statuses)?.kind).toBe('error');           // the first save looks failed to the person...
    expect(w.server.rows.get('d0')?.revision).toBe(4);       // ...although it was applied
    w.editor.spec = specC;                                    // the person keeps editing
    w.coordinator.request('save');
    await w.coordinator.settled();
    expect(last(w.statuses)).toEqual({ kind: 'idle' });       // no conflict
    expect(w.server.rows.get('d0')?.spec).toBe(specC);
    expect(w.server.rows.get('d0')?.revision).toBe(5);
    expect(w.editor.revision).toBe(5);
  });
  it('applied but unanswered, nothing changed since: no second write, the editor adopts the server revision', async () => {
    const w = world({ designId: 'd0', revision: 3, spec: specA, route: 'd0' });
    w.editor.spec = specB; w.server.lose = true;
    w.coordinator.request('save');
    await w.coordinator.settled();
    const updatesAfterFirst = w.server.updates;
    w.coordinator.request('save');
    await w.coordinator.settled();
    expect(w.server.updates).toBe(updatesAfterFirst);
    expect(w.server.rows.get('d0')?.revision).toBe(4);
    expect(w.editor.revision).toBe(4);
    expect(w.editor.dirty).toBe(false);
    expect(last(w.statuses)).toEqual({ kind: 'idle' });
  });
  it('never reached the server: the retry goes through with the same revision, no conflict', async () => {
    const w = world({ designId: 'd0', revision: 3, spec: specA, route: 'd0' });
    w.editor.spec = specB; w.server.drop = true;
    w.coordinator.request('save');
    await w.coordinator.settled();
    expect(w.server.rows.get('d0')?.revision).toBe(3);
    w.coordinator.request('save');
    await w.coordinator.settled();
    expect(last(w.statuses)).toEqual({ kind: 'idle' });
    expect(w.server.rows.get('d0')?.spec).toBe(specB);
    expect(w.server.rows.get('d0')?.revision).toBe(4);
  });
  it('a REAL conflict is still reported: someone else saved after the lost answer', async () => {
    const w = world({ designId: 'd0', revision: 3, spec: specA, route: 'd0' });
    w.editor.spec = specB; w.server.lose = true;
    w.coordinator.request('save');
    await w.coordinator.settled();
    w.server.rows.set('d0', { revision: 5, title: 'Mine', spec: specC }); // another tab saved twice meanwhile
    w.editor.spec = specB; w.editor.dirty = true;
    w.coordinator.request('save');
    await w.coordinator.settled();
    const s = last(w.statuses);
    expect(s?.kind === 'error' && s.conflict).toBe(true);
    expect(w.server.rows.get('d0')?.spec).toBe(specC); // their content was not overwritten
  });
  it('a different design shown in between forgets the doubt (no stray read)', async () => {
    const w = world({ designId: 'd0', revision: 3, spec: specA, route: 'd0' });
    w.editor.spec = specB; w.server.lose = true;
    w.coordinator.request('save');
    await w.coordinator.settled();
    w.coordinator.reset();
    w.server.reads = 0;
    w.coordinator.request('save');
    await w.coordinator.settled();
    expect(w.server.reads).toBe(0);
  });
  it('reconcileAfterLostResponse decides by revision and content', () => {
    const unsure = { id: 'd', revision: 3, title: 'T', spec: specB };
    expect(reconcileAfterLostResponse(unsure, null)).toBe('gone');
    expect(reconcileAfterLostResponse(unsure, { revision: 3, title: 'T', spec: specA })).toBe('not-applied');
    expect(reconcileAfterLostResponse(unsure, { revision: 4, title: 'T', spec: JSON.parse(JSON.stringify(specB)) })).toBe('applied');
    expect(reconcileAfterLostResponse(unsure, { revision: 4, title: 'T', spec: specC })).toBe('conflict');
    expect(reconcileAfterLostResponse(unsure, { revision: 4, title: 'Other', spec: specB })).toBe('conflict');
    expect(reconcileAfterLostResponse(unsure, { revision: 6, title: 'T', spec: specB })).toBe('conflict');
  });
  it('canonicalJson ignores key order (the database re-orders keys) but not values', () => {
    expect(canonicalJson({ b: 1, a: { d: [1, 2], c: 'x' } })).toBe(canonicalJson({ a: { c: 'x', d: [1, 2] }, b: 1 }));
    expect(canonicalJson({ a: 1 })).not.toBe(canonicalJson({ a: 2 }));
    expect(canonicalJson({ a: [1, 2] })).not.toBe(canonicalJson({ a: [2, 1] }));
  });
});

describe('fix 4: a manual save with nothing to save writes nothing', () => {
  it('a saved, unchanged design: no request at all (no new revision, no new "last edited")', async () => {
    const w = world({ designId: 'd0', revision: 2, dirty: false, route: 'd0' });
    w.coordinator.request('save');
    await w.coordinator.settled();
    expect(w.server.updates).toBe(0);
    expect(w.server.created).toBe(0);
    expect(w.server.reads).toBe(0);
    expect(w.statuses).toEqual([]);
    expect(w.server.rows.get('d0')?.revision).toBe(2);
  });
  it('a design with changes is written once', async () => {
    const w = world({ designId: 'd0', revision: 2, dirty: true, route: 'd0' });
    w.coordinator.request('save');
    await w.coordinator.settled();
    expect(w.server.updates).toBe(1);
  });
  it('a brand-new design that was never saved still gets its row on a manual save', async () => {
    const w = world({ designId: null, revision: null, dirty: false });
    w.coordinator.request('save');
    await w.coordinator.settled();
    expect(w.server.created).toBe(1);
  });
  it('save as copy of an unchanged design is still allowed', async () => {
    const w = world({ designId: 'd0', revision: 2, dirty: false, route: 'd0' });
    w.coordinator.request('copy');
    await w.coordinator.settled();
    expect(w.server.created).toBe(1);
  });
});

describe('fix 5: the limit of 200 designs is explained', () => {
  it('recognises the trigger error only', () => {
    expect(isDesignLimitError({ code: '23514', message: 'design limit reached' })).toBe(true);
    expect(isDesignLimitError({ code: '23514', message: 'new row for relation "designs" violates check constraint "designs_spec_size"' })).toBe(false);
    expect(isDesignLimitError({ code: '42501', message: 'design limit reached' })).toBe(false);
    expect(isDesignLimitError(null)).toBe(false);
  });
  it('the message says what happened, what to do and that nothing is lost', () => {
    const m = new DesignLimitError().message;
    expect(m).toContain('200');
    expect(m).toContain('My designs');
    expect(m).toContain('not lost');
  });
  it('a refused create shows the limit message, flags it, and autosave does not retry it in a loop', async () => {
    const w = world();
    w.server.limit = true;
    w.coordinator.request('save', true);
    await w.coordinator.settled();
    const s = last(w.statuses);
    expect(s?.kind === 'error' && s.limit).toBe(true);
    expect(s?.kind === 'error' && s.message.includes('200')).toBe(true);
    expect(s?.kind === 'error' && s.conflict).toBe(false);
    expect(w.coordinator.failedFor(w.editor.spec, w.editor.title)).toBe(true);
    expect(w.server.created).toBe(0);
    expect(w.navs).toEqual([]);
  });
  it('once the person deletes a design and edits again, saving works', async () => {
    const w = world();
    w.server.limit = true;
    w.coordinator.request('save');
    await w.coordinator.settled();
    w.server.limit = false;
    w.editor.spec = specB; // content changed: autosave may try again
    expect(w.coordinator.failedFor(w.editor.spec, w.editor.title)).toBe(false);
    w.coordinator.request('save');
    await w.coordinator.settled();
    expect(w.server.created).toBe(1);
    expect(last(w.statuses)).toEqual({ kind: 'idle' });
  });
});

describe('queue and sign-in rules (behaviour kept from Stage 8)', () => {
  it('a request made during a save runs right after it, on top of what it wrote (no duplicate row)', async () => {
    const w = world({ designId: null, revision: null });
    w.coordinator.request('save', true);                 // starts creating
    w.editor.spec = specB; w.editor.dirty = true;
    w.coordinator.request('save', true);                 // asked while the first is running
    await w.coordinator.settled();
    expect(w.server.created).toBe(1);
    expect(w.server.rows.get('d1')?.spec).toBe(specB);
    expect(w.server.rows.get('d1')?.revision).toBe(2);
  });
  it('signed out: a manual save says so, autosave stays silent', () => {
    const w = world();
    const c = new SaveCoordinator({
      api: { create: async () => 'x', update: async () => 1, read: async () => null }, ownerId: () => null,
      state: () => ({ designId: null, revision: null, title: 'T', spec: specA, dirty: true }), route: () => undefined, mounted: () => true,
      onStatus: (s) => { w.statuses.push(s); }, onSaved: () => true, navigate: () => {},
    });
    c.request('save', true);
    expect(w.statuses).toEqual([]);
    c.request('save');
    const s = last(w.statuses);
    expect(s?.kind === 'error' && s.message).toContain('Sign in');
  });
});

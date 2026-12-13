import { describe, expect, it } from 'vitest';
import { DesignSpecSchema, type DesignElement } from '@/shared/schemas/designSpec';
import { createElementFromCatalog, initialState, isDirty, reduce, type EditorAction, type EditorState, type SpecAction } from './editorState';

const el = (id: string, patch: Partial<DesignElement> = {}): DesignElement => ({
  id, kind: 'pocket', variant: 'patch', x: 0.3, y: 0.4, width: 0.12, height: 0.1, rotation: 0, zIndex: 0, locked: false, visible: true, ...patch,
});
const run = (s: EditorState, ...actions: EditorAction[]) => actions.reduce(reduce, s);
const add = (id: string, view: 'front' | 'back' | 'side' = 'front'): SpecAction => ({ type: 'addElement', view, element: el(id) });

describe('editor reducer: elements', () => {
  it('adds, updates, duplicates and removes elements', () => {
    let s = run(initialState('tee'), add('a'));
    expect(s.spec.views.front.elements.length).toBe(1);
    s = run(s, { type: 'updateElement', id: 'a', patch: { color: '#FF0000', x: 0.5 } });
    expect(s.spec.views.front.elements[0]?.color).toBe('#FF0000');
    s = run(s, { type: 'duplicateElement', id: 'a', newId: 'b' });
    expect(s.spec.views.front.elements.map((e) => e.id)).toEqual(['a', 'b']);
    s = run(s, { type: 'removeElement', id: 'a' });
    expect(s.spec.views.front.elements.map((e) => e.id)).toEqual(['b']);
  });
  it('keeps the spec valid for the DesignSpec schema after every operation', () => {
    const s = run(initialState('tee'), add('a'), add('b', 'back'), { type: 'updateElement', id: 'a', patch: { x: 5, width: 9, rotation: 725 } });
    expect(DesignSpecSchema.safeParse(s.spec).success).toBe(true);
    const a = s.spec.views.front.elements[0]!;
    expect(a.x).toBe(1);
    expect(a.width).toBe(1);
    expect(a.rotation).toBe(5);
  });
  it('rejects duplicate ids and views the template does not have', () => {
    const s = run(initialState('trousers'), add('a'));
    expect(run(s, add('a')).spec).toBe(s.spec);
    expect(run(s, add('z', 'side')).spec).toBe(s.spec);
  });
  it('ignores updates and removals for unknown ids without recording history', () => {
    const s = run(initialState(), add('a'));
    const after = run(s, { type: 'updateElement', id: 'nope', patch: { x: 0.1 } }, { type: 'removeElement', id: 'nope' });
    expect(after).toBe(s);
  });
  it('reorders by renumbering zIndex', () => {
    let s = run(initialState(), add('a'), add('b'), add('c'));
    s = run(s, { type: 'reorder', id: 'a', direction: 'front' });
    const order = [...s.spec.views.front.elements].sort((x, y) => x.zIndex - y.zIndex).map((e) => e.id);
    expect(order).toEqual(['b', 'c', 'a']);
    s = run(s, { type: 'reorder', id: 'a', direction: 'backward' });
    expect([...s.spec.views.front.elements].sort((x, y) => x.zIndex - y.zIndex).map((e) => e.id)).toEqual(['b', 'a', 'c']);
  });
});

describe('undo / redo', () => {
  it('undoes and redoes in order', () => {
    let s = run(initialState(), add('a'), add('b'));
    s = run(s, { type: 'undo' });
    expect(s.spec.views.front.elements.map((e) => e.id)).toEqual(['a']);
    s = run(s, { type: 'undo' });
    expect(s.spec.views.front.elements.length).toBe(0);
    expect(run(s, { type: 'undo' })).toBe(s);
    s = run(s, { type: 'redo' }, { type: 'redo' });
    expect(s.spec.views.front.elements.map((e) => e.id)).toEqual(['a', 'b']);
    expect(run(s, { type: 'redo' })).toBe(s);
  });
  it('a new edit clears the redo stack', () => {
    let s = run(initialState(), add('a'), { type: 'undo' });
    expect(s.future.length).toBe(1);
    s = run(s, add('b'));
    expect(s.future.length).toBe(0);
  });
  it('merges rapid edits with the same key into one undo step', () => {
    let s = run(initialState(), add('a'));
    for (const x of [0.31, 0.32, 0.33, 0.34]) s = run(s, { type: 'updateElement', id: 'a', patch: { x }, key: 'a:x' });
    expect(s.past.length).toBe(2); // add + one merged edit
    s = run(s, { type: 'undo' });
    expect(s.spec.views.front.elements[0]?.x).toBe(0.3);
  });
  it('a different key starts a new undo step', () => {
    let s = run(initialState(), add('a'), { type: 'updateElement', id: 'a', patch: { x: 0.5 }, key: 'a:x' }, { type: 'updateElement', id: 'a', patch: { y: 0.5 }, key: 'a:y' });
    expect(s.past.length).toBe(3);
  });
  it('limits history size', () => {
    let s = initialState();
    s = run(s, add('a'));
    for (let i = 0; i < 150; i++) s = run(s, { type: 'updateElement', id: 'a', patch: { x: (i % 90) / 100 + 0.001 } });
    expect(s.past.length).toBeLessThanOrEqual(100);
  });
  it('undo drops a selection that no longer exists', () => {
    let s = run(initialState(), add('a'), { type: 'select', id: 'a' });
    expect(s.selectedId).toBe('a');
    s = run(s, { type: 'undo' });
    expect(s.selectedId).toBe(null);
  });
  it('batch is one undo step', () => {
    let s = run(initialState(), { type: 'batch', actions: [{ type: 'setBase', color: '#111111' }, add('a'), add('b')] });
    expect(s.past.length).toBe(1);
    s = run(s, { type: 'undo' });
    expect(s.spec.views.front.elements.length).toBe(0);
    expect(s.spec.base.color).toBe('#E8E6E1');
  });
});

describe('template, base, views', () => {
  it('changing template clears parts but keeps color and fabric, and can be undone', () => {
    let s = run(initialState('tee'), { type: 'setBase', color: '#7C3AED', materialId: 'denim' }, add('a'));
    s = run(s, { type: 'setTemplate', templateId: 'dress' });
    expect(s.spec.templateId).toBe('dress');
    expect(s.spec.base).toEqual({ color: '#7C3AED', materialId: 'denim' });
    expect(s.spec.views.front.elements.length).toBe(0);
    s = run(s, { type: 'undo' });
    expect(s.spec.templateId).toBe('tee');
    expect(s.spec.views.front.elements.length).toBe(1);
  });
  it('ignores unknown templates', () => {
    const s = initialState();
    expect(run(s, { type: 'setTemplate', templateId: 'cape' })).toBe(s);
  });
  it('falls back to a valid view when the new template lacks the current one', () => {
    let s = run(initialState('tee'), { type: 'setView', view: 'side' });
    expect(s.view).toBe('side');
    s = run(s, { type: 'setTemplate', templateId: 'dress' });
    expect(s.view).toBe('front');
    expect(run(s, { type: 'setView', view: 'side' }).view).toBe('front');
  });
  it('setBase with identical values records nothing', () => {
    const s = initialState();
    expect(run(s, { type: 'setBase', color: s.spec.base.color })).toBe(s);
  });
  it('each view keeps its own elements', () => {
    const s = run(initialState('tee'), add('f', 'front'), add('b', 'back'), add('s', 'side'));
    expect(s.spec.views.front.elements.map((e) => e.id)).toEqual(['f']);
    expect(s.spec.views.back.elements.map((e) => e.id)).toEqual(['b']);
    expect(s.spec.views.side.elements.map((e) => e.id)).toEqual(['s']);
  });
});

describe('save state', () => {
  it('is dirty after an edit, clean after markSaved, dirty again after another edit, clean after undo back to saved', () => {
    let s = initialState();
    expect(isDirty(s)).toBe(false);
    s = run(s, add('a'));
    expect(isDirty(s)).toBe(true);
    s = run(s, { type: 'markSaved', id: 'd1', title: 'T', spec: s.spec });
    expect(isDirty(s)).toBe(false);
    s = run(s, add('b'));
    expect(isDirty(s)).toBe(true);
    s = run(s, { type: 'undo' });
    expect(isDirty(s)).toBe(false);
  });
  it('renaming a saved design counts as an unsaved change, and restoring the name clears it', () => {
    let s = run(initialState(), add('a'));
    s = run(s, { type: 'markSaved', id: 'd1', title: 'Mine', spec: s.spec });
    expect(isDirty(s)).toBe(false);
    s = run(s, { type: 'setTitle', title: 'Renamed' });
    expect(isDirty(s)).toBe(true);
    s = run(s, { type: 'setTitle', title: 'Mine ' });
    expect(isDirty(s)).toBe(false);
  });
  it('loadDesign starts clean with empty history', () => {
    const spec = run(initialState('shirt'), add('a')).spec;
    const s = run(initialState(), { type: 'loadDesign', id: 'd9', title: 'Mine', spec });
    expect(s.designId).toBe('d9');
    expect(s.past.length).toBe(0);
    expect(isDirty(s)).toBe(false);
    expect(s.spec.templateId).toBe('shirt');
  });
});

describe('createElementFromCatalog', () => {
  it('places a collar at the neck of the template and returns a valid element', () => {
    const s = initialState('shirt');
    const e = createElementFromCatalog(s.spec, 'front', 'collar', 'shirt', 'c1')!;
    expect(e.kind).toBe('collar');
    const cx = (e.x + e.width / 2) * 800;
    expect(Math.abs(cx - 400) < 1).toBe(true);
    expect(run(s, { type: 'addElement', view: 'front', element: e }).spec.views.front.elements.length).toBe(1);
  });
  it('returns null for unknown parts or unavailable views', () => {
    expect(createElementFromCatalog(initialState().spec, 'front', 'collar', 'nope', 'x')).toBe(null);
    expect(createElementFromCatalog(initialState('dress').spec, 'side', 'pocket', 'patch', 'x')).toBe(null);
  });
  it('text parts carry default text', () => {
    expect(createElementFromCatalog(initialState().spec, 'front', 'logo', 'text', 'x')?.text).toBe('SAMMI');
  });
});

describe('default placement', () => {
  it('every part placed at its default spot keeps its center on the canvas, for every template and view', () => {
    // imported lazily to keep this file's top imports small
    return import('./catalog').then(({ CATALOG }) => import('./templates').then(({ TEMPLATES, availableViews }) => {
      for (const t of TEMPLATES) for (const v of availableViews(t.id)) for (const c of CATALOG) {
        const spec = initialState(t.id).spec;
        const e = createElementFromCatalog(spec, v, c.kind, c.variant, 'x')!;
        expect(e !== null).toBe(true);
        expect(e.x + e.width / 2 >= 0 && e.x + e.width / 2 <= 1).toBe(true);
        expect(e.y + e.height / 2 >= 0 && e.y + e.height / 2 <= 1).toBe(true);
      }
    }));
  });
  it('a zipper starts at the neckline and stays fully on the canvas', () => {
    for (const id of ['tee', 'shirt', 'dress']) {
      const e = createElementFromCatalog(initialState(id).spec, 'back', 'zipper', 'vertical', 'z')!;
      expect(e.y >= 0).toBe(true);
      expect(e.y + e.height <= 1).toBe(true);
    }
  });
});

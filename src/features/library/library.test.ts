import { describe, expect, it } from 'vitest';
import { DesignSpecSchema, createEmptyDesignSpec } from '@/shared/schemas/designSpec';
import { CATALOG } from '@/features/editor/model/catalog';
import { initialState, reduce, type EditorAction, type EditorState } from '@/features/editor/model/editorState';
import { MATERIALS } from '@/features/editor/model/materials';
import { buildScene } from '@/features/editor/model/scene';
import { TEMPLATES, availableViews } from '@/features/editor/model/templates';
import { parseDesignRow } from '@/features/editor/persistence/designRows';
import { planApply, planApplyFromId } from './applyLibraryItem';
import {
  LIBRARY_CATEGORIES, LIBRARY_ITEMS, LIBRARY_UNCLASSIFIED, NO_FILTER, buildLibrary, categoryCounts, filterLibrary, findLibraryItem, isFiltering,
  parseLibraryItemId, type LibraryItem,
} from './libraryItems';
import { libraryPreview } from './libraryPreview';

const item = (id: string): LibraryItem => {
  const found = findLibraryItem(id);
  if (!found) throw new Error(`missing library item ${id}`);
  return found;
};
const run = (s: EditorState, ...actions: EditorAction[]) => actions.reduce(reduce, s);
/** What the editor does when the user clicks "Add": dispatch the plan's actions, then select. */
function use(s: EditorState, it: LibraryItem, id: string): EditorState {
  const plan = planApply(s.spec, s.view, it, id, s.spec.views[s.view].elements.length);
  if (!plan) throw new Error('plan is null');
  let next = run(s, ...plan.actions);
  if (plan.selectId) next = run(next, { type: 'select', id: plan.selectId });
  return next;
}

describe('library contents match what the editor really has', () => {
  it('lists every existing part and fabric exactly once, and nothing else', () => {
    expect(LIBRARY_UNCLASSIFIED).toEqual([]);
    const parts = LIBRARY_ITEMS.filter((i) => i.type === 'part');
    const fabrics = LIBRARY_ITEMS.filter((i) => i.type === 'fabric');
    expect(parts.length).toBe(CATALOG.length);
    expect(fabrics.length).toBe(MATERIALS.length);
    expect(new Set(LIBRARY_ITEMS.map((i) => i.id)).size).toBe(LIBRARY_ITEMS.length);
    for (const c of CATALOG) expect(findLibraryItem(`part:${c.kind}/${c.variant}`)?.name).toBe(c.label);
    for (const m of MATERIALS) expect(findLibraryItem(`fabric:${m.id}`)?.name).toBe(m.label);
  });
  it('every item is backed by a real editor component (no invented entries)', () => {
    for (const i of LIBRARY_ITEMS) {
      if (i.type === 'part') expect(CATALOG.some((c) => c.kind === i.kind && c.variant === i.variant)).toBe(true);
      else expect(MATERIALS.some((m) => m.id === i.materialId)).toBe(true);
    }
  });
  it('has exactly the six requested categories, each with items', () => {
    expect(LIBRARY_CATEGORIES.map((c) => c.label)).toEqual([
      'Fabrics & textures', 'Pockets', 'Buttons & fasteners', 'Collars & sleeves', 'Decorative elements', 'Seams & other details',
    ]);
    for (const c of LIBRARY_CATEGORIES) {
      expect(LIBRARY_ITEMS.filter((i) => i.categoryId === c.id).length > 0).toBe(true);
      for (const s of c.subcategories) expect(LIBRARY_ITEMS.some((i) => i.categoryId === c.id && i.subcategoryId === s.id)).toBe(true); // no empty subcategory
    }
    for (const i of LIBRARY_ITEMS) {
      expect(LIBRARY_CATEGORIES.find((c) => c.id === i.categoryId)?.subcategories.some((s) => s.id === i.subcategoryId)).toBe(true);
    }
  });
  it('puts well-known items where a user expects them', () => {
    const at = (id: string) => `${item(id).categoryId}/${item(id).subcategoryId}`;
    expect(at('fabric:denim')).toBe('fabrics/woven');
    expect(at('fabric:fleece')).toBe('fabrics/knit');
    expect(at('fabric:leather')).toBe('fabrics/leather');
    expect(at('part:pocket/welt')).toBe('pockets/inset');
    expect(at('part:button/round')).toBe('fasteners/buttons');
    expect(at('part:zipper/vertical')).toBe('fasteners/zippers');
    expect(at('part:collar/shirt')).toBe('collars-sleeves/collars');
    expect(at('part:cuff/band')).toBe('collars-sleeves/sleeves');
    expect(at('part:print/star')).toBe('decor/shapes');
    expect(at('part:seam/stitch')).toBe('details/stitching');
  });
  it('category sizes', () => {
    const n = (c: string) => LIBRARY_ITEMS.filter((i) => i.categoryId === c).length;
    expect([n('fabrics'), n('pockets'), n('fasteners'), n('collars-sleeves'), n('decor'), n('details')]).toEqual([8, 3, 4, 5, 10, 3]);
  });
  it('a new editor part without a category is reported and never shown', () => {
    const extra = { ...CATALOG[0]!, kind: 'hood' as const, variant: 'mystery', label: 'Mystery hood' };
    const built = buildLibrary([...CATALOG, extra]);
    expect(built.unclassified).toEqual(['part:hood/mystery']);
    expect(built.items.some((i) => i.name === 'Mystery hood')).toBe(false);
  });
  it('items come out in category order', () => {
    const order = LIBRARY_ITEMS.map((i) => LIBRARY_CATEGORIES.findIndex((c) => c.id === i.categoryId));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe('item ids', () => {
  it('round-trip for every item', () => {
    for (const i of LIBRARY_ITEMS) {
      const p = parseLibraryItemId(i.id);
      expect(p !== null).toBe(true);
      if (p?.type === 'part' && i.type === 'part') expect([p.kind, p.variant]).toEqual([i.kind, i.variant]);
      if (p?.type === 'fabric' && i.type === 'fabric') expect(p.materialId).toBe(i.materialId);
    }
  });
  it('malformed or hostile ids are rejected', () => {
    for (const bad of [null, undefined, '', 'part:', 'part:pocket', 'part:pocket/patch/extra', 'PART:pocket/patch', 'part:../etc/passwd', 'fabric:', 'fabric:de nim', 'javascript:alert(1)', "part:pocket/patch'; drop table", 'x'.repeat(500)]) {
      expect(parseLibraryItemId(bad as string | null | undefined)).toBe(null);
    }
    expect(findLibraryItem('part:pocket/nonexistent')).toBeUndefined();
  });
});

describe('search and filtering', () => {
  const names = (f: Partial<typeof NO_FILTER>) => filterLibrary(LIBRARY_ITEMS, { ...NO_FILTER, ...f }).map((i) => i.name);
  it('no filter shows everything', () => {
    expect(names({}).length).toBe(LIBRARY_ITEMS.length);
    expect(isFiltering(NO_FILTER)).toBe(false);
  });
  it('searches by name: case-insensitive, trimmed, partial', () => {
    expect(names({ query: 'denim' })).toEqual(['Denim']);
    expect(names({ query: '  DEN ' })).toEqual(['Denim']);
    expect(names({ query: 'pocket' }).sort()).toEqual(['Flap pocket', 'Patch pocket', 'Welt pocket']);
    expect(names({ query: 'collar' }).length).toBe(3);
  });
  it('finds nothing for unknown text, and treats special characters literally', () => {
    expect(names({ query: 'zzzz' })).toEqual([]);
    expect(names({ query: '.*' })).toEqual([]);
    expect(names({ query: '(' })).toEqual([]);
    expect(names({ query: '[a-z]' })).toEqual([]);
  });
  it('filters by category and by subcategory', () => {
    expect(names({ categoryId: 'pockets' }).length).toBe(3);
    expect(names({ categoryId: 'fabrics', subcategoryId: 'knit' }).sort()).toEqual(['Fleece', 'Wool knit']);
    expect(names({ categoryId: 'fasteners', subcategoryId: 'buttons' }).sort()).toEqual(['Round button', 'Snap button']);
    expect(names({ categoryId: 'details', subcategoryId: 'belts' })).toEqual(['Belt']);
  });
  it('combines search, category and subcategory', () => {
    expect(names({ query: 'round', categoryId: 'collars-sleeves' })).toEqual(['Round collar']);
    expect(names({ query: 'round', categoryId: 'decor', subcategoryId: 'patches' })).toEqual(['Round patch']);
    expect(names({ query: 'round', categoryId: 'pockets' })).toEqual([]);
  });
  it('a subcategory from another category matches nothing', () => {
    expect(names({ categoryId: 'pockets', subcategoryId: 'buttons' })).toEqual([]);
  });
  it('counts per category follow the search text', () => {
    const all = categoryCounts(LIBRARY_ITEMS, '');
    expect(all.all).toBe(LIBRARY_ITEMS.length);
    expect([all.fabrics, all.pockets, all.fasteners]).toEqual([8, 3, 4]);
    const round = categoryCounts(LIBRARY_ITEMS, 'round');
    expect(round.all).toBe(names({ query: 'round' }).length);
    expect(round.pockets).toBe(0);
  });
  it('isFiltering notices any active filter', () => {
    expect(isFiltering({ ...NO_FILTER, query: ' ' })).toBe(false);
    expect(isFiltering({ ...NO_FILTER, query: 'a' })).toBe(true);
    expect(isFiltering({ ...NO_FILTER, categoryId: 'decor' })).toBe(true);
  });
});

describe('previews', () => {
  it('every item has a valid image drawn by the editor code', () => {
    for (const i of LIBRARY_ITEMS) {
      const url = libraryPreview(i);
      expect(url?.startsWith('data:image/svg+xml')).toBe(true);
      const svg = decodeURIComponent(String(url).split(',')[1]!);
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).not.toContain('<script');
    }
  });
  it('fabric previews show the real texture (differ from plain cotton and from each other)', () => {
    const urls = MATERIALS.map((m) => libraryPreview(item(`fabric:${m.id}`)));
    expect(new Set(urls).size).toBe(MATERIALS.length);
    const cotton = decodeURIComponent(String(libraryPreview(item('fabric:cotton'))).split(',')[1]!);
    const denim = decodeURIComponent(String(libraryPreview(item('fabric:denim'))).split(',')[1]!);
    expect(denim.length > cotton.length * 2).toBe(true);
  });
  it('an item that cannot be drawn gives null instead of throwing', () => {
    const ghost: LibraryItem = { id: 'part:ghost/x', type: 'part', kind: 'ghost', variant: 'x', name: 'Ghost', categoryId: 'details', subcategoryId: 'slits', source: 'builtin' };
    expect(libraryPreview(ghost)).toBe(null);
  });
});

describe('adding library items to the design', () => {
  it('adds a part at the right place on the right view, selected, and valid for DesignSpec', () => {
    const s = use(initialState('shirt'), item('part:collar/shirt'), 'c1');
    const el = s.spec.views.front.elements[0]!;
    expect([el.kind, el.variant]).toEqual(['collar', 'shirt']);
    expect(Math.abs((el.x + el.width / 2) * 800 - 400) < 1).toBe(true); // centered on the neck
    expect(s.selectedId).toBe('c1');
    expect(DesignSpecSchema.safeParse(s.spec).success).toBe(true);
  });
  it('adds to the view that is open', () => {
    const s = use(run(initialState('tee'), { type: 'setView', view: 'back' }), item('part:pocket/patch'), 'p1');
    expect(s.spec.views.back.elements.length).toBe(1);
    expect(s.spec.views.front.elements.length).toBe(0);
  });
  it('applies a fabric to the whole garment', () => {
    const s = use(initialState('tee'), item('fabric:denim'), 'unused');
    expect(s.spec.base.materialId).toBe('denim');
    expect(s.selectedId).toBe(null);
    expect(buildScene(s.spec, 'front').nodes.some((n) => n.t === 'segs')).toBe(true); // texture is drawn
  });
  it('the same part can be added many times with distinct ids and spread positions', () => {
    let s = initialState('tee');
    for (let i = 0; i < 4; i++) s = use(s, item('part:button/round'), `b${i}`);
    const els = s.spec.views.front.elements;
    expect(new Set(els.map((e) => e.id)).size).toBe(4);
    expect(new Set(els.map((e) => `${e.x.toFixed(3)},${e.y.toFixed(3)}`)).size).toBe(4);
  });
  it('every part can be added to every view of every garment and the design stays valid', () => {
    let checked = 0;
    for (const t of TEMPLATES) for (const v of availableViews(t.id)) for (const it of LIBRARY_ITEMS.filter((i) => i.type === 'part')) {
      const s = use(run(initialState(t.id), { type: 'setView', view: v }), it, 'x');
      expect(s.spec.views[v].elements.length).toBe(1);
      expect(DesignSpecSchema.safeParse(s.spec).success).toBe(true);
      expect(buildScene(s.spec, v).problem).toBeUndefined();
      checked++;
    }
    expect(checked).toBe(25 * 11);
  });
  it('every fabric works on every garment', () => {
    for (const t of TEMPLATES) for (const m of MATERIALS) {
      const s = use(initialState(t.id), item(`fabric:${m.id}`), 'x');
      expect(DesignSpecSchema.safeParse(s.spec).success).toBe(true);
    }
  });
  it('refuses a view the garment does not have', () => {
    expect(planApply(createEmptyDesignSpec('dress'), 'side', item('part:pocket/patch'), 'x')).toBe(null);
  });
  it('re-applying the same fabric changes nothing and records no undo step', () => {
    const s = use(initialState('tee'), item('fabric:linen'), 'x');
    const again = use(s, item('fabric:linen'), 'x');
    expect(again).toBe(s);
    expect(planApply(s.spec, 'front', item('fabric:linen'), 'x')?.message).toContain('already');
  });
  it('messages say what happened', () => {
    expect(planApply(initialState().spec, 'front', item('part:pocket/flap'), 'x')?.message).toBe('Added Flap pocket to the front view.');
    expect(planApply(initialState().spec, 'front', item('fabric:satin'), 'x')?.message).toBe('Garment fabric set to Satin.');
  });
});

describe('editing, undo/redo, save and reopen after using the library', () => {
  it('a library part can be edited like any other part', () => {
    let s = use(initialState('tee'), item('part:pocket/patch'), 'p1');
    s = run(s, { type: 'updateElement', id: 'p1', patch: { color: '#FF0000', x: 0.5, width: 0.2, rotation: 15 } });
    const el = s.spec.views.front.elements[0]!;
    expect([el.color, el.x, el.width, el.rotation]).toEqual(['#FF0000', 0.5, 0.2, 15]);
    s = run(s, { type: 'reorder', id: 'p1', direction: 'front' }, { type: 'duplicateElement', id: 'p1', newId: 'p2' }, { type: 'removeElement', id: 'p1' });
    expect(s.spec.views.front.elements.map((e) => e.id)).toEqual(['p2']);
    expect(DesignSpecSchema.safeParse(s.spec).success).toBe(true);
  });
  it('undo and redo step through library additions and fabric changes', () => {
    let s = initialState('tee');
    const start = s.spec;
    s = use(s, item('part:zipper/vertical'), 'z1');
    s = use(s, item('fabric:corduroy'), 'x');
    s = use(s, item('part:button/snap'), 'b1');
    const full = s.spec;
    s = run(s, { type: 'undo' });
    expect(s.spec.views.front.elements.map((e) => e.id)).toEqual(['z1']);
    s = run(s, { type: 'undo' });
    expect(s.spec.base.materialId).toBeUndefined();
    expect(s.spec.views.front.elements.map((e) => e.id)).toEqual(['z1']);
    s = run(s, { type: 'undo' });
    expect(s.spec).toBe(start);
    s = run(s, { type: 'redo' }, { type: 'redo' }, { type: 'redo' });
    expect(s.spec).toBe(full);
  });
  it('saving and reopening keeps everything that came from the library', () => {
    let s = initialState('shirt');
    s = use(s, item('fabric:denim'), 'x');
    s = use(s, item('part:collar/mandarin'), 'c');
    s = use(s, item('part:pocket/flap'), 'p');
    s = run(s, { type: 'updateElement', id: 'p', patch: { color: '#112233' } }, { type: 'setView', view: 'back' });
    s = use(s, item('part:logo/text'), 't');
    const stored = JSON.parse(JSON.stringify(s.spec)); // what the database holds
    const reopened = parseDesignRow({ id: '3f2b8d3e-6a3b-4c51-9d9e-0a1b2c3d4e5f', title: 'T', template_id: 'shirt', spec: stored, created_at: 'a', updated_at: 'b' });
    expect(reopened?.spec).toEqual(s.spec);
    expect(reopened?.spec.base.materialId).toBe('denim');
    expect(reopened?.spec.views.front.elements.map((e) => e.variant)).toEqual(['mandarin', 'flap']);
    expect(reopened?.spec.views.back.elements[0]?.text).toBe('SAMMI');
    expect(buildScene(reopened!.spec, 'front').problem).toBeUndefined();
  });
});

describe('compatibility with designs saved before the library existed', () => {
  // A design exactly as Stage 5 saved it (taken from the Stage 5 data model, untouched).
  const stage5Design = {
    schemaVersion: 1, templateId: 'tee', base: { color: '#7C3AED', materialId: 'wool' },
    views: {
      front: { elements: [{ id: 'old-1', kind: 'pocket', variant: 'patch', x: 0.3, y: 0.4, width: 0.12, height: 0.1, rotation: 0, zIndex: 0, color: '#E8E6E1', locked: false, visible: true }] },
      back: { elements: [] }, side: { elements: [] },
    },
  };
  it('still opens, draws, and accepts new library items on top', () => {
    const row = parseDesignRow({ id: '3f2b8d3e-6a3b-4c51-9d9e-0a1b2c3d4e5f', title: 'Old', template_id: 'tee', spec: stage5Design, created_at: 'a', updated_at: 'b' });
    expect(row).not.toBe(null);
    let s = run(initialState(), { type: 'loadDesign', id: 'd1', title: 'Old', spec: row!.spec });
    expect(buildScene(s.spec, 'front').nodes.some((n) => n.t === 'group')).toBe(true);
    s = use(s, item('part:button/round'), 'new-1');
    expect(s.spec.views.front.elements.map((e) => e.id)).toEqual(['old-1', 'new-1']);
    expect(s.spec.base.materialId).toBe('wool');
    expect(DesignSpecSchema.safeParse(s.spec).success).toBe(true);
  });
});

describe('opening the Studio from a library link (/studio?add=...)', () => {
  it('builds the same plan as the Add button, and ignores bad ids', () => {
    const spec = createEmptyDesignSpec('tee');
    expect(planApplyFromId(spec, 'front', 'part:pocket/patch', 'n1')?.actions[0]?.type).toBe('addElement');
    expect(planApplyFromId(spec, 'front', 'fabric:denim', 'n1')?.actions[0]).toEqual({ type: 'setBase', materialId: 'denim' });
    for (const bad of [null, '', 'part:nope/nope', 'fabric:unobtainium', '<script>', 'part:pocket/patch; x']) expect(planApplyFromId(spec, 'front', bad, 'n1')).toBe(null);
  });
});

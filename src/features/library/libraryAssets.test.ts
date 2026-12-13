import { describe, expect, it } from 'vitest';
import type { UserAsset } from '@/features/assets/assets';
import { createEmptyDesignSpec } from '@/shared/schemas/designSpec';
import { initialState, reduce } from '@/features/editor/model/editorState';
import { planApply, planApplyFromId, planApplyFromLink } from './applyLibraryItem';
import {
  ALL_CATEGORIES, LIBRARY_CATEGORIES, LIBRARY_ITEMS, NO_FILTER, USER_CATEGORY, categoryCounts, categoryLabel, filterLibrary, isFiltering, parseLibraryItemId,
  sourceCounts, subcategoryLabel, userAssetItem, type LibraryItem,
} from './libraryItems';
import { libraryPreview } from './libraryPreview';

const A1 = '3f2b8c1e-9a4d-4e6b-8c7a-1d2e3f4a5b6c', A2 = '11111111-1111-4111-8111-111111111111', OWNER = '00000000-0000-0000-0000-0000000000a1';
const asset = (id: string, name: string, w = 400, h = 200): UserAsset => ({ id, name, mime: 'image/png', bytes: 1000, width: w, height: h, path: `${OWNER}/${id}.png`, createdAt: '2026-12-09T00:00:00Z' });
const USER_ITEMS = [userAssetItem(asset(A1, 'Summer logo')), userAssetItem(asset(A2, 'Round badge', 100, 100))];
const ALL: readonly LibraryItem[] = [...LIBRARY_ITEMS, ...USER_ITEMS];

describe('user images in the library model', () => {
  it('become items with a canonical id, the user source and their own category', () => {
    const it0 = USER_ITEMS[0]!;
    expect(it0).toMatchObject({ id: `asset:${A1}`, type: 'image', name: 'Summer logo', source: 'user', categoryId: 'uploads', subcategoryId: 'images' });
    expect(categoryLabel('uploads')).toBe('My images');
    expect(subcategoryLabel('uploads', 'images')).toBe('Images');
  });
  it('do not change the built-in library: still the six categories and the same item count', () => {
    expect(LIBRARY_CATEGORIES.length).toBe(6);
    expect(ALL_CATEGORIES.length).toBe(7);
    expect(ALL_CATEGORIES[6]).toBe(USER_CATEGORY);
    expect(LIBRARY_ITEMS.every((i) => i.source === 'builtin' && (i.type as string) !== 'image')).toBe(true);
  });
});

describe('resource-source filter', () => {
  const names = (f: Partial<typeof NO_FILTER>) => filterLibrary(ALL, { ...NO_FILTER, ...f }).map((i) => i.name);
  it('all / built-in / mine', () => {
    expect(names({}).length).toBe(LIBRARY_ITEMS.length + 2);
    expect(names({ source: 'all' }).length).toBe(LIBRARY_ITEMS.length + 2);
    expect(names({ source: 'builtin' }).length).toBe(LIBRARY_ITEMS.length);
    expect(names({ source: 'user' })).toEqual(['Summer logo', 'Round badge']);
  });
  it('a filter written for Stage 6.1 (no source field) still works and means "all"', () => {
    expect(filterLibrary(ALL, { query: '', categoryId: 'all', subcategoryId: 'all' }).length).toBe(ALL.length);
    expect(filterLibrary(ALL, { query: 'denim', categoryId: 'all', subcategoryId: 'all' }).map((i) => i.name)).toEqual(['Denim']);
  });
  it('combines with search and category', () => {
    expect(names({ source: 'user', query: 'logo' })).toEqual(['Summer logo']);
    expect(names({ source: 'user', query: 'denim' })).toEqual([]);
    expect(names({ source: 'builtin', query: 'round' }).every((n) => n.toLowerCase().includes('round'))).toBe(true);
    expect(names({ source: 'user', categoryId: 'uploads' }).length).toBe(2);
    expect(names({ source: 'builtin', categoryId: 'uploads' })).toEqual([]);
    expect(names({ source: 'user', categoryId: 'pockets' })).toEqual([]);
    expect(names({ categoryId: 'uploads', subcategoryId: 'images' }).length).toBe(2);
  });
  it('search matches literally in uploaded names too', () => {
    const odd = [userAssetItem(asset(A1, 'a.b (1) [x]'))];
    expect(filterLibrary(odd, { ...NO_FILTER, query: '(1)' }).length).toBe(1);
    expect(filterLibrary(odd, { ...NO_FILTER, query: '.*' }).length).toBe(0);
  });
  it('isFiltering notices the source', () => {
    expect(isFiltering(NO_FILTER)).toBe(false);
    expect(isFiltering({ ...NO_FILTER, source: 'user' })).toBe(true);
    expect(isFiltering({ query: '', categoryId: 'all', subcategoryId: 'all' })).toBe(false);
  });
  it('counts per source follow search and category; counts per category follow search and source', () => {
    expect(sourceCounts(ALL, NO_FILTER)).toEqual({ all: ALL.length, builtin: LIBRARY_ITEMS.length, user: 2 });
    expect(sourceCounts(ALL, { ...NO_FILTER, query: 'logo' }).user).toBe(1);
    expect(sourceCounts(ALL, { ...NO_FILTER, categoryId: 'uploads' })).toEqual({ all: 2, builtin: 0, user: 2 });
    const c = categoryCounts(ALL, '');
    expect(c.uploads).toBe(2);
    expect(c.all).toBe(ALL.length);
    expect(categoryCounts(ALL, '', 'builtin').uploads).toBe(0);
    expect(categoryCounts(ALL, '', 'user').pockets).toBe(0);
    expect(categoryCounts(LIBRARY_ITEMS, '').uploads).toBe(0);
  });
});

describe('adding an uploaded image to the design', () => {
  it('uses the normal editor path: element with assetId, selected, undoable', () => {
    let s = initialState('tee');
    const plan = planApply(s.spec, s.view, USER_ITEMS[0]!, 'img1', 0)!;
    for (const a of plan.actions) s = reduce(s, a);
    s = reduce(s, { type: 'select', id: plan.selectId });
    const el = s.spec.views.front.elements[0]!;
    expect([el.kind, el.variant, el.assetId]).toEqual(['logo', 'image', A1]);
    expect(s.selectedId).toBe('img1');
    expect(plan.message).toContain('Summer logo');
    expect(reduce(s, { type: 'undo' }).spec.views.front.elements.length).toBe(0);
  });
  it('is refused on a view the garment does not have', () => {
    expect(planApply(createEmptyDesignSpec('dress'), 'side', USER_ITEMS[0]!, 'x')).toBe(null);
  });
  it('the same image can be added many times with distinct elements', () => {
    let s = initialState('tee');
    for (let i = 0; i < 3; i++) for (const a of planApply(s.spec, s.view, USER_ITEMS[0]!, `i${i}`, i)!.actions) s = reduce(s, a);
    const els = s.spec.views.front.elements;
    expect(new Set(els.map((e) => e.id)).size).toBe(3);
    expect(new Set(els.map((e) => e.x)).size).toBe(3);
  });
});

describe('links: every id format reaches the right place', () => {
  const spec = createEmptyDesignSpec('tee', '#FFFFFF');
  const loader = (known: UserAsset[]) => async (id: string) => known.find((a) => a.id === id) ?? null;
  it('old built-in links behave exactly as in Stage 6.1', async () => {
    const sync = planApplyFromId(spec, 'front', 'part:pocket/patch', 'n1')!;
    const viaLink = (await planApplyFromLink(spec, 'front', 'part:pocket/patch', 'n1', loader([])))!;
    expect(viaLink.actions).toEqual(sync.actions);
    expect((await planApplyFromLink(spec, 'front', 'fabric:denim', 'n', loader([])))?.actions).toEqual([{ type: 'setBase', materialId: 'denim' }]);
  });
  it('asset:<uuid>, ASSET-<uuid> and a bare uuid all place the same image', async () => {
    const known = [asset(A1, 'Summer logo')];
    for (const raw of [`asset:${A1}`, `ASSET-${A1.toUpperCase()}`, A1.toUpperCase()]) {
      const plan = await planApplyFromLink(spec, 'front', raw, 'n1', loader(known));
      const act = plan?.actions[0];
      expect(act?.type === 'addElement' && act.element.assetId).toBe(A1);
    }
  });
  it('an unknown, foreign, malformed or hostile id gives null and never throws', async () => {
    const l = loader([asset(A1, 'x')]);
    for (const raw of [`asset:${A2}`, 'asset:', 'ASSET-3F2B8C1E', 'part:pocket/nonexistent', 'javascript:alert(1)', '', null, 'x'.repeat(300)]) {
      expect(await planApplyFromLink(spec, 'front', raw, 'n1', l)).toBe(null);
    }
    // the loader is not even asked for built-in or malformed ids
    let asked = 0;
    await planApplyFromLink(spec, 'front', 'part:pocket/patch', 'n', async () => { asked++; return null; });
    await planApplyFromLink(spec, 'front', 'nonsense', 'n', async () => { asked++; return null; });
    expect(asked).toBe(0);
  });
  it('the Stage 6.1 parser keeps its contract and does not accept user ids', () => {
    expect(parseLibraryItemId('part:pocket/patch')).toEqual({ type: 'part', kind: 'pocket', variant: 'patch' });
    expect(parseLibraryItemId(`asset:${A1}`)).toBe(null);
    for (const i of LIBRARY_ITEMS) expect(parseLibraryItemId(i.id)).not.toBe(null);
  });
});

describe('preview', () => {
  it('uploaded images are not drawn by the built-in preview (the card loads the real picture)', () => {
    expect(libraryPreview(USER_ITEMS[0]!)).toBe(null);
  });
  it('built-in previews are unchanged', () => {
    for (const i of LIBRARY_ITEMS) expect(libraryPreview(i)?.startsWith('data:image/svg+xml')).toBe(true);
  });
});

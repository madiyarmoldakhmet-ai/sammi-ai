import { describe, expect, it } from 'vitest';
import { createEmptyDesignSpec } from '@/shared/schemas/designSpec';
import { CATALOG } from './catalog';
import { MATERIALS } from './materials';
import { buildScene, elementBox, sortedElements } from './scene';
import { sceneToSvg } from './svg';
import { TEMPLATES, availableViews } from './templates';
import { createElementFromCatalog, initialState, reduce } from './editorState';

describe('templates', () => {
  it('every template has front and back, tee also has side', () => {
    for (const t of TEMPLATES) {
      expect(availableViews(t.id).includes('front')).toBe(true);
      expect(availableViews(t.id).includes('back')).toBe(true);
    }
    expect(availableViews('tee')).toEqual(['front', 'back', 'side']);
    expect(availableViews('trousers')).toEqual(['front', 'back']);
    expect(availableViews('nope')).toEqual([]);
  });
  it('every garment polygon is valid (even number of coordinates, inside the canvas)', () => {
    for (const t of TEMPLATES) for (const v of availableViews(t.id)) {
      const p = t.views[v]!.polygon;
      expect(p.length % 2).toBe(0);
      expect(p.length >= 12).toBe(true);
      for (const n of p) expect(n >= 0 && n <= 1000).toBe(true);
    }
  });
});

describe('catalog', () => {
  it('draws every entry at its default size without throwing', () => {
    for (const c of CATALOG) {
      const nodes = c.draw({ w: c.size.w, h: c.size.h, color: c.color, text: c.text ?? '' });
      expect(nodes.length > 0).toBe(true);
    }
  });
  it('has unique kind/variant pairs', () => {
    expect(new Set(CATALOG.map((c) => `${c.kind}/${c.variant}`)).size).toBe(CATALOG.length);
  });
});

describe('buildScene', () => {
  it('draws garment and visible elements, skipping hidden ones', () => {
    let s = initialState('tee');
    const a = createElementFromCatalog(s.spec, 'front', 'pocket', 'patch', 'a')!;
    const b = createElementFromCatalog(s.spec, 'front', 'button', 'round', 'b')!;
    s = reduce(reduce(s, { type: 'addElement', view: 'front', element: a }), { type: 'addElement', view: 'front', element: b });
    const groups = (sc: ReturnType<typeof buildScene>) => sc.nodes.filter((n) => n.t === 'group');
    expect(groups(buildScene(s.spec, 'front')).length).toBe(2);
    s = reduce(s, { type: 'updateElement', id: 'b', patch: { visible: false } });
    expect(groups(buildScene(s.spec, 'front')).length).toBe(1);
    expect(groups(buildScene(s.spec, 'back')).length).toBe(0);
  });
  it('reports unknown templates and unavailable views instead of crashing', () => {
    expect(buildScene(createEmptyDesignSpec('cape'), 'front').problem).toBe('unknown-template');
    expect(buildScene(createEmptyDesignSpec('dress'), 'side').problem).toBe('view-unavailable');
  });
  it('draws unknown parts (e.g. from newer data) as a visible placeholder', () => {
    const spec = createEmptyDesignSpec('tee');
    spec.views.front.elements.push({ id: 'x', kind: 'hood', variant: 'mystery', x: 0.4, y: 0.4, width: 0.1, height: 0.1, rotation: 0, zIndex: 0, locked: false, visible: true });
    const g = buildScene(spec, 'front').nodes.find((n) => n.t === 'group');
    expect(g?.t === 'group' && g.children.length > 1).toBe(true);
  });
  it('element box: x/y are top-left, rotation about the center', () => {
    expect(elementBox({ x: 0.25, y: 0.1, width: 0.5, height: 0.2 })).toEqual({ w: 400, h: 200, cx: 400, cy: 200 });
  });
  it('sorts by zIndex then list order', () => {
    const e = (id: string, zIndex: number) => ({ id, kind: 'print' as const, variant: 'circle', x: 0, y: 0, width: 0.1, height: 0.1, rotation: 0, zIndex, locked: false, visible: true });
    expect(sortedElements([e('a', 2), e('b', 0), e('c', 2)]).map((x) => x.id)).toEqual(['b', 'a', 'c']);
  });
  it('every fabric produces a scene', () => {
    for (const m of MATERIALS) {
      const spec = createEmptyDesignSpec('tee'); spec.base.materialId = m.id;
      expect(buildScene(spec, 'front').nodes.length > 0).toBe(true);
    }
  });
});

describe('sceneToSvg', () => {
  it('produces well-formed standalone SVG and escapes user text', () => {
    let s = initialState('tee');
    const t = { ...createElementFromCatalog(s.spec, 'front', 'logo', 'text', 't')!, text: '<script>alert("x")</script> & co' };
    s = reduce(s, { type: 'addElement', view: 'front', element: t });
    const svg = sceneToSvg(buildScene(s.spec, 'front'), '#FFFFFF');
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).toContain('&amp; co');
  });
  it('is deterministic (same design, same output)', () => {
    const spec = createEmptyDesignSpec('shirt'); spec.base.materialId = 'leather';
    expect(sceneToSvg(buildScene(spec, 'front'))).toBe(sceneToSvg(buildScene(spec, 'front')));
  });
});

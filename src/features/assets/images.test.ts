import { describe, expect, it } from 'vitest';
import { createEmptyDesignSpec, DesignSpecSchema } from '@/shared/schemas/designSpec';
import { initialState, reduce } from '@/features/editor/model/editorState';
import { IMAGE_KIND, IMAGE_VARIANT, imageBody, isImageElement, isSafeImageSrc, type ImageLookup } from '@/features/editor/model/images';
import { buildScene } from '@/features/editor/model/scene';
import { sceneToSvg } from '@/features/editor/model/svg';
import type { GroupNode, SceneNode } from '@/features/editor/model/nodes';
import { createImageElement, planPlaceImage } from './placeImage';

const ID = '3f2b8c1e-9a4d-4e6b-8c7a-1d2e3f4a5b6c';
// a real 1x1 PNG
const PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const asset = { id: ID, name: 'Logo', width: 400, height: 200 };
const withImage = () => {
  const el = createImageElement(createEmptyDesignSpec('tee', '#FFFFFF'), 'front', asset, 'img1')!;
  return { spec: { ...createEmptyDesignSpec('tee', '#FFFFFF'), views: { ...createEmptyDesignSpec('tee', '#FFFFFF').views, front: { elements: [el] } } }, el };
};
const kids = (g: SceneNode | undefined) => (g as GroupNode).children;
const group = (nodes: SceneNode[]) => nodes.find((n): n is GroupNode => n.t === 'group')!;

describe('placing an uploaded image', () => {
  it('creates an ordinary, schema-valid element carrying the asset id, sized to the picture', () => {
    const { spec, el } = withImage();
    expect([el.kind, el.variant, el.assetId]).toEqual([IMAGE_KIND, IMAGE_VARIANT, ID]);
    expect(isImageElement(el)).toBe(true);
    expect(DesignSpecSchema.safeParse(spec).success).toBe(true);
    expect((el.width * 800) / (el.height * 1000)).toBeCloseTo(2, 3); // 400x200 picture -> 2:1 box
    expect(Math.max(el.width * 800, el.height * 1000)).toBeCloseTo(240, 3);
  });
  it('is centered on the garment, stays inside the canvas and is lowercased', () => {
    const el = createImageElement(createEmptyDesignSpec('tee', '#FFFFFF'), 'front', { ...asset, id: ID.toUpperCase() }, 'a')!;
    expect(el.assetId).toBe(ID);
    expect(el.x >= 0 && el.y >= 0 && el.x + el.width <= 1 && el.y + el.height <= 1).toBe(true);
  });
  it('refuses bad input instead of inventing something', () => {
    const spec = createEmptyDesignSpec('tee', '#FFFFFF');
    expect(createImageElement(spec, 'front', { ...asset, id: 'nope' }, 'a')).toBe(null);
    expect(createImageElement(spec, 'front', { ...asset, width: 0 }, 'a')).toBe(null);
    expect(createImageElement(createEmptyDesignSpec('cape'), 'front', asset, 'a')).toBe(null);
    expect(planPlaceImage(createEmptyDesignSpec('dress'), 'side', asset, 'a')).toBe(null);
  });
  it('goes through the normal editor reducer: undoable, selected, saved in the spec', () => {
    const plan = planPlaceImage(initialState('tee').spec, 'front', asset, 'img1')!;
    let s = initialState('tee');
    for (const a of plan.actions) s = reduce(s, a);
    s = reduce(s, { type: 'select', id: plan.selectId });
    expect(s.spec.views.front.elements.map((e) => e.assetId)).toEqual([ID]);
    expect(s.selectedId).toBe('img1');
    s = reduce(s, { type: 'undo' });
    expect(s.spec.views.front.elements.length).toBe(0);
    s = reduce(s, { type: 'redo' });
    expect(s.spec.views.front.elements.length).toBe(1);
  });
  it('extreme proportions stay valid', () => {
    for (const [w, h] of [[4096, 16], [16, 4096], [1, 1], [4096, 4096]]) {
      const el = createImageElement(createEmptyDesignSpec('tee', '#FFFFFF'), 'front', { ...asset, width: w!, height: h! }, 'x')!;
      expect(el.width >= 0.02 && el.height >= 0.02 && el.width <= 1 && el.height <= 1).toBe(true);
    }
  });
});

describe('scene: pictures are drawn, or an honest placeholder', () => {
  const lookup = (info: ReturnType<ImageLookup>): ImageLookup => (id) => (id === ID ? info : undefined);
  it('draws an image node fitted inside the element box when the picture is loaded', () => {
    const { spec } = withImage();
    const g = group(buildScene(spec, 'front', lookup({ w: 400, h: 200, src: PX })).nodes);
    const img = kids(g).find((n) => n.t === 'image');
    expect(img).toBeDefined();
    if (img?.t === 'image') {
      expect(img.src).toBe(PX);
      expect(img.w <= g.w + 1e-6 && img.h <= g.h + 1e-6).toBe(true);
      expect(img.w / img.h).toBeCloseTo(2, 6);
    }
    expect(g.lockAspect).toBe(true);
  });
  it('keeps proportions when the element box was stretched', () => {
    const { spec } = withImage();
    const stretched = { ...spec, views: { ...spec.views, front: { elements: spec.views.front.elements.map((e) => ({ ...e, width: 0.3, height: 0.5 })) } } };
    const img = kids(group(buildScene(stretched, 'front', lookup({ w: 400, h: 200, src: PX })).nodes)).find((n) => n.t === 'image');
    expect(img?.t === 'image' && img.w / img.h).toBeCloseTo(2, 6);
  });
  it('shows a loading mark while the picture loads, a cross when unknown or failed, and never an empty group', () => {
    const { spec } = withImage();
    const text = (l: ImageLookup) => kids(group(buildScene(spec, 'front', l).nodes)).flatMap((n) => (n.t === 'text' ? [n.text] : []));
    expect(text(lookup({ w: 400, h: 200 }))).toEqual(['…']);
    expect(text(lookup({ w: 400, h: 200, failed: true }))).toEqual(['×']);
    expect(text(() => undefined)).toEqual(['×']);
    expect(kids(group(buildScene(spec, 'front').nodes)).some((n) => n.t === 'text')).toBe(true); // no lookup at all
  });
  it('rejects an unsafe src and falls back to the placeholder', () => {
    const { spec } = withImage();
    const g = group(buildScene(spec, 'front', lookup({ w: 400, h: 200, src: 'https://evil.example/x.png' })).nodes);
    expect(kids(g).some((n) => n.t === 'image')).toBe(false);
  });
  it('an element without assetId or an uppercase assetId still resolves safely', () => {
    const { spec, el } = withImage();
    const upper = { ...spec, views: { ...spec.views, front: { elements: [{ ...el, assetId: ID.toUpperCase() }] } } };
    expect(kids(group(buildScene(upper, 'front', lookup({ w: 400, h: 200, src: PX })).nodes)).some((n) => n.t === 'image')).toBe(true);
    const bare = { ...spec, views: { ...spec.views, front: { elements: [{ ...el, assetId: undefined }] } } };
    expect(group(buildScene(bare, 'front', lookup({ w: 1, h: 1, src: PX })).nodes)).toBeDefined();
  });
  it('is deterministic and does not disturb scenes without images', () => {
    const { spec } = withImage();
    const l = lookup({ w: 400, h: 200, src: PX });
    expect(sceneToSvg(buildScene(spec, 'front', l))).toBe(sceneToSvg(buildScene(spec, 'front', l)));
    const plain = createEmptyDesignSpec('tee', '#FFFFFF');
    expect(sceneToSvg(buildScene(plain, 'front', l))).toBe(sceneToSvg(buildScene(plain, 'front')));
  });
});

describe('SVG export embeds pictures safely', () => {
  it('writes the picture as an embedded <image> that needs no network', () => {
    const { spec } = withImage();
    const svg = sceneToSvg(buildScene(spec, 'front', () => ({ w: 400, h: 200, src: PX })), '#FFFFFF');
    expect(svg).toContain('<image ');
    expect(svg).toContain(`href="${PX}"`);
    expect(svg).not.toMatch(/href="https?:/);
    expect(svg).not.toContain('<script');
    expect(svg.startsWith('<svg')).toBe(true);
  });
  it('drops anything that is not an embedded PNG/JPEG/WebP', () => {
    for (const src of ['http://x/y.png', 'javascript:alert(1)', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:text/html;base64,PGI+', `${PX}"/><script>alert(1)</script>`, '', 'data:image/png;base64,']) {
      const svg = sceneToSvg({ width: 10, height: 10, nodes: [{ t: 'image', x: 0, y: 0, w: 10, h: 10, src }] });
      expect(svg).not.toContain('<image');
      expect(svg).not.toContain('<script');
    }
  });
  it('isSafeImageSrc accepts png, jpeg and webp data URLs only', () => {
    expect(isSafeImageSrc(PX)).toBe(true);
    expect(isSafeImageSrc('data:image/jpeg;base64,/9j/4AAQ')).toBe(true);
    expect(isSafeImageSrc('data:image/webp;base64,UklGRg==')).toBe(true);
    expect(isSafeImageSrc('data:image/gif;base64,R0lGOD')).toBe(false);
    expect(isSafeImageSrc(null)).toBe(false);
    expect(isSafeImageSrc('data:image/png;base64,' + 'A'.repeat(3_000_000))).toBe(false);
  });
  it('imageBody without a lookup entry is a placeholder', () => {
    expect(imageBody(100, 50, undefined).some((n) => n.t === 'image')).toBe(false);
  });
});

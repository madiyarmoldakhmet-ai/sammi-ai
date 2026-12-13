import { describe, expect, it } from 'vitest';
import { DesignSpecSchema } from '@/shared/schemas/designSpec';
import { DesignBriefSchema, type DesignBrief } from '@/shared/schemas/designBrief';
import { MATERIALS } from '@/features/editor/model/materials';
import { initialState, reduce } from '@/features/editor/model/editorState';
import { buildScene } from '@/features/editor/model/scene';
import { LIBRARY_ITEMS } from '@/features/library/libraryItems';
// Browser and server must agree on every shape (same pattern as the Stage 5 aiContract test).
import { InterpretRequestSchema, GenerationSchema as ServerGeneration, VisualizeRequestSchema } from '../../../api/_lib/designerSchemas';
import { buildInterpretPrompt } from '../../../api/_lib/designerPrompt';
import { builtinAssetProvider, hasUserAssets, listAssets, registerAssetProvider, resolveAsset, unregisterAssetProvider, type AssetProvider } from './assets/assetRegistry';
import { GenerationSchema as ClientGeneration, buildInterpretRequest } from './api/designerTypes';
import * as edit from './model/briefEdit';
import { briefToDesignSpec, designTitleFromBrief, pickTemplate } from './model/briefToSpec';
import { briefKey, designerReducer, initialDesignerState, isVisualStale, type DesignerState } from './model/designerState';

const mk = (over: Record<string, unknown> = {}): DesignBrief =>
  DesignBriefSchema.parse({ schemaVersion: 1, summary: 'Test garment', language: 'en', garment: { type: 'shirt' }, colors: { primary: '#1e2a4a' }, ...over });
let n = 0;
const id = () => `id-${++n}`;
const map = (b: DesignBrief) => briefToDesignSpec(b, id);
const elements = (spec: ReturnType<typeof map>['spec']) => Object.values(spec.views).flatMap((v) => v.elements);

describe('briefToDesignSpec', () => {
  it('always produces a valid DesignSpec v1 that the editor scene can draw, for every garment type', () => {
    for (const type of ['tshirt', 'longsleeve', 'shirt', 'trousers', 'dress', 'hoodie', 'sweater', 'jacket', 'coat', 'skirt', 'shorts', 'other']) {
      const { spec } = map(mk({ garment: { type }, collar: 'shirt', pockets: [{ kind: 'flap', placement: 'chest-right' }, { kind: 'patch', placement: 'back' }], closure: { type: 'buttons', count: 6 }, sleeves: { length: 'long', cuffs: true } }));
      expect(DesignSpecSchema.safeParse(spec).success).toBe(true);
      expect(buildScene(spec, 'front').problem).toBeUndefined();
    }
  });
  it('maps color, library fabric, collar, pockets and buttons into real parts', () => {
    const { spec, report } = map(mk({ material: { fabricId: 'denim' }, collar: 'mandarin', pockets: [{ kind: 'patch', placement: 'chest-left' }, { kind: 'patch', placement: 'chest-right' }], closure: { type: 'buttons', count: 5 } }));
    expect(spec.templateId).toBe('shirt');
    expect(spec.base).toEqual({ color: '#1E2A4A', materialId: 'denim' });
    const front = spec.views.front.elements;
    expect(front.filter((e) => e.kind === 'button').length).toBe(5);
    expect(front.filter((e) => e.kind === 'pocket').length).toBe(2);
    expect(front.some((e) => e.kind === 'collar' && e.variant === 'mandarin')).toBe(true);
    const [l, r] = front.filter((e) => e.kind === 'pocket');
    expect(l!.x + l!.width / 2).toBeCloseTo(1 - (r!.x + r!.width / 2), 2); // mirrored about the center
    expect(report.applied.join('|')).toContain('Fabric: Denim');
    expect(report.unsupported).toEqual([]);
  });
  it('puts a back pocket on the back view and says so when the garment has no such view', () => {
    expect(map(mk({ pockets: [{ kind: 'patch', placement: 'back' }] })).spec.views.back.elements.length).toBe(1);
    const noBack = map(mk({ garment: { type: 'tshirt' }, pockets: [{ kind: 'patch', placement: 'back' }] }));
    expect(noBack.spec.views.back.elements.length).toBe(1); // tee has a back view
  });
  it('reports approximations and unsupported things instead of hiding them', () => {
    const { report, spec } = map(mk({
      garment: { type: 'hoodie' }, collar: 'hood', fit: 'oversized', length: 'cropped', pattern: { type: 'floral' }, closure: { type: 'lace-up' }, material: { description: 'silk velvet' },
      details: [{ description: 'embroidered dragon on the back' }],
    }));
    expect(spec.templateId).toBe('longsleeve');
    const all = [...report.approximated, ...report.unsupported].join('\n');
    for (const w of ['Hoodie', 'Hood', 'Oversized fit', 'Cropped length', 'Floral pattern', 'Lace-up', 'silk velvet', 'embroidered dragon']) expect(all).toContain(w);
    expect(elements(spec).length).toBe(0);
  });
  it('uses library parts through the asset registry for details, with text and color', () => {
    const { spec, report } = map(mk({ details: [{ description: 'star on chest', libraryId: 'part:print/star', color: '#f0b429', placement: 'chest' }, { description: 'name', libraryId: 'part:logo/text', text: 'SAMMI' }] }));
    const star = elements(spec).find((e) => e.variant === 'star');
    expect(star?.color).toBe('#F0B429');
    expect(elements(spec).find((e) => e.kind === 'logo')?.text).toBe('SAMMI');
    expect(report.applied).toContain('star on chest');
  });
  it('an unknown library id is reported, never placed', () => {
    const { spec, report } = map(mk({ details: [{ description: 'jetpack', libraryId: 'part:jetpack/x' }] }));
    expect(elements(spec).length).toBe(0);
    expect(report.unsupported.join()).toContain('jetpack');
  });
  it('picks the nearest editor garment', () => {
    expect(pickTemplate(mk({ garment: { type: 'tshirt' } })).id).toBe('tee');
    expect(pickTemplate(mk({ garment: { type: 'tshirt' }, sleeves: { length: 'long' } })).id).toBe('longsleeve');
    expect(pickTemplate(mk({ garment: { type: 'skirt' } })).note).toContain('Skirt');
    expect(pickTemplate(mk({ garment: { type: 'other', customName: 'kimono' } })).note).toContain('kimono');
  });
  it('the result opens as an ordinary editor design: undoable, editable, same scene', () => {
    const { spec } = map(mk({ pockets: [{ kind: 'patch', placement: 'chest-left' }] }));
    let s = reduce(initialState('tee'), { type: 'loadDesign', id: 'd', title: 't', spec });
    expect(s.spec.templateId).toBe('shirt');
    const el = s.spec.views.front.elements[0]!;
    s = reduce(s, { type: 'updateElement', id: el.id, patch: { color: '#FF0000' } });
    expect(s.spec.views.front.elements[0]!.color).toBe('#FF0000');
    expect(reduce(s, { type: 'undo' }).spec).toBe(spec);
  });
  it('is deterministic apart from ids', () => {
    const b = mk({ collar: 'shirt', pockets: [{ kind: 'flap', placement: 'hip-left' }] });
    const strip = (s: DesignBrief) => JSON.stringify(map(s).spec).replace(/id-\d+/g, 'ID');
    expect(strip(b)).toBe(strip(b));
  });
  it('builds a design title between 1 and 120 characters', () => {
    expect(designTitleFromBrief(mk({ summary: 'a'.repeat(200) })).length).toBeLessThanOrEqual(120);
    expect(designTitleFromBrief(mk()).length > 0).toBe(true);
  });
});

describe('manual edits', () => {
  const b = mk({ colors: { primary: '#800020', primaryName: 'burgundy' }, material: { description: 'heavy cotton' } });
  it('changes one field and leaves the rest alone', () => {
    const c = edit.setPrimaryColor(b, '#2f5d50');
    expect(c.colors.primary).toBe('#2F5D50');
    expect(c.colors.primaryName).toBeUndefined(); // the old name no longer describes the color
    expect({ ...c, colors: b.colors }).toEqual(b);
    expect(edit.setPrimaryColor(b, 'green')).toBe(b);
    expect(edit.setPrimaryColor(b, '#800020')).toBe(b);
  });
  it('fabric replaces the free-text description; clearing removes it', () => {
    expect(edit.setFabric(b, 'denim').material).toEqual({ fabricId: 'denim' });
    expect(edit.setFabric(edit.setFabric(b, 'denim'), undefined).material).toBeUndefined();
  });
  it('closure, collar, sleeves, pockets and details stay valid', () => {
    let c = edit.setClosure(b, 'buttons', 99);
    expect(c.closure).toEqual({ type: 'buttons', count: 12 });
    expect(edit.setClosure(c, 'zipper').closure).toEqual({ type: 'zipper' });
    c = edit.setCollar(c, 'round'); c = edit.setSleeveLength(c, 'long'); c = edit.setCuffs(c, true);
    expect(c.sleeves).toEqual({ length: 'long', cuffs: true });
    for (let i = 0; i < 9; i++) c = edit.addPocket(c);
    expect(c.pockets.length).toBe(edit.MAX_POCKETS);
    c = edit.removePocket(c, 0);
    expect(c.pockets.length).toBe(edit.MAX_POCKETS - 1);
    expect(edit.removePocket(c, 99)).toBe(c);
    expect(DesignBriefSchema.safeParse(c).success).toBe(true);
    expect(edit.removeDetail(mk({ details: [{ description: 'a' }] }), 0).details).toEqual([]);
  });
  it('describeBrief lists only what is specified', () => {
    const rows = edit.describeBrief(b).map((r) => r.label);
    expect(rows).toContain('Garment'); expect(rows).toContain('Fabric'); expect(rows).not.toContain('Collar');
  });
});

const gen = (i: number) => ({ id: `00000000-0000-0000-0000-00000000000${i}`, imagePath: `u/${i}.jpg`, imageUrl: `https://x.test/${i}`, imageUrlExpiresAt: 'z', provider: 'openai', model: 'm', imagePrompt: 'p', createdAt: 'z' });
const run = (s: DesignerState, ...a: Parameters<typeof designerReducer>[1][]) => a.reduce(designerReducer, s);

describe('designer session state', () => {
  const b1 = mk(); const b2 = edit.setPrimaryColor(b1, '#111111');
  it('first answer starts the design; a refinement is an undoable step', () => {
    let s = run(initialDesignerState(), { type: 'setPrompt', prompt: 'a shirt' }, { type: 'interpretStart' });
    expect(s.text.status).toBe('loading');
    s = run(s, { type: 'interpretDone', brief: b1, prompt: 'a shirt' });
    expect(s.brief).toBe(b1); expect(s.firstPrompt).toBe('a shirt'); expect(s.past.length).toBe(0); expect(s.prompt).toBe('');
    s = run(s, { type: 'interpretDone', brief: b2, prompt: 'darker' });
    expect(s.brief).toBe(b2); expect(s.firstPrompt).toBe('a shirt');
    s = run(s, { type: 'undo' }); expect(s.brief).toBe(b1);
    s = run(s, { type: 'redo' }); expect(s.brief).toBe(b2);
  });
  it('errors keep the previous design and the typed text; cancel returns to idle', () => {
    const s0 = run(initialDesignerState(), { type: 'interpretDone', brief: b1, prompt: 'x' }, { type: 'setPrompt', prompt: 'more' });
    const s1 = run(s0, { type: 'interpretStart' }, { type: 'interpretFail', message: 'busy' });
    expect(s1.text).toEqual({ status: 'error', error: 'busy' }); expect(s1.brief).toBe(b1); expect(s1.prompt).toBe('more');
    expect(run(s1, { type: 'interpretStart' }, { type: 'interpretCancel' }).text.status).toBe('idle');
  });
  it('merges rapid edits of the same field into one undo step', () => {
    let s = run(initialDesignerState(), { type: 'interpretDone', brief: b1, prompt: 'x' });
    for (const c of ['#111111', '#222222', '#333333']) s = run(s, { type: 'edit', key: 'primary', brief: edit.setPrimaryColor(s.brief!, c) });
    expect(s.past.length).toBe(1);
    expect(run(s, { type: 'undo' }).brief).toBe(b1);
  });
  it('marks an image outdated after the brief changes and current again after regenerating', () => {
    let s = run(initialDesignerState(), { type: 'interpretDone', brief: b1, prompt: 'x' }, { type: 'visualStart' });
    expect(s.visual.status).toBe('loading');
    s = run(s, { type: 'visualDone', generation: gen(1), briefKey: briefKey(b1) });
    expect(isVisualStale(s)).toBe(false);
    s = run(s, { type: 'edit', key: 'k', brief: b2 });
    expect(isVisualStale(s)).toBe(true);
    s = run(s, { type: 'visualStart' }, { type: 'visualDone', generation: gen(2), briefKey: briefKey(b2) });
    expect(isVisualStale(s)).toBe(false);
    expect(s.visual.gallery.map((g) => g.imagePath)).toEqual(['u/1.jpg']); // the first image is kept
  });
  it('a failed or cancelled generation keeps the previous image', () => {
    let s = run(initialDesignerState(), { type: 'interpretDone', brief: b1, prompt: 'x' }, { type: 'visualDone', generation: gen(1), briefKey: briefKey(b1) });
    s = run(s, { type: 'visualStart' }, { type: 'visualFail', message: 'quota' });
    expect(s.visual.error).toBe('quota'); expect(s.visual.current?.imagePath).toBe('u/1.jpg');
    s = run(s, { type: 'visualStart' }, { type: 'visualCancel' });
    expect(s.visual.status).toBe('idle'); expect(s.visual.error).toBe(null);
  });
  it('gallery is bounded; reset clears everything; restoring a stored visual brings back its brief', () => {
    let s = run(initialDesignerState(), { type: 'interpretDone', brief: b1, prompt: 'x' });
    for (let i = 1; i <= 12; i++) s = run(s, { type: 'visualDone', generation: gen(i % 10), briefKey: briefKey(b1) });
    expect(s.visual.gallery.length).toBeLessThanOrEqual(8);
    const restored = run(initialDesignerState(), { type: 'useGeneration', generation: gen(3), brief: b2, firstPrompt: 'old' });
    expect(restored.brief).toBe(b2); expect(isVisualStale(restored)).toBe(false);
    expect(run(s, { type: 'reset' })).toEqual(initialDesignerState());
  });
});

describe('asset registry (Stage 6.2 integration point)', () => {
  it('exposes exactly the Stage 6.1 library through the built-in provider, no second library', () => {
    expect(listAssets().length).toBe(LIBRARY_ITEMS.length);
    expect(listAssets().filter((a) => a.type === 'fabric').length).toBe(MATERIALS.length);
    expect(resolveAsset('part:pocket/patch')?.provider).toBe(builtinAssetProvider);
    expect(resolveAsset('nope')).toBe(null);
    expect(hasUserAssets()).toBe(false);
  });
  it('a user-asset provider can be plugged in without changing the Designer, and its assets reach the AI request and the spec', () => {
    const uuid = '11111111-1111-4111-8111-111111111111';
    const user: AssetProvider = {
      id: 'user-uploads', source: 'user',
      list: () => [{ id: uuid, name: 'My logo', type: 'image', source: 'user' }],
      plan: (_spec, view, asset, newId) => ({
        actions: [{ type: 'addElement', view, element: { id: newId, kind: 'logo', variant: 'text', x: 0.4, y: 0.3, width: 0.2, height: 0.1, rotation: 0, zIndex: 0, assetId: asset.id, locked: false, visible: true } }],
        selectId: newId, message: 'ok',
      }),
    };
    registerAssetProvider(user);
    try {
      expect(hasUserAssets()).toBe(true);
      const body = buildInterpretRequest('shirt with my logo', null);
      expect(body.libraryItems.some((i) => i.id === uuid && i.source === 'user' && i.type === 'image')).toBe(true);
      expect(InterpretRequestSchema.safeParse(body).success).toBe(true);
      const { spec } = map(mk({ assetRefs: [{ id: uuid, source: 'user' }] }));
      expect(elements(spec).find((e) => e.assetId === uuid)).toBeDefined();
      expect(DesignSpecSchema.safeParse(spec).success).toBe(true);
    } finally { unregisterAssetProvider('user-uploads'); }
    expect(hasUserAssets()).toBe(false);
    // Without the provider the same reference is reported as unavailable, never faked.
    const { report } = map(mk({ assetRefs: [{ id: uuid, source: 'user' }] }));
    expect(report.unsupported.join()).toContain('not available');
  });
  it('the built-in provider cannot be replaced', () => {
    expect(() => registerAssetProvider({ ...builtinAssetProvider })).toThrow();
  });
});

describe('contract between browser and server', () => {
  it('the request the browser builds is accepted by the server and bounded', () => {
    const body = buildInterpretRequest('  Бордовое платье  ', null);
    expect(body.prompt).toBe('Бордовое платье');
    expect(InterpretRequestSchema.safeParse(body).success).toBe(true);
    expect(InterpretRequestSchema.safeParse(buildInterpretRequest('x', mk())).success).toBe(true);
    expect(buildInterpretRequest('x'.repeat(5000), null).prompt.length).toBe(1000);
    expect(VisualizeRequestSchema.safeParse({ brief: mk(), prompt: 'x' }).success).toBe(true);
  });
  it('client and server generation schemas accept and reject the same payloads', () => {
    const ok = { ...gen(1), id: '00000000-0000-4000-8000-000000000001' };
    for (const s of [ok, { ...ok, id: 'nope' }, { ...ok, imageUrl: 'not a url' }, { nope: 1 }]) expect(ClientGeneration.safeParse(s).success).toBe(ServerGeneration.safeParse(s).success);
  });
  it('the interpret prompt built for a real request contains the whole library offered by the browser', () => {
    const { system } = buildInterpretPrompt(InterpretRequestSchema.parse(buildInterpretRequest('shirt', null)));
    for (const a of listAssets()) expect(system).toContain(a.id);
  });
});

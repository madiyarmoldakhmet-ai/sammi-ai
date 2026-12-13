import { DesignSpecSchema, createEmptyDesignSpec, type DesignElement, type DesignSpec, type ViewId } from '@/shared/schemas/designSpec';
import { garmentLabel, type BriefPocket, type DesignBrief } from '@/shared/schemas/designBrief';
import { findEntry } from '@/features/editor/model/catalog';
import { applySpecAction, createElementFromCatalog, newElementId, type SpecAction } from '@/features/editor/model/editorState';
import { isMaterialId, MATERIALS } from '@/features/editor/model/materials';
import { CANVAS_H, CANVAS_W } from '@/features/editor/model/scene';
import { availableViews, getTemplate } from '@/features/editor/model/templates';
import { parseLibraryItemId } from '@/features/library/libraryItems';
import { resolveAsset } from '../assets/assetRegistry';

/**
 * DesignBrief (what the AI understood) -> DesignSpec v1 (what the 2D editor can draw).
 *
 * Pure and deterministic: the same brief always gives the same spec (apart from element ids). It reuses the editor's own
 * placement (`createElementFromCatalog`), the library's placement (through the asset registry) and the editor's reducer
 * (`applySpecAction`), so there is no second implementation of how parts are added and the result is always a valid spec.
 *
 * The editor has 5 garments and 25 parts. Anything beyond that is NEVER silently dropped or faked: it lands in the report
 * as "approximated" (nearest garment/part) or "unsupported" (kept in the brief and in the AI image only).
 */

export interface MappingReport {
  /** Reproduced in the editor. */
  applied: string[];
  /** Reproduced only approximately (nearest garment or part). */
  approximated: string[];
  /** The 2D editor cannot represent these. They stay in the brief and in the AI image. */
  unsupported: string[];
}

export interface BriefMapping {
  spec: DesignSpec;
  report: MappingReport;
}

interface TemplateChoice {
  id: string;
  /** Set when the editor garment is only the nearest match. */
  note?: string;
}

/** The editor's garment that fits the brief best. */
export function pickTemplate(brief: DesignBrief): TemplateChoice {
  const label = garmentLabel(brief);
  const sleeve = brief.sleeves?.length;
  const longish = sleeve === 'long' || sleeve === 'three-quarter';
  switch (brief.garment.type) {
    case 'tshirt':
      return longish ? { id: 'longsleeve', note: `${label} with ${sleeve} sleeves shown as the long-sleeve tee` } : { id: 'tee' };
    case 'longsleeve':
      return { id: 'longsleeve' };
    case 'shirt':
      return { id: 'shirt' };
    case 'trousers':
      return { id: 'trousers' };
    case 'dress':
      return { id: 'dress' };
    case 'sweater':
      return { id: 'longsleeve', note: 'Sweater shown as the long-sleeve tee' };
    case 'hoodie':
      return { id: 'longsleeve', note: 'Hoodie shown as the long-sleeve tee (the editor has no hood or kangaroo pocket)' };
    case 'jacket':
    case 'coat':
      return { id: 'shirt', note: `${label[0]!.toUpperCase()}${label.slice(1)} shown as the button-up shirt` };
    case 'shorts':
      return { id: 'trousers', note: 'Shorts shown as trousers (the editor has no short legs)' };
    case 'skirt':
      return { id: 'dress', note: 'Skirt shown as the dress (the editor has no skirt)' };
    default:
      return { id: 'tee', note: `"${label}" is not a garment the editor has; the T-shirt is used as a base` };
  }
}

const W = CANVAS_W;
const H = CANVAS_H;

type Point = { x: number; y: number };

/** Moves an element so its CENTER is at (cx, cy) canvas pixels. */
const centerAt = (el: DesignElement, cx: number, cy: number): DesignElement => ({ ...el, x: cx / W - el.width / 2, y: cy / H - el.height / 2 });
const mirror = (p: Point): Point => ({ x: W - p.x, y: p.y });

const titleCase = (s: string) => `${s[0]?.toUpperCase() ?? ''}${s.slice(1)}`;

/** Builds the editor spec for a brief. `makeId` is injectable for tests. */
export function briefToDesignSpec(brief: DesignBrief, makeId: () => string = newElementId): BriefMapping {
  const report: MappingReport = { applied: [], approximated: [], unsupported: [] };
  const choice = pickTemplate(brief);
  const template = getTemplate(choice.id)!;
  const primary = brief.colors.primary.toUpperCase();

  let spec = createEmptyDesignSpec(template.id, primary);
  report.applied.push(`${template.name} garment, color ${primary}`);
  if (choice.note) report.approximated.push(choice.note);

  // ----- fabric -----
  const fabricId = brief.material?.fabricId;
  if (fabricId !== undefined && isMaterialId(fabricId)) {
    spec = { ...spec, base: { ...spec.base, materialId: fabricId } };
    report.applied.push(`Fabric: ${MATERIALS.find((m) => m.id === fabricId)?.label ?? fabricId}`);
  } else if (brief.material?.description || fabricId !== undefined) {
    const named = brief.material?.description ?? fabricId;
    report.unsupported.push(`Fabric "${named}" is not in the library; the editor keeps the default fabric`);
  }

  const views = availableViews(template.id);
  const actions: SpecAction[] = [];
  let stack = 0;
  let expectedParts = 0;
  const gv = (view: ViewId) => template.views[view];

  /** Adds a catalog part (kind/variant) to a view, optionally moved to a canvas-pixel center and recolored. */
  function addPart(view: ViewId, kind: string, variant: string, opts: { at?: Point; color?: string; text?: string; height?: number; width?: number } = {}): boolean {
    if (!views.includes(view) || !findEntry(kind, variant)) return false;
    let el = createElementFromCatalog(spec, view, kind, variant, makeId(), stack++);
    if (!el) return false;
    if (opts.width !== undefined || opts.height !== undefined) el = { ...el, width: opts.width ?? el.width, height: opts.height ?? el.height };
    if (opts.at) el = centerAt(el, opts.at.x, opts.at.y);
    if (opts.color) el = { ...el, color: opts.color };
    if (opts.text !== undefined) el = { ...el, text: opts.text };
    actions.push({ type: 'addElement', view, element: el });
    expectedParts++;
    return true;
  }

  const anchor = (view: ViewId, name: 'neck' | 'chest' | 'chestLeft' | 'waist' | 'hem' | 'center' | 'sleeve'): Point | undefined => {
    const a = gv(view)?.anchors[name];
    return a ? { x: a.x, y: a.y } : undefined;
  };

  // ----- collar -----
  const collar = brief.collar;
  if (collar === 'hood') report.unsupported.push('Hood (the editor has no hood)');
  else if (collar && collar !== 'none') {
    if (template.id === 'trousers') report.unsupported.push(`${titleCase(collar)} collar on trousers`);
    else if (addPart('front', 'collar', collar, { color: primary })) report.applied.push(`${titleCase(collar)} collar`);
  }
  if (brief.neckline && brief.neckline !== 'crew' && brief.neckline !== 'none') {
    report.unsupported.push(`${titleCase(brief.neckline)} neckline (the editor garments have fixed necklines)`);
  }

  // ----- sleeves -----
  const sl = brief.sleeves;
  if (sl?.length === 'sleeveless' && template.id !== 'dress' && template.id !== 'trousers') report.unsupported.push('Sleeveless (the editor has no sleeveless top)');
  if (sl?.length === 'three-quarter' && template.id !== 'tee') report.approximated.push('Three-quarter sleeves shown as full length');
  if (sl?.style) report.unsupported.push(`${titleCase(sl.style)} sleeve style (the editor sleeves have one shape)`);
  if (sl?.cuffs) {
    const s = anchor('front', 'sleeve');
    const rot = gv('front')?.anchors.sleeve?.rotation ?? 0;
    if ((template.id === 'longsleeve' || template.id === 'shirt') && s) {
      const okLeft = addPart('front', 'cuff', 'band', { at: s, color: primary });
      const okRight = addPart('front', 'cuff', 'band', { at: mirror(s), color: primary });
      // Mirror the rotation of the right cuff.
      const last = actions[actions.length - 1];
      if (okRight && last?.type === 'addElement') actions[actions.length - 1] = { ...last, element: { ...last.element, rotation: -rot } };
      if (okLeft && okRight) report.applied.push('Cuffs');
    } else report.unsupported.push('Cuffs (this garment has no long sleeves in the editor)');
  }

  // ----- pockets -----
  const pocketAt = (view: ViewId, p: BriefPocket): Point | undefined => {
    const left = anchor(view, 'chestLeft') ?? anchor(view, 'chest');
    const waist = anchor(view, 'waist');
    const hem = anchor(view, 'hem');
    const hipY = waist && hem ? waist.y + (hem.y - waist.y) * 0.35 : undefined;
    switch (p.placement) {
      case 'chest-left': return left;
      case 'chest-right': return left && mirror(left);
      case 'hip-left': return hipY !== undefined && waist ? { x: waist.x - 130, y: hipY } : undefined;
      case 'hip-right': return hipY !== undefined && waist ? { x: waist.x + 130, y: hipY } : undefined;
      case 'back': return left;
    }
  };
  let pocketsDone = 0;
  for (const p of brief.pockets) {
    const view: ViewId = p.placement === 'back' ? 'back' : 'front';
    const at = pocketAt(view, p);
    if (!at || !addPart(view, 'pocket', p.kind, { at, color: p.color ?? primary })) report.unsupported.push(`${titleCase(p.kind)} pocket (${p.placement.replace('-', ' ')}) cannot be placed on this garment`);
    else pocketsDone++;
  }
  if (pocketsDone > 0) report.applied.push(`${pocketsDone} pocket${pocketsDone === 1 ? '' : 's'}`);

  // ----- closure -----
  const cl = brief.closure;
  if (cl && cl.type !== 'none') {
    if (cl.type === 'lace-up') report.unsupported.push('Lace-up closure');
    else if (cl.type === 'zipper') {
      const ok = addPart('front', 'zipper', 'vertical', template.id === 'trousers' ? { height: 0.18 } : {});
      if (ok) report.applied.push('Zipper');
    } else {
      const variant = cl.type === 'snaps' ? 'snap' : 'round';
      const wanted = template.id === 'trousers' ? 1 : Math.max(1, Math.min(12, cl.count ?? (cl.type === 'snaps' ? 4 : 5)));
      const top = anchor('front', 'neck'), hem = anchor('front', 'hem');
      let placed = 0;
      if (top && hem) {
        const y0 = template.id === 'trousers' ? top.y + 40 : top.y + 50;
        const y1 = hem.y - 40;
        for (let i = 0; i < wanted; i++) {
          const y = wanted === 1 ? y0 : y0 + ((y1 - y0) * i) / (wanted - 1);
          if (addPart('front', 'button', variant, { at: { x: top.x, y }, ...(brief.colors.accent ? { color: brief.colors.accent.toUpperCase() } : {}) })) placed++;
        }
      }
      if (placed > 0) report.applied.push(`${placed} ${cl.type === 'snaps' ? 'snap' : 'button'}${placed === 1 ? '' : 's'}`);
    }
  }

  // ----- pattern -----
  const pat = brief.pattern;
  if (pat && pat.type !== 'solid') {
    if (pat.type === 'stripes') {
      const c = anchor('front', 'center');
      const color = (brief.colors.secondary ?? brief.colors.accent ?? '#111111').toUpperCase();
      if (c && addPart('front', 'print', 'stripes', { at: c, color })) report.approximated.push('Stripes pattern shown as one stripe band on the front');
      else report.unsupported.push('Stripes pattern');
    } else report.unsupported.push(`${titleCase(pat.type)} pattern${pat.description ? ` (${pat.description})` : ''}`);
  }

  // ----- details and asset references (through the asset registry: built-in library now, user assets with Stage 6.2) -----
  const placementPoint = (placement: string | undefined, view: ViewId): Point | undefined => {
    switch (placement) {
      case 'chest': return anchor(view, 'chest');
      case 'center': return anchor(view, 'center');
      case 'hem': return anchor(view, 'hem');
      case 'sleeve': return anchor(view, 'sleeve');
      default: return undefined;
    }
  };
  function placeAsset(id: string, opts: { placement?: string | undefined; color?: string | undefined; text?: string | undefined; label: string }): boolean {
    const found = resolveAsset(id);
    if (!found) return false;
    const view: ViewId = opts.placement === 'back' && views.includes('back') ? 'back' : 'front';
    const plan = found.provider.plan(spec, view, found.asset, makeId(), stack++);
    if (!plan) return false;
    const point = opts.placement === 'back' ? anchor('back', 'center') : placementPoint(opts.placement, view);
    for (const a of plan.actions) {
      if (a.type === 'addElement') {
        expectedParts++;
        let el = a.element;
        if (point) el = centerAt(el, point.x, point.y);
        if (opts.color) el = { ...el, color: opts.color };
        if (opts.text !== undefined) el = { ...el, text: opts.text };
        actions.push({ ...a, element: el });
      } else actions.push(a);
    }
    report.applied.push(opts.label);
    return true;
  }

  const usedAssets = new Set<string>();
  for (const d of brief.details) {
    const color = (d.color ?? brief.colors.accent ?? brief.colors.secondary)?.toUpperCase();
    if (d.libraryId && placeAsset(d.libraryId, { placement: d.placement, color, text: d.text, label: d.description })) {
      usedAssets.add(d.libraryId);
    } else {
      report.unsupported.push(`${d.description} (no matching part in the library; it stays in the AI image)`);
    }
  }
  for (const ref of brief.assetRefs) {
    if (usedAssets.has(ref.id)) continue;
    const parsed = parseLibraryItemId(ref.id);
    if (parsed?.type === 'fabric') {
      if (isMaterialId(parsed.materialId)) {
        spec = { ...spec, base: { ...spec.base, materialId: parsed.materialId } };
        report.applied.push(`Fabric: ${MATERIALS.find((m) => m.id === parsed.materialId)?.label ?? parsed.materialId}`);
      } else report.unsupported.push(`Unknown fabric "${ref.id}"`);
      continue;
    }
    if (!placeAsset(ref.id, { label: `Asset ${resolveAsset(ref.id)?.asset.name ?? ref.id}` })) {
      report.unsupported.push(ref.source === 'user' ? `Uploaded asset ${ref.id} is not available (it may have been deleted, or you are signed out)` : `Library item ${ref.id} could not be placed`);
    }
  }

  // ----- things the editor has no concept of -----
  if (brief.fit && brief.fit !== 'regular') report.unsupported.push(`${titleCase(brief.fit)} fit (editor garments have one cut)`);
  if (brief.silhouette && brief.silhouette !== 'straight') report.unsupported.push(`${titleCase(brief.silhouette)} silhouette`);
  if (brief.length && brief.length !== 'regular') report.unsupported.push(`${titleCase(brief.length)} length (editor garments have one length)`);

  const built = actions.reduce(applySpecAction, spec);
  const placed = Object.values(built.views).reduce((n, v) => n + v.elements.length, 0);
  if (placed < expectedParts) report.unsupported.push(`${expectedParts - placed} part${expectedParts - placed === 1 ? '' : 's'} could not be placed on this garment`);

  const checked = DesignSpecSchema.safeParse(built);
  if (!checked.success) throw new Error('The design could not be built from this description.');
  return { spec: checked.data, report };
}

/** A design name for the saved design (1..120 characters, never empty). */
export function designTitleFromBrief(brief: DesignBrief): string {
  const t = brief.summary.replace(/\s+/g, ' ').trim().slice(0, 120);
  return t === '' ? 'AI design' : t;
}

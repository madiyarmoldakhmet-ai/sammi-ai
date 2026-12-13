import type { DesignElement, DesignSpec, ViewId } from '@/shared/schemas/designSpec';
import { findEntry } from './catalog';
import { luminance, shade } from './color';
import { imageBody, isImageElement, type ImageLookup } from './images';
import { materialNodes } from './materials';
import type { GroupNode, Scene, SceneNode } from './nodes';
import { getTemplate } from './templates';

export const CANVAS_W = 800;
export const CANVAS_H = 1000;

export interface ElementBox {
  w: number;
  h: number;
  /** Center in canvas pixels. */
  cx: number;
  cy: number;
}

/** Pixel box of an element. x/y in the spec are the unrotated top-left; rotation is about the center. */
export function elementBox(el: Pick<DesignElement, 'x' | 'y' | 'width' | 'height'>): ElementBox {
  const w = el.width * CANVAS_W;
  const h = el.height * CANVAS_H;
  return { w, h, cx: el.x * CANVAS_W + w / 2, cy: el.y * CANVAS_H + h / 2 };
}

/** Draw order: by zIndex, ties by position in the list. */
export function sortedElements(elements: readonly DesignElement[]): DesignElement[] {
  return elements.map((e, i) => ({ e, i })).sort((a, b) => a.e.zIndex - b.e.zIndex || a.i - b.i).map((x) => x.e);
}

function elementGroup(el: DesignElement, images?: ImageLookup): GroupNode {
  const { w, h, cx, cy } = elementBox(el);
  const isImage = isImageElement(el);
  const entry = isImage ? undefined : findEntry(el.kind, el.variant);
  const color = el.color ?? entry?.color ?? '#999999';
  const body: SceneNode[] = isImage
    ? imageBody(w, h, el.assetId ? images?.(el.assetId.toLowerCase()) : undefined)
    : entry
    ? entry.draw({ w, h, color, text: el.text ?? entry.text ?? '' })
    : [
        { t: 'rect', x: 0, y: 0, w, h, stroke: '#9A9AA2', strokeWidth: 1.5, dash: [6, 4] },
        { t: 'text', x: 0, y: 0, w, h, text: '?', fontSize: Math.min(w, h) * 0.5, fill: '#9A9AA2' },
      ];
  return {
    t: 'group', id: el.id, x: cx, y: cy, rotation: el.rotation, offsetX: w / 2, offsetY: h / 2, w, h,
    locked: el.locked, lockAspect: isImage ? true : entry?.lockAspect ?? false,
    // Transparent hit area so thin shapes (lines, zippers) are easy to select.
    children: [{ t: 'rect', x: 0, y: 0, w, h, fill: 'rgba(0,0,0,0.001)', hit: true }, ...body],
  };
}

/** The single description of a view that the canvas, exports and thumbnails all draw from. */
/** `images` tells the builder about user pictures (see images.ts); without it image elements are drawn as placeholders. */
export function buildScene(spec: DesignSpec, view: ViewId, images?: ImageLookup): Scene {
  const scene: Scene = { width: CANVAS_W, height: CANVAS_H, nodes: [] };
  const template = getTemplate(spec.templateId);
  if (!template) return { ...scene, problem: 'unknown-template' };
  const gv = template.views[view];
  if (!gv) return { ...scene, problem: 'view-unavailable' };

  const base = spec.base.color;
  // Very dark garments get light outlines and details; everything else gets darker ones.
  const dark = luminance(base) > 0.08;
  const outline = shade(base, dark ? -0.55 : 0.5);
  const polygon: [number, number][] = [];
  for (let i = 0; i < gv.polygon.length; i += 2) polygon.push([gv.polygon[i]!, gv.polygon[i + 1]!]);

  scene.nodes.push({ t: 'poly', points: gv.polygon, closed: true, fill: base, stroke: outline, strokeWidth: 3 });
  scene.nodes.push(...materialNodes(spec.base.materialId, polygon));
  for (const d of gv.details) {
    scene.nodes.push({
      t: 'poly', points: d.points, closed: d.closed ?? false,
      ...(d.shade ? { fill: shade(base, dark ? -0.08 : 0.12) } : {}),
      stroke: shade(base, dark ? -0.32 : 0.35), strokeWidth: 1.6,
    });
  }
  for (const el of sortedElements(spec.views[view].elements)) {
    if (el.visible) scene.nodes.push(elementGroup(el, images));
  }
  return scene;
}

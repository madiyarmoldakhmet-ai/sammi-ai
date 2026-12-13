import type { ComponentKind } from '@/shared/schemas/designSpec';
import { shade } from './color';
import { ellipsePoints, flatten, heartPoints, quadCurve, starPoints, type Pt } from './geometry';
import type { SceneNode } from './nodes';
import type { AnchorName } from './templates';

export interface DrawInput {
  w: number;
  h: number;
  color: string;
  text: string;
}

export interface CatalogEntry {
  kind: ComponentKind;
  variant: string;
  label: string;
  group: string;
  /** Default size in canvas pixels (canvas is 800 x 1000). */
  size: { w: number; h: number };
  color: string;
  lockAspect: boolean;
  anchor: AnchorName;
  /** Place the part's top edge (not its center) at the anchor, e.g. a zipper that starts at the neckline. */
  anchorTop?: boolean;
  text?: string;
  draw: (i: DrawInput) => SceneNode[];
}

const METAL = '#C9CCD1';
const edge = (c: string) => shade(c, -0.4);
const poly = (pts: readonly Pt[], fill: string, extra: { stroke?: string; strokeWidth?: number } = {}): SceneNode => ({
  t: 'poly', points: flatten(pts), closed: true, fill, stroke: extra.stroke ?? edge(fill), strokeWidth: extra.strokeWidth ?? 1.5,
});
const stitch = (x: number, y: number, w: number, h: number, c: string, r = 4): SceneNode => ({
  t: 'rect', x, y, w, h, radius: r, stroke: shade(c, c === '#FFFFFF' ? -0.3 : 0.45), strokeWidth: 1.2, dash: [5, 4], opacity: 0.9,
});
const scale = (pts: readonly [number, number][], w: number, h: number): Pt[] => pts.map(([x, y]) => [x * w, y * h] as Pt);

const E = (e: CatalogEntry): CatalogEntry => e;

export const CATALOG: readonly CatalogEntry[] = [
  // ----- Pockets -----
  E({ kind: 'pocket', variant: 'patch', label: 'Patch pocket', group: 'Pockets', size: { w: 110, h: 120 }, color: '#E8E6E1', lockAspect: false, anchor: 'chestLeft',
    draw: ({ w, h, color }) => [{ t: 'rect', x: 0, y: 0, w, h, radius: 6, fill: color, stroke: edge(color), strokeWidth: 1.5 }, stitch(7, 7, w - 14, h - 14, color)] }),
  E({ kind: 'pocket', variant: 'flap', label: 'Flap pocket', group: 'Pockets', size: { w: 110, h: 130 }, color: '#E8E6E1', lockAspect: false, anchor: 'chestLeft',
    draw: ({ w, h, color }) => [
      { t: 'rect', x: 0, y: h * 0.18, w, h: h * 0.82, radius: 5, fill: color, stroke: edge(color), strokeWidth: 1.5 },
      poly(scale([[0, 0], [1, 0], [1, 0.34], [0.5, 0.46], [0, 0.34]], w, h), shade(color, -0.06)),
      { t: 'circle', cx: w / 2, cy: h * 0.3, r: Math.min(w, h) * 0.05, fill: METAL, stroke: edge(METAL), strokeWidth: 1 },
    ] }),
  E({ kind: 'pocket', variant: 'welt', label: 'Welt pocket', group: 'Pockets', size: { w: 130, h: 26 }, color: '#E8E6E1', lockAspect: false, anchor: 'waist',
    draw: ({ w, h, color }) => [
      { t: 'rect', x: 0, y: h * 0.25, w, h: h * 0.5, radius: 3, fill: shade(color, -0.6), stroke: edge(color), strokeWidth: 1 },
      { t: 'poly', points: [0, h * 0.1, w, h * 0.1], closed: false, stroke: shade(color, -0.35), strokeWidth: 1.2, dash: [5, 4] },
      { t: 'poly', points: [0, h * 0.9, w, h * 0.9], closed: false, stroke: shade(color, -0.35), strokeWidth: 1.2, dash: [5, 4] },
    ] }),
  // ----- Closures -----
  E({ kind: 'zipper', variant: 'vertical', label: 'Zipper', group: 'Closures', size: { w: 26, h: 420 }, color: '#2B2B30', lockAspect: false, anchor: 'neck', anchorTop: true,
    draw: ({ w, h, color }) => {
      const ticks: number[] = [];
      for (let y = 26; y < h; y += 9) ticks.push(w * 0.18, y, w * 0.82, y);
      return [
        { t: 'rect', x: 0, y: 0, w, h, fill: color, stroke: edge(color), strokeWidth: 1 },
        { t: 'segs', points: ticks, stroke: METAL, strokeWidth: 2.2, opacity: 1 },
        { t: 'poly', points: [w / 2, 12, w / 2, h], closed: false, stroke: shade(METAL, -0.25), strokeWidth: 1.5 },
        { t: 'rect', x: w * 0.1, y: 0, w: w * 0.8, h: 22, radius: 5, fill: METAL, stroke: edge(METAL), strokeWidth: 1 },
      ];
    } }),
  E({ kind: 'button', variant: 'round', label: 'Round button', group: 'Closures', size: { w: 34, h: 34 }, color: '#F4F1EA', lockAspect: true, anchor: 'chest',
    draw: ({ w, h, color }) => {
      const m = Math.min(w, h);
      const hole = (dx: number, dy: number): SceneNode => ({ t: 'circle', cx: w / 2 + dx * m, cy: h / 2 + dy * m, r: m * 0.07, fill: shade(color, -0.65) });
      return [{ t: 'circle', cx: w / 2, cy: h / 2, r: m / 2 - 1, fill: color, stroke: edge(color), strokeWidth: 1.5 },
        { t: 'circle', cx: w / 2, cy: h / 2, r: m * 0.36, stroke: shade(color, -0.2), strokeWidth: 1 }, hole(-0.11, -0.11), hole(0.11, -0.11), hole(-0.11, 0.11), hole(0.11, 0.11)];
    } }),
  E({ kind: 'button', variant: 'snap', label: 'Snap button', group: 'Closures', size: { w: 30, h: 30 }, color: '#C9CCD1', lockAspect: true, anchor: 'chest',
    draw: ({ w, h, color }) => {
      const m = Math.min(w, h);
      return [{ t: 'circle', cx: w / 2, cy: h / 2, r: m / 2 - 1, fill: color, stroke: edge(color), strokeWidth: 1.5 },
        { t: 'circle', cx: w / 2, cy: h / 2, r: m * 0.26, fill: shade(color, 0.35), stroke: shade(color, -0.3), strokeWidth: 1 }];
    } }),
  // ----- Collars -----
  E({ kind: 'collar', variant: 'shirt', label: 'Shirt collar', group: 'Collars', size: { w: 230, h: 100 }, color: '#FFFFFF', lockAspect: false, anchor: 'neck',
    draw: ({ w, h, color }) => {
      const left = scale([[0.02, 0.1], [0.49, 0.0], [0.5, 0.42], [0.3, 1.0], [0.1, 0.62]], w, h);
      const right = left.map(([x, y]) => [w - x, y] as Pt);
      return [poly(left, color), poly(right, color)];
    } }),
  E({ kind: 'collar', variant: 'mandarin', label: 'Mandarin collar', group: 'Collars', size: { w: 190, h: 52 }, color: '#FFFFFF', lockAspect: false, anchor: 'neck',
    draw: ({ w, h, color }) => {
      const left = scale([[0.0, 0.3], [0.47, 0.0], [0.47, 0.72], [0.02, 1.0]], w, h);
      return [poly(left, color), poly(left.map(([x, y]) => [w - x, y] as Pt), color), { t: 'circle', cx: w / 2, cy: h * 0.5, r: Math.min(w, h) * 0.09, fill: '#F4F1EA', stroke: '#8A8A8A', strokeWidth: 1 }];
    } }),
  E({ kind: 'collar', variant: 'round', label: 'Round collar', group: 'Collars', size: { w: 230, h: 110 }, color: '#FFFFFF', lockAspect: false, anchor: 'neck',
    draw: ({ w, h, color }) => {
      const leftFlap: Pt[] = [
        [0.02 * w, 0.1 * h], [0.49 * w, 0], [0.49 * w, 0.55 * h],
        ...quadCurve([0.49 * w, 0.55 * h], [0.46 * w, h], [0.2 * w, 0.95 * h], 10).slice(1),
        ...quadCurve([0.2 * w, 0.95 * h], [0, 0.88 * h], [0.02 * w, 0.1 * h], 10).slice(1, -1),
      ];
      return [poly(leftFlap, color), poly(leftFlap.map(([x, y]) => [w - x, y] as Pt), color)];
    } }),
  // ----- Sleeves & cuffs -----
  E({ kind: 'sleeve', variant: 'band', label: 'Sleeve band', group: 'Sleeves & cuffs', size: { w: 110, h: 30 }, color: '#7C3AED', lockAspect: false, anchor: 'sleeve',
    draw: ({ w, h, color }) => [{ t: 'rect', x: 0, y: 0, w, h, fill: color, stroke: edge(color), strokeWidth: 1.2 }, stitch(0, 4, w, h - 8, color, 0)] }),
  E({ kind: 'cuff', variant: 'band', label: 'Cuff', group: 'Sleeves & cuffs', size: { w: 78, h: 42 }, color: '#FFFFFF', lockAspect: false, anchor: 'sleeve',
    draw: ({ w, h, color }) => [{ t: 'rect', x: 0, y: 0, w, h, radius: 4, fill: color, stroke: edge(color), strokeWidth: 1.5 },
      { t: 'circle', cx: w * 0.78, cy: h / 2, r: Math.min(w, h) * 0.1, fill: '#F4F1EA', stroke: '#8A8A8A', strokeWidth: 1 }] }),
  // ----- Belts -----
  E({ kind: 'belt', variant: 'strap', label: 'Belt', group: 'Belts', size: { w: 280, h: 32 }, color: '#3A2A20', lockAspect: false, anchor: 'waist',
    draw: ({ w, h, color }) => {
      const holes: SceneNode[] = [];
      for (let i = 0; i < 5; i++) holes.push({ t: 'circle', cx: w * 0.62 + i * 14, cy: h / 2, r: 2.6, fill: shade(color, -0.7) });
      return [{ t: 'rect', x: 0, y: 0, w, h, radius: 3, fill: color, stroke: edge(color), strokeWidth: 1.5 }, stitch(0, 4, w, h - 8, color, 0), ...holes];
    } }),
  E({ kind: 'buckle', variant: 'square', label: 'Buckle', group: 'Belts', size: { w: 52, h: 44 }, color: '#C9CCD1', lockAspect: false, anchor: 'waist',
    draw: ({ w, h, color }) => [{ t: 'rect', x: 3, y: 3, w: w - 6, h: h - 6, radius: 3, stroke: color, strokeWidth: 6 },
      { t: 'poly', points: [w * 0.5, 4, w * 0.5, h - 4], closed: false, stroke: shade(color, -0.2), strokeWidth: 4 }] }),
  // ----- Decor -----
  E({ kind: 'patch', variant: 'square', label: 'Square patch', group: 'Decor', size: { w: 90, h: 90 }, color: '#7C3AED', lockAspect: false, anchor: 'chestLeft',
    draw: ({ w, h, color }) => [{ t: 'rect', x: 0, y: 0, w, h, radius: 6, fill: color, stroke: edge(color), strokeWidth: 1.5 }, stitch(6, 6, w - 12, h - 12, color)] }),
  E({ kind: 'patch', variant: 'round', label: 'Round patch', group: 'Decor', size: { w: 90, h: 90 }, color: '#7C3AED', lockAspect: false, anchor: 'chestLeft',
    draw: ({ w, h, color }) => [poly(ellipsePoints(w / 2, h / 2, w / 2 - 1, h / 2 - 1, 48), color, { strokeWidth: 1.5 }),
      { t: 'poly', points: flatten(ellipsePoints(w / 2, h / 2, w / 2 - 7, h / 2 - 7, 48)), closed: true, stroke: shade(color, 0.45), strokeWidth: 1.2, dash: [5, 4] }] }),
  E({ kind: 'print', variant: 'circle', label: 'Circle', group: 'Decor', size: { w: 120, h: 120 }, color: '#7C3AED', lockAspect: false, anchor: 'center',
    draw: ({ w, h, color }) => [poly(ellipsePoints(w / 2, h / 2, w / 2, h / 2, 56), color, { stroke: color, strokeWidth: 0 })] }),
  E({ kind: 'print', variant: 'square', label: 'Square', group: 'Decor', size: { w: 120, h: 120 }, color: '#111111', lockAspect: false, anchor: 'center',
    draw: ({ w, h, color }) => [{ t: 'rect', x: 0, y: 0, w, h, fill: color }] }),
  E({ kind: 'print', variant: 'triangle', label: 'Triangle', group: 'Decor', size: { w: 130, h: 115 }, color: '#C9A86A', lockAspect: false, anchor: 'center',
    draw: ({ w, h, color }) => [poly(scale([[0.5, 0], [1, 1], [0, 1]], w, h), color, { stroke: color, strokeWidth: 0 })] }),
  E({ kind: 'print', variant: 'star', label: 'Star', group: 'Decor', size: { w: 130, h: 125 }, color: '#F0B429', lockAspect: false, anchor: 'center',
    draw: ({ w, h, color }) => [poly(starPoints(w, h), color, { stroke: color, strokeWidth: 0 })] }),
  E({ kind: 'print', variant: 'heart', label: 'Heart', group: 'Decor', size: { w: 130, h: 120 }, color: '#D9534F', lockAspect: false, anchor: 'center',
    draw: ({ w, h, color }) => [poly(heartPoints(w, h), color, { stroke: color, strokeWidth: 0 })] }),
  E({ kind: 'print', variant: 'stripes', label: 'Stripes', group: 'Decor', size: { w: 360, h: 120 }, color: '#111111', lockAspect: false, anchor: 'center',
    draw: ({ w, h, color }) => [0, 1, 2].map((i): SceneNode => ({ t: 'rect', x: 0, y: (i * h) / 3 + h / 18, w, h: h / 6, fill: color })) }),
  E({ kind: 'logo', variant: 'text', label: 'Text', group: 'Decor', size: { w: 260, h: 70 }, color: '#111111', lockAspect: false, anchor: 'chest', text: 'SAMMI',
    draw: ({ w, h, color, text }) => [{ t: 'text', x: 0, y: 0, w, h, text, fontSize: Math.max(8, Math.min(h * 0.7, (w / Math.max(1, text.length)) * 1.45)), fill: color }] }),
  E({ kind: 'insert', variant: 'panel', label: 'Color panel', group: 'Decor', size: { w: 300, h: 160 }, color: '#1E2A4A', lockAspect: false, anchor: 'center',
    draw: ({ w, h, color }) => [{ t: 'rect', x: 0, y: 0, w, h, fill: color, stroke: edge(color), strokeWidth: 1 }] }),
  // ----- Details -----
  E({ kind: 'seam', variant: 'stitch', label: 'Stitch line', group: 'Details', size: { w: 240, h: 16 }, color: '#7C3AED', lockAspect: false, anchor: 'hem',
    draw: ({ w, h, color }) => [{ t: 'poly', points: [0, h / 2, w, h / 2], closed: false, stroke: color, strokeWidth: 2.4, dash: [9, 6] }] }),
  E({ kind: 'slit', variant: 'slit', label: 'Slit', group: 'Details', size: { w: 12, h: 150 }, color: '#2B2B30', lockAspect: false, anchor: 'hem',
    draw: ({ w, h, color }) => [{ t: 'rect', x: 0, y: 0, w, h, radius: w / 2, fill: color }] }),
];

export const CATALOG_GROUPS: readonly string[] = [...new Set(CATALOG.map((c) => c.group))];

export const findEntry = (kind: string, variant: string): CatalogEntry | undefined =>
  CATALOG.find((c) => c.kind === kind && c.variant === variant);

/** Which variants exist per kind: shared with the AI request so suggestions only use real parts. */
export function allowedParts(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const c of CATALOG) (out[c.kind] ??= []).push(c.variant);
  return out;
}

export const entriesOfKind = (kind: string): CatalogEntry[] => CATALOG.filter((c) => c.kind === kind);

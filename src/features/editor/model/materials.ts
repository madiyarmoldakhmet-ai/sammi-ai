import { hatchLines, scatterDots, type Pt } from './geometry';
import type { SceneNode } from './nodes';

export const MATERIALS = [
  { id: 'cotton', label: 'Cotton' },
  { id: 'denim', label: 'Denim' },
  { id: 'linen', label: 'Linen' },
  { id: 'wool', label: 'Wool knit' },
  { id: 'corduroy', label: 'Corduroy' },
  { id: 'leather', label: 'Leather' },
  { id: 'satin', label: 'Satin' },
  { id: 'fleece', label: 'Fleece' },
] as const;
export type MaterialId = (typeof MATERIALS)[number]['id'];
export const DEFAULT_MATERIAL: MaterialId = 'cotton';
export const isMaterialId = (v: string | undefined): v is MaterialId => MATERIALS.some((m) => m.id === v);

const DARK = '#000000';
const LIGHT = '#FFFFFF';

/**
 * Procedural fabric texture, built only from lines and dots that are already clipped to the garment
 * polygon, so any renderer can draw it without clipping support.
 */
export function materialNodes(materialId: string | undefined, polygon: readonly Pt[]): SceneNode[] {
  switch (materialId) {
    case 'denim':
      return [{ t: 'segs', points: hatchLines(polygon, 55, 5), stroke: DARK, strokeWidth: 1.2, opacity: 0.13 }];
    case 'linen':
      return [
        { t: 'segs', points: hatchLines(polygon, 0, 7), stroke: DARK, strokeWidth: 1, opacity: 0.08 },
        { t: 'segs', points: hatchLines(polygon, 90, 9), stroke: DARK, strokeWidth: 1, opacity: 0.07 },
      ];
    case 'wool':
      return [
        { t: 'segs', points: hatchLines(polygon, 90, 7), stroke: DARK, strokeWidth: 3, opacity: 0.09 },
        { t: 'segs', points: hatchLines(polygon, 0, 14), stroke: DARK, strokeWidth: 1, opacity: 0.08 },
      ];
    case 'corduroy':
      return [{ t: 'segs', points: hatchLines(polygon, 90, 12), stroke: DARK, strokeWidth: 5, opacity: 0.13 }];
    case 'leather':
      return [{ t: 'dots', points: scatterDots(polygon, 12, 7), r: 1.3, fill: DARK, opacity: 0.16 }];
    case 'fleece':
      return [{ t: 'dots', points: scatterDots(polygon, 10, 11), r: 2.2, fill: LIGHT, opacity: 0.3 }];
    case 'satin': {
      // Soft diagonal sheen: thin lines whose opacity follows a wave, in 4 opacity buckets.
      const lines = hatchLines(polygon, 60, 4);
      const buckets: number[][] = [[], [], [], []];
      for (let i = 0; i < lines.length; i += 4) {
        const wave = 0.5 + 0.5 * Math.sin(i / 4 / 9);
        buckets[Math.min(3, Math.floor(wave * 4))]!.push(lines[i]!, lines[i + 1]!, lines[i + 2]!, lines[i + 3]!);
      }
      return buckets.map((points, b) => ({ t: 'segs' as const, points, stroke: LIGHT, strokeWidth: 4, opacity: 0.06 + b * 0.07 }));
    }
    default:
      return [];
  }
}

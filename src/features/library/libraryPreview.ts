import { findEntry } from '@/features/editor/model/catalog';
import type { Pt } from '@/features/editor/model/geometry';
import { materialNodes } from '@/features/editor/model/materials';
import { partThumbnail, sceneToSvg, svgToDataUrl } from '@/features/editor/model/svg';
import type { LibraryItem } from './libraryItems';

const SWATCH = 160;
const SWATCH_COLOR = '#8FA3C7';
const cache = new Map<string, string | null>();

/**
 * Preview image (SVG data URL) drawn by the SAME code the editor uses: parts through their own draw function,
 * fabrics through the real texture generator. Returns null when it cannot be drawn, so the UI can say so instead of crashing.
 */
export function libraryPreview(item: LibraryItem): string | null {
  // Uploaded pictures are shown by the library card itself (they load from storage); nothing to draw here.
  if (item.type === 'image') return null;
  const hit = cache.get(item.id);
  if (hit !== undefined) return hit;
  let url: string | null = null;
  try {
    if (item.type === 'part') {
      const entry = findEntry(item.kind, item.variant);
      if (entry) url = partThumbnail(entry.draw({ w: entry.size.w, h: entry.size.h, color: entry.color, text: entry.text ?? '' }), entry.size.w, entry.size.h);
    } else {
      const polygon: Pt[] = [[0, 0], [SWATCH, 0], [SWATCH, SWATCH], [0, SWATCH]];
      const nodes = [
        { t: 'poly' as const, points: [0, 0, SWATCH, 0, SWATCH, SWATCH, 0, SWATCH], closed: true, fill: SWATCH_COLOR },
        ...materialNodes(item.materialId, polygon),
      ];
      url = svgToDataUrl(sceneToSvg({ width: SWATCH, height: SWATCH, nodes }));
    }
  } catch (err) {
    console.error('Library preview failed for', item.id, err instanceof Error ? err.message : 'unknown');
  }
  cache.set(item.id, url);
  return url;
}

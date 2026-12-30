import { describe, expect, it } from 'vitest';
import {
  STUDIO_COLORS_AND_PRINTS,
  STUDIO_ELEMENTS,
  STUDIO_FABRIC_TYPES,
  STUDIO_LIBRARY_TABS,
  STUDIO_VISUAL_TEXTURES,
  getZonesForGarment,
} from './graphicStudioCatalog';

describe('graphicStudioCatalog', () => {
  it('provides all 6 specification categories and complete fabric/texture separation', () => {
    expect(STUDIO_LIBRARY_TABS).toHaveLength(6);
    expect(STUDIO_FABRIC_TYPES).toHaveLength(15);
    expect(STUDIO_VISUAL_TEXTURES).toHaveLength(10);
    expect(STUDIO_ELEMENTS.filter((e) => e.tab === 'garment_parts')).toHaveLength(12);
    expect(STUDIO_ELEMENTS.filter((e) => e.tab === 'hardware')).toHaveLength(8);
    expect(STUDIO_ELEMENTS.filter((e) => e.tab === 'construction')).toHaveLength(10);
    expect(STUDIO_ELEMENTS.filter((e) => e.tab === 'decor')).toHaveLength(10);
    expect(STUDIO_COLORS_AND_PRINTS.some((c) => c.kind === 'solid')).toBe(true);
    expect(STUDIO_COLORS_AND_PRINTS.some((c) => c.kind === 'gradient')).toBe(true);
    expect(STUDIO_COLORS_AND_PRINTS.some((c) => c.kind === 'print')).toBe(true);
  });

  it('returns clickable garment zones with add/remove/replace actions for dresses and bottoms', () => {
    const dressZones = getZonesForGarment('dress');
    expect(dressZones.map((z) => z.id)).toContain('sleeves');
    expect(dressZones.map((z) => z.id)).toContain('collar');
    expect(dressZones.map((z) => z.id)).toContain('lining');
    for (const z of dressZones) {
      expect(z.replaceOptions.length).toBeGreaterThan(0);
      expect(z.removeAction.promptEn.length).toBeGreaterThan(4);
    }

    const jeansZones = getZonesForGarment('jeans');
    expect(jeansZones.map((z) => z.id)).toContain('waist');
    expect(jeansZones.map((z) => z.id)).toContain('pockets');
  });
});

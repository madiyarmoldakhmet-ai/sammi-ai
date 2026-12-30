import { describe, expect, it } from 'vitest';
import {
  GARMENT_CATEGORIES,
  GARMENT_STYLE_CATALOG,
  findGarmentStyleByPrompt,
  getStylesByCategory,
} from './garmentCatalog';
import { interpretDesignPrompt } from './promptParser';

describe('17-Category Master Garment Catalog (468 styles)', () => {
  it('contains all 17 categories and all 468 unique styles', () => {
    expect(GARMENT_CATEGORIES).toHaveLength(17);
    expect(GARMENT_STYLE_CATALOG).toHaveLength(468);

    const uniqueIds = new Set(GARMENT_STYLE_CATALOG.map((s) => s.id));
    expect(uniqueIds.size).toBe(468);

    const expectedCounts: Record<string, number> = {
      denim: 28,
      jeans: 41,
      trousers: 35,
      blazers_suits: 26,
      jackets_outerwear: 38,
      tshirts_tops: 40,
      shirts_blouses: 28,
      sweaters_knitwear: 28,
      hoodies_sweatshirts: 16,
      skirts: 36,
      dresses: 49,
      shorts: 22,
      jumpsuits: 18,
      sportswear: 20,
      undergarments: 13,
      swimwear: 12,
      traditional: 18,
    };

    for (const [catId, count] of Object.entries(expectedCounts)) {
      expect(getStylesByCategory(catId as (typeof GARMENT_CATEGORIES)[number]['id'])).toHaveLength(count);
    }
  });

  it('resolves exact styles across all 17 categories in both English and Russian', () => {
    const cases: Array<[string, string, string]> = [
      ['Cropped denim jacket', 'denim', 'jacket'],
      ['Ultra low-rise jeans', 'jeans', 'jeans'],
      ['Barrel jeans', 'jeans', 'jeans'],
      ['Джинсы-бочки', 'jeans', 'jeans'],
      ['Palazzo trousers', 'trousers', 'trousers'],
      ['Double-breasted blazer', 'blazers_suits', 'jacket'],
      ['Cropped puffer', 'jackets_outerwear', 'jacket'],
      ['Trench coat', 'jackets_outerwear', 'coat'],
      ['Off-shoulder top', 'tshirts_tops', 'tshirt'],
      ['Corset top', 'tshirts_tops', 'tshirt'],
      ['Shirt with bishop sleeves', 'shirts_blouses', 'shirt'],
      ['Cable-knit sweater', 'sweaters_knitwear', 'hoodie'],
      ['Zip-up hoodie', 'hoodies_sweatshirts', 'hoodie'],
      ['Bubble skirt', 'skirts', 'skirt'],
      ['Mermaid dress', 'dresses', 'dress'],
      ['Bermuda shorts', 'shorts', 'trousers'],
      ['Wide-leg jumpsuit', 'jumpsuits', 'trousers'],
      ['Yoga leggings', 'sportswear', 'trousers'],
      ['Bodysuit', 'undergarments', 'tshirt'],
      ['One-piece swimsuit', 'swimwear', 'tshirt'],
      ['Kimono', 'traditional', 'coat'],
      ['Abaya', 'traditional', 'dress'],
      ['камзол', 'traditional', 'jacket'],
    ];

    for (const [prompt, expectedCat, expectedBase] of cases) {
      const hit = findGarmentStyleByPrompt(prompt);
      expect(hit, `expected catalog match for "${prompt}"`).toBeDefined();
      expect(hit?.categoryId).toBe(expectedCat);
      expect(hit?.baseType).toBe(expectedBase);
    }
  });

  it('preserves explicit color/rise overrides over catalog style defaults', () => {
    const parsed = interpretDesignPrompt('бордовый пуховик укороченный', 'tshirt');
    expect(parsed.garmentType).toBe('jacket');
    expect(parsed.colorFamily).toBe('burgundy');
    expect(parsed.detailsPatch.length).toBe('cropped');
    expect(parsed.detailsPatch.surfaceFinish).toBe('quilted');

    const jeans = interpretDesignPrompt('чёрные barrel jeans на ультранизкой посадке', 'tshirt');
    expect(jeans.garmentType).toBe('jeans');
    expect(jeans.colorFamily).toBe('black');
    expect(jeans.detailsPatch.waistRise).toBe('ultra_low');
    expect(jeans.detailsPatch.legStyle).toBe('barrel');
  });
});

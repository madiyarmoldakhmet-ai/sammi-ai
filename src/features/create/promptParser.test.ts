import { describe, expect, it } from 'vitest';
import { SEED_FABRICS } from '@/features/platform/platformData';
import { interpretDesignPrompt, pickMatchingFabric } from './promptParser';

describe('interpretDesignPrompt', () => {
  it('detects garment, purple color family, cotton fabric, zipper, pockets, and quoted print text', () => {
    const res = interpretDesignPrompt(
      'Объёмное пурпурное худи оверсайз из плотного хлопка с металлической молнией, карманом кенгуру и надписью «SAMMI 01»',
      'tshirt',
    );
    expect(res.garmentType).toBe('hoodie');
    expect(res.colorFamily).toBe('purple');
    expect(res.materialType).toBe('Хлопок');
    expect(res.detailsPatch.fit).toBe('oversized');
    expect(res.detailsPatch.zipper).toBe('front_full');
    expect(res.detailsPatch.pockets).toBe('kangaroo');
    expect(res.detailsPatch.printText).toBe('SAMMI 01');

    const fabric = pickMatchingFabric(SEED_FABRICS, res.colorFamily, res.materialType);
    expect(fabric?.colorFamily).toBe('purple');
    expect(fabric?.materialType).toBe('Хлопок');
  });

  it('detects wool coat with lapels and concealed buttons', () => {
    const res = interpretDesignPrompt('Длинное чёрное шерстяное пальто с лацканами и скрытыми пуговицами', 'hoodie');
    expect(res.garmentType).toBe('coat');
    expect(res.colorFamily).toBe('black');
    expect(res.materialType).toBe('Шерсть');
    expect(res.detailsPatch.collar).toBe('lapel');
    expect(res.detailsPatch.buttons).toBe('concealed');
    expect(res.detailsPatch.length).toBe('elongated');
  });

  it('falls back cleanly on short abstract prompt', () => {
    const res = interpretDesignPrompt('чистый минимализм', 'dress');
    expect(res.garmentType).toBeUndefined();
    expect(res.styleNotes.length).toBeGreaterThan(0);
  });
});

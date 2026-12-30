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

  it('shortens skirt on comparative "короче" and steps down further on repeated "ещё короче"', () => {
    const first = interpretDesignPrompt('сделай юбку короче', 'skirt', { length: 'midi', lengthAdjustCm: 0 });
    expect(first.detailsPatch.length).toBe('cropped');
    expect(first.detailsPatch.lengthAdjustCm).toBe(0);

    const second = interpretDesignPrompt('сделай короче', 'skirt', { length: 'cropped', lengthAdjustCm: 0 });
    expect(second.detailsPatch.length).toBe('cropped');
    expect(second.detailsPatch.lengthAdjustCm).toBe(-6);

    const ultra = interpretDesignPrompt('ещё короче мини', 'skirt', { length: 'cropped', lengthAdjustCm: -6 });
    expect(ultra.detailsPatch.length).toBe('cropped');
    expect(ultra.detailsPatch.lengthAdjustCm).toBe(-14);
  });

  it('detects rhinestones, floral fabric print, and defaults jeans to blue denim', () => {
    const rhine = interpretDesignPrompt('черное платье со стразами', 'coat');
    expect(rhine.garmentType).toBe('dress');
    expect(rhine.detailsPatch.pattern).toBe('rhinestones');

    const floral = interpretDesignPrompt('юбка ткань цветов', 'coat');
    expect(floral.garmentType).toBe('skirt');
    expect(floral.detailsPatch.pattern).toBe('floral');

    const jeans = interpretDesignPrompt('сделай джинсы', 'coat');
    expect(jeans.garmentType).toBe('jeans');
    expect(jeans.materialType).toBe('Деним');
    expect(jeans.colorFamily).toBe('blue');

    const laceDress = interpretDesignPrompt('бордовое платье с кружевами внизу, на рукавах и около ключиц', 'coat');
    expect(laceDress.garmentType).toBe('dress');
    expect(laceDress.colorFamily).toBe('burgundy');
    expect(laceDress.detailsPatch.laceZones).toEqual(['hem', 'sleeves', 'neckline']);

    const wideSkirtDress = interpretDesignPrompt(
      'Создай бордовое платье с длинными объёмными рукавами, приталенной талией и широкой юбкой',
      'tshirt',
    );
    expect(wideSkirtDress.garmentType).toBe('dress');
    expect(wideSkirtDress.colorFamily).toBe('burgundy');
  });

  it('handles Russian color typos (темро сини, бардовый) and low/high waist rise', () => {
    const navyJeans = interpretDesignPrompt('темро сини джинсы на низкой посадке', 'coat');
    expect(navyJeans.garmentType).toBe('jeans');
    expect(navyJeans.colorFamily).toBe('navy');
    expect(navyJeans.detailsPatch.waistRise).toBe('low');

    const burgundySkirt = interpretDesignPrompt('бардовый юбка с высокой посадкой', 'coat');
    expect(burgundySkirt.garmentType).toBe('skirt');
    expect(burgundySkirt.colorFamily).toBe('burgundy');
    expect(burgundySkirt.detailsPatch.waistRise).toBe('high');

    const flareJeans = interpretDesignPrompt('джинсы клеш на низкой посадке', 'tshirt');
    expect(flareJeans.garmentType).toBe('jeans');
    expect(flareJeans.detailsPatch.legStyle).toBe('flare');
    expect(flareJeans.detailsPatch.waistRise).toBe('low');

    const croppedDenimWrap = interpretDesignPrompt('джинсовая накидка короткая', 'tshirt');
    expect(croppedDenimWrap.garmentType).toBe('jacket');
    expect(croppedDenimWrap.materialType).toBe('Деним');
    expect(croppedDenimWrap.colorFamily).toBe('blue');
    expect(croppedDenimWrap.detailsPatch.length).toBe('cropped');

    // Black fitted blazer with gold buttons must stay BLACK (never hijacked to yellow by "золотыми пуговицами"!)
    const blackBlazer = interpretDesignPrompt('черный приталенный пиджак с золотыми пуговицами', 'tshirt');
    expect(blackBlazer.garmentType).toBe('jacket');
    expect(blackBlazer.colorFamily).toBe('black');
    expect(blackBlazer.materialType).toBe('Шерсть');
    expect(blackBlazer.detailsPatch.collar).toBe('lapel');
    expect(blackBlazer.detailsPatch.buttons).toBe('metal');
    expect(blackBlazer.detailsPatch.fit).toBe('slim');

    // Beige palazzo wide trousers (must resolve to beige, never red from "палаццо"!)
    const palazzo = interpretDesignPrompt('бежевые широкие брюки палаццо с высокой посадкой', 'tshirt');
    expect(palazzo.garmentType).toBe('trousers');
    expect(palazzo.colorFamily).toBe('beige');
    expect(palazzo.detailsPatch.legStyle).toBe('wide');
    expect(palazzo.detailsPatch.waistRise).toBe('high');

    // Sweater with kitten graphic in bottom-left corner (must NOT turn "кошка" into text printText!)
    const catSweater = interpretDesignPrompt('сделай свитер в углу кошка нарисована в левом нижнем углу', 'tshirt');
    expect(catSweater.garmentType).toBe('hoodie');
    expect(catSweater.detailsPatch.hood).toBe(false);
    expect(catSweater.detailsPatch.pockets).toBe('none');
    expect(catSweater.detailsPatch.collar).toBe('crew');
    expect(catSweater.detailsPatch.graphicPlacement).toBe('bottom_left');
    expect(catSweater.detailsPatch.printText).toBeUndefined();

    // Full lace dress with typos ("кпужевное плате"), cuff lace ("на конце рукава кружево"), and wrap skort ("шотры юбка ... на пугрвке")
    const fullLace = interpretDesignPrompt('кпужевное плате с узорами', 'tshirt');
    expect(fullLace.garmentType).toBe('dress');
    expect(fullLace.detailsPatch.surfaceFinish).toBe('lace');
    expect(fullLace.detailsPatch.laceZones).toEqual(['neckline', 'hem', 'sleeves']);
    expect(fullLace.detailsPatch.pattern).toBe('geometric');

    const cuffLace = interpretDesignPrompt('на конце рукава кружево', 'dress', { sleeves: 'sleeveless' });
    expect(cuffLace.detailsPatch.laceZones).toEqual(['sleeves']);
    expect(cuffLace.detailsPatch.sleeves).toBe('long');

    const wrapSkort = interpretDesignPrompt(
      'это шотры юбка то есть шорты которые прямые смотрят и впереди ткань которая держиться на пугрвке',
      'skirt',
    );
    expect(wrapSkort.garmentType).toBe('skirt');
    expect(wrapSkort.detailsPatch.skirtSilhouette).toBe('skort');
    expect(wrapSkort.detailsPatch.styleName).toBe('Wrap skort');
    expect(wrapSkort.detailsPatch.buttons).not.toBe('none');

    // Unquoted print text on oversized hoodie
    const hoodieSammi = interpretDesignPrompt('объемное белое худи оверсайз с капюшоном и надписью SAMMI', 'tshirt');
    expect(hoodieSammi.garmentType).toBe('hoodie');
    expect(hoodieSammi.colorFamily).toBe('milk');
    expect(hoodieSammi.detailsPatch.fit).toBe('oversized');
    expect(hoodieSammi.detailsPatch.printText).toBe('SAMMI');
  });
});

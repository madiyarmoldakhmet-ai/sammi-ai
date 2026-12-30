import { describe, expect, it } from 'vitest';
import type { CreateGarmentDetails } from '@/features/platform/types';
import {
  CONSTRUCTIVE_ELEMENT_CATALOG,
  CONSTRUCTIVE_GROUPS,
  applyConstructiveElement,
  getConstructiveElementsByGroup,
  parseConstructiveElementsFromPrompt,
  summarizeConstructionEn,
} from './constructiveElements';
import { DEFAULT_GARMENT_DETAILS, interpretDesignPrompt } from './promptParser';
import { buildEditorialRenderPrompt, RenderRequestSchema } from '../../../api/_lib/imageRenderProvider';

describe('Section 18 — 10-Group Constructive Elements Database & Combinatorial Engine', () => {
  it('satisfies every minimum group count across all 10 constructive element groups (223 unique elements)', () => {
    expect(CONSTRUCTIVE_GROUPS).toHaveLength(10);

    const expectedMinimums: Record<string, number> = {
      collar: 30,
      sleeve: 25,
      cuff: 15,
      neckline: 20,
      pocket: 20,
      closure: 15,
      waistband: 15,
      hem: 20,
      slit: 10,
      decorative: 30,
    };

    const uniqueIds = new Set<string>();
    for (const grp of CONSTRUCTIVE_GROUPS) {
      const items = getConstructiveElementsByGroup(grp.id);
      expect(items.length, `group ${grp.id} must meet minimum ${expectedMinimums[grp.id]}`).toBeGreaterThanOrEqual(
        expectedMinimums[grp.id]!,
      );
      for (const el of items) {
        expect(uniqueIds.has(el.id), `duplicate constructive id: ${el.id}`).toBe(false);
        uniqueIds.add(el.id);
        expect(el.en.length).toBeGreaterThan(2);
        expect(el.ru.length).toBeGreaterThan(2);
        expect(el.renderPromptEn.length).toBeGreaterThan(4);
      }
    }

    expect(CONSTRUCTIVE_ELEMENT_CATALOG.length).toBe(223);
    expect(uniqueIds.size).toBe(223);
  });

  it('resolves ALL 6 orthogonal Jeans combinations cleanly in both English and Russian', () => {
    const jeansCombos: Array<[string, string, string, string]> = [
      ['Low-rise flared jeans', 'джинсы клеш на низкой посадке', 'low', 'flare'],
      ['Low-rise straight jeans', 'прямые джинсы с низкой посадкой', 'low', 'straight'],
      ['High-rise wide-leg jeans', 'широкие джинсы с высокой посадкой', 'high', 'wide'],
      ['Mid-rise baggy jeans', 'джинсы багги со средней посадкой', 'mid', 'baggy'],
      ['Low-rise bootcut jeans', 'джинсы буткат на низкой посадке', 'low', 'bootcut'],
      ['High-rise barrel jeans', 'джинсы-бочки с высокой посадкой', 'high', 'barrel'],
    ];

    for (const [enPrompt, ruPrompt, expectedRise, expectedLeg] of jeansCombos) {
      const en = interpretDesignPrompt(enPrompt, 'tshirt');
      expect(en.garmentType, `EN type for "${enPrompt}"`).toBe('jeans');
      expect(en.detailsPatch.waistRise, `EN rise for "${enPrompt}"`).toBe(expectedRise);
      expect(en.detailsPatch.legStyle, `EN leg for "${enPrompt}"`).toBe(expectedLeg);

      const ru = interpretDesignPrompt(ruPrompt, 'tshirt');
      expect(ru.garmentType, `RU type for "${ruPrompt}"`).toBe('jeans');
      expect(ru.detailsPatch.waistRise, `RU rise for "${ruPrompt}"`).toBe(expectedRise);
      expect(ru.detailsPatch.legStyle, `RU leg for "${ruPrompt}"`).toBe(expectedLeg);
    }
  });

  it('resolves ALL 5 orthogonal Blazer combinations cleanly in both English and Russian', () => {
    // 1. Cropped + Oversized
    const croppedOversizedEn = interpretDesignPrompt('Cropped oversized blazer', 'tshirt');
    expect(croppedOversizedEn.garmentType).toBe('jacket');
    expect(croppedOversizedEn.detailsPatch.length).toBe('cropped');
    expect(croppedOversizedEn.detailsPatch.fit).toBe('oversized');
    expect(croppedOversizedEn.detailsPatch.collar).toBe('lapel');

    const croppedOversizedRu = interpretDesignPrompt('укороченный оверсайз пиджак', 'tshirt');
    expect(croppedOversizedRu.garmentType).toBe('jacket');
    expect(croppedOversizedRu.detailsPatch.length).toBe('cropped');
    expect(croppedOversizedRu.detailsPatch.fit).toBe('oversized');

    // 2. Fitted + Single-breasted
    const fittedSingleEn = interpretDesignPrompt('Fitted single-breasted blazer', 'tshirt');
    expect(fittedSingleEn.garmentType).toBe('jacket');
    expect(fittedSingleEn.detailsPatch.fit).toBe('slim');
    expect(fittedSingleEn.detailsPatch.doubleBreasted).toBe(false);
    expect(fittedSingleEn.detailsPatch.collar).toBe('lapel');

    const fittedSingleRu = interpretDesignPrompt('приталенный однобортный пиджак', 'tshirt');
    expect(fittedSingleRu.garmentType).toBe('jacket');
    expect(fittedSingleRu.detailsPatch.fit).toBe('slim');
    expect(fittedSingleRu.detailsPatch.doubleBreasted).toBe(false);

    // 3. Boxy + Double-breasted
    const boxyDoubleEn = interpretDesignPrompt('Boxy double-breasted blazer', 'tshirt');
    expect(boxyDoubleEn.garmentType).toBe('jacket');
    expect(boxyDoubleEn.detailsPatch.fit).toBe('oversized');
    expect(boxyDoubleEn.detailsPatch.doubleBreasted).toBe(true);
    expect(boxyDoubleEn.detailsPatch.collar).toBe('lapel');

    const boxyDoubleRu = interpretDesignPrompt('двубортный пиджак бокси', 'tshirt');
    expect(boxyDoubleRu.garmentType).toBe('jacket');
    expect(boxyDoubleRu.detailsPatch.fit).toBe('oversized');
    expect(boxyDoubleRu.detailsPatch.doubleBreasted).toBe(true);

    // 4. Cropped + Collarless (MUST NOT clobber collar back to lapel!)
    const croppedCollarlessEn = interpretDesignPrompt('Cropped collarless blazer', 'tshirt');
    expect(croppedCollarlessEn.garmentType).toBe('jacket');
    expect(croppedCollarlessEn.detailsPatch.length).toBe('cropped');
    expect(croppedCollarlessEn.detailsPatch.neckline).toBe('collarless');
    expect(croppedCollarlessEn.detailsPatch.collar).toBe('crew');

    const croppedCollarlessRu = interpretDesignPrompt('укороченный пиджак без воротника', 'tshirt');
    expect(croppedCollarlessRu.garmentType).toBe('jacket');
    expect(croppedCollarlessRu.detailsPatch.length).toBe('cropped');
    expect(croppedCollarlessRu.detailsPatch.neckline).toBe('collarless');
    expect(croppedCollarlessRu.detailsPatch.collar).toBe('crew');

    // 5. Longline + Belted
    const longlineBeltedEn = interpretDesignPrompt('Longline belted blazer', 'tshirt');
    expect(longlineBeltedEn.garmentType).toBe('jacket');
    expect(longlineBeltedEn.detailsPatch.length).toBe('elongated');
    expect(longlineBeltedEn.detailsPatch.belted).toBe(true);
    expect(longlineBeltedEn.detailsPatch.collar).toBe('lapel');

    const longlineBeltedRu = interpretDesignPrompt('удлинённый пиджак с поясом', 'tshirt');
    expect(longlineBeltedRu.garmentType).toBe('jacket');
    expect(longlineBeltedRu.detailsPatch.length).toBe('elongated');
    expect(longlineBeltedRu.detailsPatch.belted).toBe(true);
  });

  it('stacks constructive elements orthogonally across ALL 10 groups and compiles them into FLUX render prompts', () => {
    let details: CreateGarmentDetails = { ...DEFAULT_GARMENT_DETAILS.jacket, garmentForm: 'blazer' };
    const picks = CONSTRUCTIVE_GROUPS.map((g) => getConstructiveElementsByGroup(g.id)[1]!);

    for (const el of picks) {
      const patch = applyConstructiveElement(details, el);
      details = { ...details, ...patch };
    }

    expect(details.construction?.collarType).toBe(picks[0]!.id);
    expect(details.construction?.sleeveType).toBe(picks[1]!.id);
    expect(details.construction?.cuffType).toBe(picks[2]!.id);
    expect(details.construction?.necklineType).toBe(picks[3]!.id);
    expect(details.construction?.pocketType).toBe(picks[4]!.id);
    expect(details.construction?.closureType).toBe(picks[5]!.id);
    expect(details.construction?.waistbandType).toBe(picks[6]!.id);
    expect(details.construction?.hemType).toBe(picks[7]!.id);
    expect(details.construction?.slitType).toBe(picks[8]!.id);
    expect(details.construction?.decorativeTypes).toContain(picks[9]!.id);

    const summary = summarizeConstructionEn(details.construction);
    expect(summary.length).toBe(10);

    // Validate full server RenderRequestSchema & editorial FLUX prompt synthesis
    const parsedReq = RenderRequestSchema.parse({
      garmentType: 'jacket',
      fabricName: 'Костюмная шерсть Graphite',
      fabricHex: '#2C2E35',
      fabricShade: 'Графит',
      fabricMaterial: 'Шерсть',
      details: {
        ...details,
        styleName: 'Boxy blazer',
        doubleBreasted: true,
        belted: true,
      },
      bodyType: 'female',
      heightCm: 170,
      weightKg: 55,
      angle: 'front',
    });

    const fluxPrompt = buildEditorialRenderPrompt(parsedReq);
    expect(fluxPrompt.toLowerCase()).toContain('double-breasted');
    expect(fluxPrompt.toLowerCase()).toContain('waist belt');
    expect(fluxPrompt.toLowerCase()).toContain('peak lapel');
  });

  it('extracts multi-group constructive elements from natural RU/EN design prompts', () => {
    const ruHits = parseConstructiveElementsFromPrompt(
      'пиджак с воротником мандарин, рукавами епископа, карманами карго и высоким разрезом сбоку',
    );
    const groups = new Set(ruHits.map((h) => h.groupId));
    expect(groups.has('collar')).toBe(true);
    expect(groups.has('sleeve')).toBe(true);
    expect(groups.has('pocket')).toBe(true);
    expect(groups.has('slit')).toBe(true);

    const parsed = interpretDesignPrompt(
      'черный пиджак без воротника укороченный с французскими манжетами и жемчугом',
      'tshirt',
    );
    expect(parsed.garmentType).toBe('jacket');
    expect(parsed.detailsPatch.length).toBe('cropped');
    expect(parsed.detailsPatch.neckline).toBe('collarless');
    expect(parsed.detailsPatch.collar).toBe('crew');
    expect(parsed.detailsPatch.construction?.collarType).toBe('collar__collarless_clean_edge');
  });
});

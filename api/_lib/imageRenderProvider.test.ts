import { describe, expect, it } from 'vitest';
import {
  buildEditorialRenderPrompt,
  computeDesignSeed,
  inferProviderFromKey,
  RenderRequestSchema,
} from './imageRenderProvider.js';

describe('imageRenderProvider', () => {
  it('builds a concise English headless studio prompt for cropped denim jacket with placed bow and button', () => {
    const parsed = RenderRequestSchema.parse({
      garmentType: 'jacket',
      fabricName: 'Японский селвидж-деним Raw Indigo',
      fabricHex: '#2B4C7E',
      fabricShade: 'Индиго',
      fabricMaterial: 'Деним',
      details: {
        pockets: 'patch',
        buttons: 'metal',
        zipper: 'none',
        collar: 'classic',
        sleeves: 'long',
        cuffs: 'buttoned',
        hood: false,
        length: 'cropped',
        fit: 'slim',
        pattern: 'solid',
        printText: '',
      },
      bodyType: 'female',
      heightCm: 168,
      weightKg: 54,
      angle: 'front',
      placedDetails: [
        { kind: 'bow_ribbon', label: 'Бант классический', zone: 'front center chest', colorHex: '#18181B' },
        { kind: 'button_classic', label: 'Круглая', zone: 'front center lower waistband hem', colorHex: '#D4AF37' },
      ],
    });

    const prompt = buildEditorialRenderPrompt(parsed);
    expect(prompt).toContain('cropped');
    expect(prompt).toContain('denim jean trucker jacket');
    expect(prompt).toContain('satin ribbon bow');
    expect(prompt).toContain('round classic button');
    expect(prompt).toContain('168cm');
    expect(prompt).not.toContain('Деним');
    expect(prompt.toLowerCase()).not.toContain('no head');
    expect(prompt.toLowerCase()).not.toContain('no face');

    // Deterministic seed is identical across all 4 angles of the same garment
    const backParsed = RenderRequestSchema.parse({ ...parsed, angle: 'back' });
    expect(computeDesignSeed(parsed)).toBe(computeDesignSeed(backParsed));
  });

  it('builds accurate flare low-rise jeans prompt', () => {
    const parsed = RenderRequestSchema.parse({
      garmentType: 'jeans',
      fabricName: 'Деним Индиго',
      fabricHex: '#2B4C7E',
      fabricShade: 'Индиго',
      fabricMaterial: 'Деним',
      details: {
        pockets: 'patch',
        buttons: 'metal',
        zipper: 'front_full',
        collar: 'crew',
        sleeves: 'sleeveless',
        cuffs: 'raw',
        hood: false,
        length: 'regular',
        waistRise: 'low',
        legStyle: 'flare',
        fit: 'slim',
        pattern: 'solid',
        printText: '',
      },
      bodyType: 'female',
      heightCm: 168,
      weightKg: 54,
      angle: 'front',
    });

    const prompt = buildEditorialRenderPrompt(parsed);
    expect(prompt).toContain('ultra low-rise');
    expect(prompt).toContain('bell-bottom flare jeans');
  });

  it('infers provider from API key prefix cleanly', () => {
    expect(inferProviderFromKey('hf_abc123')).toBe('huggingface');
    expect(inferProviderFromKey('AIzaSyTestKey')).toBe('gemini');
    expect(inferProviderFromKey('AQ.Ab8RN6Test')).toBe('gemini');
    expect(inferProviderFromKey('fal_key_123')).toBe('fal');
    expect(inferProviderFromKey('custom', 'huggingface')).toBe('huggingface');
  });
});

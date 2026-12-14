import { describe, expect, it } from 'vitest';
import {
  buildEditorialRenderPrompt,
  inferProviderFromKey,
  RenderRequestSchema,
} from './imageRenderProvider.js';

describe('imageRenderProvider', () => {
  it('builds a detailed photorealistic fashion studio prompt matching fabric, details, body, and angle', () => {
    const parsed = RenderRequestSchema.parse({
      garmentType: 'tshirt',
      fabricName: 'Хлопок-интерлок Amethyst',
      fabricHex: '#7C3AED',
      fabricShade: 'Аметист',
      fabricMaterial: 'Хлопок',
      fabricComposition: '100% органический хлопок',
      details: {
        pockets: 'none',
        buttons: 'none',
        zipper: 'none',
        collar: 'crew',
        sleeves: 'short',
        cuffs: 'none',
        hood: false,
        length: 'regular',
        fit: 'oversized',
        pattern: 'solid',
        printText: 'SAMMI',
      },
      bodyType: 'female',
      heightCm: 170,
      weightKg: 55,
      angle: 'front',
    });

    const prompt = buildEditorialRenderPrompt(parsed);
    expect(prompt).toContain('tailored t-shirt');
    expect(prompt).toContain('#7C3AED');
    expect(prompt).toContain('oversized fit');
    expect(prompt).toContain('SAMMI');
    expect(prompt).toContain('170 cm');
    expect(prompt).toContain('front full-body view');
  });

  it('infers provider from API key prefix cleanly', () => {
    expect(inferProviderFromKey('hf_abc123')).toBe('huggingface');
    expect(inferProviderFromKey('AIzaSyTestKey')).toBe('gemini');
    expect(inferProviderFromKey('AQ.Ab8RN6Test')).toBe('gemini');
    expect(inferProviderFromKey('fal_key_123')).toBe('fal');
    expect(inferProviderFromKey('custom', 'huggingface')).toBe('huggingface');
  });
});

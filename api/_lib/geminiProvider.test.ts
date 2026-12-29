import { describe, expect, it } from 'vitest';
import {
  CreateChatRequestSchema,
  GeminiDesignResponseSchema,
  extractJsonObject,
  parseImageDataUrl,
  readGeminiConfig,
} from './geminiProvider';

describe('Gemini multimodal AI provider', () => {
  it('returns null when GEMINI_API_KEY is missing', () => {
    expect(readGeminiConfig({})).toBeNull();
  });

  it('reads key and defaults model to gemini-2.5-flash-lite', () => {
    const cfg = readGeminiConfig({ GEMINI_API_KEY: 'AIza-test-key' });
    expect(cfg?.apiKey).toBe('AIza-test-key');
    expect(cfg?.model).toBe('gemini-2.5-flash-lite');
  });

  it('parses valid base64 image data URLs and rejects invalid ones', () => {
    const parsed = parseImageDataUrl('data:image/jpeg;base64,AAAA');
    expect(parsed).toEqual({ mimeType: 'image/jpeg', base64: 'AAAA' });
    expect(parseImageDataUrl('data:text/plain;base64,AAAA')).toBeNull();
    expect(parseImageDataUrl('https://example.com/photo.jpg')).toBeNull();
  });

  it('extracts JSON from markdown-fenced Gemini output and validates schema', () => {
    const raw = '```json\n{"reply":"Готово!","garmentType":"coat","colorFamily":"purple","materialType":"Шерсть","detailsPatch":{"pockets":"patch","fit":"oversized"},"styleNotes":["Длинное пальто"]}\n```';
    const obj = extractJsonObject(raw);
    const parsed = GeminiDesignResponseSchema.safeParse(obj);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.garmentType).toBe('coat');
      expect(parsed.data.detailsPatch.pockets).toBe('patch');
    }
  });

  it('validates CreateChatRequestSchema', () => {
    expect(
      CreateChatRequestSchema.safeParse({
        message: 'Хочу фиолетовое пальто',
        currentGarment: 'coat',
      }).success,
    ).toBe(true);
    expect(
      CreateChatRequestSchema.safeParse({
        message: 'x',
        currentGarment: 'spaceship',
      }).success,
    ).toBe(false);
  });
});

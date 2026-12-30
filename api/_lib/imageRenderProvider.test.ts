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

  it('renders tailored blazer with gold buttons, lace midi dress, oversized SAMMI hoodie, plaid mini skirt, and hides front-only details on back view', () => {
    const blazer = RenderRequestSchema.parse({
      garmentType: 'jacket',
      fabricName: 'Костюмная шерсть Noir',
      fabricHex: '#18181B',
      fabricShade: 'Чёрный',
      fabricMaterial: 'Полиэстер',
      details: {
        pockets: 'welt', buttons: 'metal', zipper: 'none', collar: 'lapel',
        sleeves: 'long', cuffs: 'buttoned', hood: false, length: 'regular',
        fit: 'slim', pattern: 'solid', printText: '',
      },
      bodyType: 'female', heightCm: 168, weightKg: 54, angle: 'front',
      userPrompt: 'черный приталенный пиджак с золотыми пуговицами',
    });
    const blazerFront = buildEditorialRenderPrompt(blazer);
    expect(blazerFront).toContain('blazer suit jacket with crisp notched lapels');
    expect(blazerFront).toContain('polished gold metal buttons');
    expect(blazerFront).not.toContain('casual jacket');

    const blazerBack = buildEditorialRenderPrompt({ ...blazer, angle: 'back' });
    expect(blazerBack).not.toContain('buttons down the front');

    const laceDress = RenderRequestSchema.parse({
      garmentType: 'dress',
      fabricName: 'Шёлк Бордо',
      fabricHex: '#5B1A2B',
      fabricShade: 'Бордо',
      fabricMaterial: 'Шёлк',
      details: {
        pockets: 'none', buttons: 'none', zipper: 'hidden_side', collar: 'v_neck',
        sleeves: 'long', cuffs: 'none', hood: false, length: 'midi',
        fit: 'slim', pattern: 'solid', printText: '', laceZones: ['hem', 'sleeves'],
      },
      bodyType: 'female', heightCm: 168, weightKg: 54, angle: 'front',
    });
    const dressPrompt = buildEditorialRenderPrompt(laceDress);
    expect(dressPrompt).toContain('midi');
    expect(dressPrompt).toContain('with long sleeves');
    expect(dressPrompt).toContain('lace trim along the bottom hem');
    expect(dressPrompt).toContain('lace trim on the sleeve cuffs');
    expect(dressPrompt).toContain('collarbone down to the ankle hem');

    const hoodie = RenderRequestSchema.parse({
      garmentType: 'hoodie',
      fabricName: 'Футер Молочный',
      fabricHex: '#F7F5F0',
      fabricShade: 'Молочный',
      fabricMaterial: 'Хлопок',
      details: {
        pockets: 'kangaroo', buttons: 'none', zipper: 'none', collar: 'hood',
        sleeves: 'long', cuffs: 'ribbed', hood: true, length: 'regular',
        fit: 'oversized', pattern: 'solid', printText: 'SAMMI',
      },
      bodyType: 'female', heightCm: 168, weightKg: 54, angle: 'front',
    });
    expect(buildEditorialRenderPrompt(hoodie)).toContain('oversized boxy');
    expect(buildEditorialRenderPrompt(hoodie)).toContain('"SAMMI"');
    expect(buildEditorialRenderPrompt({ ...hoodie, angle: 'back' })).not.toContain('"SAMMI"');

    // Hoodless crewneck sweater with uploaded kitten graphic in bottom-left corner
    const catSweater = RenderRequestSchema.parse({
      garmentType: 'hoodie',
      fabricName: 'Футер Молочный',
      fabricHex: '#F7F5F0',
      fabricShade: 'Молочный',
      fabricMaterial: 'Хлопок',
      details: {
        pockets: 'none', buttons: 'none', zipper: 'none', collar: 'crew',
        sleeves: 'long', cuffs: 'ribbed', hood: false, length: 'regular',
        fit: 'relaxed', pattern: 'solid', printText: '',
        graphicPlacement: 'bottom_left',
        graphicDescription: 'cute illustrated sitting kitten',
      },
      bodyType: 'female', heightCm: 168, weightKg: 54, angle: 'front',
    });
    const sweaterFront = buildEditorialRenderPrompt(catSweater);
    expect(sweaterFront).toContain('knitted crewneck pullover sweater (no hood)');
    expect(sweaterFront).toContain('cute illustrated sitting kitten');
    expect(sweaterFront).toContain('lower-left front corner of the cream beige sweater fabric');
    expect(sweaterFront).toContain('zero prints, zero graphics, zero logos on the shorts');
    expect(buildEditorialRenderPrompt({ ...catSweater, angle: 'back' })).not.toContain('cute illustrated sitting kitten');
  });

  it('aggregates multiple placed buttons cleanly, deduplicates colors, suppresses generic default buttons, and preserves ALL placed bows/pockets/brooches in CLIP-77 window', () => {
    const parsed = RenderRequestSchema.parse({
      garmentType: 'jacket',
      fabricName: 'Индиго деним',
      fabricHex: '#314C7A',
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
        fit: 'regular',
        pattern: 'solid',
        printText: '',
        styleName: 'Cropped denim jacket',
      },
      placedDetails: [
        { kind: 'button_pearl', label: 'Жемчуг', zone: 'front center upper chest', colorHex: '#FFFDF8' },
        { kind: 'button_pearl', label: 'Жемчуг', zone: 'front center chest', colorHex: '#FFFDF8' },
        { kind: 'button_pearl', label: 'Жемчуг', zone: 'front center waist', colorHex: '#FFFDF8' },
        { kind: 'bow_ribbon', label: 'Атласный бант', zone: 'front left upper chest', colorHex: '#E11D48' },
        { kind: 'pocket_heart', label: 'Карман-сердце', zone: 'front right waist', colorHex: '#E11D48' },
        { kind: 'flower_rosette', label: 'Роза', zone: 'front right upper chest', colorHex: '#DC2626' },
      ],
      bodyType: 'female',
      heightCm: 168,
      weightKg: 54,
      angle: 'front',
    });

    const prompt = buildEditorialRenderPrompt(parsed);
    // 3 pearl buttons collapsed into ONE crisp vertical phrase (no duplicate "cream beige luminous white"!)
    expect(prompt).toContain('3 prominent luminous white pearl buttons sewn vertically down the front');
    expect(prompt).not.toContain('cream beige luminous white');
    // Conflicting default metal buttons suppressed because user placed custom pearl buttons
    expect(prompt).not.toContain('polished silver metal buttons down the front');
    // Bow, heart pocket, AND 3D rose rosette ALL preserved cleanly without truncation!
    expect(prompt).toContain('crimson red satin ribbon bow');
    expect(prompt).toContain('crimson red large stitched heart-shaped patch pocket');
    expect(prompt).toContain('crimson red large 3D sculptural fabric rose rosette brooch');
    // Back angle cleanly excludes front-only placed details
    const backPrompt = buildEditorialRenderPrompt({ ...parsed, angle: 'back' });
    expect(backPrompt).not.toContain('pearl buttons');
    expect(backPrompt).not.toContain('heart-shaped patch pocket');

    // Strict 90° Right & 270° Left side profiles MUST NEVER leak front-center buttons/pockets (prevents FLUX twisting side profiles back to front view!)
    const rightPrompt = buildEditorialRenderPrompt({ ...parsed, angle: 'right' });
    const leftPrompt = buildEditorialRenderPrompt({ ...parsed, angle: 'left' });
    expect(rightPrompt).toContain('strict 90-degree side profile view');
    expect(rightPrompt).not.toContain('pearl buttons');
    expect(rightPrompt).not.toContain('heart-shaped patch pocket');
    expect(rightPrompt).not.toContain('buttons down the front');
    expect(leftPrompt).toContain('strict 90-degree side profile view');
    expect(leftPrompt).not.toContain('pearl buttons');
    expect(leftPrompt).not.toContain('heart-shaped patch pocket');
    expect(leftPrompt).not.toContain('buttons down the front');

    // Natural top-edge neck continuity framing (never floating severed neck stump, never "no head"/"no face")
    expect(prompt).toContain('top border');
    expect(prompt.toLowerCase()).not.toContain('no head');
    expect(prompt.toLowerCase()).not.toContain('no face');

    // Image-guided FLUX.2 prompt must NEVER contain "mannequin" or "plastic" (prevents white plastic dummy leak!)
    const guidedPrompt = buildEditorialRenderPrompt({
      ...parsed,
      garmentSnapshotDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
    });
    expect(guidedPrompt.toLowerCase()).not.toContain('mannequin');
    expect(guidedPrompt.toLowerCase()).not.toContain('plastic');
    expect(guidedPrompt).toContain('REAL LIVING HUMAN MODEL');

    // Wrap skort renders straight wrap skirt panel in front and tailored straight shorts in back!
    const skortBase = RenderRequestSchema.parse({
      garmentType: 'skirt',
      fabricName: 'Тяжёлый хлопок Carbon Heavy',
      fabricHex: '#18181B',
      fabricShade: 'Чёрный',
      fabricMaterial: 'Хлопок',
      details: {
        pockets: 'none', buttons: 'minimal', zipper: 'hidden_side', collar: 'crew',
        sleeves: 'sleeveless', cuffs: 'none', hood: false, length: 'cropped',
        skirtSilhouette: 'skort', styleName: 'Wrap skort',
        fit: 'regular', pattern: 'solid', printText: '',
      },
      bodyType: 'female', heightCm: 168, weightKg: 54, angle: 'front',
    });
    expect(buildEditorialRenderPrompt(skortBase)).toContain('front wrap skirt panel');
    expect(buildEditorialRenderPrompt({ ...skortBase, angle: 'back' })).toContain('mini shorts');
  });

  it('infers provider from API key prefix cleanly', () => {
    expect(inferProviderFromKey('hf_abc123')).toBe('huggingface');
    expect(inferProviderFromKey('AIzaSyTestKey')).toBe('gemini');
    expect(inferProviderFromKey('AQ.Ab8RN6Test')).toBe('gemini');
    expect(inferProviderFromKey('fal_key_123')).toBe('fal');
    expect(inferProviderFromKey('custom', 'huggingface')).toBe('huggingface');
  });
});

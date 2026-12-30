import { z } from 'zod';
import { ApiError } from './errors.js';
import { isAllowedRemoteImageUrl, validateImageMagicBytes } from './security.js';

export type ImageRenderProviderId = 'fal' | 'cloudflare' | 'huggingface' | 'gemini' | 'flux_space' | 'aihorde';

export const RenderRequestSchema = z.object({
  garmentType: z.enum([
    'tshirt',
    'hoodie',
    'shirt',
    'trousers',
    'jeans',
    'skirt',
    'dress',
    'jacket',
    'coat',
  ]),
  fabricName: z.string().max(120),
  fabricHex: z.string().max(16),
  fabricShade: z.string().max(80),
  fabricMaterial: z.string().max(80),
  fabricComposition: z.string().max(160).optional(),
  details: z.object({
    pockets: z.string().max(40),
    buttons: z.string().max(40),
    zipper: z.string().max(40),
    collar: z.string().max(40),
    sleeves: z.string().max(40),
    cuffs: z.string().max(40),
    hood: z.boolean(),
    length: z.string().max(40),
    lengthAdjustCm: z.number().min(-25).max(25).optional(),
    waistRise: z.enum(['ultra_low', 'low', 'mid', 'high', 'ultra_high']).optional(),
    legStyle: z.string().max(40).optional(),
    skirtSilhouette: z.string().max(40).optional(),
    garmentForm: z.string().max(40).optional(),
    neckline: z.string().max(40).optional(),
    sleeveStyle: z.string().max(40).optional(),
    hemline: z.string().max(40).optional(),
    surfaceFinish: z.string().max(40).optional(),
    belted: z.boolean().optional(),
    doubleBreasted: z.boolean().optional(),
    styleId: z.string().max(100).optional(),
    styleName: z.string().max(100).optional(),
    styleCategory: z.string().max(40).optional(),
    construction: z
      .object({
        collarType: z.string().max(90).optional(),
        sleeveType: z.string().max(90).optional(),
        cuffType: z.string().max(90).optional(),
        necklineType: z.string().max(90).optional(),
        pocketType: z.string().max(90).optional(),
        closureType: z.string().max(90).optional(),
        waistbandType: z.string().max(90).optional(),
        hemType: z.string().max(90).optional(),
        slitType: z.string().max(90).optional(),
        decorativeTypes: z.array(z.string().max(90)).max(6).optional(),
      })
      .optional(),
    fit: z.string().max(40),
    pattern: z.string().max(40),
    printText: z.string().max(40),
    graphicPlacement: z.enum(['none', 'center_chest', 'left_chest', 'right_chest', 'bottom_left', 'bottom_right', 'back_center']).optional(),
    graphicDescription: z.string().max(120).optional(),
    laceZones: z.array(z.enum(['hem', 'sleeves', 'neckline'])).optional(),
  }),
  bodyType: z.enum(['female', 'male', 'neutral']).default('female'),
  heightCm: z.number().min(140).max(210).default(168),
  weightKg: z.number().min(35).max(140).default(56),
  measurementsText: z.string().max(300).optional(),
  angle: z.enum(['front', 'right', 'back', 'left']).default('front'),
  renderMode: z.enum(['on_model', 'studio_garment']).default('on_model'),
  editInstruction: z
    .object({
      zone: z.string().max(80),
      action: z.enum(['add', 'remove', 'replace']),
      detail: z.string().max(220),
    })
    .optional(),
  userPrompt: z.string().max(600).optional(),
  garmentSnapshotDataUrl: z.string().max(4_000_000).nullable().optional(),
  referenceImageDataUrl: z.string().max(4_000_000).nullable().optional(),
  facePhotoUrl: z.string().max(4_000_000).nullable().optional(),
  seed: z.number().int().min(1).max(2_147_483_647).optional(),
  placedDetails: z
    .array(
      z.object({
        kind: z.string().max(40),
        label: z.string().max(80),
        zone: z.string().max(80),
        colorHex: z.string().max(16).optional(),
      }),
    )
    .max(24)
    .optional(),
});

export type RenderRequest = z.infer<typeof RenderRequestSchema>;

export interface RenderResult {
  provider: ImageRenderProviderId;
  model: string;
  imageDataUrl: string;
  promptUsed: string;
}

const MATERIAL_EN: Record<string, string> = {
  Хлопок: 'cotton',
  Шерсть: 'wool',
  Деним: 'denim',
  Шёлк: 'silk satin',
  Лён: 'linen',
  Полиэстер: 'matte technical fabric',
  Кашемир: 'cashmere wool',
  Вельвет: 'velvet',
  'Эко-кожа': 'smooth leather',
  Твид: 'textured tweed',
};

/** Exact 1:1 vivid high-visibility English descriptions for all 34 kinds in PLACED_DETAIL_CATALOG */
export const PLACED_DETAIL_EN: Record<string, string> = {
  // Buttons (12)
  button_classic: 'round classic button',
  button_round: 'round classic button',
  button_square: 'sculpted square tailored button',
  button_diamond: 'diamond-shaped metallic button',
  button_oval: 'oval tailored button',
  button_hex: 'hexagonal metallic button',
  button_flower: 'sculpted flower-shaped button',
  button_heart: 'sculpted heart-shaped button',
  button_pearl: 'luminous white pearl button',
  button_gold: 'polished gold metal button',
  button_wood: 'carved natural wood button',
  toggle_horn: 'duffle-coat horn toggle fastener',
  snap_button: 'polished metal snap fastener button',
  // Bows (6)
  bow_ribbon: 'satin ribbon bow',
  bow_satin: 'satin ribbon bow',
  bow_velvet: 'plush velvet ribbon bow',
  bow_butterfly: 'large oversized butterfly satin bow',
  bow_minimal: 'delicate thin balletcore ribbon bow',
  bow_double: 'layered double-loop satin bow',
  bow_long_tails: 'satin ribbon bow with long trailing ribbons',
  bow_pearl: 'satin ribbon bow with pearl centerpiece',
  // Pockets (5)
  pocket_patch: 'stitched square patch pocket',
  pocket_flap: 'flap patch pocket',
  pocket_cargo: '3D cargo flap pocket',
  pocket_welt: 'tailored welt pocket',
  pocket_zip: 'exposed zippered pocket',
  pocket_heart: 'large stitched heart-shaped patch pocket',
  // Hardware (6)
  zipper_silver: 'exposed silver metal zipper',
  zipper_metal: 'exposed metal zipper',
  zipper_ring: 'O-ring pull zipper',
  belt_buckle: 'metallic belt buckle strap',
  stud_metal: 'metallic pyramid stud rivet',
  grommet_eyelet: 'metal grommet eyelet',
  chain_accent: 'draped silver decorative chain',
  safety_pin: 'oversized couture safety pin brooch',
  // Decor (5)
  patch_sammi: 'embroidered crest patch',
  rhinestone_star: 'sparkling crystal star brooch',
  flower_rosette: 'large 3D sculptural fabric rose rosette brooch',
  ribbon_lace: 'corset ribbon lace-up detail',
  epaulette_strap: 'buttoned shoulder epaulette tab',
};

function pluralizeDetailEn(desc: string): string {
  if (/brooch$/i.test(desc)) return `${desc}es`;
  if (/patch$/i.test(desc)) return `${desc}es`;
  if (/s$/i.test(desc)) return desc;
  return `${desc}s`;
}

function smartColorPrefix(colorEn: string, desc: string): string {
  if (!colorEn) return '';
  const d = desc.toLowerCase();
  const c = colorEn.toLowerCase();
  if (d.includes('white pearl') && /(white|cream|beige)/.test(c)) return '';
  if (d.includes('gold') && /(gold|yellow)/.test(c)) return '';
  if (d.includes('silver') && /(gray|grey|white)/.test(c)) return '';
  if (d.includes('wood') && /(brown|camel|espresso)/.test(c)) return '';
  if (d.includes(c)) return '';
  return `${colorEn} `;
}

function extractZoneFace(zone: string): string {
  const z = zone.toLowerCase().trim();
  if (z.startsWith('back')) return 'back';
  if (z.startsWith('left side')) return 'left side';
  if (z.startsWith('right side')) return 'right side';
  return 'front';
}

function compactPlacedDetailsForFlux(
  placedDetails: NonNullable<RenderRequest['placedDetails']>,
  angle: RenderRequest['angle'],
  garmentType: RenderRequest['garmentType'],
): { phrases: string[]; hasCustomButtons: boolean; hasCustomPockets: boolean } {
  const visible = placedDetails.filter((d) => {
    const z = d.zone.toLowerCase();
    if (angle === 'front') return z.startsWith('front');
    if (angle === 'back') return z.startsWith('back');
    // Crucial: on strict 90° side profiles (dir=1 right shows mannequin's +X left side; dir=3 left shows -X right side),
    // NEVER leak front-center or back-center buttons into the prompt, or FLUX twists the side profile back to front-facing!
    if (angle === 'right') return z.startsWith('left side') || z.startsWith('right side');
    if (angle === 'left') return z.startsWith('right side') || z.startsWith('left side');
    return true;
  });
  if (visible.length === 0) {
    return { phrases: [], hasCustomButtons: false, hasCustomPockets: false };
  }

  const isBottom = garmentType === 'jeans' || garmentType === 'trousers' || garmentType === 'skirt';
  const hasCustomButtons = visible.some(
    (d) => d.kind.startsWith('button_') || d.kind === 'toggle_horn' || d.kind === 'snap_button',
  );
  const hasCustomPockets = visible.some((d) => d.kind.startsWith('pocket_'));

  // Group identical (kind + color + face + horizontal side) so buttons down the center collapse cleanly,
  // while buttons placed on a specific leg/thigh/pocket KEEP their exact thigh/hip location!
  const grouped = new Map<
    string,
    { kind: string; desc: string; colorPrefix: string; face: string; sideBucket: string; zones: string[]; count: number }
  >();
  for (const d of visible) {
    const desc = PLACED_DETAIL_EN[d.kind] ?? 'decorative couture detail';
    const rawColor = d.colorHex && d.colorHex !== 'fabric' ? describeColorEn(d.colorHex, '') : '';
    const colorPrefix = smartColorPrefix(rawColor, desc);
    const face = extractZoneFace(d.zone);
    const zLow = d.zone.toLowerCase();
    const sideBucket = zLow.includes('left') ? 'left' : zLow.includes('right') ? 'right' : 'center';
    const key = `${d.kind}|${colorPrefix}|${face}|${sideBucket}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.count += 1;
      if (!existing.zones.includes(d.zone)) existing.zones.push(d.zone);
    } else {
      grouped.set(key, { kind: d.kind, desc, colorPrefix, face, sideBucket, zones: [d.zone], count: 1 });
    }
  }

  const phrases: string[] = [];
  for (const g of grouped.values()) {
    const isButton = g.kind.startsWith('button_') || g.kind === 'toggle_horn' || g.kind === 'snap_button';
    if (g.count > 1) {
      const noun = pluralizeDetailEn(g.desc);
      if (isButton && !isBottom && g.sideBucket === 'center' && g.zones.length > 1) {
        phrases.push(`${g.count} prominent ${g.colorPrefix}${noun} sewn vertically down the ${g.face}`);
      } else if (isButton && isBottom) {
        const loc = g.zones.length === 1 ? g.zones[0]! : `${g.face} ${g.sideBucket} outer leg thigh`;
        phrases.push(`${g.count} large bold ornamental ${g.colorPrefix}${noun} visibly stitched in a vertical row onto the ${loc}`);
      } else if (g.zones.length === 1) {
        phrases.push(`${g.count} large prominent ${g.colorPrefix}${noun} visibly sewn onto the ${g.zones[0]}`);
      } else {
        phrases.push(`${g.count} large prominent ${g.colorPrefix}${noun} visibly sewn along the ${g.face} ${g.sideBucket}`);
      }
    } else {
      phrases.push(`a large prominent ${g.colorPrefix}${g.desc} visibly sewn onto the ${g.zones[0]}`);
    }
  }

  return { phrases: phrases.slice(0, 10), hasCustomButtons, hasCustomPockets };
}

const ANGLE_EN: Record<RenderRequest['angle'], string> = {
  front: 'front view facing directly toward camera, standing straight upright, feet together, arms relaxed straight down at sides',
  right: 'strict 90-degree side profile view, body turned completely sideways facing strictly toward the left edge of the frame, pure side silhouette with only one shoulder and one arm closest to camera, garment side seam centered vertically, legs together',
  back: 'strict rear back view facing directly away from camera, standing straight upright, feet together, arms relaxed down at sides',
  left: 'strict 90-degree side profile view, body turned completely sideways facing strictly toward the right edge of the frame, pure side silhouette with only one shoulder and one arm closest to camera, garment side seam centered vertically, legs together',
};

function describeColorEn(hex: string, fallback = 'classic'): string {
  const clean = hex.replace('#', '');
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 510;
    const s = max === min ? 0 : (max - min) / (l > 0.5 ? 510 - max - min : max + min);
    if (l < 0.16) return 'black';
    if (l > 0.88 && s < 0.25) return 'off-white';
    if (s < 0.14) return l > 0.55 ? 'light gray' : 'charcoal gray';
    let h = 0;
    if (max === r) h = ((g - b) / (max - min)) * 60 + (g < b ? 360 : 0);
    else if (max === g) h = ((b - r) / (max - min)) * 60 + 120;
    else h = ((r - g) / (max - min)) * 60 + 240;
    if (h >= 255 && h <= 305) return l < 0.35 ? 'deep plum' : 'violet purple';
    if (h > 305 && h <= 345) return l > 0.65 ? 'soft pink' : 'bright pink';
    if (h > 345 || h < 14) return l < 0.32 ? 'deep burgundy' : 'crimson red';
    if (h >= 14 && h < 38) return l < 0.35 ? 'espresso brown' : s < 0.45 ? 'camel beige' : 'terracotta';
    if (h >= 38 && h < 66) return l > 0.65 ? 'cream beige' : 'gold yellow';
    if (h >= 66 && h < 165) return l > 0.62 ? 'mint green' : 'emerald green';
    if (h >= 165 && h < 210) return 'sky blue';
    if (h >= 210 && h < 255) return l < 0.28 ? 'dark indigo blue' : 'classic blue';
  }
  return fallback;
}

/** Deterministic seed so Front/Right/Back/Left share the exact same latent garment aesthetic */
export function computeDesignSeed(req: RenderRequest): number {
  if (req.seed && Number.isFinite(req.seed)) return req.seed;
  const sig = JSON.stringify({
    g: req.garmentType,
    h: req.fabricHex,
    m: req.fabricMaterial,
    d: req.details,
    p: (req.placedDetails ?? []).map((x) => `${x.kind}:${x.colorHex ?? ''}`),
  });
  let hash = 2166136261;
  for (let i = 0; i < sig.length; i++) {
    hash ^= sig.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 900_000) + 10_000;
}

function buildGarmentHeroPhrase(req: RenderRequest, colorEn: string, materialEn: string): string {
  const promptTxt = req.userPrompt ?? '';
  const isDenim = req.fabricMaterial === 'Деним' || /деним|джинс|denim/i.test(req.fabricName);
  const isLeather = req.fabricMaterial === 'Эко-кожа' || /косух|кожан|leather|biker|moto/i.test(promptTxt);
  const isCollarless = req.details.neckline === 'collarless' || /без\s+воротник|collarless/i.test(promptTxt);
  const isBlazer =
    req.garmentType === 'jacket' &&
    !isDenim &&
    !isLeather &&
    (req.details.garmentForm === 'blazer' ||
      req.details.garmentForm === 'tuxedo' ||
      req.details.collar === 'lapel' ||
      isCollarless ||
      /пиджак|блейзер|жакет|blazer|suit/i.test(promptTxt));

  const isCropped = req.details.length === 'cropped';
  const isMaxi = req.details.length === 'maxi';
  const isMidi = req.details.length === 'midi';
  const isElongated = req.details.length === 'elongated';
  const leg = req.details.legStyle;
  const isFlare =
    leg === 'flare' || leg === 'bell_bottom' || leg === 'bootcut' || leg === 'kick_flare' || /кл[её]ш|flare|bell[- ]?bottom|bootcut/i.test(promptTxt);
  const isWide =
    leg === 'wide' || leg === 'extra_wide' || leg === 'baggy' || leg === 'barrel' || leg === 'balloon' || /труб|палаццо|широк|wide[- ]?leg|baggy|barrel/i.test(promptTxt);
  const isSkinny = leg === 'skinny' || leg === 'super_skinny';
  const isLowRise =
    req.details.waistRise === 'low' ||
    req.details.waistRise === 'ultra_low' ||
    /низк\w*\s+посадк|low[- ]?rise/i.test(promptTxt);
  const isHighRise =
    req.details.waistRise === 'high' ||
    req.details.waistRise === 'ultra_high' ||
    /высок\w*\s+посадк|high[- ]?rise/i.test(promptTxt);

  const legPhraseEn =
    leg === 'bell_bottom'
      ? 'dramatic bell-bottom flare '
      : leg === 'bootcut'
        ? 'subtle bootcut '
        : leg === 'kick_flare'
          ? 'cropped kick-flare '
          : leg === 'flare'
            ? 'flared '
            : leg === 'barrel'
              ? 'curved sculptural barrel-leg '
              : leg === 'balloon'
                ? 'voluminous balloon-leg '
                : leg === 'baggy'
                  ? 'loose slouchy baggy '
                  : leg === 'extra_wide'
                    ? 'extra wide-leg '
                    : leg === 'wide'
                      ? 'wide-leg '
                      : leg === 'super_skinny'
                        ? 'super-skinny '
                        : leg === 'skinny'
                          ? 'skinny fitted '
                          : leg === 'tapered'
                            ? 'tapered '
                            : leg === 'straight'
                              ? 'straight-leg '
                              : '';

  // Special angle-aware construction for Wrap Skort (юбка-шорты: straight shorts in back/sides + flat straight wrap skirt panel with waist button in front!)
  const isSkort =
    req.garmentType === 'skirt' &&
    (req.details.skirtSilhouette === 'skort' || /skort|юбк[а-яё]*[\s-]*шорт|шорт[а-яё]*[\s-]*юбк/i.test(req.details.styleName ?? ''));
  if (isSkort) {
    const rise = isLowRise ? 'low-rise ' : isHighRise ? 'high-waisted ' : '';
    const btnDesc = req.details.buttons !== 'none' ? ' fastened with a neat side waist button' : '';
    if (req.angle === 'back') {
      return `${rise}tailored straight-cut ${colorEn} ${materialEn} mini shorts (back view of a skort showing clean tailored straight-leg shorts with two distinct short legs, NOT a skirt)`;
    }
    if (req.angle === 'right' || req.angle === 'left') {
      return `${rise}tailored straight-cut ${colorEn} ${materialEn} wrap skort (straight tailored mini shorts with a crisp flat front wrap skirt overlay panel)`;
    }
    return `${rise}tailored straight-cut ${colorEn} ${materialEn} wrap skort (straight mini shorts with a flat straight rectangular front wrap skirt panel overlapping cleanly across the front${btnDesc}, symmetrical straight hem)`;
  }

  // If the user selected or matched a specific style from the 468-style 17-category catalog, build a hyper-accurate COMBINATORIAL phrase!
  const explicitStyle = req.details.styleName?.trim();
  if (explicitStyle) {
    const finishAdj =
      req.details.surfaceFinish === 'lace'
        ? 'intricate floral openwork lace '
        : req.details.surfaceFinish === 'ripped'
        ? 'ripped distressed '
        : req.details.surfaceFinish === 'distressed'
          ? 'distressed washed '
          : req.details.surfaceFinish === 'patchwork'
            ? 'patchwork '
            : req.details.surfaceFinish === 'cable_knit'
              ? 'chunky cable-knit '
              : req.details.surfaceFinish === 'ribbed'
                ? 'ribbed-knit '
                : req.details.surfaceFinish === 'pleated'
                  ? 'crisp pleated '
                  : req.details.surfaceFinish === 'sequin'
                    ? 'sparkling sequined '
                    : req.details.surfaceFinish === 'mesh'
                      ? 'semi-sheer mesh '
                      : req.details.surfaceFinish === 'sheer'
                        ? 'delicate sheer '
                        : req.details.surfaceFinish === 'embroidered'
                          ? 'ornately embroidered '
                          : '';
    const styleLower = explicitStyle.toLowerCase();
    const riseAdj =
      req.details.waistRise === 'ultra_low' && !/low/.test(styleLower)
        ? 'ultra low-rise '
        : req.details.waistRise === 'low' && !/low/.test(styleLower)
          ? 'low-rise '
          : req.details.waistRise === 'ultra_high' && !/high/.test(styleLower)
            ? 'ultra high-waisted '
            : req.details.waistRise === 'high' && !/high/.test(styleLower)
              ? 'high-waisted '
              : req.details.waistRise === 'mid' && !/mid/.test(styleLower) && (req.garmentType === 'jeans' || req.garmentType === 'trousers')
                ? 'mid-rise '
                : '';
    const lenAdj =
      isCropped && !/(crop|mini|short|micro)/i.test(styleLower)
        ? 'cropped waist-length '
        : isElongated && !/(long|maxi|midi|duster)/i.test(styleLower)
          ? 'longline '
          : '';
    const fitCombAdj =
      req.details.fit === 'oversized' && !/(oversiz|boxy|baggy|loose|wide)/i.test(styleLower)
        ? 'oversized boxy '
        : req.details.fit === 'slim' && !/(fitted|slim|skinny|bodycon|pencil|corset)/i.test(styleLower)
          ? 'slim fitted '
          : '';
    const legCombAdj =
      (req.garmentType === 'jeans' || req.garmentType === 'trousers') &&
      legPhraseEn &&
      !new RegExp(leg!.replace('_', '[- ]?'), 'i').test(styleLower)
        ? legPhraseEn
        : '';
    const extraTraits = [
      req.details.doubleBreasted === true && !/double/i.test(styleLower) ? 'double-breasted' : '',
      req.details.doubleBreasted === false && !/single/i.test(styleLower) && isBlazer ? 'single-breasted' : '',
      isCollarless && !/collarless/i.test(styleLower) ? 'collarless clean round neckline (zero lapels)' : '',
      req.details.belted && !/belted/i.test(styleLower) ? 'with a matching waist belt' : '',
      req.details.hemline === 'peplum' ? 'with sculpted peplum hem' : '',
      req.details.hemline === 'split' ? 'with crisp split hem' : '',
      req.details.hemline === 'cuffed' || req.details.hemline === 'folded' ? 'with cuffed hems' : '',
    ]
      .filter(Boolean)
      .join(', ');
    const needsMat =
      !/(denim|jeans|leather|satin|silk|linen|wool|velvet|suede|chiffon|poplin|flannel|knit|sequin|lace|mesh|fur|shearling|teddy)/i.test(
        styleLower,
      );
    const patternPre =
      req.details.pattern === 'plaid'
        ? 'tartan plaid '
        : req.details.pattern === 'floral'
          ? 'botanical floral-print '
          : req.details.pattern === 'polka_dot'
            ? 'polka-dot '
            : req.details.pattern === 'leopard'
              ? 'leopard-print '
              : req.details.pattern === 'minimal_stripe'
                ? 'pinstripe '
                : '';
    return `${riseAdj}${lenAdj}${fitCombAdj}${colorEn} ${patternPre}${finishAdj}${legCombAdj}${needsMat ? `${materialEn} ` : ''}${styleLower}${extraTraits ? ` ${extraTraits}` : ''}`;
  }

  const fitAdj =
    req.details.fit === 'oversized'
      ? 'oversized boxy '
      : req.details.fit === 'slim'
        ? 'slim fitted '
        : req.details.fit === 'relaxed'
          ? 'relaxed '
          : '';

  const patternAdj =
    req.details.pattern === 'plaid'
      ? 'tartan plaid check '
      : req.details.pattern === 'floral'
        ? 'botanical floral-print '
        : req.details.pattern === 'polka_dot'
          ? 'polka-dot '
          : req.details.pattern === 'leopard'
            ? 'leopard-print '
            : req.details.pattern === 'minimal_stripe'
              ? 'pinstripe '
              : req.details.pattern === 'geometric'
                ? 'ornate geometric patterned '
                : '';
  const surfAdj =
    req.details.surfaceFinish === 'lace'
      ? 'intricate floral openwork lace '
      : req.details.surfaceFinish === 'embroidered'
        ? 'ornately embroidered '
        : req.details.surfaceFinish === 'sequin'
          ? 'sparkling sequined '
          : '';

  const sleevePhrase =
    req.details.sleeves === 'sleeveless'
      ? ', sleeveless'
      : req.details.sleeves === 'short'
        ? ' with short sleeves'
        : req.details.sleeves === 'long' || req.details.sleeves === 'dropped' || req.details.sleeves === 'raglan'
          ? ' with long sleeves'
          : '';

  if (req.garmentType === 'jacket') {
    if (isBlazer) {
      const blazerMat = materialEn === 'matte technical fabric' ? 'wool suiting' : materialEn;
      const breasted = req.details.doubleBreasted === true ? 'double-breasted ' : req.details.doubleBreasted === false ? 'single-breasted ' : '';
      const collarPhrase = isCollarless ? 'collarless round-neck ' : 'with crisp notched lapels';
      const beltPhrase = req.details.belted ? ' belted at waist' : '';
      return isCollarless
        ? `${isCropped ? 'cropped waist-length ' : isElongated ? 'longline ' : ''}${fitAdj}${breasted}${collarPhrase}${colorEn} ${patternAdj}${blazerMat} tailored blazer jacket${beltPhrase}${sleevePhrase}`
        : `${isCropped ? 'cropped waist-length ' : isElongated ? 'longline ' : ''}${fitAdj}${breasted}tailored structured ${colorEn} ${patternAdj}${blazerMat} blazer suit jacket ${collarPhrase}${beltPhrase}${sleevePhrase}`;
    }
    if (isLeather) {
      return `${isCropped ? 'cropped waist-length ' : ''}${fitAdj}structured ${colorEn} smooth leather moto biker jacket${sleevePhrase}`;
    }
    if (isDenim) {
      return isCropped
        ? `very short waist-length cropped ${colorEn} denim jean trucker jacket ending above the belly button with contrast ochre denim stitching${sleevePhrase}`
        : `${fitAdj}${colorEn} denim jean trucker jacket with contrast ochre denim stitching${sleevePhrase}`;
    }
    return isCropped
      ? `very short waist-length cropped ${colorEn} ${patternAdj}${materialEn} jacket ending above the belly button${sleevePhrase}`
      : `${isElongated ? 'longline ' : ''}${fitAdj}${colorEn} ${patternAdj}${materialEn} jacket${sleevePhrase}`;
  }
  if (req.garmentType === 'jeans') {
    const rise = isLowRise
      ? 'ultra low-rise'
      : isHighRise
        ? 'high-waisted'
        : 'mid-rise';
    const cut =
      leg === 'barrel'
        ? 'curved barrel-leg denim jeans'
        : leg === 'bootcut'
          ? 'bootcut denim jeans'
          : leg === 'baggy'
            ? 'baggy denim jeans'
            : isFlare
              ? 'bell-bottom flare jeans'
              : isWide
                ? 'wide-leg denim jeans'
                : isSkinny
                  ? 'skinny denim jeans'
                  : 'straight-leg denim jeans';
    return `${rise} ${colorEn} ${patternAdj}${cut}`;
  }
  if (req.garmentType === 'trousers') {
    const rise = isLowRise ? 'low-rise ' : isHighRise ? 'high-waisted ' : '';
    const cut = isFlare
      ? 'flared bell-bottom trousers'
      : isWide
        ? 'dramatic wide-leg palazzo trousers flowing to the floor'
        : isSkinny
          ? 'slim tapered tailored trousers'
          : 'tailored straight-leg trousers';
    return `${rise}${colorEn} ${patternAdj}${materialEn} ${cut}`;
  }
  if (req.garmentType === 'skirt') {
    const rise = isLowRise ? 'low-rise ' : isHighRise ? 'high-waisted ' : '';
    const len = isCropped ? 'short mini' : isMidi ? 'midi' : isMaxi ? 'floor-length maxi' : 'above-knee';
    return `${rise}${len} ${colorEn} ${patternAdj}${materialEn} skirt`;
  }
  if (req.garmentType === 'dress') {
    const len = isCropped ? 'short mini' : isMidi ? 'midi' : isMaxi ? 'floor-length maxi' : 'knee-length';
    const neck = req.details.collar === 'v_neck' ? ' with V-neckline' : '';
    return `${len} ${fitAdj || 'tailored '}${colorEn} ${patternAdj}${surfAdj}${materialEn} dress${neck}${sleevePhrase}`;
  }
  if (req.garmentType === 'coat') {
    const len = isCropped ? 'short cropped' : isMaxi ? 'ankle-length maxi' : 'long tailored';
    const lapel = req.details.collar === 'lapel' ? ' with wide notched lapels' : '';
    return `${len} ${fitAdj}${colorEn} ${patternAdj}${materialEn} overcoat${lapel}${sleevePhrase}`;
  }
  if (req.garmentType === 'hoodie') {
    const isCrewSweater = !req.details.hood && req.details.collar !== 'hood';
    if (isCrewSweater) {
      return `${isCropped ? 'cropped waist-length ' : ''}${fitAdj}${colorEn} ${patternAdj}${materialEn} knitted crewneck pullover sweater (no hood)${sleevePhrase}`;
    }
    return `${isCropped ? 'cropped waist-length ' : ''}${fitAdj}${colorEn} ${patternAdj}${materialEn} pullover hoodie with hood${sleevePhrase}`;
  }
  if (req.garmentType === 'shirt') {
    return `${isCropped ? 'cropped waist-length ' : ''}${fitAdj}${colorEn} ${patternAdj}${materialEn} button-down shirt with classic pointed collar${sleevePhrase}`;
  }
  return `${isCropped ? 'cropped waist-length ' : ''}${fitAdj || 'fitted '}${colorEn} ${patternAdj}${materialEn} t-shirt${sleevePhrase}`;
}

/**
 * Concise, high-priority English prompt (<85 words) engineered specifically for FLUX's 77-token CLIP window:
 * 1. Positive collarbone-to-knees/shoes headless framing (ZERO negative words like "no head/no face" that trigger faces!)
 * 2. Exact garment silhouette + cropped/flare/low-rise + material in the FIRST 30 tokens
 * 3. Every placed 3D detail (bows, buttons, pockets, brooches) translated to vivid English RIGHT AFTER the garment
 */
export function buildEditorialRenderPrompt(req: RenderRequest): string {
  const colorEn = describeColorEn(req.fabricHex, 'classic');
  const materialEn = MATERIAL_EN[req.fabricMaterial] ?? 'woven fabric';
  const garmentHero = buildGarmentHeroPhrase(req, colorEn, materialEn);
  const angle = ANGLE_EN[req.angle];

  const gForm = req.details.garmentForm ?? 'standard';
  const isOnePiece =
    req.garmentType === 'dress' ||
    ['jumpsuit', 'romper', 'overalls', 'catsuit', 'bodysuit', 'swimsuit', 'kimono', 'abaya', 'kaftan', 'sari'].includes(gForm);
  const isBottom =
    !isOnePiece && (req.garmentType === 'trousers' || req.garmentType === 'jeans' || req.garmentType === 'skirt');
  const isFullLengthBottom =
    isOnePiece ||
    req.garmentType === 'jeans' ||
    req.garmentType === 'trousers' ||
    req.garmentType === 'coat' ||
    req.details.length === 'maxi' ||
    req.details.length === 'midi';
  const frameBounds =
    req.angle === 'back'
      ? isFullLengthBottom
        ? 'tight neck-down cropped studio frame from the lower neck and shoulders down to the ankle hem and minimalist shoes (top border of image slicing straight across the lower neck so the neck exits off the very top pixel edge)'
        : 'tight neck-down cropped studio frame from the lower neck and shoulders down to mid-thigh (top border of image slicing straight across the lower neck so the neck exits off the very top pixel edge)'
      : isFullLengthBottom
        ? 'tight neck-down cropped studio frame from the lower neck and collarbone down to the ankle hem and minimalist shoes (top border of image slicing straight across the lower neck so the neck exits off the very top pixel edge)'
        : 'tight neck-down cropped studio frame from the lower neck and collarbone down to mid-thigh (top border of image slicing straight across the lower neck so the neck exits off the very top pixel edge)';

  const bodyPhrase =
    req.bodyType === 'male'
      ? `athletic male body (${Math.round(req.heightCm)}cm, ${Math.round(req.weightKg)}kg)`
      : `slim female body (${Math.round(req.heightCm)}cm, ${Math.round(req.weightKg)}kg)`;

  const isLowRise = req.details.waistRise === 'low' || req.details.waistRise === 'ultra_low';
  // On rear back view (or when no placed details compete for CLIP-77 tokens), front-load the black tank top so back view is ALWAYS clothed!
  const topPrefixForBottom =
    isBottom && req.bodyType !== 'male' && (req.angle === 'back' || !(req.placedDetails && req.placedDetails.length > 0))
      ? isLowRise
        ? 'a plain black cropped tank top and '
        : 'a plain black fitted tank top and '
      : '';
  const companion = isOnePiece
    ? 'clean studio styling'
    : isBottom
      ? req.bodyType === 'male'
        ? 'bare torso'
        : isLowRise
          ? 'plain black cropped tank top covering upper back and chest, showing bare waist above the low waistband'
          : 'plain black fitted tank top covering chest and upper back'
      : 'paired with plain solid black fitted athletic shorts (zero prints, zero graphics, zero logos on the shorts)';

  // Build crisp, spatially aggregated placed detail phrases (TOP CLIP-77 PRIORITY — NEVER truncated!)
  const placedAgg =
    req.placedDetails && req.placedDetails.length > 0
      ? compactPlacedDetailsForFlux(req.placedDetails, req.angle, req.garmentType)
      : { phrases: [], hasCustomButtons: false, hasCustomPockets: false };

  // Structural details (buttons, lace, patterns, pockets) — front-only hardware excluded on back angle!
  // When user manually placed custom buttons/pockets in "Детали", suppress conflicting generic defaults!
  const secondaryPhrases: string[] = [];
  const isFrontAngle = req.angle === 'front';
  const isSideAngle = req.angle === 'right' || req.angle === 'left';
  const isBackAngle = req.angle === 'back';
  const wantsGoldButtons = /золот|gold|латун|brass/i.test(req.userPrompt ?? '');
  if (isFrontAngle) {
    if (!placedAgg.hasCustomButtons) {
      if (req.details.buttons === 'metal') {
        secondaryPhrases.push(wantsGoldButtons ? 'polished gold metal buttons down the front' : 'polished silver metal buttons down the front');
      } else if (req.details.buttons === 'horn') {
        secondaryPhrases.push('horn buttons down the front');
      } else if (req.details.buttons === 'minimal') {
        secondaryPhrases.push('minimalist front buttons');
      }
    }
    if (req.details.zipper === 'front_full' && req.details.buttons === 'none' && !placedAgg.hasCustomButtons) {
      secondaryPhrases.push('metallic front zipper');
    }
    if (req.details.pockets === 'kangaroo' && !placedAgg.hasCustomPockets) {
      secondaryPhrases.push('front kangaroo pocket');
    }
  }
  // Section 18: orthogonal 10-group constructive elements (collars, sleeves, cuffs, necklines, pockets, closures, waistbands, hems, slits, decor)
  if (req.details.construction) {
    const c = req.details.construction;
    const rawIds = [
      c.collarType,
      c.necklineType,
      c.sleeveType,
      c.cuffType,
      c.pocketType,
      c.closureType,
      c.waistbandType,
      c.hemType,
      c.slitType,
      ...(c.decorativeTypes ?? []),
    ];
    for (const rawId of rawIds) {
      if (!rawId) continue;
      const clean = rawId.replace(/^[a-z]+__/, '').replace(/_/g, ' ').trim();
      if (clean && !/^(no |closed )/.test(clean)) {
        secondaryPhrases.push(clean);
      }
    }
  }

  if (req.details.pattern === 'rhinestones') secondaryPhrases.push('sparkling crystal rhinestones scattered over the fabric');
  if (req.details.pattern === 'geometric') secondaryPhrases.push('intricate ornamental geometric woven pattern across the fabric');
  if (req.details.surfaceFinish === 'lace') secondaryPhrases.push('all-over delicate floral openwork lace fabric with fine scalloped edges');
  if (req.details.surfaceFinish === 'embroidered') secondaryPhrases.push('intricate artisanal thread embroidery pattern');
  if (req.details.hemline === 'ruffle') secondaryPhrases.push('delicate ruffled trim detail');
  if (req.details.laceZones && req.details.laceZones.length > 0) {
    const lz = req.details.laceZones.map((z) =>
      z === 'hem'
        ? 'delicate scalloped floral lace trim along the bottom hem'
        : z === 'sleeves'
          ? 'delicate scalloped floral lace trim on the sleeve cuffs and sleeve ends'
          : 'delicate scalloped floral lace trim at the neckline and collarbone',
    );
    secondaryPhrases.push(lz.join(' and '));
  }
  if (isFrontAngle && req.details.printText.trim()) {
    secondaryPhrases.push(`crisp printed chest lettering "${req.details.printText.trim()}"`);
  }
  const gp = req.details.graphicPlacement;
  if (gp && gp !== 'none') {
    const showOnAngle = gp === 'back_center' ? isBackAngle : isFrontAngle;
    if (showOnAngle) {
      const garmentShort =
        req.garmentType === 'hoodie' && !req.details.hood && req.details.collar !== 'hood'
          ? 'sweater'
          : req.garmentType === 'tshirt'
            ? 't-shirt'
            : req.garmentType;
      const locEn: Record<string, string> = {
        center_chest: `center chest of the ${colorEn} ${garmentShort}`,
        left_chest: `left chest of the ${colorEn} ${garmentShort}`,
        right_chest: `right chest of the ${colorEn} ${garmentShort}`,
        bottom_left: `lower-left front corner of the ${colorEn} ${garmentShort} fabric itself (above the ribbed waist hem)`,
        bottom_right: `lower-right front corner of the ${colorEn} ${garmentShort} fabric itself (above the ribbed waist hem)`,
        back_center: `center back of the ${colorEn} ${garmentShort}`,
      };
      const subject = req.details.graphicDescription?.trim() || 'custom illustrated graphic print';
      secondaryPhrases.push(`small printed graphic artwork of ${subject} printed directly onto the ${locEn[gp] ?? garmentShort}`);
    }
  }

  // Front-load garment + user-placed details at the VERY START (tokens 1-55 in CLIP-L!) so buttons/bows/pockets NEVER get truncated,
  // followed immediately by the strict upright standing e-commerce catalog pose so arms and legs are ALWAYS straight and natural!
  const placedClause =
    placedAgg.phrases.length > 0
      ? ` decorated with clearly visible ${placedAgg.phrases.join(', ')}`
      : '';
  const secondarySentence =
    secondaryPhrases.length > 0 ? ` Featuring ${secondaryPhrases.slice(0, 6).join(', ')}.` : '';

  // STUDIO GARMENT MODE (Ghost-mannequin editorial garment on warm ivory studio backdrop — matching SAMMI CREATE graphic canvas!)
  if (req.renderMode === 'studio_garment') {
    const angleLabel =
      req.angle === 'back'
        ? 'strict rear back view'
        : req.angle === 'right'
          ? 'right 90-degree side profile view'
          : req.angle === 'left'
            ? 'left 90-degree side profile view'
            : 'centered front view';
    if (req.editInstruction && req.referenceImageDataUrl) {
      const verb =
        req.editInstruction.action === 'add'
          ? 'ADD'
          : req.editInstruction.action === 'remove'
            ? 'REMOVE'
            : 'REPLACE WITH';
      return [
        `Luxury fashion e-commerce invisible ghost-mannequin studio garment photograph (${angleLabel}) of a single standalone ${garmentHero}${placedClause}, floating cleanly with natural 3D volume on a warm minimalist ivory studio backdrop (#F5F1EC), no human body, no mannequin visible, soft gallery shadow beneath.`,
        `LOCALIZED EDIT INSTRUCTION: Preserve the exact garment silhouette, color, fabric texture, folds, and EVERY unchanged part of the reference garment image. Modify ONLY the ${req.editInstruction.zone}: ${verb} ${req.editInstruction.detail}.${secondarySentence}`,
        `Ultra-crisp ${materialEn} fabric texture, haute couture tailoring seams, studio diffused editorial lighting, centered composition.`,
      ].join(' ');
    }
    return [
      `Luxury fashion e-commerce invisible ghost-mannequin studio garment photograph (${angleLabel}) of a single standalone ${garmentHero}${placedClause}.${secondarySentence}`,
      `The garment stands cleanly with sculpted 3D volume and realistic natural fabric drape on a seamless warm ivory architectural studio backdrop (#F5F1EC) with soft floor shadow. No human model, no head, no hands, no visible plastic mannequin — pure couture ghost-mannequin presentation.`,
      `Ultra-crisp ${materialEn} weave, clean tailoring seams, soft editorial studio lighting, full garment centered with generous breathing room.`,
    ].join(' ');
  }

  // When a live 3D mannequin canvas snapshot is attached (Cloudflare FLUX.2-klein-4b image-guided mode),
  // instruct FLUX.2 to replace the white plastic mannequin with a real photorealistic human body
  // while strictly preserving the EXACT camera orientation (front / 90° side profile / back), garment silhouette,
  // length, top-edge neck continuity (NEVER a floating severed neck stump!), and every visible placed detail!
  // When a live 3D canvas snapshot is attached (Cloudflare FLUX.2-klein-4b image-guided mode):
  // CRITICAL: NEVER mention "white plastic mannequin" or "3D mannequin" in the prompt, because repeating those words
  // causes FLUX.2 to keep the white plastic dummy! Describe ONLY the real living human model with warm natural skin!
  if (req.garmentSnapshotDataUrl) {
    const sideLockClause = isSideAngle
      ? 'Strictly maintain the exact 90-degree sideways profile orientation of the pose — body turned completely sideways in pure profile.'
      : isBackAngle
        ? 'Strictly maintain the exact rear back-facing orientation of the pose.'
        : 'Maintain the exact upright front-facing posture of the pose.';
    return [
      `Photorealistic fashion e-commerce studio photograph of a REAL LIVING HUMAN MODEL with natural warm human skin, real human arms, hands, and legs (${angle}, ${frameBounds}).`,
      `A real ${bodyPhrase} wearing real tailored ${materialEn} clothing: ${topPrefixForBottom}${garmentHero}${placedClause}.${secondarySentence}`,
      `${sideLockClause} Strictly keep the top-border crop: the top edge of the photograph slices straight across the lower neck so only the collarbone and body downward appear inside the frame — continuous real human neck touching the very top border, uniform warm cream studio backdrop (#F3EFE8), flat seamless studio floor with soft natural shadow.`,
      `Preserve the exact garment silhouette, exact length, and every visible detail, lace trim, button, bow, pocket, and pattern. ${companion}. Crisp real ${materialEn} fabric weave, soft diffused editorial lighting.`,
    ].join(' ');
  }

  return [
    `Cropped neck-down fashion e-commerce studio photograph, ${angle}, ${frameBounds}.`,
    `A ${bodyPhrase} wearing ${topPrefixForBottom}${garmentHero}${placedClause}.${secondarySentence}`,
    `${companion}. Tightly cropped at the very top border across the lower neck so the neck exits seamlessly off the top edge of the frame and only the collarbone and body downward appear in frame. Straight upright posture, natural full arms, feet together, uniform warm cream studio background (#F3EFE8), crisp ${materialEn} texture, soft studio lighting.`,
  ].join(' ');
}

export function detectServerRenderProvider(): { provider: ImageRenderProviderId; key: string } {
  const fal = process.env.FAL_KEY?.trim();
  if (fal) return { provider: 'fal', key: fal };

  const cfWorkerUrl = process.env.CLOUDFLARE_AI_WORKER_URL?.trim();
  const cfWorkerSecret = process.env.CLOUDFLARE_AI_WORKER_SECRET?.trim();
  if (cfWorkerUrl && cfWorkerSecret) {
    return { provider: 'cloudflare', key: `worker|${cfWorkerUrl.replace(/\/+$/, '')}|${cfWorkerSecret}` };
  }

  const cfAcc = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const cfTok = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (cfAcc && cfTok) return { provider: 'cloudflare', key: `${cfAcc}:${cfTok}` };

  const hf = process.env.HF_TOKEN?.trim();
  if (hf) return { provider: 'huggingface', key: hf };

  const gemImg = process.env.GEMINI_IMAGE_API_KEY?.trim();
  if (gemImg) return { provider: 'gemini', key: gemImg };

  return { provider: 'flux_space', key: '' };
}

export function inferProviderFromKey(rawKey: string, hint?: string): ImageRenderProviderId {
  if (hint === 'fal' || hint === 'huggingface' || hint === 'gemini') return hint;
  if (rawKey.startsWith('hf_')) return 'huggingface';
  if (rawKey.startsWith('AIza') || rawKey.startsWith('AQ.')) return 'gemini';
  return 'fal';
}

async function runCloudflareRender(
  req: RenderRequest,
  prompt: string,
  accountAndToken: string,
  seed: number,
): Promise<RenderResult> {
  if (accountAndToken.startsWith('worker|')) {
    const firstSep = accountAndToken.indexOf('|');
    const secondSep = accountAndToken.indexOf('|', firstSep + 1);
    const workerUrl = accountAndToken.slice(firstSep + 1, secondSep);
    const workerSecret = accountAndToken.slice(secondSep + 1);
    // Prefer the exact live 3D mannequin canvas snapshot when present so FLUX.2-klein-4b locks pose + garment length + every placed button/bow/pocket!
    const imageGuideSource = req.garmentSnapshotDataUrl || req.referenceImageDataUrl;
    const refInline = imageGuideSource ? await resolveImageToInline(imageGuideSource) : null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 28_000);
    let res: Response;
    try {
      res = await fetch(`${workerUrl}/_cf-ai/flux`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Sammi-Edge-Secret': workerSecret,
        },
        signal: controller.signal,
        body: JSON.stringify({
          prompt,
          steps: 6,
          seed,
          ...(refInline
            ? { referenceImageBase64: refInline.data, referenceMimeType: refInline.mime_type }
            : {}),
        }),
      });
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new ApiError(
        res.status === 401 || res.status === 403 ? 401 : 502,
        'cf_render_error',
        `Cloudflare Workers AI HTTP ${res.status}: ${txt.slice(0, 160)}`,
      );
    }
    const json = (await res.json()) as { imageBase64?: string; model?: string };
    const b64 = json.imageBase64;
    if (!b64) throw new ApiError(502, 'cf_empty_image', 'Cloudflare AI не вернул изображение.');
    return {
      provider: 'cloudflare',
      model: json.model || 'FLUX.1-schnell (Cloudflare AI)',
      imageDataUrl: `data:image/jpeg;base64,${b64}`,
      promptUsed: prompt,
    };
  }

  const sep = accountAndToken.indexOf(':');
  const accountId = accountAndToken.slice(0, sep);
  const token = accountAndToken.slice(sep + 1);
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prompt, steps: 4 }),
    },
  );
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new ApiError(res.status === 401 || res.status === 403 ? 401 : 502, 'cf_render_error', `Cloudflare Workers AI HTTP ${res.status}: ${txt.slice(0, 160)}`);
  }
  const json = (await res.json()) as { result?: { image?: string } };
  const b64 = json.result?.image;
  if (!b64) throw new ApiError(502, 'cf_empty_image', 'Cloudflare AI не вернул изображение.');
  return {
    provider: 'cloudflare',
    model: 'FLUX.1-schnell (Cloudflare)',
    imageDataUrl: `data:image/jpeg;base64,${b64}`,
    promptUsed: prompt,
  };
}

async function runFalRender(prompt: string, key: string, seed: number): Promise<RenderResult> {
  const res = await fetch('https://fal.run/fal-ai/flux/schnell', {
    method: 'POST',
    headers: {
      Authorization: `Key ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt,
      seed,
      image_size: 'portrait_4_3',
      num_inference_steps: 4,
      num_images: 1,
      enable_safety_checker: true,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new ApiError(res.status === 401 || res.status === 403 ? 401 : 502, 'fal_render_error', `Fal.ai вернул HTTP ${res.status}: ${errText.slice(0, 180)}`);
  }

  const json = (await res.json()) as { images?: Array<{ url?: string; content_type?: string }> };
  const imgUrl = json.images?.[0]?.url;
  if (!imgUrl) {
    throw new ApiError(502, 'fal_empty_image', 'Fal.ai не вернул изображение.');
  }

  const imgRes = await fetch(imgUrl);
  const buf = Buffer.from(await imgRes.arrayBuffer());
  const mime = imgRes.headers.get('content-type') || 'image/jpeg';
  return {
    provider: 'fal',
    model: 'fal-ai/flux/schnell',
    imageDataUrl: `data:${mime};base64,${buf.toString('base64')}`,
    promptUsed: prompt,
  };
}

async function runHuggingFaceRender(prompt: string, token: string, seed: number): Promise<RenderResult> {
  const res = await fetch(
    'https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'image/jpeg',
      },
      body: JSON.stringify({
        inputs: prompt,
        parameters: { width: 768, height: 1024, num_inference_steps: 4, seed },
      }),
    },
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new ApiError(
      res.status === 401 || res.status === 403 ? 401 : res.status === 429 ? 429 : 502,
      'hf_render_error',
      `Hugging Face FLUX вернул HTTP ${res.status}: ${errText.slice(0, 180)}`,
    );
  }

  const contentType = res.headers.get('content-type') || 'image/jpeg';
  if (!contentType.startsWith('image/')) {
    const txt = await res.text().catch(() => '');
    throw new ApiError(502, 'hf_non_image', `Hugging Face вернул неожиданный ответ: ${txt.slice(0, 160)}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  return {
    provider: 'huggingface',
    model: 'FLUX.1-schnell',
    imageDataUrl: `data:${contentType};base64,${buf.toString('base64')}`,
    promptUsed: prompt,
  };
}

async function resolveImageToInline(urlOrData: string): Promise<{ mime_type: string; data: string } | null> {
  const trimmed = urlOrData.trim();
  const match = trimmed.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (match) {
    const mime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1]!;
    const buf = Buffer.from(match[2]!, 'base64');
    if (buf.byteLength > 6_000_000 || !validateImageMagicBytes(buf, mime)) return null;
    return { mime_type: mime, data: match[2]! };
  }
  if (/^https:\/\//i.test(trimmed)) {
    // SSRF defense: ONLY allow SAMMI's own HTTPS CDN / Vercel Blob origins, never arbitrary or internal hosts
    if (!isAllowedRemoteImageUrl(trimmed)) {
      return null;
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5_000);
      let r: Response;
      try {
        r = await fetch(trimmed, { redirect: 'error', signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }
      if (!r.ok) return null;
      const rawMime = (r.headers.get('content-type') || '').split(';')[0]!.trim().toLowerCase();
      const mime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) return null;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.byteLength === 0 || buf.byteLength > 6_000_000) return null;
      if (!validateImageMagicBytes(buf, mime)) return null;
      return { mime_type: mime, data: buf.toString('base64') };
    } catch {
      return null;
    }
  }
  return null;
}

async function runGeminiImageRender(req: RenderRequest, prompt: string, key: string): Promise<RenderResult> {
  const candidates = Array.from(
    new Set(
      [
        process.env.GEMINI_IMAGE_MODEL?.trim(),
        'gemini-3.1-flash-image',
        'gemini-3.1-flash-lite-image',
        'gemini-nano-banana-3',
        'gemini-2.5-flash-image',
      ].filter((m): m is string => Boolean(m)),
    ),
  );

  const parts: Array<Record<string, unknown>> = [];
  const refSource = req.referenceImageDataUrl;
  const refInline = refSource ? await resolveImageToInline(refSource) : null;
  if (refInline) {
    parts.push({ inline_data: refInline });
  }
  parts.push({ text: prompt });

  let lastErr: ApiError | null = null;
  for (const model of candidates) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: { responseModalities: ['IMAGE'] },
        }),
      },
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const isFreeTierZero = res.status === 429 && /free_tier|limit:\s*0/i.test(errText);
      lastErr = new ApiError(
        res.status === 429 ? 429 : res.status === 401 || res.status === 403 ? 401 : 502,
        'gemini_image_error',
        res.status === 429
          ? 'На этом ключе Google AI Studio квота на генерацию фото = 0 (нужен Pay-as-you-go billing).'
          : `Gemini Image (${model}) вернул HTTP ${res.status}: ${errText.slice(0, 180)}`,
      );
      // Fast-fail if the key is on Free Tier (limit: 0) or invalid so we fall back to FLUX in <200ms
      if (isFreeTierZero || res.status === 400 || res.status === 401 || res.status === 403) {
        throw lastErr;
      }
      continue;
    }

    const json = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> };
      }>;
    };
    const inline = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
    if (!inline?.data) {
      lastErr = new ApiError(502, 'gemini_empty_image', `Gemini Image (${model}) не вернул изображение.`);
      continue;
    }

    return {
      provider: 'gemini',
      model,
      imageDataUrl: `data:${inline.mimeType || 'image/png'};base64,${inline.data}`,
      promptUsed: prompt,
    };
  }

  throw lastErr ?? new ApiError(502, 'gemini_empty_image', 'Gemini Image не вернул изображение.');
}

async function runFluxSpaceRender(prompt: string, seed: number, variant: 'schnell' | 'dev' = 'schnell'): Promise<RenderResult> {
  const baseUrl =
    variant === 'dev'
      ? 'https://black-forest-labs-flux-1-dev.hf.space'
      : 'https://black-forest-labs-flux-1-schnell.hf.space';
  const payload =
    variant === 'dev'
      ? [prompt, seed, false, 768, 1024, 3.5, 16]
      : [prompt, seed, false, 768, 1024, 4];

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), variant === 'dev' ? 18_000 : 12_000);
  try {
    const startRes = await fetch(`${baseUrl}/gradio_api/call/infer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: payload }),
      signal: controller.signal,
    });
    if (!startRes.ok) {
      const txt = await startRes.text().catch(() => '');
      throw new ApiError(502, 'flux_space_init_error', `FLUX Studio HTTP ${startRes.status}: ${txt.slice(0, 140)}`);
    }
    const { event_id: eventId } = (await startRes.json()) as { event_id?: string };
    if (!eventId) {
      throw new ApiError(502, 'flux_space_no_event', 'FLUX Studio не вернул event_id.');
    }

    const sseRes = await fetch(`${baseUrl}/gradio_api/call/infer/${encodeURIComponent(eventId)}`, {
      signal: controller.signal,
    });
    if (!sseRes.ok) {
      throw new ApiError(502, 'flux_space_stream_error', `FLUX Studio stream HTTP ${sseRes.status}`);
    }
    const sseText = await sseRes.text();
    if (/event:\s*error/i.test(sseText)) {
      throw new ApiError(503, 'flux_space_quota', 'FLUX Studio временно занят.');
    }
    const dataMatch = /event:\s*complete[\s\S]*?data:\s*(\[[\s\S]*?\])(?:\r?\n|$)/i.exec(sseText);
    if (!dataMatch?.[1]) {
      throw new ApiError(502, 'flux_space_parse_error', 'FLUX Studio не вернул ссылку на изображение.');
    }
    const parsed = JSON.parse(dataMatch[1]) as Array<{ url?: string; path?: string }>;
    const imgUrl = parsed[0]?.url || (parsed[0]?.path ? `${baseUrl}/gradio_api/file=${parsed[0].path}` : '');
    if (!imgUrl) {
      throw new ApiError(502, 'flux_space_empty_url', 'FLUX Studio вернул пустую ссылку на фото.');
    }

    const imgRes = await fetch(imgUrl, { signal: controller.signal });
    if (!imgRes.ok) {
      throw new ApiError(502, 'flux_space_download_error', `Не удалось загрузить фото (HTTP ${imgRes.status}).`);
    }
    const buf = Buffer.from(await imgRes.arrayBuffer());
    const mime = imgRes.headers.get('content-type') || 'image/webp';
    return {
      provider: 'flux_space',
      model: variant === 'dev' ? 'FLUX.1-dev' : 'FLUX.1-schnell',
      imageDataUrl: `data:${mime};base64,${buf.toString('base64')}`,
      promptUsed: prompt,
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function runZImageSpaceRender(prompt: string, seed: number): Promise<RenderResult> {
  const baseUrl = 'https://tongyi-mai-z-image-turbo.hf.space';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14_000);
  try {
    const startRes = await fetch(`${baseUrl}/gradio_api/call/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: [prompt, '768x1024 ( 3:4 )', seed, 8, 3, false, []] }),
      signal: controller.signal,
    });
    if (!startRes.ok) {
      throw new ApiError(502, 'zimage_init_error', `Z-Image HTTP ${startRes.status}`);
    }
    const { event_id: eventId } = (await startRes.json()) as { event_id?: string };
    if (!eventId) throw new ApiError(502, 'zimage_no_event', 'Z-Image не вернул event_id.');

    const sseRes = await fetch(`${baseUrl}/gradio_api/call/generate/${encodeURIComponent(eventId)}`, {
      signal: controller.signal,
    });
    if (!sseRes.ok) throw new ApiError(502, 'zimage_stream_error', `Z-Image stream HTTP ${sseRes.status}`);
    const sseText = await sseRes.text();
    if (/event:\s*error/i.test(sseText)) {
      throw new ApiError(503, 'zimage_quota', 'Z-Image временно занят.');
    }
    const dataMatch = /event:\s*complete[\s\S]*?data:\s*(\[[\s\S]*?\])(?:\r?\n|$)/i.exec(sseText);
    if (!dataMatch?.[1]) throw new ApiError(502, 'zimage_parse_error', 'Z-Image не вернул ссылку.');
    const parsed = JSON.parse(dataMatch[1]) as unknown[];
    const first = parsed[0] as Array<{ image?: { url?: string; path?: string }; url?: string }> | { url?: string; path?: string } | undefined;
    const item = Array.isArray(first) ? first[0] : first;
    const imgUrl =
      (item && 'image' in item ? item.image?.url || (item.image?.path ? `${baseUrl}/gradio_api/file=${item.image.path}` : '') : '') ||
      (item && 'url' in item ? item.url || '' : '');
    if (!imgUrl) throw new ApiError(502, 'zimage_empty_url', 'Z-Image вернул пустой URL.');

    const imgRes = await fetch(imgUrl, { signal: controller.signal });
    if (!imgRes.ok) throw new ApiError(502, 'zimage_download_error', `Z-Image download HTTP ${imgRes.status}`);
    const buf = Buffer.from(await imgRes.arrayBuffer());
    const mime = imgRes.headers.get('content-type') || 'image/webp';
    return {
      provider: 'flux_space',
      model: 'Z-Image-Turbo',
      imageDataUrl: `data:${mime};base64,${buf.toString('base64')}`,
      promptUsed: prompt,
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function runAiHordeRender(
  prompt: string,
  seed: number,
  opts: { isCropped: boolean; isBlazerOrCoat: boolean; hasPrintText: boolean },
): Promise<RenderResult> {
  const negExtra = opts.isCropped && !opts.isBlazerOrCoat ? ', long coat, hip-length blazer, suit jacket, trench coat' : '';
  const negText = opts.hasPrintText ? '' : ', text';
  // Flux.1-Schnell fp8 at 576x768, 4 steps, k_euler, cfg 1 costs only 5.0 kudos (avoids HTTP 403 KudosUpfront!)
  const submitRes = await fetch('https://aihorde.net/api/v2/generate/async', {
    method: 'POST',
    headers: {
      apikey: '0000000000',
      'Content-Type': 'application/json',
      'Client-Agent': 'SAMMI-FashionTech:1.0:studio',
    },
    body: JSON.stringify({
      prompt: `${prompt} ### head, face, eyes, lips, hair, portrait, full head, skull, chin${negExtra}, blurry, deformed, cartoon, watermark${negText}, low quality, nsfw`,
      params: {
        sampler_name: 'k_euler',
        cfg_scale: 1,
        seed: String(seed),
        width: 576,
        height: 768,
        steps: 4,
        n: 1,
      },
      nsfw: false,
      censor_nsfw: true,
      trusted_workers: false,
      slow_workers: true,
      r2: true,
      models: ['Flux.1-Schnell fp8 (Compact)'],
    }),
  });
  if (!submitRes.ok) {
    throw new ApiError(502, 'aihorde_submit_error', `Резервный рендер временно недоступен (HTTP ${submitRes.status}).`);
  }
  const { id } = (await submitRes.json()) as { id?: string };
  if (!id) throw new ApiError(502, 'aihorde_no_id', 'Резервный рендер не вернул ID задачи.');

  for (let attempt = 0; attempt < 12; attempt++) {
    await new Promise((r) => setTimeout(r, 2000));
    const checkRes = await fetch(`https://aihorde.net/api/v2/generate/check/${encodeURIComponent(id)}`, {
      headers: { 'Client-Agent': 'SAMMI-FashionTech:1.0:studio' },
    });
    if (!checkRes.ok) continue;
    const chk = (await checkRes.json()) as { done?: boolean; faulted?: boolean; wait_time?: number };
    if (chk.faulted) throw new ApiError(502, 'aihorde_faulted', 'Резервный рендер прерван.');
    // Abort early if anonymous queue exceeds 120s so client can immediately fall back to user's own IP!
    if (attempt >= 1 && typeof chk.wait_time === 'number' && chk.wait_time > 120) {
      throw new ApiError(503, 'aihorde_queue_long', 'Очередь резервного рендера переполнена.');
    }
    if (chk.done) {
      const statusRes = await fetch(`https://aihorde.net/api/v2/generate/status/${encodeURIComponent(id)}`, {
        headers: { 'Client-Agent': 'SAMMI-FashionTech:1.0:studio' },
      });
      const st = (await statusRes.json()) as {
        generations?: Array<{ img?: string; model?: string }>;
      };
      const gen = st.generations?.[0];
      if (!gen?.img) throw new ApiError(502, 'aihorde_empty', 'Резервный рендер не вернул картинку.');
      if (gen.img.startsWith('http')) {
        const imgRes = await fetch(gen.img);
        const buf = Buffer.from(await imgRes.arrayBuffer());
        const mime = imgRes.headers.get('content-type') || 'image/webp';
        return {
          provider: 'aihorde',
          model: gen.model || 'FLUX.1-Schnell',
          imageDataUrl: `data:${mime};base64,${buf.toString('base64')}`,
          promptUsed: prompt,
        };
      }
      return {
        provider: 'aihorde',
        model: gen.model || 'FLUX.1-Schnell',
        imageDataUrl: `data:image/webp;base64,${gen.img}`,
        promptUsed: prompt,
      };
    }
  }
  throw new ApiError(504, 'aihorde_timeout', 'Сервер рендера сейчас перегружен — попробуйте ещё раз через пару секунд.');
}

export async function runPhotorealisticRender(
  req: RenderRequest,
  auth: { provider: ImageRenderProviderId; key: string },
): Promise<RenderResult> {
  const prompt = buildEditorialRenderPrompt(req);
  const baseSeed = computeDesignSeed(req);
  // Distinct per-angle offset prevents FLUX.2/FLUX.1 from snapping 90°/270° side profiles back into the 0° front latent pose!
  const angleOffset = req.angle === 'right' ? 17 : req.angle === 'back' ? 31 : req.angle === 'left' ? 47 : 0;
  const seed = baseSeed + angleOffset;
  if (auth.provider === 'fal') return runFalRender(prompt, auth.key, seed);
  if (auth.provider === 'cloudflare') {
    try {
      return await runCloudflareRender(req, prompt, auth.key, seed);
    } catch {
      // Fall through cleanly to public FLUX / Z-Image / AI Horde chain if daily free neurons cap is reached
    }
  }
  if (auth.provider === 'huggingface') return runHuggingFaceRender(prompt, auth.key, seed);
  if (auth.provider === 'gemini') return runGeminiImageRender(req, prompt, auth.key);

  // If server GEMINI_API_KEY has billing enabled, use live Gemini 3.1 Flash Image / Nano Banana first
  // (fast-fails in ~150ms on Free Tier limit:0 and falls cleanly into the FLUX chain below).
  const serverGemKey = process.env.GEMINI_API_KEY?.trim();
  if (serverGemKey) {
    try {
      return await runGeminiImageRender(req, prompt, serverGemKey);
    } catch {
      // Fall through cleanly to public FLUX / Z-Image / AI Horde chain
    }
  }

  const isBlazerOrCoat =
    req.garmentType === 'coat' ||
    (req.garmentType === 'jacket' &&
      (req.details.collar === 'lapel' || /пиджак|блейзер|жакет|blazer/i.test(req.userPrompt ?? '')));

  // Consistent FLUX/Z-Image chain with deterministic seed:
  // FLUX.1-schnell Space -> FLUX.1-dev Space -> Z-Image-Turbo Space -> 5-kudos AI Horde Flux.1-Schnell fp8
  try {
    return await runFluxSpaceRender(prompt, seed, 'schnell');
  } catch {
    try {
      return await runFluxSpaceRender(prompt, seed, 'dev');
    } catch {
      try {
        return await runZImageSpaceRender(prompt, seed);
      } catch {
        return await runAiHordeRender(prompt, seed, {
          isCropped: req.details.length === 'cropped',
          isBlazerOrCoat,
          hasPrintText: req.details.printText.trim().length > 0,
        });
      }
    }
  }
}

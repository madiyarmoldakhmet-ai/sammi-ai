import type {
  CreateGarmentDetails,
  CreateGarmentType,
  FabricItem,
  PlacedGarmentDetail,
} from '@/features/platform/types';
import type { BodyType, ViewDirectionIndex } from './ThreeGarmentViewer';
import { summarizeConstructionEn } from './constructiveElements';

export type RenderProviderId = 'fal' | 'cloudflare' | 'huggingface' | 'gemini' | 'flux_space' | 'aihorde';

export interface RenderStatus {
  configured: boolean;
  provider: RenderProviderId | null;
  mode: 'server' | 'browser_key' | 'unconfigured';
}

export interface PhotorealisticRenderResponse {
  provider: RenderProviderId;
  model: string;
  imageDataUrl: string;
  promptUsed: string;
}

export interface RenderPlacedDetailPayload {
  kind: string;
  label: string;
  zone: string;
  colorHex?: string;
}

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api').replace(/\/+$/, '');
const FLUX_SCHNELL_URL = 'https://black-forest-labs-flux-1-schnell.hf.space';
const FLUX_DEV_URL = 'https://black-forest-labs-flux-1-dev.hf.space';
const ZIMAGE_URL = 'https://tongyi-mai-z-image-turbo.hf.space';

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

const PLACED_DETAIL_EN: Record<string, string> = {
  button_classic: 'round classic button',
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
  bow_ribbon: 'satin ribbon bow',
  bow_butterfly: 'large oversized butterfly satin bow',
  bow_minimal: 'delicate thin balletcore ribbon bow',
  bow_double: 'layered double-loop satin bow',
  bow_long_tails: 'satin ribbon bow with long trailing ribbons',
  bow_pearl: 'satin ribbon bow with pearl centerpiece',
  pocket_patch: 'stitched square patch pocket',
  pocket_cargo: '3D cargo flap pocket',
  pocket_welt: 'tailored welt pocket',
  pocket_zip: 'exposed zippered pocket',
  pocket_heart: 'large stitched heart-shaped patch pocket',
  zipper_silver: 'exposed silver metal zipper',
  belt_buckle: 'metallic belt buckle strap',
  stud_metal: 'metallic pyramid stud rivet',
  grommet_eyelet: 'metal grommet eyelet',
  chain_accent: 'draped silver decorative chain',
  safety_pin: 'oversized couture safety pin brooch',
  patch_sammi: 'embroidered crest patch',
  rhinestone_star: 'sparkling crystal star brooch',
  flower_rosette: 'large 3D sculptural fabric rose rosette brooch',
  ribbon_lace: 'corset ribbon lace-up detail',
  epaulette_strap: 'buttoned shoulder epaulette tab',
};

function describeHexEn(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return 'classic';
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
  if (h >= 14 && h < 38) return l < 0.35 ? 'espresso brown' : 'camel beige';
  if (h >= 38 && h < 66) return l > 0.65 ? 'cream beige' : 'gold yellow';
  if (h >= 66 && h < 165) return l > 0.62 ? 'mint green' : 'emerald green';
  if (h >= 165 && h < 210) return 'sky blue';
  return l < 0.28 ? 'dark indigo blue' : 'classic blue';
}

export function summarizePlacedDetailsForRender(
  placedDetails: PlacedGarmentDetail[] | undefined,
  garmentType: CreateGarmentType,
): RenderPlacedDetailPayload[] {
  if (!placedDetails || placedDetails.length === 0) return [];
  const isBottom = garmentType === 'jeans' || garmentType === 'trousers' || garmentType === 'skirt';
  const isLongUpper = garmentType === 'dress' || garmentType === 'coat';
  return placedDetails.slice(0, 24).map((d) => {
    const face =
      d.nz > 0.35
        ? 'front'
        : d.nz < -0.35
          ? 'back'
          : d.nx >= 0
            ? 'left side'
            : 'right side';
    const lr = Math.abs(d.x) < 0.045 ? 'center' : d.x > 0 ? 'left' : 'right';
    const vert = isBottom
      ? d.y > 0.86
        ? 'waistband'
        : d.y > 0.58
          ? 'thigh'
          : 'lower hem'
      : d.y > 1.24
        ? 'upper chest'
        : d.y > 1.04
          ? 'chest'
          : isLongUpper && d.y < 0.82
            ? 'lower skirt hem'
            : 'waist';
    const zone = face === 'front' || face === 'back' ? `${face} ${lr} ${vert}` : `${face} ${vert}`;
    return {
      kind: d.kind,
      label: d.label,
      zone,
      colorHex: d.colorHex,
    };
  });
}

export function computeClientDesignSeed(input: {
  garmentType: CreateGarmentType;
  fabric: FabricItem;
  details: CreateGarmentDetails;
  placedDetails?: PlacedGarmentDetail[];
}): number {
  const sig = JSON.stringify({
    g: input.garmentType,
    h: input.fabric.hex,
    m: input.fabric.materialType,
    d: input.details,
    p: (input.placedDetails ?? []).map((x) => `${x.kind}:${x.colorHex ?? ''}`),
  });
  let hash = 2166136261;
  for (let i = 0; i < sig.length; i++) {
    hash ^= sig.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 900_000) + 10_000;
}

function directionToAngle(dir: ViewDirectionIndex): 'front' | 'right' | 'back' | 'left' {
  if (dir === 1) return 'right';
  if (dir === 2) return 'back';
  if (dir === 3) return 'left';
  return 'front';
}

export function buildClientPrompt(input: {
  garmentType: CreateGarmentType;
  fabric: FabricItem;
  details: CreateGarmentDetails;
  bodyType: BodyType;
  heightCm: number;
  weightKg: number;
  placedDetails?: PlacedGarmentDetail[];
  directionIndex: ViewDirectionIndex;
  renderMode?: 'on_model' | 'studio_garment';
  editInstruction?: {
    zone: string;
    action: 'add' | 'remove' | 'replace';
    detail: string;
  };
  userPrompt?: string;
}): string {
  const promptTxt = input.userPrompt ?? '';
  const colorEn = describeHexEn(input.fabric.hex);
  const materialEn = MATERIAL_EN[input.fabric.materialType] ?? 'woven fabric';
  const isDenim = input.fabric.materialType === 'Деним' || /деним|джинс|denim/i.test(input.fabric.name);
  const isLeather = input.fabric.materialType === 'Эко-кожа' || /косух|кожан|leather|biker|moto/i.test(promptTxt);
  const isBlazer =
    input.garmentType === 'jacket' &&
    !isDenim &&
    !isLeather &&
    (input.details.collar === 'lapel' || /пиджак|блейзер|жакет|blazer|suit/i.test(promptTxt));

  const isCropped = input.details.length === 'cropped';
  const isMaxi = input.details.length === 'maxi';
  const isMidi = input.details.length === 'midi';
  const isElongated = input.details.length === 'elongated';
  const isLowRise =
    input.details.waistRise === 'low' ||
    input.details.waistRise === 'ultra_low' ||
    /низк\w*\s+посадк|low[- ]?rise/i.test(promptTxt);
  const isHighRise =
    input.details.waistRise === 'high' ||
    input.details.waistRise === 'ultra_high' ||
    /высок\w*\s+посадк|high[- ]?rise/i.test(promptTxt);
  const isFlare =
    input.details.legStyle === 'flare' ||
    input.details.legStyle === 'bell_bottom' ||
    input.details.legStyle === 'bootcut' ||
    input.details.legStyle === 'kick_flare' ||
    /кл[её]ш|flare|bell[- ]?bottom/i.test(promptTxt);
  const isWide =
    input.details.legStyle === 'wide' ||
    input.details.legStyle === 'extra_wide' ||
    input.details.legStyle === 'baggy' ||
    input.details.legStyle === 'balloon' ||
    input.details.legStyle === 'barrel' ||
    input.details.legStyle === 'parachute' ||
    /труб|палаццо|широк|wide[- ]?leg|barrel|baggy/i.test(promptTxt);
  const isSkinny =
    input.details.legStyle === 'skinny' ||
    input.details.legStyle === 'super_skinny' ||
    input.details.legStyle === 'slim';

  const fitAdj =
    input.details.fit === 'oversized'
      ? 'oversized boxy '
      : input.details.fit === 'slim'
        ? 'slim fitted '
        : input.details.fit === 'relaxed'
          ? 'relaxed '
          : '';
  const patternAdj =
    input.details.pattern === 'plaid'
      ? 'tartan plaid check '
      : input.details.pattern === 'floral'
        ? 'botanical floral-print '
        : input.details.pattern === 'polka_dot'
          ? 'polka-dot '
          : input.details.pattern === 'leopard'
            ? 'leopard-print '
            : input.details.pattern === 'minimal_stripe'
              ? 'pinstripe '
              : '';
  const sleevePhrase =
    input.details.sleeves === 'sleeveless'
      ? ', sleeveless'
      : input.details.sleeves === 'short'
        ? ' with short sleeves'
        : input.details.sleeves === 'long' || input.details.sleeves === 'dropped' || input.details.sleeves === 'raglan'
          ? ' with long sleeves'
          : '';

  const angleMap: Record<ViewDirectionIndex, string> = {
    0: 'front view facing directly toward camera, standing straight upright, feet together, arms relaxed straight down at sides',
    1: 'strict 90-degree side profile view, body turned completely sideways facing strictly toward the left edge of the frame, pure side silhouette with one shoulder and one arm closest to camera, garment side seam centered vertically',
    2: 'strict rear back view facing directly away from camera, standing straight upright, feet together, arms relaxed down at sides',
    3: 'strict 90-degree side profile view, body turned completely sideways facing strictly toward the right edge of the frame, pure side silhouette with one shoulder and one arm closest to camera, garment side seam centered vertically',
  };

  const styleNameClean = input.details.styleName?.trim();
  const garmentForm = input.details.garmentForm;
  const isOnePieceForm =
    garmentForm === 'jumpsuit' ||
    garmentForm === 'romper' ||
    garmentForm === 'overalls' ||
    garmentForm === 'catsuit' ||
    garmentForm === 'bodysuit' ||
    garmentForm === 'swimsuit' ||
    garmentForm === 'kimono' ||
    garmentForm === 'abaya' ||
    garmentForm === 'kaftan' ||
    garmentForm === 'sari';

  let garmentHero = `${isCropped ? 'cropped waist-length ' : ''}${fitAdj || 'fitted '}${colorEn} ${patternAdj}${materialEn} t-shirt${sleevePhrase}`;
  if (styleNameClean) {
    const riseHint =
      input.details.waistRise === 'ultra_low'
        ? 'ultra low-rise '
        : input.details.waistRise === 'low'
          ? 'low-rise '
          : input.details.waistRise === 'ultra_high'
            ? 'ultra high-rise '
            : input.details.waistRise === 'high'
              ? 'high-waisted '
              : '';
    const finishHint =
      input.details.surfaceFinish && input.details.surfaceFinish !== 'standard'
        ? `${input.details.surfaceFinish.replace('_', ' ')} `
        : '';
    const beltHint = input.details.belted ? ' with matching waist belt' : '';
    const dbHint = input.details.doubleBreasted ? ' double-breasted' : '';
    garmentHero = `${riseHint}${fitAdj}${colorEn} ${patternAdj}${finishHint}${materialEn} ${styleNameClean.toLowerCase()}${dbHint}${beltHint}${sleevePhrase}`;
  } else if (input.garmentType === 'jacket') {
    if (isBlazer) {
      const blazerMat = materialEn === 'matte technical fabric' ? 'wool suiting' : materialEn;
      garmentHero = `${isCropped ? 'cropped waist-length ' : isElongated ? 'longline ' : ''}${fitAdj}tailored structured ${colorEn} ${patternAdj}${blazerMat} blazer suit jacket with crisp notched lapels${sleevePhrase}`;
    } else if (isLeather) {
      garmentHero = `${isCropped ? 'cropped waist-length ' : ''}${fitAdj}structured ${colorEn} smooth leather moto biker jacket${sleevePhrase}`;
    } else if (isDenim) {
      garmentHero = isCropped
        ? `very short waist-length cropped ${colorEn} denim jean trucker jacket ending above the belly button with contrast ochre denim stitching${sleevePhrase}`
        : `${fitAdj}${colorEn} denim jean trucker jacket with contrast ochre denim stitching${sleevePhrase}`;
    } else {
      garmentHero = isCropped
        ? `very short waist-length cropped ${colorEn} ${patternAdj}${materialEn} jacket ending above the belly button${sleevePhrase}`
        : `${isElongated ? 'longline ' : ''}${fitAdj}${colorEn} ${patternAdj}${materialEn} jacket${sleevePhrase}`;
    }
  } else if (input.garmentType === 'jeans') {
    const rise = isLowRise
      ? 'ultra low-rise (waistband sitting low on the hip bones exposing bare midriff/navel)'
      : isHighRise
        ? 'high-waisted'
        : 'mid-rise';
    const cut = isFlare
      ? 'dramatic wide bell-bottom flare jeans fitted to the knee and flaring wide to the floor'
      : isWide
        ? 'wide-leg palazzo denim jeans'
        : isSkinny
          ? 'skinny fitted denim jeans'
          : 'straight-leg denim jeans';
    garmentHero = `${rise} ${colorEn} ${patternAdj}${cut}`;
  } else if (input.garmentType === 'trousers') {
    const rise = isLowRise ? 'low-rise ' : isHighRise ? 'high-waisted ' : '';
    const cut = isFlare
      ? 'flared bell-bottom trousers'
      : isWide
        ? 'dramatic wide-leg palazzo trousers flowing to the floor'
        : isSkinny
          ? 'slim tapered tailored trousers'
          : 'tailored straight-leg trousers';
    garmentHero = `${rise}${colorEn} ${patternAdj}${materialEn} ${cut}`;
  } else if (input.garmentType === 'skirt') {
    const rise = isLowRise ? 'low-rise ' : isHighRise ? 'high-waisted ' : '';
    const len = isCropped ? 'short mini' : isMidi ? 'midi' : isMaxi ? 'floor-length maxi' : 'above-knee';
    garmentHero = `${rise}${len} ${colorEn} ${patternAdj}${materialEn} skirt`;
  } else if (input.garmentType === 'dress') {
    const len = isCropped ? 'short mini' : isMidi ? 'midi' : isMaxi ? 'floor-length maxi' : 'knee-length';
    const neck = input.details.collar === 'v_neck' ? ' with V-neckline' : '';
    garmentHero = `${len} ${fitAdj || 'tailored '}${colorEn} ${patternAdj}${materialEn} dress${neck}${sleevePhrase}`;
  } else if (input.garmentType === 'coat') {
    const len = isCropped ? 'short cropped' : isMaxi ? 'ankle-length maxi' : 'long tailored';
    const lapel = input.details.collar === 'lapel' ? ' with wide notched lapels' : '';
    garmentHero = `${len} ${fitAdj}${colorEn} ${patternAdj}${materialEn} overcoat${lapel}${sleevePhrase}`;
  } else if (input.garmentType === 'hoodie') {
    const isCrewSweater = !input.details.hood && input.details.collar !== 'hood';
    garmentHero = isCrewSweater
      ? `${isCropped ? 'cropped waist-length ' : ''}${fitAdj}${colorEn} ${patternAdj}${materialEn} knitted crewneck pullover sweater (no hood)${sleevePhrase}`
      : `${isCropped ? 'cropped waist-length ' : ''}${fitAdj}${colorEn} ${patternAdj}${materialEn} pullover hoodie with hood${sleevePhrase}`;
  } else if (input.garmentType === 'shirt') {
    garmentHero = `${isCropped ? 'cropped waist-length ' : ''}${fitAdj}${colorEn} ${patternAdj}${materialEn} button-down shirt with classic pointed collar${sleevePhrase}`;
  }

  // Filter placed details strictly to the currently visible side (never leak front-center buttons onto 90°/270° profiles!)
  const angleName = directionToAngle(input.directionIndex);
  const placedSummary = summarizePlacedDetailsForRender(input.placedDetails, input.garmentType).filter((p) => {
    const z = p.zone.toLowerCase();
    if (angleName === 'front') return z.startsWith('front');
    if (angleName === 'back') return z.startsWith('back');
    if (angleName === 'right') return z.startsWith('left side') || z.startsWith('right side');
    if (angleName === 'left') return z.startsWith('right side') || z.startsWith('left side');
    return true;
  });

  const isBottomGarment =
    input.garmentType === 'jeans' || input.garmentType === 'trousers' || input.garmentType === 'skirt';
  const placedPhrases: string[] = [];
  const hasCustomButtons = placedSummary.some(
    (p) => p.kind.startsWith('button_') || p.kind === 'toggle_horn' || p.kind === 'snap_button',
  );
  const hasCustomPockets = placedSummary.some((p) => p.kind.startsWith('pocket_'));
  const grouped = new Map<
    string,
    { kind: string; count: number; desc: string; face: string; sideBucket: string; zones: string[]; col: string }
  >();
  for (const p of placedSummary) {
    const desc = PLACED_DETAIL_EN[p.kind] ?? 'decorative couture detail';
    const rawCol = p.colorHex && p.colorHex !== 'fabric' ? describeHexEn(p.colorHex) : '';
    const dLow = desc.toLowerCase();
    const col =
      !rawCol ||
      (dLow.includes('white pearl') && /(white|cream|beige)/.test(rawCol)) ||
      (dLow.includes('gold') && /(gold|yellow)/.test(rawCol)) ||
      (dLow.includes('silver') && /(gray|grey|white)/.test(rawCol)) ||
      (dLow.includes('wood') && /(brown|camel|espresso)/.test(rawCol)) ||
      dLow.includes(rawCol)
        ? ''
        : rawCol;
    const face = p.zone.startsWith('back')
      ? 'back'
      : p.zone.startsWith('left side')
        ? 'left side'
        : p.zone.startsWith('right side')
          ? 'right side'
          : 'front';
    const zLow = p.zone.toLowerCase();
    const sideBucket = zLow.includes('left') ? 'left' : zLow.includes('right') ? 'right' : 'center';
    const key = `${p.kind}|${col}|${face}|${sideBucket}`;
    const ex = grouped.get(key);
    if (ex) {
      ex.count += 1;
      if (!ex.zones.includes(p.zone)) ex.zones.push(p.zone);
    } else {
      grouped.set(key, { kind: p.kind, count: 1, desc, face, sideBucket, zones: [p.zone], col });
    }
  }
  for (const g of grouped.values()) {
    const colPrefix = g.col ? `${g.col} ` : '';
    const isBtn = g.kind.startsWith('button_') || g.kind === 'toggle_horn' || g.kind === 'snap_button';
    if (g.count > 1) {
      const plural = /brooch$|patch$/i.test(g.desc) ? `${g.desc}es` : /s$/i.test(g.desc) ? g.desc : `${g.desc}s`;
      if (isBtn && !isBottomGarment && g.sideBucket === 'center' && g.zones.length > 1) {
        placedPhrases.push(`${g.count} prominent ${colPrefix}${plural} sewn vertically down the ${g.face}`);
      } else if (isBtn && isBottomGarment) {
        const loc = g.zones.length === 1 ? g.zones[0]! : `${g.face} ${g.sideBucket} outer leg thigh`;
        placedPhrases.push(
          `${g.count} large bold ornamental ${colPrefix}${plural} visibly stitched in a vertical row onto the ${loc}`,
        );
      } else {
        placedPhrases.push(
          `${g.count} large prominent ${colPrefix}${plural} visibly sewn onto the ${g.zones.length === 1 ? g.zones[0] : `${g.face} ${g.sideBucket}`}`,
        );
      }
    } else {
      placedPhrases.push(`a large prominent ${colPrefix}${g.desc} visibly sewn onto the ${g.zones[0]}`);
    }
  }

  const detailBits: string[] = [];
  const isFrontAngle = angleName === 'front';
  const isBackAngle = angleName === 'back';
  const wantsGoldButtons = /золот|gold|латун|brass/i.test(promptTxt);
  if (isFrontAngle) {
    if (!hasCustomButtons) {
      if (input.details.buttons === 'metal') {
        detailBits.push(wantsGoldButtons ? 'polished gold metal buttons down the front' : 'polished silver metal buttons down the front');
      } else if (input.details.buttons === 'horn') {
        detailBits.push('horn buttons down the front');
      } else if (input.details.buttons === 'minimal') {
        detailBits.push('minimalist front buttons');
      }
    }
    if (input.details.zipper === 'front_full' && input.details.buttons === 'none' && !hasCustomButtons) {
      detailBits.push('metallic front zipper');
    }
    if (input.details.pockets === 'kangaroo' && !hasCustomPockets) {
      detailBits.push('front kangaroo pocket');
    }
  }
  const constructionEn = summarizeConstructionEn(input.details.construction);
  for (const cp of constructionEn) {
    detailBits.push(cp);
  }
  if (input.details.pattern === 'rhinestones') detailBits.push('sparkling crystal rhinestones scattered over the fabric');
  if (input.details.pattern === 'geometric') detailBits.push('intricate ornamental geometric woven pattern across the fabric');
  if (input.details.surfaceFinish === 'lace') detailBits.push('all-over delicate floral openwork lace fabric with fine scalloped edges');
  if (input.details.surfaceFinish === 'embroidered') detailBits.push('intricate artisanal thread embroidery pattern');
  if (input.details.hemline === 'ruffle') detailBits.push('delicate ruffled trim detail');
  if (input.details.laceZones && input.details.laceZones.length > 0) {
    const lz = input.details.laceZones.map((z) =>
      z === 'hem'
        ? 'delicate scalloped floral lace trim along the bottom hem'
        : z === 'sleeves'
          ? 'delicate scalloped floral lace trim finishing the ends of the sleeves and cuffs'
          : 'delicate scalloped floral lace trim at the neckline and collarbone',
    );
    detailBits.push(lz.join(' and '));
  }
  if (isFrontAngle && input.details.printText.trim()) {
    detailBits.push(`crisp printed chest lettering "${input.details.printText.trim()}"`);
  }
  const gp = input.details.graphicPlacement;
  if (gp && gp !== 'none') {
    const showOnAngle = gp === 'back_center' ? isBackAngle : isFrontAngle;
    if (showOnAngle) {
      const garmentShort =
        input.garmentType === 'hoodie' && !input.details.hood && input.details.collar !== 'hood'
          ? 'sweater'
          : input.garmentType === 'tshirt'
            ? 't-shirt'
            : input.garmentType;
      const locEn: Record<string, string> = {
        center_chest: `center chest of the ${colorEn} ${garmentShort}`,
        left_chest: `left chest of the ${colorEn} ${garmentShort}`,
        right_chest: `right chest of the ${colorEn} ${garmentShort}`,
        bottom_left: `lower-left front corner of the ${colorEn} ${garmentShort} fabric itself (above the ribbed waist hem)`,
        bottom_right: `lower-right front corner of the ${colorEn} ${garmentShort} fabric itself (above the ribbed waist hem)`,
        back_center: `center back of the ${colorEn} ${garmentShort}`,
      };
      const subject = input.details.graphicDescription?.trim() || 'custom illustrated graphic print';
      detailBits.push(`small printed graphic artwork of ${subject} printed directly onto the ${locEn[gp] ?? garmentShort}`);
    }
  }

  const isBottom =
    !isOnePieceForm && (input.garmentType === 'jeans' || input.garmentType === 'trousers' || input.garmentType === 'skirt');
  const isFullLength =
    isOnePieceForm ||
    input.garmentType === 'jeans' ||
    input.garmentType === 'trousers' ||
    input.garmentType === 'coat' ||
    isMaxi ||
    isMidi;
  const topPrefixForBottom =
    isBottom && input.bodyType !== 'male' && (input.directionIndex === 2 || placedPhrases.length === 0)
      ? isLowRise
        ? 'a plain solid black cropped tank top and '
        : 'a plain solid black fitted tank top and '
      : '';
  const companion = isOnePieceForm
    ? 'clean studio styling (one-piece full garment)'
    : isBottom
      ? input.bodyType === 'male'
        ? 'bare torso'
        : isLowRise
          ? 'plain black cropped tank top covering upper back and chest, showing bare waist above the low waistband'
          : 'plain black fitted tank top covering chest and upper back'
      : input.garmentType === 'dress'
        ? 'clean studio styling'
        : 'paired with completely plain solid black fitted athletic shorts (zero prints, zero graphics, zero logos on the shorts)';
  const frameBounds =
    input.directionIndex === 2
      ? isFullLength
        ? 'tight neck-down cropped studio frame from the lower neck and shoulders down to the ankle hem (top border slicing straight across the lower neck so neck exits off the very top edge)'
        : 'tight neck-down cropped studio frame from the lower neck and shoulders down to mid-thigh (top border slicing straight across the lower neck so neck exits off the very top edge)'
      : isFullLength
        ? 'tight neck-down cropped studio frame from the lower neck and collarbone down to the ankle hem (top border slicing straight across the lower neck so neck exits off the very top edge)'
        : 'tight neck-down cropped studio frame from the lower neck and collarbone down to mid-thigh (top border slicing straight across the lower neck so neck exits off the very top edge)';

  const placedClause =
    placedPhrases.length > 0 ? ` decorated with clearly visible ${placedPhrases.slice(0, 10).join(', ')}` : '';
  return [
    `Cropped neck-down fashion e-commerce studio photograph, ${angleMap[input.directionIndex]}, ${frameBounds}.`,
    `A ${input.bodyType === 'male' ? 'athletic male body' : 'slim female body'} (${Math.round(input.heightCm)}cm, ${Math.round(input.weightKg)}kg) wearing ${topPrefixForBottom}${garmentHero}${placedClause}.`,
    detailBits.length > 0 ? `Featuring ${detailBits.slice(0, 6).join(', ')}.` : '',
    `${companion}. Tightly cropped at the very top border across the lower neck so the neck exits seamlessly off the top edge of the frame and only the collarbone and body downward appear in frame. Straight upright posture, natural full arms, feet together, uniform warm cream studio background (#F3EFE8), crisp ${materialEn} texture, soft studio lighting.`,
  ]
    .filter(Boolean)
    .join(' ');
}

async function runBrowserFluxSpaceVariant(
  prompt: string,
  seed: number,
  variant: 'schnell' | 'dev',
): Promise<PhotorealisticRenderResponse> {
  const baseUrl = variant === 'dev' ? FLUX_DEV_URL : FLUX_SCHNELL_URL;
  const payload =
    variant === 'dev'
      ? [prompt, seed, false, 768, 1024, 3.5, 16]
      : [prompt, seed, false, 768, 1024, 4];

  const startRes = await fetch(`${baseUrl}/gradio_api/call/infer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: payload }),
  });
  if (!startRes.ok) {
    throw new Error(`HTTP ${startRes.status}`);
  }
  const { event_id: eventId } = (await startRes.json()) as { event_id?: string };
  if (!eventId) throw new Error('no_event_id');

  const sseRes = await fetch(`${baseUrl}/gradio_api/call/infer/${encodeURIComponent(eventId)}`);
  if (!sseRes.ok) {
    throw new Error(`stream HTTP ${sseRes.status}`);
  }
  const sseText = await sseRes.text();
  if (/event:\s*error/i.test(sseText)) {
    throw new Error('quota_busy');
  }
  const dataMatch = /event:\s*complete[\s\S]*?data:\s*(\[[\s\S]*?\])(?:\r?\n|$)/i.exec(sseText);
  if (!dataMatch?.[1]) {
    throw new Error('no_complete_data');
  }
  const parsed = JSON.parse(dataMatch[1]) as Array<{ url?: string; path?: string }>;
  const imgUrl = parsed[0]?.url || (parsed[0]?.path ? `${baseUrl}/gradio_api/file=${parsed[0].path}` : '');
  if (!imgUrl) throw new Error('empty_url');

  return {
    provider: 'flux_space',
    model: variant === 'dev' ? 'FLUX.1-dev' : 'FLUX.1-schnell',
    imageDataUrl: imgUrl,
    promptUsed: prompt,
  };
}

async function runBrowserZImageVariant(prompt: string, seed: number): Promise<PhotorealisticRenderResponse> {
  const startRes = await fetch(`${ZIMAGE_URL}/gradio_api/call/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: [prompt, '768x1024 ( 3:4 )', seed, 8, 3, false, []] }),
  });
  if (!startRes.ok) throw new Error(`HTTP ${startRes.status}`);
  const { event_id: eventId } = (await startRes.json()) as { event_id?: string };
  if (!eventId) throw new Error('no_event_id');
  const sseRes = await fetch(`${ZIMAGE_URL}/gradio_api/call/generate/${encodeURIComponent(eventId)}`);
  if (!sseRes.ok) throw new Error(`stream HTTP ${sseRes.status}`);
  const sseText = await sseRes.text();
  if (/event:\s*error/i.test(sseText)) throw new Error('quota_busy');
  const dataMatch = /event:\s*complete[\s\S]*?data:\s*(\[[\s\S]*?\])(?:\r?\n|$)/i.exec(sseText);
  if (!dataMatch?.[1]) throw new Error('no_complete_data');
  const parsed = JSON.parse(dataMatch[1]) as unknown[];
  const first = parsed[0] as Array<{ image?: { url?: string; path?: string }; url?: string }> | { url?: string; path?: string } | undefined;
  const item = Array.isArray(first) ? first[0] : first;
  const imgUrl =
    (item && 'image' in item ? item.image?.url || (item.image?.path ? `${ZIMAGE_URL}/gradio_api/file=${item.image.path}` : '') : '') ||
    (item && 'url' in item ? item.url || '' : '');
  if (!imgUrl) throw new Error('empty_url');
  return {
    provider: 'flux_space',
    model: 'Z-Image-Turbo',
    imageDataUrl: imgUrl,
    promptUsed: prompt,
  };
}

async function runBrowserFluxSpaceFallback(
  prompt: string,
  seed: number,
  opts: { isCropped: boolean; isBlazerOrCoat: boolean; hasPrintText: boolean; skipSchnell?: boolean },
): Promise<PhotorealisticRenderResponse> {
  if (!opts.skipSchnell) {
    try {
      return await runBrowserFluxSpaceVariant(prompt, seed, 'schnell');
    } catch {
      await new Promise((r) => setTimeout(r, 1200));
    }
  }
  try {
    return await runBrowserFluxSpaceVariant(prompt, seed, 'dev');
  } catch {
    try {
      return await runBrowserZImageVariant(prompt, seed);
    } catch {
      // Browser-direct 5-kudos AI Horde Flux.1-Schnell fp8 fallback (zero KudosUpfront 403!)
      const negExtra = opts.isCropped && !opts.isBlazerOrCoat ? ', long coat, hip-length blazer, suit jacket' : '';
      const negText = opts.hasPrintText ? '' : ', text';
      const submitRes = await fetch('https://aihorde.net/api/v2/generate/async', {
        method: 'POST',
        headers: {
          apikey: '0000000000',
          'Content-Type': 'application/json',
          'Client-Agent': 'SAMMI-FashionTech:1.0:browser',
        },
        body: JSON.stringify({
          prompt: `${prompt} ### head, face, eyes, lips, hair, portrait, full head, skull${negExtra}, blurry, deformed, watermark${negText}`,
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
        throw new Error('STUDIO_OVERLOADED');
      }
      const { id } = (await submitRes.json()) as { id?: string };
      if (!id) throw new Error('STUDIO_OVERLOADED');
      for (let i = 0; i < 16; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const chk = (await (await fetch(`https://aihorde.net/api/v2/generate/check/${encodeURIComponent(id)}`)).json()) as {
          done?: boolean;
          faulted?: boolean;
          wait_time?: number;
        };
        if (chk.faulted || (i >= 1 && typeof chk.wait_time === 'number' && chk.wait_time > 180)) break;
        if (chk.done) {
          const st = (await (await fetch(`https://aihorde.net/api/v2/generate/status/${encodeURIComponent(id)}`)).json()) as {
            generations?: Array<{ img?: string; model?: string }>;
          };
          const gen = st.generations?.[0];
          if (gen?.img) {
            return {
              provider: 'aihorde',
              model: gen.model || 'FLUX.1-Schnell',
              imageDataUrl: gen.img.startsWith('http') ? gen.img : `data:image/webp;base64,${gen.img}`,
              promptUsed: prompt,
            };
          }
          break;
        }
      }
      throw new Error('STUDIO_OVERLOADED');
    }
  }
}

let cachedServerProvider: RenderProviderId | null | undefined;

export async function fetchRenderStatus(): Promise<RenderStatus> {
  try {
    const res = await fetch(`${API_BASE}/ai/render`, { method: 'GET' });
    if (res.ok) {
      const data = (await res.json()) as { configured?: boolean; provider?: RenderProviderId | null };
      cachedServerProvider = data.provider ?? 'flux_space';
      if (data.configured && data.provider) {
        return { configured: true, provider: data.provider, mode: 'server' };
      }
    }
  } catch {
    cachedServerProvider = 'flux_space';
  }
  return { configured: true, provider: 'flux_space', mode: 'server' };
}

export async function generatePhotorealisticLookbook(input: {
  garmentType: CreateGarmentType;
  fabric: FabricItem;
  details: CreateGarmentDetails;
  bodyType: BodyType;
  heightCm: number;
  weightKg: number;
  measurementsText?: string;
  faceReferenceNote?: boolean;
  facePhotoUrl?: string | null;
  placedDetails?: PlacedGarmentDetail[];
  directionIndex: ViewDirectionIndex;
  renderMode?: 'on_model' | 'studio_garment';
  editInstruction?: {
    zone: string;
    action: 'add' | 'remove' | 'replace';
    detail: string;
  };
  userPrompt?: string;
  garmentSnapshotDataUrl?: string | null;
  referenceImageDataUrl?: string | null;
  seed?: number;
}): Promise<PhotorealisticRenderResponse> {
  const placedSummary = summarizePlacedDetailsForRender(input.placedDetails, input.garmentType);
  const designSeed = input.seed ?? computeClientDesignSeed(input);
  const prompt = buildClientPrompt(input);
  const isBlazerOrCoat =
    input.garmentType === 'coat' ||
    (input.garmentType === 'jacket' &&
      (input.details.collar === 'lapel' || /пиджак|блейзер|жакет|blazer/i.test(input.userPrompt ?? '')));
  const renderOpts = {
    isCropped: input.details.length === 'cropped',
    isBlazerOrCoat,
    hasPrintText: input.details.printText.trim().length > 0,
  };

  if (cachedServerProvider === undefined) {
    await fetchRenderStatus();
  }

  // When server has no paid dedicated key (free flux_space mode), call user's browser FLUX.1-schnell FIRST:
  // ~3s latency with user's own fresh ZeroGPU IP quota instead of waiting on Vercel's shared IP!
  let triedBrowserSchnell = false;
  if (cachedServerProvider === 'flux_space') {
    triedBrowserSchnell = true;
    try {
      return await runBrowserFluxSpaceVariant(prompt, designSeed, 'schnell');
    } catch {
      // Fall through to Vercel server IP (different ZeroGPU IP quota + server cascade)
    }
  }

  try {
    const res = await fetch(`${API_BASE}/ai/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        garmentType: input.garmentType,
        fabricName: input.fabric.name,
        fabricHex: input.fabric.hex,
        fabricShade: input.fabric.shadeName,
        fabricMaterial: input.fabric.materialType,
        fabricComposition: input.fabric.composition,
        details: input.details,
        bodyType: input.bodyType,
        renderMode: input.renderMode ?? 'on_model',
        editInstruction: input.editInstruction,
        heightCm: input.heightCm,
        weightKg: input.weightKg,
        measurementsText: input.measurementsText,
        angle: directionToAngle(input.directionIndex),
        userPrompt: input.userPrompt,
        garmentSnapshotDataUrl: input.garmentSnapshotDataUrl ?? null,
        referenceImageDataUrl: input.referenceImageDataUrl ?? null,
        facePhotoUrl: input.facePhotoUrl ?? null,
        seed: designSeed,
        placedDetails: placedSummary.length > 0 ? placedSummary : undefined,
      }),
    });

    if (res.ok) {
      return (await res.json()) as PhotorealisticRenderResponse;
    }
  } catch {
    // Fall through to remaining browser fallback providers
  }

  return runBrowserFluxSpaceFallback(prompt, designSeed, {
    ...renderOpts,
    skipSchnell: triedBrowserSchnell,
  });
}

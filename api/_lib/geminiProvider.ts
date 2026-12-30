import { z } from 'zod';

const GARMENT_TYPES = ['tshirt', 'hoodie', 'shirt', 'trousers', 'jeans', 'skirt', 'dress', 'jacket', 'coat'] as const;
const COLOR_FAMILIES = [
  'purple', 'pink', 'red', 'burgundy', 'terracotta', 'yellow', 'beige', 'brown',
  'milk', 'gray', 'black', 'emerald', 'mint', 'sky', 'blue', 'navy',
] as const;
const MATERIAL_TYPES = [
  'Хлопок', 'Шерсть', 'Деним', 'Шёлк', 'Лён', 'Полиэстер', 'Кашемир', 'Вельвет', 'Эко-кожа', 'Твид',
] as const;

const POCKETS = ['none', 'patch', 'welt', 'kangaroo', 'cargo'] as const;
const BUTTONS = ['none', 'minimal', 'horn', 'metal', 'concealed'] as const;
const ZIPPERS = ['none', 'front_full', 'half_zip', 'hidden_side'] as const;
const COLLARS = ['crew', 'classic', 'stand', 'lapel', 'v_neck', 'hood'] as const;
const SLEEVES = ['short', 'long', 'dropped', 'sleeveless', 'raglan'] as const;
const CUFFS = ['none', 'ribbed', 'buttoned', 'raw'] as const;
const LENGTHS = ['cropped', 'regular', 'elongated', 'midi', 'maxi'] as const;
const WAIST_RISES = ['ultra_low', 'low', 'mid', 'high', 'ultra_high'] as const;
const LEG_STYLES = [
  'super_skinny', 'skinny', 'slim', 'straight', 'tapered', 'relaxed',
  'flare', 'bell_bottom', 'bootcut', 'kick_flare', 'wide', 'extra_wide',
  'baggy', 'barrel', 'balloon', 'jogger', 'parachute', 'culotte', 'capri', 'cropped_leg',
] as const;
const SKIRT_SILHOUETTES = [
  'pencil', 'a_line', 'circle', 'pleated', 'bubble', 'tulip',
  'mermaid', 'tiered', 'wrap', 'slit', 'asymmetric', 'high_low', 'skort',
] as const;
const GARMENT_FORMS = [
  'standard', 'shorts', 'bermuda', 'micro_shorts', 'biker_shorts',
  'jumpsuit', 'romper', 'overalls', 'catsuit', 'bodysuit', 'swimsuit',
  'vest', 'corset', 'bustier', 'cardigan', 'puffer', 'quilted', 'trench',
  'blazer', 'tuxedo', 'cape', 'poncho', 'shrug', 'sports_bra', 'leggings',
  'kimono', 'abaya', 'kaftan', 'sari',
] as const;
const NECKLINES = [
  'crew', 'v_neck', 'scoop', 'square', 'boat', 'turtleneck', 'mock_neck',
  'off_shoulder', 'one_shoulder', 'halter', 'strapless', 'mandarin', 'collarless', 'tie_neck',
] as const;
const SLEEVE_STYLES = [
  'standard', 'puff', 'bishop', 'bell', 'one_sleeve', 'cold_shoulder', 'spaghetti', 'tank', 'racerback',
] as const;
const HEMLINES = [
  'standard', 'split', 'cuffed', 'folded', 'raw', 'asymmetric', 'high_low',
  'peplum', 'ruffle', 'smocked', 'ruched', 'draped', 'wrap', 'cut_out', 'backless',
] as const;
const SURFACE_FINISHES = [
  'standard', 'distressed', 'ripped', 'patchwork', 'pleated', 'cable_knit', 'ribbed',
  'quilted', 'sequin', 'mesh', 'sheer', 'lace', 'double_breasted', 'belted',
  'faux_fur', 'shearling', 'teddy', 'embroidered',
] as const;
const FITS = ['slim', 'regular', 'relaxed', 'oversized'] as const;
const PATTERNS = [
  'solid',
  'minimal_stripe',
  'geometric',
  'monogram',
  'rhinestones',
  'floral',
  'plaid',
  'polka_dot',
  'leopard',
] as const;

const LACE_ZONES = ['hem', 'sleeves', 'neckline'] as const;
const GRAPHIC_PLACEMENTS = [
  'none',
  'center_chest',
  'left_chest',
  'right_chest',
  'bottom_left',
  'bottom_right',
  'back_center',
] as const;

function safeEnum<T extends readonly [string, ...string[]]>(values: T) {
  return z.unknown().transform((v): T[number] | undefined => {
    if (typeof v !== 'string') return undefined;
    return (values as readonly string[]).includes(v) ? (v as T[number]) : undefined;
  });
}

const ConstructionSpecsSchema = z
  .object({
    collarType: z.unknown().transform((v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : undefined)),
    sleeveType: z.unknown().transform((v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : undefined)),
    cuffType: z.unknown().transform((v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : undefined)),
    necklineType: z.unknown().transform((v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : undefined)),
    pocketType: z.unknown().transform((v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : undefined)),
    closureType: z.unknown().transform((v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : undefined)),
    waistbandType: z.unknown().transform((v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : undefined)),
    hemType: z.unknown().transform((v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : undefined)),
    slitType: z.unknown().transform((v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : undefined)),
    decorativeTypes: z.unknown().transform((v) =>
      Array.isArray(v)
        ? v
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .map((x) => x.trim().slice(0, 80))
            .slice(0, 6)
        : undefined,
    ),
  })
  .transform((obj) => {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) clean[k] = v;
    }
    return Object.keys(clean).length > 0
      ? (clean as {
          collarType?: string;
          sleeveType?: string;
          cuffType?: string;
          necklineType?: string;
          pocketType?: string;
          closureType?: string;
          waistbandType?: string;
          hemType?: string;
          slitType?: string;
          decorativeTypes?: string[];
        })
      : undefined;
  });

export const DetailsPatchSchema = z
  .object({
    pockets: safeEnum(POCKETS),
    buttons: safeEnum(BUTTONS),
    zipper: safeEnum(ZIPPERS),
    collar: safeEnum(COLLARS),
    sleeves: safeEnum(SLEEVES),
    cuffs: safeEnum(CUFFS),
    hood: z.unknown().transform((v) => (typeof v === 'boolean' ? v : undefined)),
    length: safeEnum(LENGTHS),
    lengthAdjustCm: z.unknown().transform((v) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(-20, Math.min(20, Math.round(v))) : undefined,
    ),
    waistRise: safeEnum(WAIST_RISES),
    legStyle: safeEnum(LEG_STYLES),
    skirtSilhouette: safeEnum(SKIRT_SILHOUETTES),
    garmentForm: safeEnum(GARMENT_FORMS),
    neckline: safeEnum(NECKLINES),
    sleeveStyle: safeEnum(SLEEVE_STYLES),
    hemline: safeEnum(HEMLINES),
    surfaceFinish: safeEnum(SURFACE_FINISHES),
    belted: z.unknown().transform((v) => (typeof v === 'boolean' ? v : undefined)),
    doubleBreasted: z.unknown().transform((v) => (typeof v === 'boolean' ? v : undefined)),
    styleName: z.unknown().transform((v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : undefined)),
    construction: z.unknown().transform((v) => {
      if (!v || typeof v !== 'object') return undefined;
      const parsed = ConstructionSpecsSchema.safeParse(v);
      return parsed.success ? parsed.data : undefined;
    }),
    fit: safeEnum(FITS),
    printText: z.unknown().transform((v) => (typeof v === 'string' ? v.slice(0, 24) : undefined)),
    graphicPlacement: safeEnum(GRAPHIC_PLACEMENTS),
    graphicDescription: z.unknown().transform((v) => (typeof v === 'string' ? v.trim().slice(0, 120) : undefined)),
    pattern: safeEnum(PATTERNS),
    laceZones: z.unknown().transform((v) =>
      Array.isArray(v)
        ? v.filter((zItem): zItem is (typeof LACE_ZONES)[number] =>
            typeof zItem === 'string' && (LACE_ZONES as readonly string[]).includes(zItem),
          )
        : undefined,
    ),
  })
  .transform((obj) => {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) clean[k] = v;
    }
    return clean as {
      pockets?: (typeof POCKETS)[number];
      buttons?: (typeof BUTTONS)[number];
      zipper?: (typeof ZIPPERS)[number];
      collar?: (typeof COLLARS)[number];
      sleeves?: (typeof SLEEVES)[number];
      cuffs?: (typeof CUFFS)[number];
      hood?: boolean;
      length?: (typeof LENGTHS)[number];
      lengthAdjustCm?: number;
      waistRise?: (typeof WAIST_RISES)[number];
      legStyle?: (typeof LEG_STYLES)[number];
      skirtSilhouette?: (typeof SKIRT_SILHOUETTES)[number];
      garmentForm?: (typeof GARMENT_FORMS)[number];
      neckline?: (typeof NECKLINES)[number];
      sleeveStyle?: (typeof SLEEVE_STYLES)[number];
      hemline?: (typeof HEMLINES)[number];
      surfaceFinish?: (typeof SURFACE_FINISHES)[number];
      belted?: boolean;
      doubleBreasted?: boolean;
      styleName?: string;
      construction?: {
        collarType?: string;
        sleeveType?: string;
        cuffType?: string;
        necklineType?: string;
        pocketType?: string;
        closureType?: string;
        waistbandType?: string;
        hemType?: string;
        slitType?: string;
        decorativeTypes?: string[];
      };
      fit?: (typeof FITS)[number];
      printText?: string;
      graphicPlacement?: (typeof GRAPHIC_PLACEMENTS)[number];
      graphicDescription?: string;
      pattern?: (typeof PATTERNS)[number];
      laceZones?: Array<(typeof LACE_ZONES)[number]>;
    };
  });

export const CreateChatRequestSchema = z.object({
  message: z.string().max(1500).default(''),
  imageDataUrl: z.string().max(6_000_000).optional().nullable(),
  currentGarment: z.enum(GARMENT_TYPES),
  currentFabricName: z.string().max(120).optional(),
  currentDetailsSummary: z.string().max(900).optional(),
  lang: z.enum(['ru', 'kz', 'en']).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(800),
      }),
    )
    .max(12)
    .optional(),
});

export type CreateChatRequest = z.infer<typeof CreateChatRequestSchema>;

export const GeminiDesignResponseSchema = z.object({
  reply: z.unknown().transform((v) =>
    typeof v === 'string' && v.trim() ? v.trim().slice(0, 2000) : 'Обновил параметры 3D-модели по вашему запросу.',
  ),
  garmentType: safeEnum(GARMENT_TYPES),
  colorFamily: safeEnum(COLOR_FAMILIES),
  materialType: safeEnum(MATERIAL_TYPES),
  suggestedTitle: z.unknown().transform((v) =>
    typeof v === 'string' && v.trim() ? v.trim().slice(0, 120) : undefined,
  ),
  detailsPatch: z.unknown().transform((v) => {
    const parsed = DetailsPatchSchema.safeParse(v && typeof v === 'object' ? v : {});
    return parsed.success ? parsed.data : {};
  }),
  styleNotes: z.unknown().transform((v) =>
    Array.isArray(v)
      ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 6)
      : [],
  ),
});

export type GeminiDesignResponse = z.infer<typeof GeminiDesignResponseSchema>;

export interface GeminiConfig {
  apiKey: string;
  model: string;
}

export function readGeminiConfig(env: NodeJS.ProcessEnv = process.env): GeminiConfig | null {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    apiKey,
    model: env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite',
  };
}

export function parseImageDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1]!;
  return { mimeType, base64: match[2]! };
}

export function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = (fenced?.[1] ?? trimmed).trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('Gemini did not return a JSON object.');
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

const SYSTEM_INSTRUCTION = `Ты — профессиональный AI-дизайнер одежды платформы SAMMI (Fashion-Tech, Казахстан).
Твоя задача: проанализировать текстовое описание пользователя и/или прикреплённое фото (фото одежды, референс из Pinterest или рисунок от руки), понять конструкцию изделия и вернуть СТРОГО валидный JSON без лишнего текста.

Допустимые значения полей:
- garmentType: "tshirt" | "hoodie" | "shirt" | "trousers" | "jeans" | "skirt" | "dress" | "jacket" | "coat"
  - ВАЖНО: «джинсовая накидка / джинсовая куртка / джинсовка / короткая куртка» -> garmentType: "jacket", materialType: "Деним", colorFamily: "blue" если не указан другой цвет, collar: "classic", buttons: "metal", zipper: "none", length: "cropped" если указано «укороченная / короткая»!
  - ВАЖНО: «пиджак / блейзер / жакет / blazer» -> garmentType: "jacket", garmentForm: "blazer", collar: "lapel" (НО если просят «без воротника / collarless» -> collar: "crew", neckline: "collarless"!), materialType: "Шерсть" (если не указан другой материал), zipper: "none", pockets: "welt". Строго сохраняй ВСЕ комбинации одновременно: например Cropped + Oversized -> length: "cropped", fit: "oversized"; Fitted + Single-breasted -> fit: "slim", doubleBreasted: false; Boxy + Double-breasted -> fit: "oversized", doubleBreasted: true; Cropped + Collarless -> length: "cropped", collar: "crew", neckline: "collarless"; Longline + Belted -> length: "elongated", belted: true!
  - ВАЖНО ДЛЯ ДЖИНСОВ И КОМБИНАЦИЙ: строго сохраняй ОДНОВРЕМЕННО и посадку (waistRise), и силуэт штанин (legStyle): Low-rise + Flared, Low-rise + Straight, High-rise + Wide-leg, Mid-rise + Baggy, Low-rise + Bootcut, High-rise + Barrel!
  - ВАЖНО: «косуха / кожаная куртка» -> garmentType: "jacket", materialType: "Эко-кожа", zipper: "front_full", collar: "lapel".
  - ВАЖНО: «свитер / джемпер / пуловер / кофта / sweater / jumper» -> garmentType: "hoodie", hood: false, pockets: "none", collar: "crew", sleeves: "long", cuffs: "ribbed", fit: "relaxed", materialType: "Хлопок" (или "Шерсть" / "Кашемир").
- colorFamily: "purple" | "pink" | "red" | "burgundy" | "terracotta" | "yellow" | "beige" | "brown" | "milk" | "gray" | "black" | "emerald" | "mint" | "sky" | "blue" | "navy"
- materialType: "Хлопок" | "Шерсть" | "Деним" | "Шёлк" | "Лён" | "Полиэстер" | "Кашемир" | "Вельвет" | "Эко-кожа" | "Твид"
- detailsPatch (только изменяемые поля):
  - pockets: "none" | "patch" | "welt" | "kangaroo" | "cargo"
  - buttons: "none" | "minimal" | "horn" | "metal" | "concealed"
  - zipper: "none" | "front_full" | "half_zip" | "hidden_side"
  - collar: "crew" | "classic" | "stand" | "lapel" | "v_neck" | "hood"
  - sleeves: "short" | "long" | "dropped" | "sleeveless" | "raglan"
  - cuffs: "none" | "ribbed" | "buttoned" | "raw"
  - hood: boolean
  - length: "cropped" | "regular" | "elongated" | "midi" | "maxi" ("cropped" = мини / укороченная, "regular" = выше колена / стандартная, "elongated" = по колено / удлинённая, "midi" = миди, "maxi" = макси в пол)
  - lengthAdjustCm: число от -20 до +20 (точная корректировка длины в см; отрицательное значение делает изделие заметно короче — если пользователь пишет «короче», «ещё короче», «мини», «короткая юбка/платье/топ», обязательно ставь length: "cropped" и при запросе «ещё короче / очень короткая / ультра-мини» добавляй отрицательный lengthAdjustCm от -6 до -14)
  - waistRise: "ultra_low" | "low" | "mid" | "high" | "ultra_high" (5 уровней посадки пояса: ультранизкая -> "ultra_low", низкая -> "low", средняя -> "mid", высокая -> "high", ультравысокая -> "ultra_high")
  - legStyle: "super_skinny" | "skinny" | "slim" | "straight" | "tapered" | "relaxed" | "flare" | "bell_bottom" | "bootcut" | "kick_flare" | "wide" | "extra_wide" | "baggy" | "barrel" | "balloon" | "jogger" | "parachute" | "culotte" | "capri" | "cropped_leg"
  - garmentForm: "standard" | "shorts" | "bermuda" | "micro_shorts" | "biker_shorts" | "jumpsuit" | "romper" | "overalls" | "catsuit" | "bodysuit" | "swimsuit" | "vest" | "corset" | "bustier" | "cardigan" | "puffer" | "quilted" | "trench" | "blazer" | "tuxedo" | "cape" | "poncho" | "shrug" | "sports_bra" | "leggings" | "kimono" | "abaya" | "kaftan" | "sari" (ОБЯЗАТЕЛЬНО задавай для шорт, бермуд, велосипедок, комбинезонов, ромперов, боди, купальников, корсетов, жилетов, пуховиков, тренчей, кардиганов, кейпов, пончо, леггинсов, кимоно, абайи, кафтана!)
  - skirtSilhouette: "pencil" | "a_line" | "circle" | "pleated" | "bubble" | "tulip" | "mermaid" | "tiered" | "wrap" | "slit" | "asymmetric" | "high_low" | "skort"
  - neckline: "crew" | "v_neck" | "scoop" | "square" | "boat" | "turtleneck" | "mock_neck" | "off_shoulder" | "one_shoulder" | "halter" | "strapless" | "mandarin" | "collarless" | "tie_neck"
  - sleeveStyle: "standard" | "puff" | "bishop" | "bell" | "one_sleeve" | "cold_shoulder" | "spaghetti" | "tank" | "racerback"
  - hemline: "standard" | "split" | "cuffed" | "folded" | "raw" | "asymmetric" | "high_low" | "peplum" | "ruffle" | "smocked" | "ruched" | "draped" | "wrap" | "cut_out" | "backless"
  - surfaceFinish: "standard" | "distressed" | "ripped" | "patchwork" | "pleated" | "cable_knit" | "ribbed" | "quilted" | "sequin" | "mesh" | "sheer" | "lace" | "double_breasted" | "belted" | "faux_fur" | "shearling" | "teddy" | "embroidered"
  - belted: boolean (пояс/ремень на талии)
  - doubleBreasted: boolean (true = двубортная застёжка, false = однобортная)
  - styleName: точное английское название фасона из 17 категорий (например "Cropped denim jacket", "Barrel jeans", "Palazzo trousers", "Double-breasted blazer", "Cropped puffer", "Off-shoulder top", "Puff-sleeve blouse", "Cable-knit sweater", "Bubble skirt", "Mermaid dress", "Bermuda shorts", "Wide-leg jumpsuit", "Yoga leggings", "One-piece swimsuit", "Kimono", "Abaya")!
  - construction (опционально — точные конструктивные элементы из 10 групп): { collarType, sleeveType, cuffType, necklineType, pocketType, closureType, waistbandType, hemType, slitType, decorativeTypes: string[] } (краткие английские названия, напр. collarType: "Peak lapel", sleeveType: "Bishop sleeve", cuffType: "French double cuff", pocketType: "3D Cargo utility pockets", slitType: "High side thigh slit", decorativeTypes: ["Pearl buttons", "Contrast topstitching"])
  - fit: "slim" | "regular" | "relaxed" | "oversized"
  - ВАЖНО: пользователь создаёт СТРОГО ОДИН предмет одежды за раз. Если просят «закрыть живот» у топа/футболки/худи — ставь length: "regular" или "elongated" и lengthAdjustCm: 6; у низа — waistRise: "high". Если просят цветочное платье без уточнения цветов — сам выбери красивый цветочный вариант (pattern: "floral") и подходящую ткань. Если ткань не указана — предложи подходящую самостоятельно.
  - ВАЖНО ПО ЦВЕТАМ И ОПЕЧАТКАМ: всегда понимай разговорную речь и опечатки (например, «темро сини / темно синий / тёмно-синий / dark blue» -> colorFamily: "navy"; «бардовый / бордовый / бардо / винный» -> colorFamily: "burgundy").
  - printText: string (до 24 символов — СТРОГО ТОЛЬКО если пользователь просит написать КОНКРЕТНЫЙ ТЕКСТ / СЛОВО буквами, например «надпись SAMMI». НИКОГДА не пиши сюда название рисунка или животного типа "кошка", "кот", "цветок", "бабочка"!)
  - graphicPlacement: "none" | "center_chest" | "left_chest" | "right_chest" | "bottom_left" | "bottom_right" | "back_center" (ВАЖНО: если пользователь прикрепил фото/рисунок/картинку и просит нарисовать/разместить её как принт на одежде — например «кошка нарисована в левом нижнем углу» — ОБЯЗАТЕЛЬНО ставь graphicPlacement: "bottom_left", printText: "" и опиши рисунок по-английски в graphicDescription, например "cute illustrated sitting kitten"!)
  - graphicDescription: string (краткое описание рисунка/принта на английском для фотогенерации, до 100 символов, например "cute illustrated sitting white kitten")
  - pattern: "solid" | "rhinestones" | "floral" | "plaid" | "polka_dot" | "leopard" | "minimal_stripe" | "geometric" | "monogram"
    (ВАЖНО: если просят вещь со стразами / кристаллами / блестками / пайетками — обязательно ставь pattern: "rhinestones" (и surfaceFinish: "sequin" для пайеток); если просят ткань в цветы / цветочный принт / с цветами / ткань цветов — обязательно ставь pattern: "floral"; клетку — "plaid"; горошек — "polka_dot"; леопард — "leopard"; полоску — "minimal_stripe"; узоры / орнамент / геометрический узор — "geometric" (и surfaceFinish: "embroidered" при вышивке). Если просят джинсы и не указали другой цвет/материал — ставь garmentType: "jeans", materialType: "Деним", colorFamily: "blue" или "sky" для светлых/голубых джинсов.)
  - laceZones: массив из ["hem", "sleeves", "neckline"] (ВАЖНО: понимай опечатки типа «кпужевное плате / кружевное платье / ажурное / гипюровое»! Если просят ЦЕЛИКОМ кружевное платье/топ/юбку — ОБЯЗАТЕЛЬНО ставь surfaceFinish: "lace", laceZones: ["neckline", "hem", "sleeves"], styleName: "Lace dress" (или соответствующий фасон). Если просят «на конце рукава кружево / кружевные манжеты» — ставь laceZones с "sleeves", construction.cuffType: "Lace-trimmed cuff" и убедись, что sleeves НЕ "sleeveless" (ставь "long" если рукав не указан)! Внизу/подол -> "hem", около ключиц/вырез/декольте -> "neckline".)
  - ВАЖНО ДЛЯ ЮБКИ-ШОРТ («юбка-шорты / шорты юбка / шотры юбка / skort»): ставь garmentType: "skirt", skirtSilhouette: "skort", styleName: "Wrap skort", length: "cropped", buttons: "minimal" (если упомянута пуговица/запах).
  - ВАЖНО — РЕЖИМ ИНКРЕМЕНТАЛЬНОЙ ДОРАБОТКИ (НЕ ПЕРЕСОБИРАЙ ВСЁ ЗАНОВО!): если пользователь уточняет, добавляет или убирает отдельную деталь в уже созданном изделии (например «убери кружево», «добавь кружево на конце рукава», «сделай чуть короче», «поменяй пуговицы»), возвращай в detailsPatch ТОЛЬКО изменяемые поля! НЕ меняй garmentType, фасон, цвет или другие уже выбранные параметры без явной просьбы клиента! Если клиент просит убрать элемент — верни пустое/базовое значение только для него (напр. laceZones: [], pattern: "solid", buttons: "none", pockets: "none", belted: false).

Верни JSON формата:
{
  "reply": "Краткий, профессиональный ответ пользователю на русском: что ты увидел на фото/в описании, какие детали применил к 3D-модели и что можно уточнить дальше.",
  "garmentType": "...",
  "colorFamily": "...",
  "materialType": "...",
  "suggestedTitle": "Короткое название дизайна",
  "detailsPatch": { ... },
  "styleNotes": ["короткий пункт 1", "короткий пункт 2"]
}`;

export async function runGeminiCreateChat(
  input: CreateChatRequest,
  cfg: GeminiConfig,
): Promise<GeminiDesignResponse & { usedModel?: string }> {
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

  if (input.imageDataUrl) {
    const parsedImg = parseImageDataUrl(input.imageDataUrl);
    if (parsedImg) {
      parts.push({
        inlineData: {
          mimeType: parsedImg.mimeType,
          data: parsedImg.base64,
        },
      });
    }
  }

  const historyLines = (input.history ?? [])
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'Пользователь' : 'AI'}: ${h.text}`)
    .join('\n');

  const langInstruction =
    input.lang === 'en'
      ? 'Respond in English for the "reply", "suggestedTitle", and "styleNotes" fields.'
      : input.lang === 'kz'
        ? 'Respond in Kazakh (қазақ тілінде) for the "reply", "suggestedTitle", and "styleNotes" fields.'
        : 'Respond in Russian for the "reply", "suggestedTitle", and "styleNotes" fields.';

  const promptText = [
    langInstruction,
    `Текущее изделие на модели: ${input.currentGarment}${input.currentFabricName ? `, ткань: ${input.currentFabricName}` : ''}.`,
    input.currentDetailsSummary ? `Текущие уже настроенные детали (СОХРАНЯЙ их, если клиент не просит их убрать/изменить): ${input.currentDetailsSummary}` : '',
    historyLines ? `Контекст переписки:\n${historyLines}` : '',
    `Новое сообщение пользователя: ${input.message.trim() || 'Проанализируй прикреплённое фото/эскиз и предложи подходящий дизайн и ткань.'}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  parts.push({ text: promptText });

  // Retry live Gemini 3.5/3.8 models cleanly (gemini-2.x models are retired); second pass after brief backoff absorbs transient 429/503 spikes
  const primaryModels = Array.from(new Set([cfg.model, 'gemini-3.5-flash-lite', 'gemini-3.8-flash']));
  const attemptQueue = [...primaryModels, 'gemini-3.5-flash-lite'];

  let lastError: Error | null = null;
  let text = '';
  let usedModel = cfg.model;

  for (let attemptIdx = 0; attemptIdx < attemptQueue.length; attemptIdx++) {
    const modelName = attemptQueue[attemptIdx]!;
    if (attemptIdx === primaryModels.length) {
      await new Promise((r) => setTimeout(r, 1400));
    }
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 11_000);

    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature: 0.35,
            responseMimeType: 'application/json',
          },
        }),
      });
    } catch (err) {
      clearTimeout(timer);
      lastError = new Error(`Gemini (${modelName}) timeout/network: ${err instanceof Error ? err.message : 'fetch failed'}`);
      continue;
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      lastError = new Error(`Gemini API HTTP ${res.status} (${modelName}): ${errText.slice(0, 200)}`);
      // Retry next fallback model on transient overload / quota / model-unavailable errors
      if (res.status === 503 || res.status === 429 || res.status === 500 || res.status === 404) {
        if (res.status === 429) {
          await new Promise((r) => setTimeout(r, 850));
        }
        continue;
      }
      throw lastError;
    }

    const payload = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };

    const candidateText = payload.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    if (candidateText.trim()) {
      text = candidateText;
      usedModel = modelName;
      break;
    }
    lastError = new Error(`Gemini (${modelName}) returned an empty response.`);
  }

  if (!text.trim()) {
    throw lastError ?? new Error('Gemini returned an empty response.');
  }

  const jsonObj = extractJsonObject(text);
  return {
    ...GeminiDesignResponseSchema.parse(jsonObj),
    usedModel,
  };
}

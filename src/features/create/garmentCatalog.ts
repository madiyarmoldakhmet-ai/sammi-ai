import type {
  ColorFamilyId,
  CreateGarmentDetails,
  CreateGarmentType,
  FabricMaterialType,
  GarmentCategoryId,
} from '@/features/platform/types';

export interface GarmentCategoryMeta {
  id: GarmentCategoryId;
  num: number;
  en: string;
  ru: string;
  kz: string;
}

export interface GarmentStyleEntry {
  id: string;
  categoryId: GarmentCategoryId;
  en: string;
  ru: string;
  baseType: CreateGarmentType;
  materialHint?: FabricMaterialType;
  colorHint?: ColorFamilyId;
  detailsPatch: Partial<CreateGarmentDetails>;
  aliases: string[];
}

export const GARMENT_CATEGORIES: readonly GarmentCategoryMeta[] = [
  { id: 'denim', num: 1, en: 'DENIM', ru: 'Деним', kz: 'Деним' },
  { id: 'jeans', num: 2, en: 'JEANS', ru: 'Джинсы', kz: 'Джинсы' },
  { id: 'trousers', num: 3, en: 'TROUSERS', ru: 'Брюки', kz: 'Шалбар' },
  { id: 'blazers_suits', num: 4, en: 'BLAZERS & SUITS', ru: 'Пиджаки и костюмы', kz: 'Пиджак және костюм' },
  { id: 'jackets_outerwear', num: 5, en: 'JACKETS & OUTERWEAR', ru: 'Верхняя одежда', kz: 'Сыртқы киім' },
  { id: 'tshirts_tops', num: 6, en: 'T-SHIRTS & TOPS', ru: 'Футболки и топы', kz: 'Футболка және топ' },
  { id: 'shirts_blouses', num: 7, en: 'SHIRTS & BLOUSES', ru: 'Рубашки и блузки', kz: 'Жейде және блузка' },
  { id: 'sweaters_knitwear', num: 8, en: 'SWEATERS & KNITWEAR', ru: 'Свитера и трикотаж', kz: 'Свитер және тоқыма' },
  { id: 'hoodies_sweatshirts', num: 9, en: 'HOODIES & SWEATSHIRTS', ru: 'Худи и свитшоты', kz: 'Худи және свитшот' },
  { id: 'skirts', num: 10, en: 'SKIRTS', ru: 'Юбки', kz: 'Белдемше' },
  { id: 'dresses', num: 11, en: 'DRESSES', ru: 'Платья', kz: 'Көйлек' },
  { id: 'shorts', num: 12, en: 'SHORTS', ru: 'Шорты', kz: 'Шорты' },
  { id: 'jumpsuits', num: 13, en: 'JUMPSUITS & ONE-PIECE', ru: 'Комбинезоны', kz: 'Комбинезон' },
  { id: 'sportswear', num: 14, en: 'SPORTSWEAR & ACTIVEWEAR', ru: 'Спорт и актив', kz: 'Спорттық киім' },
  { id: 'undergarments', num: 15, en: 'UNDERGARMENTS & BASE', ru: 'База и бельё', kz: 'Базалық қабат' },
  { id: 'swimwear', num: 16, en: 'SWIMWEAR', ru: 'Купальники', kz: 'Шомылу киімі' },
  { id: 'traditional', num: 17, en: 'TRADITIONAL & SPECIAL', ru: 'Традиционные', kz: 'Дәстүрлі киім' },
];

type CompactSpec = readonly [
  en: string,
  ru: string,
  baseType: CreateGarmentType,
  patch: Partial<CreateGarmentDetails>,
  materialHint?: FabricMaterialType,
  colorHint?: ColorFamilyId,
  extraAliases?: readonly string[],
];

function slugify(cat: GarmentCategoryId, en: string): string {
  return `${cat}__${en
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')}`;
}

function buildCategory(categoryId: GarmentCategoryId, specs: readonly CompactSpec[]): GarmentStyleEntry[] {
  return specs.map(([en, ru, baseType, patch, materialHint, colorHint, extraAliases]) => {
    const id = slugify(categoryId, en);
    const ruLower = ru.toLowerCase();
    const ruNoParen = ruLower.replace(/\s*\([^)]*\)/g, '').trim();
    const ruSlashParts = ruNoParen
      .split(/\s*\/\s*/)
      .map((p) => p.trim())
      .filter((p) => p.length >= 4);
    const aliasSet = new Set<string>([
      en.toLowerCase(),
      ruLower,
      ...(ruNoParen.length >= 4 ? [ruNoParen] : []),
      ...ruSlashParts,
      ...(extraAliases ?? []).map((a) => a.toLowerCase()),
    ]);
    return {
      id,
      categoryId,
      en,
      ru,
      baseType,
      materialHint,
      colorHint,
      detailsPatch: {
        ...patch,
        styleId: id,
        styleName: en,
        styleCategory: categoryId,
      },
      aliases: [...aliasSet],
    };
  });
}

// ============================================================================
// 1. DENIM (28)
// ============================================================================
const DENIM_STYLES = buildCategory('denim', [
  ['Classic denim jacket', 'Классическая джинсовая куртка', 'jacket', { collar: 'classic', buttons: 'metal', zipper: 'none', pockets: 'patch', fit: 'regular', length: 'regular' }, 'Деним', 'blue', ['джинсовка', 'джинсовая куртка']],
  ['Cropped denim jacket', 'Укороченная джинсовая куртка', 'jacket', { collar: 'classic', buttons: 'metal', zipper: 'none', pockets: 'patch', fit: 'regular', length: 'cropped' }, 'Деним', 'blue', ['короткая джинсовка', 'джинсовая накидка короткая']],
  ['Oversized denim jacket', 'Джинсовая куртка оверсайз', 'jacket', { collar: 'classic', buttons: 'metal', zipper: 'none', pockets: 'patch', fit: 'oversized', length: 'regular' }, 'Деним', 'blue'],
  ['Fitted denim jacket', 'Приталенная джинсовая куртка', 'jacket', { collar: 'classic', buttons: 'metal', zipper: 'none', pockets: 'patch', fit: 'slim', length: 'regular' }, 'Деним', 'blue'],
  ['Long denim jacket', 'Удлинённая джинсовая куртка', 'jacket', { collar: 'classic', buttons: 'metal', zipper: 'none', pockets: 'patch', fit: 'relaxed', length: 'elongated' }, 'Деним', 'blue'],
  ['Denim bomber', 'Джинсовый бомбер', 'jacket', { collar: 'stand', zipper: 'front_full', buttons: 'none', cuffs: 'ribbed', fit: 'relaxed', length: 'regular' }, 'Деним', 'blue'],
  ['Denim blazer', 'Джинсовый пиджак', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'metal', zipper: 'none', pockets: 'welt', fit: 'regular' }, 'Деним', 'blue'],
  ['Denim vest', 'Джинсовый жилет', 'jacket', { garmentForm: 'vest', sleeves: 'sleeveless', collar: 'classic', buttons: 'metal', zipper: 'none', pockets: 'patch', fit: 'regular' }, 'Деним', 'blue', ['джинсовая жилетка']],
  ['Denim shirt', 'Джинсовая рубашка', 'shirt', { collar: 'classic', buttons: 'metal', pockets: 'patch', sleeves: 'long', cuffs: 'buttoned', fit: 'relaxed' }, 'Деним', 'sky'],
  ['Denim corset', 'Джинсовый корсет', 'tshirt', { garmentForm: 'corset', neckline: 'strapless', sleeves: 'sleeveless', fit: 'slim', length: 'cropped' }, 'Деним', 'blue'],
  ['Denim bustier', 'Джинсовый бюстье', 'tshirt', { garmentForm: 'bustier', neckline: 'strapless', sleeves: 'sleeveless', fit: 'slim', length: 'cropped' }, 'Деним', 'blue'],
  ['Denim crop top', 'Джинсовый кроп-топ', 'tshirt', { sleeves: 'sleeveless', fit: 'slim', length: 'cropped', neckline: 'square' }, 'Деним', 'blue'],
  ['Denim peplum top', 'Джинсовый топ с баской', 'tshirt', { sleeves: 'sleeveless', fit: 'slim', hemline: 'peplum', neckline: 'square' }, 'Деним', 'blue'],
  ['Denim hoodie', 'Джинсовое худи', 'hoodie', { hood: true, collar: 'hood', pockets: 'kangaroo', fit: 'oversized', sleeves: 'dropped' }, 'Деним', 'blue'],
  ['Denim coat', 'Джинсовое пальто', 'coat', { collar: 'lapel', buttons: 'metal', pockets: 'welt', length: 'midi', fit: 'relaxed' }, 'Деним', 'navy'],
  ['Denim trench coat', 'Джинсовый тренч', 'coat', { garmentForm: 'trench', collar: 'lapel', buttons: 'metal', doubleBreasted: true, belted: true, length: 'midi', fit: 'relaxed' }, 'Деним', 'navy'],
  ['Denim jumpsuit', 'Джинсовый комбинезон', 'jeans', { garmentForm: 'jumpsuit', collar: 'classic', buttons: 'metal', sleeves: 'long', fit: 'regular', legStyle: 'straight' }, 'Деним', 'blue'],
  ['Denim romper', 'Джинсовый ромпер', 'jeans', { garmentForm: 'romper', collar: 'classic', buttons: 'metal', sleeves: 'short', fit: 'regular' }, 'Деним', 'blue'],
  ['Denim mini skirt', 'Джинсовая мини-юбка', 'skirt', { length: 'cropped', skirtSilhouette: 'a_line', buttons: 'metal', pockets: 'patch' }, 'Деним', 'blue'],
  ['Denim midi skirt', 'Джинсовая юбка миди', 'skirt', { length: 'midi', skirtSilhouette: 'pencil', buttons: 'metal', pockets: 'patch' }, 'Деним', 'blue'],
  ['Denim maxi skirt', 'Джинсовая юбка макси', 'skirt', { length: 'maxi', skirtSilhouette: 'slit', buttons: 'metal', pockets: 'patch' }, 'Деним', 'blue'],
  ['Denim pencil skirt', 'Джинсовая юбка-карандаш', 'skirt', { length: 'elongated', skirtSilhouette: 'pencil', fit: 'slim', buttons: 'metal' }, 'Деним', 'blue'],
  ['Denim A-line skirt', 'Джинсовая юбка А-силуэта', 'skirt', { length: 'regular', skirtSilhouette: 'a_line', buttons: 'metal' }, 'Деним', 'blue'],
  ['Denim slit skirt', 'Джинсовая юбка с разрезом', 'skirt', { length: 'midi', skirtSilhouette: 'slit', buttons: 'metal' }, 'Деним', 'blue'],
  ['Denim shorts', 'Джинсовые шорты', 'jeans', { garmentForm: 'shorts', buttons: 'metal', pockets: 'patch', cuffs: 'raw' }, 'Деним', 'blue'],
  ['Denim bermuda shorts', 'Джинсовые бермуды', 'jeans', { garmentForm: 'bermuda', buttons: 'metal', pockets: 'patch', fit: 'relaxed' }, 'Деним', 'blue'],
  ['Denim culottes', 'Джинсовые кюлоты', 'jeans', { legStyle: 'culotte', waistRise: 'high', fit: 'relaxed' }, 'Деним', 'blue'],
  ['Denim overalls', 'Джинсовый полукомбинезон', 'jeans', { garmentForm: 'overalls', sleeves: 'sleeveless', buttons: 'metal', pockets: 'patch', legStyle: 'straight' }, 'Деним', 'blue', ['джинсовый сарафан-комбинезон']],
]);

// ============================================================================
// 2. JEANS (5 rises + 36 silhouettes = 41)
// ============================================================================
const JEANS_STYLES = buildCategory('jeans', [
  // By rise (5)
  ['Ultra low-rise jeans', 'Джинсы ультранизкой посадки', 'jeans', { waistRise: 'ultra_low', legStyle: 'straight' }, 'Деним', 'blue', ['супер низкая посадка']],
  ['Low-rise jeans', 'Джинсы низкой посадки', 'jeans', { waistRise: 'low', legStyle: 'straight' }, 'Деним', 'blue', ['джинсы на низкой посадке']],
  ['Mid-rise jeans', 'Джинсы средней посадки', 'jeans', { waistRise: 'mid', legStyle: 'straight' }, 'Деним', 'blue'],
  ['High-rise jeans', 'Джинсы высокой посадки', 'jeans', { waistRise: 'high', legStyle: 'straight' }, 'Деним', 'blue'],
  ['Ultra high-rise jeans', 'Джинсы ультравысокой посадки', 'jeans', { waistRise: 'ultra_high', legStyle: 'straight' }, 'Деним', 'blue'],
  // By silhouette (36)
  ['Skinny jeans', 'Джинсы скинни', 'jeans', { legStyle: 'skinny', fit: 'slim' }, 'Деним', 'blue'],
  ['Super skinny jeans', 'Джинсы супер-скинни', 'jeans', { legStyle: 'super_skinny', fit: 'slim' }, 'Деним', 'navy'],
  ['Slim fit jeans', 'Джинсы слим фит', 'jeans', { legStyle: 'slim', fit: 'slim' }, 'Деним', 'blue'],
  ['Straight leg jeans', 'Прямые джинсы', 'jeans', { legStyle: 'straight', fit: 'regular' }, 'Деним', 'blue'],
  ['Relaxed fit jeans', 'Свободные джинсы relaxed', 'jeans', { legStyle: 'relaxed', fit: 'relaxed' }, 'Деним', 'blue'],
  ['Loose fit jeans', 'Свободные джинсы loose', 'jeans', { legStyle: 'wide', fit: 'relaxed' }, 'Деним', 'sky'],
  ['Baggy jeans', 'Джинсы багги', 'jeans', { legStyle: 'baggy', fit: 'oversized' }, 'Деним', 'sky', ['бэгги джинсы']],
  ['Super baggy jeans', 'Джинсы супер-багги', 'jeans', { legStyle: 'extra_wide', fit: 'oversized' }, 'Деним', 'sky'],
  ['Wide leg jeans', 'Широкие джинсы / трубы', 'jeans', { legStyle: 'wide', fit: 'relaxed' }, 'Деним', 'blue', ['джинсы трубы']],
  ['Extra wide leg jeans', 'Сверхширокие джинсы', 'jeans', { legStyle: 'extra_wide', fit: 'oversized' }, 'Деним', 'blue'],
  ['Flared jeans', 'Джинсы клёш', 'jeans', { legStyle: 'flare', fit: 'regular' }, 'Деним', 'blue', ['джинсы клеш', 'расклешенные джинсы']],
  ['Bell-bottom jeans', 'Джинсы клёш-колокол (bell-bottom)', 'jeans', { legStyle: 'bell_bottom', fit: 'slim' }, 'Деним', 'blue', ['клеш от колена']],
  ['Bootcut jeans', 'Джинсы буткат', 'jeans', { legStyle: 'bootcut', fit: 'regular' }, 'Деним', 'navy'],
  ['Tapered jeans', 'Зауженные джинсы (tapered)', 'jeans', { legStyle: 'tapered', fit: 'regular' }, 'Деним', 'blue'],
  ['Barrel jeans', 'Джинсы-бочки (barrel)', 'jeans', { legStyle: 'barrel', fit: 'relaxed' }, 'Деним', 'blue', ['джинсы баррел', 'бочонки']],
  ['Horseshoe jeans', 'Джинсы-подковы (horseshoe)', 'jeans', { legStyle: 'barrel', fit: 'oversized' }, 'Деним', 'sky'],
  ['Mom jeans', 'Мом-джинсы', 'jeans', { legStyle: 'tapered', waistRise: 'high', fit: 'relaxed' }, 'Деним', 'sky', ['момсы']],
  ['Dad jeans', 'Джинсы dad fit', 'jeans', { legStyle: 'straight', waistRise: 'mid', fit: 'relaxed' }, 'Деним', 'sky'],
  ['Boyfriend jeans', 'Джинсы бойфренды', 'jeans', { legStyle: 'relaxed', waistRise: 'mid', fit: 'relaxed', hemline: 'cuffed' }, 'Деним', 'sky'],
  ['Girlfriend jeans', 'Джинсы гёрлфренд', 'jeans', { legStyle: 'slim', waistRise: 'high', fit: 'regular' }, 'Деним', 'blue'],
  ['Slouchy jeans', 'Джинсы слоучи', 'jeans', { legStyle: 'balloon', waistRise: 'high', fit: 'relaxed' }, 'Деним', 'sky'],
  ['Balloon jeans', 'Джинсы баллоны', 'jeans', { legStyle: 'balloon', waistRise: 'high', fit: 'oversized' }, 'Деним', 'blue'],
  ['Carpenter jeans', 'Джинсы карпентер', 'jeans', { legStyle: 'straight', pockets: 'cargo', fit: 'relaxed' }, 'Деним', 'blue'],
  ['Cargo jeans', 'Джинсы карго', 'jeans', { legStyle: 'wide', pockets: 'cargo', fit: 'relaxed' }, 'Деним', 'blue'],
  ['Parachute jeans', 'Джинсы-парашюты', 'jeans', { legStyle: 'parachute', pockets: 'cargo', fit: 'oversized' }, 'Деним', 'sky'],
  ['Cropped jeans', 'Укороченные джинсы', 'jeans', { legStyle: 'cropped_leg', fit: 'regular' }, 'Деним', 'blue'],
  ['Ankle-length jeans', 'Джинсы до щиколотки', 'jeans', { legStyle: 'cropped_leg', fit: 'slim' }, 'Деним', 'blue'],
  ['Capri jeans', 'Джинсы капри', 'jeans', { legStyle: 'capri', fit: 'slim' }, 'Деним', 'blue'],
  ['Kick-flare jeans', 'Джинсы кик-флэр (укороченный клёш)', 'jeans', { legStyle: 'kick_flare', fit: 'slim' }, 'Деним', 'blue'],
  ['Split-hem jeans', 'Джинсы с разрезами внизу', 'jeans', { legStyle: 'straight', hemline: 'split' }, 'Деним', 'blue'],
  ['Asymmetric jeans', 'Асимметричные джинсы', 'jeans', { legStyle: 'straight', hemline: 'asymmetric' }, 'Деним', 'blue'],
  ['Patchwork jeans', 'Джинсы пэчворк', 'jeans', { legStyle: 'wide', surfaceFinish: 'patchwork' }, 'Деним', 'blue'],
  ['Distressed jeans', 'Потёртые джинсы (distressed)', 'jeans', { legStyle: 'straight', surfaceFinish: 'distressed' }, 'Деним', 'sky'],
  ['Ripped jeans', 'Рваные джинсы', 'jeans', { legStyle: 'straight', surfaceFinish: 'ripped' }, 'Деним', 'sky', ['джинсы с дырками']],
  ['Folded-hem jeans', 'Джинсы с широким подворотом', 'jeans', { legStyle: 'wide', hemline: 'folded' }, 'Деним', 'navy'],
  ['Cuffed jeans', 'Джинсы с отворотами', 'jeans', { legStyle: 'straight', hemline: 'cuffed' }, 'Деним', 'blue'],
]);

// ============================================================================
// 3. TROUSERS (35)
// ============================================================================
const TROUSERS_STYLES = buildCategory('trousers', [
  ['Classic tailored trousers', 'Классические костюмные брюки', 'trousers', { legStyle: 'straight', fit: 'regular', waistRise: 'mid' }, 'Шерсть', 'black'],
  ['Slim trousers', 'Узкие брюки слим', 'trousers', { legStyle: 'slim', fit: 'slim' }, 'Шерсть', 'black'],
  ['Straight trousers', 'Прямые брюки', 'trousers', { legStyle: 'straight', fit: 'regular' }, 'Шерсть', 'gray'],
  ['Wide-leg trousers', 'Широкие брюки', 'trousers', { legStyle: 'wide', fit: 'relaxed' }, 'Шерсть', 'beige'],
  ['Palazzo trousers', 'Брюки палаццо', 'trousers', { legStyle: 'wide', waistRise: 'high', fit: 'relaxed' }, 'Шёлк', 'milk', ['палаццо']],
  ['Flared trousers', 'Брюки клёш', 'trousers', { legStyle: 'flare', fit: 'slim' }, 'Шерсть', 'black', ['брюки клеш']],
  ['Bootcut trousers', 'Брюки буткат', 'trousers', { legStyle: 'bootcut', fit: 'slim' }, 'Шерсть', 'navy'],
  ['Cigarette trousers', 'Брюки-сигареты', 'trousers', { legStyle: 'tapered', fit: 'slim', lengthAdjustCm: -6 }, 'Хлопок', 'black'],
  ['Tapered trousers', 'Зауженные брюки', 'trousers', { legStyle: 'tapered', fit: 'regular' }, 'Шерсть', 'gray'],
  ['Pleated trousers', 'Брюки со складками/защипами', 'trousers', { legStyle: 'wide', waistRise: 'high', surfaceFinish: 'pleated' }, 'Шерсть', 'beige'],
  ['High-waisted trousers', 'Брюки с высокой талией', 'trousers', { legStyle: 'straight', waistRise: 'high' }, 'Шерсть', 'black'],
  ['Low-waisted trousers', 'Брюки с низкой талией', 'trousers', { legStyle: 'straight', waistRise: 'low' }, 'Хлопок', 'black'],
  ['Low-rise flare trousers', 'Брюки клёш низкой посадки', 'trousers', { legStyle: 'flare', waistRise: 'low', fit: 'slim' }, 'Хлопок', 'black'],
  ['Cargo trousers', 'Брюки карго', 'trousers', { legStyle: 'wide', pockets: 'cargo', fit: 'relaxed' }, 'Хлопок', 'emerald', ['карго брюки']],
  ['Parachute trousers', 'Брюки-парашюты', 'trousers', { legStyle: 'parachute', pockets: 'cargo', fit: 'oversized' }, 'Полиэстер', 'gray'],
  ['Paperbag trousers', 'Брюки paperbag с поясом', 'trousers', { legStyle: 'tapered', waistRise: 'high', belted: true, fit: 'relaxed' }, 'Лён', 'beige'],
  ['Harem pants', 'Брюки-алладины / шаровары (harem)', 'trousers', { legStyle: 'balloon', fit: 'oversized' }, 'Лён', 'milk', ['шаровары', 'алладины']],
  ['Jogger pants', 'Джоггеры', 'trousers', { legStyle: 'jogger', fit: 'relaxed', cuffs: 'ribbed' }, 'Хлопок', 'gray', ['джоггеры']],
  ['Track pants', 'Спортивные брюки с лампасами', 'trousers', { legStyle: 'straight', pattern: 'minimal_stripe', fit: 'relaxed' }, 'Полиэстер', 'black'],
  ['Drawstring trousers', 'Брюки на кулиске', 'trousers', { legStyle: 'relaxed', belted: true, fit: 'relaxed' }, 'Лён', 'beige'],
  ['Leather trousers', 'Кожаные брюки', 'trousers', { legStyle: 'straight', fit: 'slim' }, 'Эко-кожа', 'black'],
  ['Faux leather trousers', 'Брюки из эко-кожи', 'trousers', { legStyle: 'wide', fit: 'regular' }, 'Эко-кожа', 'brown'],
  ['Satin trousers', 'Атласные брюки', 'trousers', { legStyle: 'wide', fit: 'relaxed' }, 'Шёлк', 'milk'],
  ['Linen trousers', 'Льняные брюки', 'trousers', { legStyle: 'wide', fit: 'relaxed' }, 'Лён', 'beige'],
  ['Wool trousers', 'Шерстяные брюки', 'trousers', { legStyle: 'straight', fit: 'regular' }, 'Шерсть', 'gray'],
  ['Cropped trousers', 'Укороченные брюки', 'trousers', { legStyle: 'cropped_leg', fit: 'regular' }, 'Хлопок', 'beige'],
  ['Capri trousers', 'Брюки капри', 'trousers', { legStyle: 'capri', fit: 'slim' }, 'Хлопок', 'black'],
  ['Culottes', 'Кюлоты', 'trousers', { legStyle: 'culotte', waistRise: 'high', fit: 'relaxed' }, 'Лён', 'beige', ['брюки кюлоты']],
  ['Gaucho pants', 'Брюки гаучо', 'trousers', { legStyle: 'culotte', fit: 'oversized' }, 'Шерсть', 'brown'],
  ['Stirrup pants', 'Брюки со штрипками', 'trousers', { legStyle: 'skinny', fit: 'slim' }, 'Хлопок', 'black'],
  ['Split-hem trousers', 'Брюки с разрезами внизу', 'trousers', { legStyle: 'flare', hemline: 'split' }, 'Шерсть', 'black'],
  ['Asymmetric trousers', 'Асимметричные брюки', 'trousers', { legStyle: 'wide', hemline: 'asymmetric' }, 'Шерсть', 'black'],
  ['Wrap trousers', 'Брюки на запах', 'trousers', { legStyle: 'wide', hemline: 'wrap', belted: true }, 'Лён', 'milk'],
  ['Draped trousers', 'Драпированные брюки', 'trousers', { legStyle: 'wide', hemline: 'draped', fit: 'relaxed' }, 'Шёлк', 'burgundy'],
  ['Balloon trousers', 'Брюки-баллоны', 'trousers', { legStyle: 'balloon', waistRise: 'high', fit: 'oversized' }, 'Хлопок', 'beige'],
]);

// ============================================================================
// 4. BLAZERS & SUITS (26)
// ============================================================================
const BLAZERS_SUITS_STYLES = buildCategory('blazers_suits', [
  ['Classic blazer', 'Классический пиджак / блейзер', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', zipper: 'none', pockets: 'welt', fit: 'regular' }, 'Шерсть', 'black', ['пиджак', 'блейзер']],
  ['Cropped blazer', 'Укороченный пиджак', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', zipper: 'none', length: 'cropped', fit: 'regular' }, 'Шерсть', 'black'],
  ['Oversized blazer', 'Пиджак оверсайз', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', zipper: 'none', pockets: 'welt', fit: 'oversized', length: 'elongated' }, 'Шерсть', 'gray'],
  ['Fitted blazer', 'Приталенный пиджак', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', zipper: 'none', pockets: 'welt', fit: 'slim' }, 'Шерсть', 'black'],
  ['Longline blazer', 'Удлинённый пиджак', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', zipper: 'none', pockets: 'welt', length: 'elongated' }, 'Шерсть', 'navy'],
  ['Boxy blazer', 'Прямой пиджак (boxy)', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', zipper: 'none', fit: 'relaxed' }, 'Твид', 'beige'],
  ['Slim-fit blazer', 'Облегающий пиджак слим', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', zipper: 'none', fit: 'slim' }, 'Шерсть', 'navy'],
  ['Double-breasted blazer', 'Двубортный пиджак', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'metal', doubleBreasted: true, zipper: 'none', pockets: 'welt' }, 'Шерсть', 'navy'],
  ['Single-breasted blazer', 'Однобортный пиджак', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', zipper: 'none', pockets: 'welt' }, 'Шерсть', 'black'],
  ['Tuxedo blazer', 'Смокинг / пиджак-смокинг', 'jacket', { garmentForm: 'tuxedo', collar: 'lapel', buttons: 'concealed', zipper: 'none', pockets: 'welt', fit: 'slim' }, 'Шерсть', 'black', ['смокинг']],
  ['Collarless blazer', 'Пиджак без воротника', 'jacket', { garmentForm: 'blazer', collar: 'crew', neckline: 'collarless', buttons: 'minimal', zipper: 'none', pockets: 'welt' }, 'Твид', 'milk'],
  ['Belted blazer', 'Пиджак с поясом', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', belted: true, zipper: 'none', fit: 'slim' }, 'Шерсть', 'beige'],
  ['Peplum blazer', 'Пиджак с баской', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', hemline: 'peplum', zipper: 'none', fit: 'slim' }, 'Шерсть', 'burgundy'],
  ['Asymmetric blazer', 'Асимметричный пиджак', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', hemline: 'asymmetric', zipper: 'none' }, 'Шерсть', 'black'],
  ['Sleeveless blazer', 'Пиджак без рукавов (жилет-блейзер)', 'jacket', { garmentForm: 'vest', collar: 'lapel', sleeves: 'sleeveless', buttons: 'minimal', zipper: 'none', length: 'elongated' }, 'Шерсть', 'black'],
  ['Cape blazer', 'Пиджак-кейп', 'jacket', { garmentForm: 'cape', collar: 'lapel', buttons: 'minimal', zipper: 'none' }, 'Шерсть', 'milk'],
  ['Cropped suit jacket', 'Укороченный костюмный жакет', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', zipper: 'none', length: 'cropped' }, 'Шерсть', 'gray'],
  ['Long suit jacket', 'Длинный костюмный жакет', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', zipper: 'none', length: 'elongated' }, 'Шерсть', 'black'],
  ['Tailored vest', 'Костюмный жилет', 'jacket', { garmentForm: 'vest', sleeves: 'sleeveless', collar: 'v_neck', buttons: 'minimal', zipper: 'none', fit: 'slim' }, 'Шерсть', 'black', ['костюмная жилетка']],
  ['Three-piece suit', 'Костюм-тройка (жакет-основа)', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', zipper: 'none', pockets: 'welt', fit: 'regular' }, 'Шерсть', 'navy'],
  ['Skirt suit', 'Костюм с юбкой (жакет)', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', zipper: 'none', fit: 'slim' }, 'Твид', 'pink'],
  ['Trouser suit', 'Брючный костюм (жакет)', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', zipper: 'none', fit: 'regular' }, 'Шерсть', 'beige'],
  ['Shorts suit', 'Костюм с шортами (жакет)', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', zipper: 'none', fit: 'relaxed' }, 'Лён', 'beige'],
  ['Pinstripe suit', 'Костюмный пиджак в тонкую полоску', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', pattern: 'minimal_stripe', zipper: 'none' }, 'Шерсть', 'navy'],
  ['Relaxed suit', 'Расслабленный костюмный пиджак', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', fit: 'relaxed', zipper: 'none' }, 'Лён', 'beige'],
  ['Oversized suit', 'Костюмный пиджак оверсайз', 'jacket', { garmentForm: 'blazer', collar: 'lapel', buttons: 'minimal', fit: 'oversized', length: 'elongated', zipper: 'none' }, 'Шерсть', 'gray'],
]);

// ============================================================================
// 5. JACKETS & OUTERWEAR (38)
// ============================================================================
const JACKETS_OUTERWEAR_STYLES = buildCategory('jackets_outerwear', [
  ['Leather biker jacket', 'Кожаная косуха', 'jacket', { collar: 'lapel', zipper: 'front_full', buttons: 'metal', fit: 'regular' }, 'Эко-кожа', 'black', ['косуха']],
  ['Moto jacket', 'Мотокуртка', 'jacket', { collar: 'stand', zipper: 'front_full', buttons: 'none', fit: 'slim' }, 'Эко-кожа', 'black'],
  ['Suede jacket', 'Замшевая куртка', 'jacket', { collar: 'classic', zipper: 'front_full', buttons: 'none', pockets: 'welt' }, 'Вельвет', 'brown'],
  ['Bomber jacket', 'Бомбер', 'jacket', { collar: 'stand', zipper: 'front_full', buttons: 'none', cuffs: 'ribbed', fit: 'relaxed' }, 'Полиэстер', 'emerald', ['куртка бомбер']],
  ['Varsity jacket', 'Университетский бомбер (varsity)', 'jacket', { collar: 'stand', buttons: 'metal', zipper: 'none', cuffs: 'ribbed', sleeves: 'raglan', fit: 'relaxed' }, 'Шерсть', 'navy'],
  ['Flight jacket', 'Лётная куртка / пилот', 'jacket', { collar: 'classic', zipper: 'front_full', cuffs: 'ribbed', pockets: 'cargo', fit: 'relaxed' }, 'Эко-кожа', 'brown'],
  ['Harrington jacket', 'Куртка харрингтон', 'jacket', { collar: 'stand', zipper: 'front_full', cuffs: 'ribbed', pockets: 'welt' }, 'Хлопок', 'beige'],
  ['Track jacket', 'Олимпийка / спортивная куртка', 'jacket', { collar: 'stand', zipper: 'front_full', cuffs: 'ribbed', pattern: 'minimal_stripe' }, 'Полиэстер', 'navy'],
  ['Windbreaker', 'Ветровка', 'jacket', { collar: 'hood', hood: true, zipper: 'front_full', cuffs: 'ribbed', fit: 'relaxed' }, 'Полиэстер', 'sky', ['ветровка']],
  ['Anorak', 'Анорак', 'jacket', { collar: 'hood', hood: true, zipper: 'half_zip', pockets: 'kangaroo', fit: 'oversized' }, 'Полиэстер', 'emerald'],
  ['Puffer jacket', 'Пуховик', 'jacket', { garmentForm: 'puffer', surfaceFinish: 'quilted', collar: 'stand', zipper: 'front_full', fit: 'oversized' }, 'Полиэстер', 'black', ['дутая куртка']],
  ['Cropped puffer', 'Укороченный пуховик', 'jacket', { garmentForm: 'puffer', surfaceFinish: 'quilted', collar: 'stand', zipper: 'front_full', length: 'cropped', fit: 'oversized' }, 'Полиэстер', 'milk'],
  ['Long puffer', 'Длинный пуховик', 'coat', { garmentForm: 'puffer', surfaceFinish: 'quilted', collar: 'hood', hood: true, zipper: 'front_full', length: 'midi', fit: 'oversized' }, 'Полиэстер', 'black'],
  ['Quilted jacket', 'Стёганая куртка', 'jacket', { garmentForm: 'quilted', surfaceFinish: 'quilted', collar: 'crew', buttons: 'metal', zipper: 'none', pockets: 'patch' }, 'Полиэстер', 'emerald'],
  ['Parka', 'Парка', 'coat', { collar: 'hood', hood: true, zipper: 'front_full', pockets: 'cargo', length: 'elongated', fit: 'relaxed' }, 'Хлопок', 'emerald'],
  ['Duffle coat', 'Дафлкот', 'coat', { collar: 'hood', hood: true, buttons: 'horn', pockets: 'patch', length: 'elongated' }, 'Шерсть', 'brown'],
  ['Peacoat', 'Бушлат (peacoat)', 'coat', { collar: 'lapel', buttons: 'horn', doubleBreasted: true, length: 'regular', fit: 'regular' }, 'Шерсть', 'navy'],
  ['Trench coat', 'Тренчкот / тренч', 'coat', { garmentForm: 'trench', collar: 'lapel', buttons: 'horn', doubleBreasted: true, belted: true, length: 'midi' }, 'Хлопок', 'beige', ['тренч']],
  ['Double-breasted coat', 'Двубортное пальто', 'coat', { collar: 'lapel', buttons: 'horn', doubleBreasted: true, length: 'midi' }, 'Шерсть', 'black'],
  ['Single-breasted coat', 'Однобортное пальто', 'coat', { collar: 'lapel', buttons: 'horn', length: 'midi' }, 'Кашемир', 'beige'],
  ['Wrap coat', 'Пальто на запах', 'coat', { collar: 'lapel', buttons: 'none', belted: true, hemline: 'wrap', length: 'midi' }, 'Кашемир', 'beige'],
  ['Belted coat', 'Пальто с поясом', 'coat', { collar: 'lapel', buttons: 'concealed', belted: true, length: 'midi' }, 'Кашемир', 'burgundy'],
  ['Cocoon coat', 'Пальто-кокон', 'coat', { collar: 'lapel', buttons: 'concealed', fit: 'oversized', length: 'elongated' }, 'Шерсть', 'gray'],
  ['Cape coat', 'Пальто-кейп', 'coat', { garmentForm: 'cape', collar: 'stand', buttons: 'horn', length: 'elongated' }, 'Шерсть', 'black'],
  ['Poncho', 'Пончо', 'coat', { garmentForm: 'poncho', collar: 'crew', sleeves: 'sleeveless', buttons: 'none', length: 'regular' }, 'Кашемир', 'beige'],
  ['Duster coat', 'Пальто-дастер (макси)', 'coat', { collar: 'lapel', buttons: 'none', length: 'maxi', fit: 'relaxed' }, 'Лён', 'beige'],
  ['Car coat', 'Автопальто (car coat)', 'coat', { collar: 'classic', buttons: 'horn', pockets: 'welt', length: 'regular' }, 'Шерсть', 'navy'],
  ['Chesterfield coat', 'Пальто честерфилд', 'coat', { collar: 'lapel', buttons: 'concealed', pockets: 'welt', fit: 'regular', length: 'elongated' }, 'Шерсть', 'gray'],
  ['Teddy coat', 'Пальто тедди', 'coat', { surfaceFinish: 'teddy', collar: 'lapel', buttons: 'horn', fit: 'oversized', length: 'midi' }, 'Вельвет', 'brown'],
  ['Faux fur coat', 'Шуба из эко-меха', 'coat', { surfaceFinish: 'faux_fur', collar: 'lapel', buttons: 'concealed', fit: 'oversized', length: 'midi' }, 'Вельвет', 'milk', ['шуба']],
  ['Shearling jacket', 'Дублёнка', 'jacket', { surfaceFinish: 'shearling', collar: 'lapel', zipper: 'front_full', fit: 'relaxed' }, 'Эко-кожа', 'brown', ['дубленка']],
  ['Raincoat', 'Дождевик / плащ', 'coat', { collar: 'hood', hood: true, zipper: 'front_full', pockets: 'welt', length: 'midi' }, 'Полиэстер', 'yellow', ['дождевик', 'плащ']],
  ['Utility jacket', 'Куртка утилити с карманами', 'jacket', { collar: 'classic', buttons: 'metal', pockets: 'cargo', belted: true }, 'Хлопок', 'emerald'],
  ['Field jacket', 'Полевая куртка (field)', 'jacket', { collar: 'stand', buttons: 'concealed', pockets: 'cargo', length: 'elongated' }, 'Хлопок', 'emerald'],
  ['Shacket', 'Куртка-рубашка (shacket)', 'jacket', { collar: 'classic', buttons: 'horn', zipper: 'none', pockets: 'patch', fit: 'oversized' }, 'Шерсть', 'beige', ['рубашка-куртка']],
  ['Bolero jacket', 'Болеро', 'jacket', { garmentForm: 'shrug', length: 'cropped', lengthAdjustCm: -14, buttons: 'none', zipper: 'none', collar: 'crew' }, 'Шёлк', 'black'],
  ['Cropped coat', 'Укороченное пальто / полупальто', 'coat', { collar: 'lapel', buttons: 'horn', length: 'cropped' }, 'Шерсть', 'milk'],
  ['Oversized coat', 'Пальто оверсайз', 'coat', { collar: 'lapel', buttons: 'horn', fit: 'oversized', length: 'maxi' }, 'Кашемир', 'gray'],
]);

// ============================================================================
// 6. T-SHIRTS & TOPS (40)
// ============================================================================
const TSHIRTS_TOPS_STYLES = buildCategory('tshirts_tops', [
  ['Classic T-shirt', 'Классическая футболка', 'tshirt', { collar: 'crew', neckline: 'crew', sleeves: 'short', fit: 'regular' }, 'Хлопок', 'milk'],
  ['Baby tee', 'Бэби-ти (приталенная мини-футболка)', 'tshirt', { collar: 'crew', neckline: 'crew', sleeves: 'short', fit: 'slim', length: 'cropped' }, 'Хлопок', 'milk'],
  ['Oversized T-shirt', 'Футболка оверсайз', 'tshirt', { collar: 'crew', sleeves: 'dropped', fit: 'oversized', length: 'elongated' }, 'Хлопок', 'black'],
  ['Cropped T-shirt', 'Укороченная футболка', 'tshirt', { collar: 'crew', sleeves: 'short', length: 'cropped', fit: 'relaxed' }, 'Хлопок', 'milk'],
  ['Fitted T-shirt', 'Приталенная футболка', 'tshirt', { collar: 'crew', sleeves: 'short', fit: 'slim' }, 'Хлопок', 'black'],
  ['Longline T-shirt', 'Удлинённая футболка', 'tshirt', { collar: 'crew', sleeves: 'short', length: 'elongated', fit: 'relaxed' }, 'Хлопок', 'gray'],
  ['Boxy T-shirt', 'Прямая футболка (boxy)', 'tshirt', { collar: 'crew', sleeves: 'short', fit: 'oversized', length: 'cropped' }, 'Хлопок', 'milk'],
  ['Graphic T-shirt', 'Футболка с принтом', 'tshirt', { collar: 'crew', sleeves: 'short', fit: 'relaxed', graphicPlacement: 'center_chest' }, 'Хлопок', 'black'],
  ['Ringer T-shirt', 'Футболка рингер с кантом', 'tshirt', { collar: 'crew', sleeves: 'short', fit: 'regular' }, 'Хлопок', 'milk'],
  ['V-neck T-shirt', 'Футболка с V-вырезом', 'tshirt', { collar: 'v_neck', neckline: 'v_neck', sleeves: 'short', fit: 'regular' }, 'Хлопок', 'milk'],
  ['Crewneck T-shirt', 'Футболка с круглым вырезом', 'tshirt', { collar: 'crew', neckline: 'crew', sleeves: 'short', fit: 'regular' }, 'Хлопок', 'gray'],
  ['Scoop-neck T-shirt', 'Футболка с глубоким круглым вырезом', 'tshirt', { collar: 'crew', neckline: 'scoop', sleeves: 'short', fit: 'slim' }, 'Хлопок', 'milk'],
  ['Square-neck top', 'Топ с квадратным вырезом', 'tshirt', { neckline: 'square', sleeves: 'short', fit: 'slim' }, 'Хлопок', 'black'],
  ['Off-shoulder top', 'Топ с открытыми плечами', 'tshirt', { neckline: 'off_shoulder', sleeves: 'long', fit: 'slim' }, 'Хлопок', 'milk'],
  ['One-shoulder top', 'Топ на одно плечо', 'tshirt', { neckline: 'one_shoulder', sleeves: 'sleeveless', fit: 'slim' }, 'Шёлк', 'black'],
  ['Halter-neck top', 'Топ-халтер (завязка на шее)', 'tshirt', { neckline: 'halter', sleeves: 'sleeveless', fit: 'slim' }, 'Шёлк', 'burgundy'],
  ['Tube top', 'Топ-труба без бретелей', 'tshirt', { neckline: 'strapless', sleeves: 'sleeveless', fit: 'slim', length: 'cropped' }, 'Хлопок', 'black'],
  ['Bandeau top', 'Топ-бандо', 'tshirt', { neckline: 'strapless', sleeves: 'sleeveless', fit: 'slim', length: 'cropped', lengthAdjustCm: -8 }, 'Хлопок', 'black'],
  ['Crop top', 'Кроп-топ', 'tshirt', { neckline: 'crew', sleeves: 'short', fit: 'slim', length: 'cropped' }, 'Хлопок', 'black'],
  ['Wrap top', 'Топ на запах', 'tshirt', { neckline: 'v_neck', hemline: 'wrap', belted: true, sleeves: 'long', fit: 'slim' }, 'Шёлк', 'pink'],
  ['Asymmetric top', 'Асимметричный топ', 'tshirt', { neckline: 'one_shoulder', hemline: 'asymmetric', sleeves: 'sleeveless', fit: 'slim' }, 'Шёлк', 'black'],
  ['Peplum top', 'Топ с баской', 'tshirt', { neckline: 'square', hemline: 'peplum', sleeves: 'short', fit: 'slim' }, 'Хлопок', 'milk'],
  ['Corset top', 'Корсетный топ', 'tshirt', { garmentForm: 'corset', neckline: 'strapless', sleeves: 'sleeveless', fit: 'slim', length: 'cropped' }, 'Шёлк', 'black', ['корсет']],
  ['Bustier top', 'Топ-бюстье', 'tshirt', { garmentForm: 'bustier', neckline: 'strapless', sleeves: 'sleeveless', fit: 'slim', length: 'cropped' }, 'Шёлк', 'burgundy', ['бюстье']],
  ['Tie-front top', 'Топ на завязках спереди', 'tshirt', { neckline: 'v_neck', hemline: 'wrap', sleeves: 'short', fit: 'slim', length: 'cropped' }, 'Лён', 'milk'],
  ['Ruched top', 'Топ со сборкой (ruched)', 'tshirt', { neckline: 'scoop', hemline: 'ruched', sleeves: 'short', fit: 'slim' }, 'Шёлк', 'pink'],
  ['Cut-out top', 'Топ с вырезами (cut-out)', 'tshirt', { neckline: 'crew', hemline: 'cut_out', sleeves: 'long', fit: 'slim' }, 'Хлопок', 'black'],
  ['Backless top', 'Топ с открытой спиной', 'tshirt', { neckline: 'halter', hemline: 'backless', sleeves: 'sleeveless', fit: 'slim' }, 'Шёлк', 'black'],
  ['Mesh top', 'Сетчатый топ (mesh)', 'tshirt', { surfaceFinish: 'mesh', neckline: 'mock_neck', sleeves: 'long', fit: 'slim' }, 'Полиэстер', 'black'],
  ['Sheer top', 'Полупрозрачный топ (sheer)', 'tshirt', { surfaceFinish: 'sheer', neckline: 'crew', sleeves: 'long', fit: 'slim' }, 'Шёлк', 'black'],
  ['Lace top', 'Кружевной топ', 'tshirt', { surfaceFinish: 'lace', laceZones: ['neckline', 'hem', 'sleeves'], sleeves: 'long', fit: 'slim' }, 'Шёлк', 'milk'],
  ['Ribbed top', 'Топ в рубчик', 'tshirt', { surfaceFinish: 'ribbed', neckline: 'crew', sleeves: 'short', fit: 'slim' }, 'Хлопок', 'beige'],
  ['Tank top', 'Майка', 'tshirt', { sleeveStyle: 'tank', sleeves: 'sleeveless', neckline: 'scoop', fit: 'slim' }, 'Хлопок', 'milk', ['майка']],
  ['Racerback top', 'Майка-борцовка (racerback)', 'tshirt', { sleeveStyle: 'racerback', sleeves: 'sleeveless', neckline: 'crew', fit: 'slim' }, 'Хлопок', 'black'],
  ['Camisole', 'Топ-камисоль на тонких бретелях', 'tshirt', { sleeveStyle: 'spaghetti', sleeves: 'sleeveless', neckline: 'v_neck', fit: 'slim' }, 'Шёлк', 'milk'],
  ['Spaghetti-strap top', 'Топ на бретелях-спагетти', 'tshirt', { sleeveStyle: 'spaghetti', sleeves: 'sleeveless', neckline: 'square', fit: 'slim' }, 'Шёлк', 'black'],
  ['One-sleeve top', 'Топ с одним рукавом', 'tshirt', { neckline: 'one_shoulder', sleeveStyle: 'one_sleeve', sleeves: 'long', fit: 'slim' }, 'Шёлк', 'black'],
  ['Cold-shoulder top', 'Топ с вырезами на плечах', 'tshirt', { sleeveStyle: 'cold_shoulder', sleeves: 'short', neckline: 'crew', fit: 'regular' }, 'Хлопок', 'pink'],
  ['Babydoll top', 'Топ бэби-долл', 'tshirt', { neckline: 'square', hemline: 'peplum', sleeves: 'short', sleeveStyle: 'puff', fit: 'relaxed' }, 'Хлопок', 'milk'],
  ['Draped top', 'Драпированный топ', 'tshirt', { neckline: 'scoop', hemline: 'draped', sleeves: 'sleeveless', fit: 'regular' }, 'Шёлк', 'burgundy'],
]);

// ============================================================================
// 7. SHIRTS & BLOUSES (28)
// ============================================================================
const SHIRTS_BLOUSES_STYLES = buildCategory('shirts_blouses', [
  ['Classic button-up shirt', 'Классическая рубашка на пуговицах', 'shirt', { collar: 'classic', buttons: 'minimal', sleeves: 'long', cuffs: 'buttoned', fit: 'regular' }, 'Хлопок', 'milk'],
  ['Oversized shirt', 'Рубашка оверсайз', 'shirt', { collar: 'classic', buttons: 'minimal', sleeves: 'dropped', cuffs: 'buttoned', fit: 'oversized', length: 'elongated' }, 'Хлопок', 'sky'],
  ['Cropped shirt', 'Укороченная рубашка', 'shirt', { collar: 'classic', buttons: 'minimal', sleeves: 'long', length: 'cropped', fit: 'relaxed' }, 'Хлопок', 'milk'],
  ['Fitted shirt', 'Приталенная рубашка', 'shirt', { collar: 'classic', buttons: 'minimal', sleeves: 'long', cuffs: 'buttoned', fit: 'slim' }, 'Хлопок', 'milk'],
  ['Longline shirt', 'Удлинённая рубашка', 'shirt', { collar: 'classic', buttons: 'minimal', sleeves: 'long', length: 'elongated', fit: 'relaxed' }, 'Хлопок', 'milk'],
  ['Oxford shirt', 'Оксфордская рубашка', 'shirt', { collar: 'classic', buttons: 'minimal', pockets: 'patch', sleeves: 'long', cuffs: 'buttoned', fit: 'regular' }, 'Хлопок', 'sky'],
  ['Poplin shirt', 'Поплиновая рубашка', 'shirt', { collar: 'classic', buttons: 'minimal', sleeves: 'long', cuffs: 'buttoned', fit: 'relaxed' }, 'Хлопок', 'milk'],
  ['Denim shirt', 'Джинсовая рубашка', 'shirt', { collar: 'classic', buttons: 'metal', pockets: 'patch', sleeves: 'long', cuffs: 'buttoned' }, 'Деним', 'blue'],
  ['Flannel shirt', 'Фланелевая рубашка в клетку', 'shirt', { collar: 'classic', buttons: 'minimal', pattern: 'plaid', sleeves: 'long', cuffs: 'buttoned', fit: 'relaxed' }, 'Шерсть', 'red'],
  ['Satin shirt', 'Атласная рубашка', 'shirt', { collar: 'classic', buttons: 'concealed', sleeves: 'long', cuffs: 'buttoned', fit: 'relaxed' }, 'Шёлк', 'milk'],
  ['Silk blouse', 'Шёлковая блузка', 'shirt', { collar: 'v_neck', buttons: 'concealed', sleeves: 'long', cuffs: 'buttoned', fit: 'relaxed' }, 'Шёлк', 'milk', ['блузка']],
  ['Chiffon blouse', 'Шифоновая блузка', 'shirt', { surfaceFinish: 'sheer', collar: 'v_neck', sleeves: 'long', sleeveStyle: 'bishop', fit: 'relaxed' }, 'Шёлк', 'pink'],
  ['Peasant blouse', 'Крестьянская блузка (peasant)', 'shirt', { neckline: 'off_shoulder', sleeveStyle: 'puff', sleeves: 'short', hemline: 'smocked', buttons: 'none' }, 'Хлопок', 'milk'],
  ['Puff-sleeve blouse', 'Блузка с рукавами-фонариками', 'shirt', { neckline: 'square', sleeveStyle: 'puff', sleeves: 'short', buttons: 'minimal', fit: 'slim' }, 'Хлопок', 'milk', ['рукава фонарики']],
  ['Bow blouse', 'Блузка с бантом на шее', 'shirt', { neckline: 'tie_neck', collar: 'stand', buttons: 'concealed', sleeves: 'long', sleeveStyle: 'bishop' }, 'Шёлк', 'milk'],
  ['Tie-neck blouse', 'Блузка с завязками на воротнике', 'shirt', { neckline: 'tie_neck', collar: 'v_neck', buttons: 'none', sleeves: 'long' }, 'Шёлк', 'beige'],
  ['Ruffle blouse', 'Блузка с воланами / рюшами', 'shirt', { hemline: 'ruffle', collar: 'stand', buttons: 'minimal', sleeves: 'long' }, 'Шёлк', 'milk'],
  ['Smocked blouse', 'Блузка со сборкой-резинкой (smocked)', 'shirt', { hemline: 'smocked', neckline: 'square', sleeveStyle: 'puff', sleeves: 'short', buttons: 'none' }, 'Хлопок', 'pink'],
  ['Wrap blouse', 'Блузка на запах', 'shirt', { neckline: 'v_neck', hemline: 'wrap', belted: true, buttons: 'none', sleeves: 'long' }, 'Шёлк', 'burgundy'],
  ['Off-shoulder blouse', 'Блузка с открытыми плечами', 'shirt', { neckline: 'off_shoulder', sleeveStyle: 'puff', sleeves: 'long', buttons: 'none' }, 'Шёлк', 'milk'],
  ['Peplum blouse', 'Блузка с баской', 'shirt', { neckline: 'v_neck', hemline: 'peplum', buttons: 'minimal', sleeves: 'short', fit: 'slim' }, 'Хлопок', 'milk'],
  ['Asymmetric blouse', 'Асимметричная блузка', 'shirt', { hemline: 'asymmetric', buttons: 'concealed', sleeves: 'long', fit: 'relaxed' }, 'Шёлк', 'black'],
  ['Victorian blouse', 'Викторианская блузка с кружевом', 'shirt', { collar: 'stand', laceZones: ['neckline', 'sleeves'], sleeveStyle: 'puff', buttons: 'minimal', sleeves: 'long' }, 'Хлопок', 'milk'],
  ['Poet blouse', 'Блузка в стиле поэта (пышные рукава)', 'shirt', { neckline: 'v_neck', sleeveStyle: 'bishop', sleeves: 'long', cuffs: 'buttoned', buttons: 'none', fit: 'relaxed' }, 'Шёлк', 'milk'],
  ['Tunic shirt', 'Рубашка-туника', 'shirt', { collar: 'classic', buttons: 'minimal', length: 'elongated', fit: 'relaxed' }, 'Лён', 'milk'],
  ['Collarless shirt', 'Рубашка без воротника', 'shirt', { collar: 'crew', neckline: 'collarless', buttons: 'minimal', sleeves: 'long' }, 'Лён', 'milk'],
  ['Mandarin-collar shirt', 'Рубашка с воротником-стойкой (мандарин)', 'shirt', { collar: 'stand', neckline: 'mandarin', buttons: 'minimal', sleeves: 'long' }, 'Лён', 'milk'],
  ['Shirt with bishop sleeves', 'Рубашка с рукавами «епископ» (bishop)', 'shirt', { collar: 'classic', sleeveStyle: 'bishop', sleeves: 'long', cuffs: 'buttoned', buttons: 'minimal' }, 'Шёлк', 'milk'],
]);

// ============================================================================
// 8. SWEATERS & KNITWEAR (28)
// ============================================================================
const SWEATERS_KNITWEAR_STYLES = buildCategory('sweaters_knitwear', [
  ['Classic sweater', 'Классический свитер', 'hoodie', { hood: false, pockets: 'none', collar: 'crew', sleeves: 'long', cuffs: 'ribbed', fit: 'regular' }, 'Шерсть', 'beige', ['свитер', 'джемпер']],
  ['Oversized sweater', 'Свитер оверсайз', 'hoodie', { hood: false, pockets: 'none', collar: 'crew', sleeves: 'dropped', cuffs: 'ribbed', fit: 'oversized' }, 'Шерсть', 'milk'],
  ['Cropped sweater', 'Укороченный свитер', 'hoodie', { hood: false, pockets: 'none', collar: 'crew', sleeves: 'long', cuffs: 'ribbed', length: 'cropped' }, 'Шерсть', 'pink'],
  ['Fitted sweater', 'Приталенный свитер', 'hoodie', { hood: false, pockets: 'none', collar: 'crew', sleeves: 'long', cuffs: 'ribbed', fit: 'slim' }, 'Кашемир', 'black'],
  ['Turtleneck sweater', 'Водолазка / свитер с высоким горлом', 'hoodie', { hood: false, pockets: 'none', collar: 'stand', neckline: 'turtleneck', sleeves: 'long', cuffs: 'ribbed', fit: 'slim' }, 'Кашемир', 'black', ['водолазка']],
  ['Mock-neck sweater', 'Свитер с воротником-стойкой (mock-neck)', 'hoodie', { hood: false, pockets: 'none', collar: 'stand', neckline: 'mock_neck', sleeves: 'long', cuffs: 'ribbed' }, 'Шерсть', 'milk'],
  ['V-neck sweater', 'Свитер с V-вырезом', 'hoodie', { hood: false, pockets: 'none', collar: 'v_neck', neckline: 'v_neck', sleeves: 'long', cuffs: 'ribbed' }, 'Кашемир', 'navy'],
  ['Crewneck sweater', 'Свитер с круглым вырезом', 'hoodie', { hood: false, pockets: 'none', collar: 'crew', neckline: 'crew', sleeves: 'long', cuffs: 'ribbed' }, 'Шерсть', 'gray'],
  ['Boat-neck sweater', 'Свитер с вырезом лодочка', 'hoodie', { hood: false, pockets: 'none', collar: 'crew', neckline: 'boat', sleeves: 'long', cuffs: 'ribbed' }, 'Кашемир', 'milk'],
  ['Off-shoulder sweater', 'Свитер с открытыми плечами', 'hoodie', { hood: false, pockets: 'none', neckline: 'off_shoulder', sleeves: 'long', cuffs: 'ribbed' }, 'Кашемир', 'beige'],
  ['Cardigan', 'Кардиган', 'jacket', { garmentForm: 'cardigan', collar: 'v_neck', buttons: 'horn', zipper: 'none', cuffs: 'ribbed', fit: 'relaxed' }, 'Шерсть', 'beige', ['кардиган']],
  ['Cropped cardigan', 'Укороченный кардиган', 'jacket', { garmentForm: 'cardigan', collar: 'v_neck', buttons: 'minimal', zipper: 'none', length: 'cropped', fit: 'slim' }, 'Шерсть', 'pink'],
  ['Long cardigan', 'Длинный кардиган', 'coat', { garmentForm: 'cardigan', collar: 'v_neck', buttons: 'horn', length: 'midi', fit: 'relaxed' }, 'Кашемир', 'beige'],
  ['Oversized cardigan', 'Кардиган оверсайз', 'jacket', { garmentForm: 'cardigan', collar: 'v_neck', buttons: 'horn', zipper: 'none', fit: 'oversized', length: 'elongated' }, 'Шерсть', 'gray'],
  ['Button-up cardigan', 'Кардиган на пуговицах', 'jacket', { garmentForm: 'cardigan', collar: 'crew', buttons: 'minimal', zipper: 'none', fit: 'regular' }, 'Кашемир', 'milk'],
  ['Wrap cardigan', 'Кардиган на запах', 'jacket', { garmentForm: 'cardigan', collar: 'v_neck', buttons: 'none', zipper: 'none', belted: true, hemline: 'wrap' }, 'Кашемир', 'pink'],
  ['Knit vest', 'Вязаный жилет', 'hoodie', { garmentForm: 'vest', hood: false, pockets: 'none', sleeves: 'sleeveless', collar: 'v_neck', fit: 'regular' }, 'Шерсть', 'beige'],
  ['Sweater vest', 'Свитер-жилет', 'hoodie', { garmentForm: 'vest', hood: false, pockets: 'none', sleeves: 'sleeveless', collar: 'crew', fit: 'relaxed' }, 'Шерсть', 'navy'],
  ['Cable-knit sweater', 'Свитер крупной вязки с косами', 'hoodie', { hood: false, pockets: 'none', surfaceFinish: 'cable_knit', collar: 'crew', sleeves: 'long', cuffs: 'ribbed' }, 'Шерсть', 'milk', ['вязаный свитер с косами']],
  ['Ribbed sweater', 'Свитер в рубчик', 'hoodie', { hood: false, pockets: 'none', surfaceFinish: 'ribbed', collar: 'crew', sleeves: 'long', cuffs: 'ribbed', fit: 'slim' }, 'Шерсть', 'brown'],
  ['Cable-knit cardigan', 'Кардиган вязки «косы»', 'jacket', { garmentForm: 'cardigan', surfaceFinish: 'cable_knit', collar: 'v_neck', buttons: 'horn', zipper: 'none', fit: 'relaxed' }, 'Шерсть', 'milk'],
  ['Half-zip sweater', 'Свитер на полумолнии (half-zip)', 'hoodie', { hood: false, pockets: 'none', collar: 'stand', zipper: 'half_zip', sleeves: 'long', cuffs: 'ribbed' }, 'Шерсть', 'navy'],
  ['Quarter-zip sweater', 'Свитер на короткой молнии', 'hoodie', { hood: false, pockets: 'none', collar: 'stand', zipper: 'half_zip', sleeves: 'long', cuffs: 'ribbed' }, 'Шерсть', 'gray'],
  ['Knit polo', 'Вязаное поло', 'shirt', { collar: 'classic', buttons: 'minimal', sleeves: 'short', surfaceFinish: 'ribbed', fit: 'slim' }, 'Хлопок', 'beige'],
  ['Knit dress', 'Трикотажное платье', 'dress', { surfaceFinish: 'ribbed', collar: 'crew', sleeves: 'long', length: 'midi', fit: 'slim' }, 'Шерсть', 'beige'],
  ['Knit top', 'Вязаный топ', 'tshirt', { surfaceFinish: 'ribbed', sleeves: 'sleeveless', neckline: 'square', fit: 'slim' }, 'Хлопок', 'milk'],
  ['Knit co-ord set', 'Трикотажный верх комплекта', 'hoodie', { hood: false, pockets: 'none', surfaceFinish: 'ribbed', collar: 'crew', sleeves: 'long', fit: 'relaxed' }, 'Кашемир', 'beige'],
  ['Shrug', 'Болеро-шраг (вязаные рукава)', 'hoodie', { garmentForm: 'shrug', hood: false, pockets: 'none', length: 'cropped', lengthAdjustCm: -14, sleeves: 'long' }, 'Шерсть', 'black', ['шраг']],
]);

// ============================================================================
// 9. HOODIES & SWEATSHIRTS (16)
// ============================================================================
const HOODIES_SWEATSHIRTS_STYLES = buildCategory('hoodies_sweatshirts', [
  ['Classic hoodie', 'Классическое худи', 'hoodie', { hood: true, collar: 'hood', pockets: 'kangaroo', cuffs: 'ribbed', fit: 'relaxed' }, 'Хлопок', 'gray', ['худи']],
  ['Oversized hoodie', 'Худи оверсайз', 'hoodie', { hood: true, collar: 'hood', pockets: 'kangaroo', sleeves: 'dropped', cuffs: 'ribbed', fit: 'oversized' }, 'Хлопок', 'black'],
  ['Cropped hoodie', 'Укороченное худи', 'hoodie', { hood: true, collar: 'hood', pockets: 'none', length: 'cropped', cuffs: 'ribbed' }, 'Хлопок', 'pink'],
  ['Zip-up hoodie', 'Зип-худи на молнии', 'hoodie', { hood: true, collar: 'hood', zipper: 'front_full', pockets: 'patch', cuffs: 'ribbed' }, 'Хлопок', 'gray', ['зипка']],
  ['Half-zip hoodie', 'Худи на полумолнии', 'hoodie', { hood: true, collar: 'hood', zipper: 'half_zip', pockets: 'kangaroo', cuffs: 'ribbed' }, 'Хлопок', 'navy'],
  ['Sleeveless hoodie', 'Худи без рукавов', 'hoodie', { hood: true, collar: 'hood', sleeves: 'sleeveless', pockets: 'kangaroo' }, 'Хлопок', 'black'],
  ['Pullover hoodie', 'Худи-пуловер', 'hoodie', { hood: true, collar: 'hood', zipper: 'none', pockets: 'kangaroo', cuffs: 'ribbed' }, 'Хлопок', 'purple'],
  ['Boxy hoodie', 'Худи прямого кроя (boxy)', 'hoodie', { hood: true, collar: 'hood', pockets: 'kangaroo', fit: 'oversized', length: 'cropped' }, 'Хлопок', 'gray'],
  ['Fitted hoodie', 'Приталенное худи', 'hoodie', { hood: true, collar: 'hood', pockets: 'kangaroo', fit: 'slim' }, 'Хлопок', 'black'],
  ['Classic sweatshirt', 'Классический свитшот', 'hoodie', { hood: false, collar: 'crew', pockets: 'none', cuffs: 'ribbed', fit: 'relaxed' }, 'Хлопок', 'gray', ['свитшот']],
  ['Oversized sweatshirt', 'Свитшот оверсайз', 'hoodie', { hood: false, collar: 'crew', pockets: 'none', sleeves: 'dropped', cuffs: 'ribbed', fit: 'oversized' }, 'Хлопок', 'milk'],
  ['Cropped sweatshirt', 'Укороченный свитшот', 'hoodie', { hood: false, collar: 'crew', pockets: 'none', length: 'cropped', cuffs: 'ribbed' }, 'Хлопок', 'pink'],
  ['Graphic sweatshirt', 'Свитшот с принтом', 'hoodie', { hood: false, collar: 'crew', pockets: 'none', cuffs: 'ribbed', graphicPlacement: 'center_chest' }, 'Хлопок', 'milk'],
  ['Crewneck sweatshirt', 'Свитшот с круглым вырезом', 'hoodie', { hood: false, collar: 'crew', pockets: 'none', cuffs: 'ribbed', fit: 'regular' }, 'Хлопок', 'navy'],
  ['Quarter-zip sweatshirt', 'Свитшот на короткой молнии', 'hoodie', { hood: false, collar: 'stand', zipper: 'half_zip', pockets: 'none', cuffs: 'ribbed' }, 'Хлопок', 'gray'],
  ['Hoodie dress', 'Платье-худи', 'dress', { hood: true, collar: 'hood', pockets: 'kangaroo', sleeves: 'long', cuffs: 'ribbed', length: 'cropped', fit: 'oversized' }, 'Хлопок', 'black'],
]);

// ============================================================================
// 10. SKIRTS (36)
// ============================================================================
const SKIRTS_STYLES = buildCategory('skirts', [
  ['Micro mini skirt', 'Ультра-мини юбка', 'skirt', { length: 'cropped', lengthAdjustCm: -8, skirtSilhouette: 'a_line' }, 'Хлопок', 'black', ['микро юбка']],
  ['Mini skirt', 'Мини-юбка', 'skirt', { length: 'cropped', skirtSilhouette: 'a_line' }, 'Шерсть', 'black'],
  ['Above-knee skirt', 'Юбка выше колена', 'skirt', { length: 'regular', skirtSilhouette: 'a_line' }, 'Шерсть', 'beige'],
  ['Knee-length skirt', 'Юбка до колена', 'skirt', { length: 'elongated', skirtSilhouette: 'pencil' }, 'Шерсть', 'black'],
  ['Midi skirt', 'Юбка миди', 'skirt', { length: 'midi', skirtSilhouette: 'a_line' }, 'Шёлк', 'burgundy'],
  ['Maxi skirt', 'Юбка макси', 'skirt', { length: 'maxi', skirtSilhouette: 'a_line' }, 'Шёлк', 'black'],
  ['Floor-length skirt', 'Юбка в пол', 'skirt', { length: 'maxi', lengthAdjustCm: 6, skirtSilhouette: 'circle' }, 'Шёлк', 'burgundy'],
  ['Pencil skirt', 'Юбка-карандаш', 'skirt', { length: 'elongated', skirtSilhouette: 'pencil', fit: 'slim' }, 'Шерсть', 'black'],
  ['A-line skirt', 'Юбка А-силуэта', 'skirt', { length: 'regular', skirtSilhouette: 'a_line' }, 'Хлопок', 'beige'],
  ['Circle skirt', 'Юбка-солнце', 'skirt', { length: 'midi', skirtSilhouette: 'circle' }, 'Хлопок', 'red'],
  ['Half-circle skirt', 'Юбка-полусолнце', 'skirt', { length: 'midi', skirtSilhouette: 'a_line' }, 'Шёлк', 'navy'],
  ['Pleated skirt', 'Плиссированная юбка', 'skirt', { length: 'midi', skirtSilhouette: 'pleated', surfaceFinish: 'pleated' }, 'Полиэстер', 'beige', ['плиссе юбка']],
  ['Box-pleated skirt', 'Юбка в бантовую складку', 'skirt', { length: 'cropped', skirtSilhouette: 'pleated', surfaceFinish: 'pleated' }, 'Шерсть', 'gray'],
  ['Accordion skirt', 'Юбка-гофре / аккордеон', 'skirt', { length: 'midi', skirtSilhouette: 'pleated', surfaceFinish: 'pleated' }, 'Шёлк', 'emerald'],
  ['Tennis skirt', 'Теннисная юбка', 'skirt', { length: 'cropped', skirtSilhouette: 'pleated', waistRise: 'high' }, 'Полиэстер', 'milk'],
  ['Bubble skirt', 'Юбка-баллон / пузырь (bubble)', 'skirt', { length: 'cropped', skirtSilhouette: 'bubble' }, 'Хлопок', 'milk'],
  ['Tulip skirt', 'Юбка-тюльпан', 'skirt', { length: 'regular', skirtSilhouette: 'tulip' }, 'Шерсть', 'burgundy'],
  ['Mermaid skirt', 'Юбка-русалка / годе', 'skirt', { length: 'maxi', skirtSilhouette: 'mermaid', fit: 'slim' }, 'Шёлк', 'black'],
  ['Trumpet skirt', 'Юбка-трампет (клёш от середины бедра)', 'skirt', { length: 'midi', skirtSilhouette: 'mermaid' }, 'Шёлк', 'burgundy'],
  ['Tiered skirt', 'Ярусная юбка', 'skirt', { length: 'maxi', skirtSilhouette: 'tiered' }, 'Хлопок', 'milk'],
  ['Ruffle skirt', 'Юбка с воланами / оборками', 'skirt', { length: 'cropped', skirtSilhouette: 'tiered', hemline: 'ruffle' }, 'Шёлк', 'pink'],
  ['Wrap skirt', 'Юбка на запах', 'skirt', { length: 'midi', skirtSilhouette: 'wrap', belted: true }, 'Лён', 'beige'],
  ['Sarong skirt', 'Юбка-парео / саронг', 'skirt', { length: 'midi', skirtSilhouette: 'wrap', hemline: 'draped' }, 'Шёлк', 'terracotta'],
  ['Slit skirt', 'Юбка с высоким разрезом', 'skirt', { length: 'midi', skirtSilhouette: 'slit', fit: 'slim' }, 'Шёлк', 'black'],
  ['Asymmetric skirt', 'Асимметричная юбка', 'skirt', { length: 'midi', skirtSilhouette: 'asymmetric', hemline: 'asymmetric' }, 'Шёлк', 'black'],
  ['Draped skirt', 'Драпированная юбка', 'skirt', { length: 'midi', skirtSilhouette: 'wrap', hemline: 'draped' }, 'Шёлк', 'burgundy'],
  ['Bias-cut skirt', 'Юбка по косой (bias-cut)', 'skirt', { length: 'midi', skirtSilhouette: 'a_line', fit: 'slim' }, 'Шёлк', 'milk'],
  ['Godet skirt', 'Юбка с клиньями годе', 'skirt', { length: 'midi', skirtSilhouette: 'mermaid' }, 'Шерсть', 'navy'],
  ['Peplum skirt', 'Юбка с баской', 'skirt', { length: 'elongated', skirtSilhouette: 'pencil', hemline: 'peplum' }, 'Шерсть', 'black'],
  ['Cargo skirt', 'Юбка карго', 'skirt', { length: 'cropped', skirtSilhouette: 'a_line', pockets: 'cargo' }, 'Хлопок', 'emerald'],
  ['Utility skirt', 'Юбка утилити с карманами', 'skirt', { length: 'midi', skirtSilhouette: 'a_line', pockets: 'cargo', buttons: 'metal' }, 'Хлопок', 'beige'],
  ['Skort', 'Юбка-шорты (skort)', 'skirt', { length: 'cropped', skirtSilhouette: 'skort' }, 'Хлопок', 'black', ['юбка шорты']],
  ['Suspender skirt', 'Юбка на лямках / подтяжках', 'skirt', { length: 'cropped', skirtSilhouette: 'a_line', waistRise: 'high' }, 'Шерсть', 'black'],
  ['High-low skirt', 'Юбка спереди короче, сзади длиннее', 'skirt', { length: 'midi', skirtSilhouette: 'high_low', hemline: 'high_low' }, 'Шёлк', 'red'],
  ['Handkerchief skirt', 'Юбка с неровным подолом (платок)', 'skirt', { length: 'midi', skirtSilhouette: 'asymmetric', hemline: 'asymmetric' }, 'Шёлк', 'purple'],
  ['Denim maxi skirt', 'Длинная джинсовая юбка макси', 'skirt', { length: 'maxi', skirtSilhouette: 'slit', buttons: 'metal', pockets: 'patch' }, 'Деним', 'blue'],
]);

// ============================================================================
// 11. DRESSES (49)
// ============================================================================
const DRESSES_STYLES = buildCategory('dresses', [
  ['Sheath dress', 'Платье-футляр', 'dress', { length: 'elongated', skirtSilhouette: 'pencil', fit: 'slim', sleeves: 'sleeveless', collar: 'crew' }, 'Шерсть', 'black', ['платье футляр']],
  ['Shift dress', 'Прямое платье-трапеция (shift)', 'dress', { length: 'regular', skirtSilhouette: 'a_line', fit: 'relaxed', sleeves: 'short' }, 'Хлопок', 'milk'],
  ['A-line dress', 'Платье А-силуэта', 'dress', { length: 'midi', skirtSilhouette: 'a_line', sleeves: 'short', collar: 'v_neck' }, 'Хлопок', 'pink'],
  ['Fit-and-flare dress', 'Приталенное расклешённое платье', 'dress', { length: 'regular', skirtSilhouette: 'circle', fit: 'slim', sleeves: 'short' }, 'Хлопок', 'red'],
  ['Bodycon dress', 'Облегающее платье бодикон', 'dress', { length: 'cropped', skirtSilhouette: 'pencil', fit: 'slim', sleeves: 'sleeveless' }, 'Хлопок', 'black'],
  ['Slip dress', 'Платье-комбинация (slip)', 'dress', { length: 'midi', sleeveStyle: 'spaghetti', sleeves: 'sleeveless', neckline: 'v_neck', fit: 'slim' }, 'Шёлк', 'burgundy', ['платье комбинация']],
  ['Shirt dress', 'Платье-рубашка', 'dress', { collar: 'classic', buttons: 'minimal', belted: true, sleeves: 'long', length: 'midi' }, 'Хлопок', 'sky'],
  ['Wrap dress', 'Платье на запах', 'dress', { neckline: 'v_neck', hemline: 'wrap', belted: true, skirtSilhouette: 'wrap', sleeves: 'short', length: 'midi' }, 'Шёлк', 'burgundy'],
  ['Maxi dress', 'Платье макси', 'dress', { length: 'maxi', skirtSilhouette: 'a_line', sleeves: 'sleeveless' }, 'Шёлк', 'emerald'],
  ['Midi dress', 'Платье миди', 'dress', { length: 'midi', skirtSilhouette: 'a_line', sleeves: 'short' }, 'Шёлк', 'navy'],
  ['Mini dress', 'Мини-платье', 'dress', { length: 'cropped', skirtSilhouette: 'a_line', sleeves: 'short' }, 'Шёлк', 'black'],
  ['Babydoll dress', 'Платье бэби-долл', 'dress', { length: 'cropped', skirtSilhouette: 'circle', sleeveStyle: 'puff', sleeves: 'short', neckline: 'square' }, 'Хлопок', 'pink'],
  ['Empire-waist dress', 'Платье в стиле ампир', 'dress', { length: 'maxi', skirtSilhouette: 'a_line', neckline: 'square', sleeves: 'short' }, 'Шёлк', 'milk'],
  ['Princess dress', 'Платье принцессы с пышной юбкой', 'dress', { length: 'maxi', skirtSilhouette: 'circle', fit: 'slim', sleeves: 'sleeveless' }, 'Шёлк', 'pink'],
  ['Corset dress', 'Корсетное платье', 'dress', { garmentForm: 'corset', neckline: 'strapless', sleeves: 'sleeveless', skirtSilhouette: 'a_line', length: 'midi', fit: 'slim' }, 'Шёлк', 'burgundy'],
  ['Bustier dress', 'Платье-бюстье', 'dress', { garmentForm: 'bustier', neckline: 'strapless', sleeves: 'sleeveless', skirtSilhouette: 'pencil', length: 'cropped', fit: 'slim' }, 'Шёлк', 'black'],
  ['Mermaid dress', 'Платье-русалка (годе)', 'dress', { length: 'maxi', skirtSilhouette: 'mermaid', fit: 'slim', sleeves: 'sleeveless' }, 'Шёлк', 'burgundy', ['платье русалка']],
  ['Trumpet dress', 'Платье силуэта трампет', 'dress', { length: 'maxi', skirtSilhouette: 'mermaid', fit: 'slim', neckline: 'v_neck', sleeves: 'sleeveless' }, 'Шёлк', 'navy'],
  ['Ball gown', 'Бальное платье в пол', 'dress', { length: 'maxi', skirtSilhouette: 'circle', neckline: 'strapless', sleeves: 'sleeveless', fit: 'slim' }, 'Шёлк', 'burgundy'],
  ['Evening gown', 'Вечернее платье в пол', 'dress', { length: 'maxi', skirtSilhouette: 'slit', neckline: 'v_neck', sleeves: 'sleeveless', fit: 'slim' }, 'Шёлк', 'black', ['вечернее платье']],
  ['Cocktail dress', 'Коктейльное платье', 'dress', { length: 'regular', skirtSilhouette: 'a_line', neckline: 'v_neck', sleeves: 'sleeveless', fit: 'slim' }, 'Шёлк', 'black'],
  ['Sundress', 'Летний сарафан', 'dress', { length: 'midi', skirtSilhouette: 'a_line', sleeveStyle: 'spaghetti', sleeves: 'sleeveless', pattern: 'floral' }, 'Лён', 'milk', ['сарафан']],
  ['Halter dress', 'Платье-халтер', 'dress', { length: 'midi', neckline: 'halter', sleeves: 'sleeveless', skirtSilhouette: 'a_line' }, 'Шёлк', 'red'],
  ['Off-shoulder dress', 'Платье с открытыми плечами', 'dress', { length: 'midi', neckline: 'off_shoulder', sleeves: 'long', fit: 'slim' }, 'Шёлк', 'burgundy'],
  ['One-shoulder dress', 'Платье на одно плечо', 'dress', { length: 'midi', neckline: 'one_shoulder', sleeves: 'sleeveless', skirtSilhouette: 'slit' }, 'Шёлк', 'black'],
  ['Strapless dress', 'Платье без бретелей', 'dress', { length: 'midi', neckline: 'strapless', sleeves: 'sleeveless', fit: 'slim' }, 'Шёлк', 'red'],
  ['Backless dress', 'Платье с открытой спиной', 'dress', { length: 'maxi', neckline: 'halter', hemline: 'backless', sleeves: 'sleeveless', fit: 'slim' }, 'Шёлк', 'black'],
  ['Cut-out dress', 'Платье с вырезами (cut-out)', 'dress', { length: 'midi', hemline: 'cut_out', sleeves: 'sleeveless', fit: 'slim' }, 'Хлопок', 'black'],
  ['Asymmetric dress', 'Асимметричное платье', 'dress', { length: 'midi', neckline: 'one_shoulder', skirtSilhouette: 'asymmetric', hemline: 'asymmetric', sleeves: 'sleeveless' }, 'Шёлк', 'purple'],
  ['Draped dress', 'Драпированное платье', 'dress', { length: 'midi', hemline: 'draped', fit: 'slim', sleeves: 'sleeveless' }, 'Шёлк', 'emerald'],
  ['Ruched dress', 'Платье со сборкой (ruched)', 'dress', { length: 'cropped', hemline: 'ruched', fit: 'slim', sleeves: 'long' }, 'Хлопок', 'burgundy'],
  ['Pleated dress', 'Плиссированное платье', 'dress', { length: 'midi', skirtSilhouette: 'pleated', surfaceFinish: 'pleated', sleeves: 'sleeveless' }, 'Шёлк', 'mint'],
  ['Tiered dress', 'Ярусное платье', 'dress', { length: 'maxi', skirtSilhouette: 'tiered', sleeves: 'short' }, 'Хлопок', 'milk'],
  ['Ruffle dress', 'Платье с воланами / оборками', 'dress', { length: 'regular', skirtSilhouette: 'tiered', hemline: 'ruffle', sleeves: 'short' }, 'Шёлк', 'pink'],
  ['Smocked dress', 'Платье со сборкой на лифе (smocked)', 'dress', { length: 'midi', hemline: 'smocked', sleeveStyle: 'puff', sleeves: 'short', neckline: 'square' }, 'Хлопок', 'milk'],
  ['Lace dress', 'Кружевное платье', 'dress', { length: 'midi', surfaceFinish: 'lace', laceZones: ['neckline', 'hem', 'sleeves'], sleeves: 'long', fit: 'slim' }, 'Шёлк', 'burgundy'],
  ['Knit dress', 'Трикотажное платье', 'dress', { length: 'midi', surfaceFinish: 'ribbed', collar: 'stand', sleeves: 'long', fit: 'slim' }, 'Шерсть', 'beige'],
  ['Sweater dress', 'Платье-свитер', 'dress', { length: 'cropped', surfaceFinish: 'cable_knit', collar: 'stand', neckline: 'turtleneck', sleeves: 'long', fit: 'relaxed' }, 'Шерсть', 'milk'],
  ['Denim dress', 'Джинсовое платье', 'dress', { length: 'regular', collar: 'classic', buttons: 'metal', pockets: 'patch', sleeves: 'short' }, 'Деним', 'blue'],
  ['Velvet dress', 'Бархатное платье', 'dress', { length: 'midi', neckline: 'v_neck', sleeves: 'long', fit: 'slim' }, 'Вельвет', 'burgundy'],
  ['Sequin dress', 'Платье с пайетками', 'dress', { length: 'cropped', surfaceFinish: 'sequin', pattern: 'rhinestones', sleeves: 'sleeveless', fit: 'slim' }, 'Полиэстер', 'black'],
  ['Slip maxi dress', 'Длинное платье-комбинация макси', 'dress', { length: 'maxi', sleeveStyle: 'spaghetti', sleeves: 'sleeveless', neckline: 'v_neck', fit: 'slim' }, 'Шёлк', 'black'],
  ['Drop-waist dress', 'Платье с заниженной талией', 'dress', { length: 'midi', skirtSilhouette: 'pleated', sleeves: 'sleeveless', fit: 'slim' }, 'Хлопок', 'milk'],
  ['Bubble dress', 'Платье-баллон (bubble)', 'dress', { length: 'cropped', skirtSilhouette: 'bubble', neckline: 'strapless', sleeves: 'sleeveless' }, 'Шёлк', 'pink'],
  ['Cape dress', 'Платье-кейп', 'dress', { garmentForm: 'cape', length: 'midi', collar: 'crew', fit: 'slim' }, 'Шёлк', 'navy'],
  ['High-low dress', 'Платье асимметричной длины (high-low)', 'dress', { length: 'midi', skirtSilhouette: 'high_low', hemline: 'high_low', sleeves: 'sleeveless' }, 'Шёлк', 'red'],
  ['Empire-line maxi dress', 'Макси-платье силуэта ампир', 'dress', { length: 'maxi', skirtSilhouette: 'a_line', neckline: 'v_neck', sleeves: 'short' }, 'Шёлк', 'emerald'],
  ['Pencil dress', 'Платье-карандаш', 'dress', { length: 'elongated', skirtSilhouette: 'pencil', fit: 'slim', sleeves: 'short' }, 'Шерсть', 'navy'],
  ['T-shirt dress', 'Платье-футболка', 'dress', { length: 'cropped', collar: 'crew', sleeves: 'short', fit: 'oversized' }, 'Хлопок', 'gray'],
]);

// ============================================================================
// 12. SHORTS (22)
// ============================================================================
const SHORTS_STYLES = buildCategory('shorts', [
  ['Denim shorts', 'Джинсовые шорты', 'jeans', { garmentForm: 'shorts', buttons: 'metal', pockets: 'patch', cuffs: 'raw' }, 'Деним', 'blue', ['шорты']],
  ['Bermuda shorts', 'Шорты-бермуды до колена', 'trousers', { garmentForm: 'bermuda', fit: 'relaxed' }, 'Хлопок', 'beige', ['бермуды']],
  ['Micro shorts', 'Микро-шорты', 'jeans', { garmentForm: 'micro_shorts', waistRise: 'low', fit: 'slim' }, 'Деним', 'blue'],
  ['Cycling shorts', 'Велосипедки (cycling)', 'trousers', { garmentForm: 'biker_shorts', waistRise: 'high', fit: 'slim' }, 'Полиэстер', 'black', ['велосипедки']],
  ['Biker shorts', 'Байкерские шорты / велосипедки', 'trousers', { garmentForm: 'biker_shorts', waistRise: 'high', fit: 'slim' }, 'Полиэстер', 'black'],
  ['Tailored shorts', 'Классические костюмные шорты', 'trousers', { garmentForm: 'shorts', waistRise: 'high', fit: 'regular' }, 'Шерсть', 'beige'],
  ['Pleated shorts', 'Шорты со складками', 'trousers', { garmentForm: 'shorts', waistRise: 'high', surfaceFinish: 'pleated', fit: 'relaxed' }, 'Шерсть', 'gray'],
  ['High-waisted shorts', 'Шорты с высокой посадкой', 'trousers', { garmentForm: 'shorts', waistRise: 'high' }, 'Хлопок', 'milk'],
  ['Low-rise shorts', 'Шорты с низкой посадкой', 'jeans', { garmentForm: 'shorts', waistRise: 'low' }, 'Деним', 'sky'],
  ['Cargo shorts', 'Шорты карго', 'trousers', { garmentForm: 'bermuda', pockets: 'cargo', fit: 'relaxed' }, 'Хлопок', 'emerald'],
  ['Boxer shorts', 'Шорты-боксеры', 'trousers', { garmentForm: 'shorts', pattern: 'minimal_stripe', fit: 'relaxed' }, 'Хлопок', 'sky'],
  ['Running shorts', 'Беговые шорты', 'trousers', { garmentForm: 'micro_shorts', fit: 'relaxed' }, 'Полиэстер', 'black'],
  ['Athletic shorts', 'Спортивные шорты', 'trousers', { garmentForm: 'shorts', fit: 'relaxed' }, 'Полиэстер', 'gray'],
  ['Leather shorts', 'Кожаные шорты', 'trousers', { garmentForm: 'shorts', waistRise: 'high' }, 'Эко-кожа', 'black'],
  ['Linen shorts', 'Льняные шорты', 'trousers', { garmentForm: 'shorts', fit: 'relaxed' }, 'Лён', 'beige'],
  ['Satin shorts', 'Атласные шорты', 'trousers', { garmentForm: 'shorts', fit: 'relaxed' }, 'Шёлк', 'milk'],
  ['Skort shorts', 'Шорты-юбка (skort)', 'skirt', { length: 'cropped', skirtSilhouette: 'skort' }, 'Хлопок', 'black'],
  ['Paperbag shorts', 'Шорты paperbag с поясом', 'trousers', { garmentForm: 'shorts', waistRise: 'high', belted: true, fit: 'relaxed' }, 'Лён', 'beige'],
  ['Wide-leg shorts', 'Широкие шорты', 'trousers', { garmentForm: 'shorts', fit: 'oversized' }, 'Хлопок', 'beige'],
  ['Culotte shorts', 'Шорты-кюлоты', 'trousers', { garmentForm: 'bermuda', fit: 'oversized' }, 'Лён', 'milk'],
  ['Dolphin shorts', 'Шорты с закруглёнными разрезами (dolphin)', 'trousers', { garmentForm: 'micro_shorts', fit: 'relaxed' }, 'Хлопок', 'red'],
  ['Bermuda denim shorts', 'Джинсовые бермуды', 'jeans', { garmentForm: 'bermuda', buttons: 'metal', pockets: 'patch' }, 'Деним', 'blue'],
]);

// ============================================================================
// 13. JUMPSUITS & ONE-PIECE (18)
// ============================================================================
const JUMPSUITS_STYLES = buildCategory('jumpsuits', [
  ['Classic jumpsuit', 'Классический комбинезон', 'trousers', { garmentForm: 'jumpsuit', legStyle: 'straight', sleeves: 'short', collar: 'v_neck', belted: true }, 'Хлопок', 'black', ['комбинезон']],
  ['Wide-leg jumpsuit', 'Комбинезон с широкими брюками', 'trousers', { garmentForm: 'jumpsuit', legStyle: 'wide', sleeves: 'sleeveless', collar: 'v_neck', belted: true }, 'Шёлк', 'emerald'],
  ['Fitted jumpsuit', 'Приталенный комбинезон', 'trousers', { garmentForm: 'jumpsuit', legStyle: 'slim', fit: 'slim', sleeves: 'long' }, 'Хлопок', 'black'],
  ['Utility jumpsuit', 'Комбинезон утилити с карманами', 'trousers', { garmentForm: 'jumpsuit', legStyle: 'straight', pockets: 'cargo', collar: 'classic', zipper: 'front_full', sleeves: 'long' }, 'Хлопок', 'emerald'],
  ['Denim jumpsuit', 'Джинсовый комбинезон', 'jeans', { garmentForm: 'jumpsuit', legStyle: 'straight', collar: 'classic', buttons: 'metal', sleeves: 'long' }, 'Деним', 'blue'],
  ['Boiler suit', 'Рабочий комбинезон (boiler suit)', 'trousers', { garmentForm: 'jumpsuit', legStyle: 'straight', collar: 'classic', zipper: 'front_full', pockets: 'patch', sleeves: 'long', fit: 'relaxed' }, 'Хлопок', 'navy'],
  ['Romper', 'Ромпер (короткий комбинезон)', 'trousers', { garmentForm: 'romper', sleeves: 'short', collar: 'v_neck', belted: true }, 'Лён', 'beige', ['ромпер']],
  ['Playsuit', 'Летний плейсьют', 'trousers', { garmentForm: 'romper', sleeves: 'sleeveless', sleeveStyle: 'spaghetti', pattern: 'floral' }, 'Хлопок', 'milk'],
  ['Catsuit', 'Облегающий кэтсьют', 'trousers', { garmentForm: 'catsuit', legStyle: 'skinny', fit: 'slim', sleeves: 'long', collar: 'stand' }, 'Полиэстер', 'black', ['кэтсьют']],
  ['Unitard', 'Юнитард (спортивный комбинезон)', 'trousers', { garmentForm: 'catsuit', legStyle: 'skinny', fit: 'slim', sleeves: 'sleeveless', sleeveStyle: 'tank' }, 'Полиэстер', 'black'],
  ['Strapless jumpsuit', 'Комбинезон без бретелей', 'trousers', { garmentForm: 'jumpsuit', neckline: 'strapless', sleeves: 'sleeveless', legStyle: 'wide', belted: true }, 'Шёлк', 'black'],
  ['Halter jumpsuit', 'Комбинезон-халтер', 'trousers', { garmentForm: 'jumpsuit', neckline: 'halter', sleeves: 'sleeveless', legStyle: 'wide' }, 'Шёлк', 'burgundy'],
  ['Sleeveless jumpsuit', 'Комбинезон без рукавов', 'trousers', { garmentForm: 'jumpsuit', sleeves: 'sleeveless', legStyle: 'straight', belted: true }, 'Лён', 'beige'],
  ['Long-sleeve jumpsuit', 'Комбинезон с длинным рукавом', 'trousers', { garmentForm: 'jumpsuit', sleeves: 'long', legStyle: 'straight', collar: 'v_neck', belted: true }, 'Шёлк', 'navy'],
  ['Belted jumpsuit', 'Комбинезон с поясом', 'trousers', { garmentForm: 'jumpsuit', belted: true, legStyle: 'wide', sleeves: 'short' }, 'Хлопок', 'terracotta'],
  ['Wrap jumpsuit', 'Комбинезон на запах', 'trousers', { garmentForm: 'jumpsuit', neckline: 'v_neck', hemline: 'wrap', belted: true, legStyle: 'wide', sleeves: 'short' }, 'Шёлк', 'burgundy'],
  ['Cargo jumpsuit', 'Комбинезон карго', 'trousers', { garmentForm: 'jumpsuit', pockets: 'cargo', legStyle: 'wide', zipper: 'front_full', sleeves: 'long' }, 'Хлопок', 'emerald'],
  ['Culotte jumpsuit', 'Комбинезон-кюлоты', 'trousers', { garmentForm: 'jumpsuit', legStyle: 'culotte', sleeves: 'sleeveless', belted: true }, 'Лён', 'milk'],
]);

// ============================================================================
// 14. SPORTSWEAR & ACTIVEWEAR (20)
// ============================================================================
const SPORTSWEAR_STYLES = buildCategory('sportswear', [
  ['Sports bra', 'Спортивный бра / топ', 'tshirt', { garmentForm: 'sports_bra', sleeveStyle: 'racerback', sleeves: 'sleeveless', length: 'cropped', lengthAdjustCm: -10, fit: 'slim' }, 'Полиэстер', 'black'],
  ['Compression top', 'Компрессионный рашгард / топ', 'tshirt', { collar: 'stand', sleeves: 'long', fit: 'slim' }, 'Полиэстер', 'black'],
  ['Athletic tank top', 'Спортивная майка', 'tshirt', { sleeveStyle: 'racerback', sleeves: 'sleeveless', fit: 'slim' }, 'Полиэстер', 'milk'],
  ['Running jacket', 'Беговая куртка', 'jacket', { collar: 'stand', zipper: 'front_full', fit: 'slim', sleeves: 'long' }, 'Полиэстер', 'black'],
  ['Track jacket', 'Спортивная олимпийка', 'jacket', { collar: 'stand', zipper: 'front_full', cuffs: 'ribbed', pattern: 'minimal_stripe' }, 'Полиэстер', 'navy'],
  ['Track pants', 'Спортивные штаны с полосками', 'trousers', { legStyle: 'straight', pattern: 'minimal_stripe', fit: 'relaxed' }, 'Полиэстер', 'black'],
  ['Yoga leggings', 'Леггинсы для йоги', 'trousers', { garmentForm: 'leggings', legStyle: 'super_skinny', waistRise: 'high', fit: 'slim' }, 'Полиэстер', 'black', ['леггинсы', 'лосины']],
  ['Flared leggings', 'Леггинсы клёш (для йоги)', 'trousers', { garmentForm: 'leggings', legStyle: 'flare', waistRise: 'high', fit: 'slim' }, 'Полиэстер', 'black'],
  ['Compression leggings', 'Компрессионные леггинсы', 'trousers', { garmentForm: 'leggings', legStyle: 'super_skinny', waistRise: 'high', fit: 'slim' }, 'Полиэстер', 'navy'],
  ['Running shorts', 'Шорты для бега', 'trousers', { garmentForm: 'micro_shorts', fit: 'relaxed' }, 'Полиэстер', 'black'],
  ['Cycling shorts', 'Велосипедки для спорта', 'trousers', { garmentForm: 'biker_shorts', waistRise: 'high', fit: 'slim' }, 'Полиэстер', 'black'],
  ['Tennis skirt', 'Теннисная юбка-шорты', 'skirt', { length: 'cropped', skirtSilhouette: 'pleated', waistRise: 'high' }, 'Полиэстер', 'milk'],
  ['Tennis dress', 'Теннисное платье', 'dress', { length: 'cropped', skirtSilhouette: 'pleated', sleeveStyle: 'racerback', sleeves: 'sleeveless', fit: 'slim' }, 'Полиэстер', 'milk'],
  ['Athletic bodysuit', 'Спортивное боди', 'tshirt', { garmentForm: 'bodysuit', sleeveStyle: 'racerback', sleeves: 'sleeveless', fit: 'slim' }, 'Полиэстер', 'black'],
  ['Gym jumpsuit', 'Спортивный комбинезон для зала', 'trousers', { garmentForm: 'catsuit', legStyle: 'skinny', sleeves: 'sleeveless', fit: 'slim' }, 'Полиэстер', 'black'],
  ['Sports hoodie', 'Спортивное худи', 'hoodie', { hood: true, collar: 'hood', pockets: 'kangaroo', cuffs: 'ribbed', fit: 'relaxed' }, 'Хлопок', 'gray'],
  ['Zip-up athletic top', 'Спортивный топ на молнии', 'tshirt', { collar: 'stand', zipper: 'half_zip', sleeves: 'long', fit: 'slim' }, 'Полиэстер', 'black'],
  ['Windbreaker', 'Спортивная ветровка', 'jacket', { collar: 'hood', hood: true, zipper: 'front_full', fit: 'relaxed' }, 'Полиэстер', 'emerald'],
  ['Training sweatshirt', 'Тренировочный свитшот', 'hoodie', { hood: false, collar: 'crew', pockets: 'none', cuffs: 'ribbed' }, 'Хлопок', 'navy'],
  ['Athletic romper', 'Спортивный ромпер', 'trousers', { garmentForm: 'romper', sleeveStyle: 'racerback', sleeves: 'sleeveless', fit: 'slim' }, 'Полиэстер', 'black'],
]);

// ============================================================================
// 15. UNDERGARMENTS & BASE LAYERS (13)
// ============================================================================
const UNDERGARMENTS_STYLES = buildCategory('undergarments', [
  ['Basic camisole', 'Базовая сорочка-камисоль', 'tshirt', { sleeveStyle: 'spaghetti', sleeves: 'sleeveless', neckline: 'scoop', fit: 'slim' }, 'Хлопок', 'milk'],
  ['Slip', 'Нижнее платье-комбинация (slip)', 'dress', { length: 'regular', sleeveStyle: 'spaghetti', sleeves: 'sleeveless', neckline: 'v_neck', fit: 'slim' }, 'Шёлк', 'beige'],
  ['Bodysuit', 'Боди', 'tshirt', { garmentForm: 'bodysuit', sleeves: 'long', neckline: 'square', fit: 'slim' }, 'Хлопок', 'black', ['боди']],
  ['Shaping bodysuit', 'Утягивающее боди', 'tshirt', { garmentForm: 'bodysuit', sleeves: 'sleeveless', sleeveStyle: 'tank', fit: 'slim' }, 'Полиэстер', 'beige'],
  ['Long-sleeve base layer', 'Базовый лонгслив', 'tshirt', { collar: 'crew', sleeves: 'long', fit: 'slim' }, 'Хлопок', 'black', ['лонгслив']],
  ['Thermal top', 'Термокофта (термобельё)', 'tshirt', { collar: 'crew', sleeves: 'long', fit: 'slim', surfaceFinish: 'ribbed' }, 'Шерсть', 'black'],
  ['Thermal leggings', 'Термолеггинсы', 'trousers', { garmentForm: 'leggings', legStyle: 'super_skinny', fit: 'slim' }, 'Шерсть', 'black'],
  ['Seamless top', 'Бесшовный топ', 'tshirt', { sleeves: 'sleeveless', sleeveStyle: 'tank', fit: 'slim' }, 'Полиэстер', 'beige'],
  ['Seamless shorts', 'Бесшовные шорты', 'trousers', { garmentForm: 'biker_shorts', fit: 'slim' }, 'Полиэстер', 'beige'],
  ['Shapewear shorts', 'Корректирующие шорты', 'trousers', { garmentForm: 'biker_shorts', waistRise: 'ultra_high', fit: 'slim' }, 'Полиэстер', 'beige'],
  ['Shapewear leggings', 'Корректирующие леггинсы', 'trousers', { garmentForm: 'leggings', legStyle: 'super_skinny', waistRise: 'ultra_high', fit: 'slim' }, 'Полиэстер', 'black'],
  ['Petticoat', 'Нижняя юбка (подъюбник)', 'skirt', { length: 'midi', skirtSilhouette: 'circle', laceZones: ['hem'] }, 'Хлопок', 'milk'],
  ['Waistcoat undershirt', 'Базовая приталенная майка-жилет', 'tshirt', { sleeveStyle: 'tank', sleeves: 'sleeveless', fit: 'slim' }, 'Хлопок', 'milk'],
]);

// ============================================================================
// 16. SWIMWEAR (12)
// ============================================================================
const SWIMWEAR_STYLES = buildCategory('swimwear', [
  ['One-piece swimsuit', 'Слитный купальник', 'tshirt', { garmentForm: 'swimsuit', sleeves: 'sleeveless', neckline: 'scoop', fit: 'slim' }, 'Полиэстер', 'black', ['купальник']],
  ['High-leg swimsuit', 'Купальник с высоким вырезом бедра', 'tshirt', { garmentForm: 'swimsuit', sleeves: 'sleeveless', neckline: 'scoop', fit: 'slim' }, 'Полиэстер', 'red'],
  ['Cut-out swimsuit', 'Слитный купальник с вырезами', 'tshirt', { garmentForm: 'swimsuit', sleeves: 'sleeveless', hemline: 'cut_out', fit: 'slim' }, 'Полиэстер', 'black'],
  ['Asymmetric swimsuit', 'Асимметричный купальник на одно плечо', 'tshirt', { garmentForm: 'swimsuit', sleeves: 'sleeveless', neckline: 'one_shoulder', fit: 'slim' }, 'Полиэстер', 'emerald'],
  ['Tankini', 'Танкини (купальный топ)', 'tshirt', { sleeveStyle: 'tank', sleeves: 'sleeveless', fit: 'slim', length: 'regular' }, 'Полиэстер', 'navy'],
  ['Rash guard', 'Рашгард для серфинга / плавания', 'tshirt', { collar: 'stand', zipper: 'half_zip', sleeves: 'long', fit: 'slim' }, 'Полиэстер', 'navy'],
  ['Swim dress', 'Купальник-платье (swim dress)', 'dress', { length: 'cropped', skirtSilhouette: 'a_line', sleeves: 'sleeveless', fit: 'slim' }, 'Полиэстер', 'black'],
  ['Swim shorts', 'Пляжные шорты для плавания', 'trousers', { garmentForm: 'shorts', fit: 'relaxed' }, 'Полиэстер', 'sky'],
  ['Board shorts', 'Бордшорты для серфинга', 'trousers', { garmentForm: 'bermuda', fit: 'relaxed' }, 'Полиэстер', 'navy'],
  ['Swim cover-up', 'Пляжная накидка / туника', 'dress', { garmentForm: 'kaftan', surfaceFinish: 'sheer', length: 'regular', sleeves: 'long', fit: 'oversized' }, 'Лён', 'milk'],
  ['Sarong cover-up', 'Пляжное парео / саронг', 'skirt', { length: 'midi', skirtSilhouette: 'wrap', surfaceFinish: 'sheer' }, 'Шёлк', 'terracotta'],
  ['Beach dress', 'Пляжное платье', 'dress', { length: 'maxi', surfaceFinish: 'sheer', sleeveStyle: 'spaghetti', sleeves: 'sleeveless', fit: 'relaxed' }, 'Лён', 'milk'],
]);

// ============================================================================
// 17. TRADITIONAL & SPECIAL GARMENTS (18)
// ============================================================================
const TRADITIONAL_STYLES = buildCategory('traditional', [
  ['Kimono', 'Кимоно', 'coat', { garmentForm: 'kimono', belted: true, hemline: 'wrap', sleeves: 'long', length: 'maxi', fit: 'relaxed' }, 'Шёлк', 'red', ['кимоно']],
  ['Yukata', 'Юката (летнее кимоно)', 'coat', { garmentForm: 'kimono', belted: true, hemline: 'wrap', sleeves: 'long', length: 'maxi', pattern: 'floral' }, 'Хлопок', 'navy'],
  ['Hanbok', 'Ханбок (корейский традиционный наряд)', 'dress', { length: 'maxi', skirtSilhouette: 'circle', sleeves: 'long', hemline: 'wrap' }, 'Шёлк', 'pink', ['ханбок']],
  ['Cheongsam', 'Чонсам / ципао', 'dress', { collar: 'stand', neckline: 'mandarin', skirtSilhouette: 'slit', length: 'midi', sleeves: 'short', fit: 'slim' }, 'Шёлк', 'red', ['чонсам']],
  ['Qipao', 'Ципао с воротником-стойкой', 'dress', { collar: 'stand', neckline: 'mandarin', skirtSilhouette: 'slit', length: 'maxi', sleeves: 'short', fit: 'slim', surfaceFinish: 'embroidered' }, 'Шёлк', 'burgundy', ['ципао']],
  ['Kaftan', 'Кафтан', 'dress', { garmentForm: 'kaftan', length: 'maxi', sleeves: 'long', fit: 'oversized', surfaceFinish: 'embroidered' }, 'Шёлк', 'emerald', ['кафтан', 'шапан']],
  ['Abaya', 'Абайя', 'dress', { garmentForm: 'abaya', length: 'maxi', collar: 'crew', sleeves: 'long', fit: 'oversized' }, 'Шёлк', 'black', ['абайя', 'абая']],
  ['Thobe', 'Тоб / дишдаша', 'dress', { garmentForm: 'abaya', collar: 'stand', neckline: 'mandarin', buttons: 'minimal', length: 'maxi', sleeves: 'long', fit: 'relaxed' }, 'Хлопок', 'milk'],
  ['Dashiki', 'Дашики с орнаментом', 'shirt', { neckline: 'v_neck', sleeves: 'short', length: 'elongated', pattern: 'geometric', surfaceFinish: 'embroidered', fit: 'relaxed' }, 'Хлопок', 'terracotta'],
  ['Poncho', 'Традиционное пончо', 'coat', { garmentForm: 'poncho', collar: 'crew', sleeves: 'sleeveless', length: 'regular', pattern: 'geometric' }, 'Шерсть', 'terracotta', ['пончо']],
  ['Kilt', 'Шотландский килт в клетку', 'skirt', { length: 'elongated', skirtSilhouette: 'pleated', pattern: 'plaid', belted: true }, 'Шерсть', 'red', ['килт']],
  ['Dirndl', 'Дирндль (альпийское платье)', 'dress', { length: 'midi', skirtSilhouette: 'circle', neckline: 'square', sleeveStyle: 'puff', sleeves: 'short', fit: 'slim' }, 'Хлопок', 'emerald'],
  ['Sari', 'Сари (драпированное платье)', 'dress', { garmentForm: 'sari', length: 'maxi', neckline: 'one_shoulder', hemline: 'draped', sleeves: 'short' }, 'Шёлк', 'burgundy', ['сари']],
  ['Salwar kameez', 'Шальвар-камиз (туника)', 'dress', { length: 'elongated', collar: 'stand', neckline: 'mandarin', sleeves: 'long', fit: 'relaxed', surfaceFinish: 'embroidered' }, 'Хлопок', 'emerald'],
  ['Kurta', 'Курта', 'shirt', { collar: 'stand', neckline: 'mandarin', buttons: 'minimal', length: 'elongated', sleeves: 'long', fit: 'relaxed' }, 'Лён', 'milk'],
  ['Tunic', 'Туника', 'shirt', { neckline: 'v_neck', buttons: 'none', length: 'elongated', sleeves: 'long', fit: 'relaxed' }, 'Лён', 'beige', ['туника']],
  ['Caftan dress', 'Платье-кафтан', 'dress', { garmentForm: 'kaftan', length: 'maxi', neckline: 'v_neck', sleeves: 'long', fit: 'oversized' }, 'Шёлк', 'purple'],
  ['Traditional embroidered vest', 'Традиционный жилет с вышивкой (камзол)', 'jacket', { garmentForm: 'vest', sleeves: 'sleeveless', collar: 'v_neck', buttons: 'none', zipper: 'none', surfaceFinish: 'embroidered', fit: 'regular' }, 'Вельвет', 'burgundy', ['камзол', 'қамзол', 'жилет с вышивкой']],
]);

export const GARMENT_STYLE_CATALOG: readonly GarmentStyleEntry[] = [
  ...DENIM_STYLES,
  ...JEANS_STYLES,
  ...TROUSERS_STYLES,
  ...BLAZERS_SUITS_STYLES,
  ...JACKETS_OUTERWEAR_STYLES,
  ...TSHIRTS_TOPS_STYLES,
  ...SHIRTS_BLOUSES_STYLES,
  ...SWEATERS_KNITWEAR_STYLES,
  ...HOODIES_SWEATSHIRTS_STYLES,
  ...SKIRTS_STYLES,
  ...DRESSES_STYLES,
  ...SHORTS_STYLES,
  ...JUMPSUITS_STYLES,
  ...SPORTSWEAR_STYLES,
  ...UNDERGARMENTS_STYLES,
  ...SWIMWEAR_STYLES,
  ...TRADITIONAL_STYLES,
];

const BY_ID = new Map<string, GarmentStyleEntry>(GARMENT_STYLE_CATALOG.map((s) => [s.id, s]));

export function getGarmentStyleById(id: string | undefined): GarmentStyleEntry | undefined {
  return id ? BY_ID.get(id) : undefined;
}

export function getStylesByCategory(categoryId: GarmentCategoryId): GarmentStyleEntry[] {
  return GARMENT_STYLE_CATALOG.filter((s) => s.categoryId === categoryId);
}

/**
 * Matches a user prompt (EN / RU / KZ) to the most specific garment style in the 468-style master catalog.
 * Prefers longer exact alias matches (e.g. "cropped denim jacket" beats "denim jacket").
 */
export function findGarmentStyleByPrompt(prompt: string): GarmentStyleEntry | undefined {
  const q = prompt.trim().toLowerCase().replace(/ё/g, 'е');
  if (q.length < 3) return undefined;

  let best: GarmentStyleEntry | undefined;
  let bestScore = 0;

  for (const entry of GARMENT_STYLE_CATALOG) {
    for (const rawAlias of entry.aliases) {
      const alias = rawAlias.replace(/ё/g, 'е');
      if (alias.length < 4) continue;
      // Match whole phrase/word boundary so "slip" doesn't match "slipper" and "kilt" doesn't match "quilted"
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(?:^|[^a-zа-я0-9])${escaped}(?:$|[^a-zа-я0-9])`, 'i');
      if (re.test(q)) {
        const score = alias.length + (alias.includes(' ') ? 8 : 0);
        if (score > bestScore) {
          bestScore = score;
          best = entry;
        }
      }
    }
  }

  return best;
}

import type {
  ConstructiveElementGroupId,
  CreateGarmentDetails,
  GarmentConstructionSpecs,
} from '@/features/platform/types';

export interface ConstructiveGroupMeta {
  id: ConstructiveElementGroupId;
  num: number;
  en: string;
  ru: string;
  kz: string;
  minRequired: number;
  multiSelect?: boolean;
}

export interface ConstructiveElementEntry {
  id: string;
  groupId: ConstructiveElementGroupId;
  en: string;
  ru: string;
  /** Exact English tailoring cue for Cloudflare Workers AI FLUX & Gemini AI */
  renderPromptEn: string;
  /** 3D geometry & detail patch applied orthogonally to CreateGarmentDetails */
  detailsPatch: Partial<CreateGarmentDetails>;
  aliases: string[];
}

export const CONSTRUCTIVE_GROUPS: readonly ConstructiveGroupMeta[] = [
  { id: 'collar', num: 1, en: 'Collars', ru: 'Воротники', kz: 'Жағалар', minRequired: 30 },
  { id: 'sleeve', num: 2, en: 'Sleeves', ru: 'Рукава', kz: 'Жеңдер', minRequired: 25 },
  { id: 'cuff', num: 3, en: 'Cuffs', ru: 'Манжеты', kz: 'Манжеттер', minRequired: 15 },
  { id: 'neckline', num: 4, en: 'Necklines', ru: 'Вырезы', kz: 'Ойықтар', minRequired: 20 },
  { id: 'pocket', num: 5, en: 'Pockets', ru: 'Карманы', kz: 'Қалталар', minRequired: 20 },
  { id: 'closure', num: 6, en: 'Closures', ru: 'Застёжки', kz: 'Ілгектер', minRequired: 15 },
  { id: 'waistband', num: 7, en: 'Waistbands & Belts', ru: 'Пояса', kz: 'Белдіктер', minRequired: 15 },
  { id: 'hem', num: 8, en: 'Hems', ru: 'Подолы', kz: 'Етектер', minRequired: 20 },
  { id: 'slit', num: 9, en: 'Slits & Vents', ru: 'Разрезы', kz: 'Жырықтар', minRequired: 10 },
  {
    id: 'decorative',
    num: 10,
    en: 'Decorative Elements',
    ru: 'Декоративные элементы',
    kz: 'Сәндік элементтер',
    minRequired: 30,
    multiSelect: true,
  },
];

type CompactElement = readonly [
  en: string,
  ru: string,
  renderPromptEn: string,
  patch: Partial<CreateGarmentDetails>,
  extraAliases?: readonly string[],
];

function slug(groupId: ConstructiveElementGroupId, en: string): string {
  return `${groupId}__${en
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')}`;
}

function buildGroup(
  groupId: ConstructiveElementGroupId,
  items: readonly CompactElement[],
): ConstructiveElementEntry[] {
  return items.map(([en, ru, renderPromptEn, detailsPatch, extraAliases]) => {
    const ruLower = ru.toLowerCase();
    const ruClean = ruLower.replace(/\s*\([^)]*\)/g, '').trim();
    const slashParts = ruClean
      .split(/\s*\/\s*/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 4);
    const aliases = new Set<string>([
      en.toLowerCase(),
      ruLower,
      ...(ruClean.length >= 4 ? [ruClean] : []),
      ...slashParts,
      ...(extraAliases ?? []).map((a) => a.toLowerCase()),
    ]);
    return {
      id: slug(groupId, en),
      groupId,
      en,
      ru,
      renderPromptEn,
      detailsPatch,
      aliases: [...aliases],
    };
  });
}

// ============================================================================
// 1. ВОРОТНИКИ — COLLARS (32 типов >= 30+)
// ============================================================================
const COLLAR_ELEMENTS = buildGroup('collar', [
  ['Notched lapel', 'Английский воротник (лацканы)', 'crisp notched lapel collar', { collar: 'lapel' }, ['английский воротник', 'лацканы']],
  ['Peak lapel', 'Заострённые лацканы (peak lapel)', 'sharp tailored peak lapel collar', { collar: 'lapel' }, ['острые лацканы', 'пик лацкан']],
  ['Shawl lapel', 'Шаль / шалевый воротник', 'smooth curved satin shawl lapel collar', { collar: 'lapel' }, ['шалевый воротник']],
  ['Mandarin collar', 'Воротник-стойка мандарин', 'structured Mandarin stand collar', { collar: 'stand', neckline: 'mandarin' }, ['мандарин']],
  ['Mao collar', 'Воротник Мао', 'minimalist short Mao stand collar', { collar: 'stand', neckline: 'mandarin' }],
  ['Band / Grandfather collar', 'Воротник-стойка узкий (band)', 'clean narrow band stand collar', { collar: 'stand' }, ['узкая стойка']],
  ['Classic point shirt collar', 'Классический рубашечный воротник', 'crisp classic pointed shirt collar', { collar: 'classic' }, ['рубашечный воротник']],
  ['Spread collar', 'Широкий воротник (spread)', 'wide spread tailored shirt collar', { collar: 'classic' }],
  ['Cutaway collar', 'Разведённый воротник (cutaway)', 'sharp wide cutaway dress shirt collar', { collar: 'classic' }],
  ['Button-down collar', 'Воротник на пуговицах (button-down)', 'button-down Oxford shirt collar', { collar: 'classic', buttons: 'minimal' }],
  ['Club / Rounded collar', 'Закруглённый воротник (club)', 'rounded club collar', { collar: 'classic' }],
  ['Peter Pan collar', 'Воротник Питер Пэн', 'flat rounded Peter Pan collar', { collar: 'classic' }, ['питер пэн']],
  ['Sailor collar', 'Матросский воротник', 'wide flat sailor collar with back flap', { collar: 'classic' }, ['матросский']],
  ['Wingtip / Tuxedo collar', 'Воротник-бабочка (wingtip)', 'formal tuxedo wingtip standing collar', { collar: 'stand' }],
  ['Chelsea collar', 'Воротник Челси', 'elongated pointed Chelsea collar', { collar: 'lapel' }],
  ['Camp / Cuban collar', 'Открытый кубинский воротник (camp)', 'relaxed flat open Cuban camp collar', { collar: 'lapel' }, ['кубинский воротник']],
  ['Convertible collar', 'Отложной воротник-трансформер', 'convertible open-or-closed folded collar', { collar: 'classic' }],
  ['Funnel neck collar', 'Воротник-воронка (funnel neck)', 'structured high funnel neck collar', { collar: 'stand', neckline: 'mock_neck' }, ['воротник воронка']],
  ['High turtleneck collar', 'Высокая горловина (водолазка)', 'folded high turtleneck knit collar', { collar: 'stand', neckline: 'turtleneck' }, ['высокое горло']],
  ['Mock-neck collar', 'Полустойка (mock neck)', 'fitted mid-height mock-neck collar', { collar: 'stand', neckline: 'mock_neck' }, ['полустойка']],
  ['Cowl collar', 'Воротник-хомут (качели)', 'soft draped cowl neck collar', { collar: 'crew', hemline: 'draped' }, ['воротник хомут']],
  ['Roll-neck collar', 'Объёмный воротник с отворотом', 'chunky rolled knit collar', { collar: 'stand', neckline: 'turtleneck' }],
  ['Jabot / Ruffle collar', 'Воротник жабо', 'Victorian tiered ruffled jabot collar', { collar: 'stand', hemline: 'ruffle' }, ['жабо']],
  ['Bertha collar', 'Широкий воротник Берта', 'wide shoulder-draping Bertha cape collar', { collar: 'classic' }],
  ['Puritan collar', 'Широкий пуританский воротник', 'wide crisp white square Puritan collar', { collar: 'classic' }],
  ['Ruff / Frill collar', 'Воротник со сборкой-рюшем', 'gathered Victorian frill standing collar', { collar: 'stand', hemline: 'ruffle' }, ['воротник с рюшами']],
  ['Detachable bib collar', 'Съёмный воротник-манишка', 'statement oversized bib collar', { collar: 'classic' }],
  ['Hooded collar', 'Воротник-капюшон', 'structured attached hood collar', { collar: 'hood', hood: true }, ['воротник капюшон']],
  ['Storm flap / Throat-latch collar', 'Воротник с хлястиком (storm collar)', 'high coat storm collar with buttoned throat latch', { collar: 'stand' }],
  ['Faux-fur / Shearling collar', 'Меховой / овчинный воротник', 'plush contrasting faux-fur turn-down collar', { collar: 'lapel', surfaceFinish: 'faux_fur' }, ['меховой воротник']],
  ['Collarless clean edge', 'Без воротника (чистая горловина)', 'clean minimalist collarless round jewel neckline with zero lapels', { collar: 'crew', neckline: 'collarless' }, ['без воротника', 'collarless']],
  ['Asymmetric wrap collar', 'Асимметричный воротник на запах', 'sculptural asymmetric folded wrap collar', { collar: 'lapel', hemline: 'asymmetric' }],
]);

// ============================================================================
// 2. РУКАВА — SLEEVES (28 типов >= 25+)
// ============================================================================
const SLEEVE_ELEMENTS = buildGroup('sleeve', [
  ['Classic set-in long sleeve', 'Классический втачной длинный рукав', 'tailored set-in long sleeves', { sleeves: 'long', sleeveStyle: 'standard' }],
  ['Short sleeve', 'Короткий рукав', 'clean short sleeves', { sleeves: 'short', sleeveStyle: 'standard' }],
  ['Cap sleeve', 'Рукав-крылышко (cap)', 'delicate short cap sleeves covering shoulder edge', { sleeves: 'short', sleeveStyle: 'standard' }, ['крылышко']],
  ['Flutter sleeve', 'Летящий рукав-волан (flutter)', 'airy flared ruffled flutter sleeves', { sleeves: 'short', sleeveStyle: 'bell' }, ['рукав волан']],
  ['Puff sleeve', 'Рукав-фонарик (puff)', 'voluminous gathered puff sleeves', { sleeves: 'short', sleeveStyle: 'puff' }, ['рукав фонарик', 'фонарики']],
  ['Juliet sleeve', 'Рукав Джульетта (пышное плечо + узкое предплечье)', 'Juliet sleeves puffed at upper arm and fitted to wrist', { sleeves: 'long', sleeveStyle: 'puff' }],
  ['Leg-of-mutton / Gigot sleeve', 'Рукав «жиго» (пышный верх)', 'dramatic leg-of-mutton gigot sleeves', { sleeves: 'long', sleeveStyle: 'puff' }, ['рукав жиго']],
  ['Bishop sleeve', 'Рукав епископа (bishop)', 'voluminous flowing bishop sleeves gathered at wrist cuff', { sleeves: 'long', sleeveStyle: 'bishop' }, ['рукав епископа', 'рукавами епископа', 'епископа']],
  ['Bell sleeve', 'Рукав-колокол (bell)', 'wide flared bell sleeves opening at wrist', { sleeves: 'long', sleeveStyle: 'bell' }, ['рукав колокол']],
  ['Trumpet sleeve', 'Рукав-труба (trumpet)', 'fitted sleeves flaring dramatically below the elbow', { sleeves: 'long', sleeveStyle: 'bell' }],
  ['Raglan sleeve', 'Рукав реглан', 'diagonal-seam raglan sleeves', { sleeves: 'raglan', sleeveStyle: 'standard' }, ['реглан']],
  ['Dolman / Batwing sleeve', 'Рукав «летучая мышь» (dolman)', 'wide draped batwing dolman sleeves', { sleeves: 'dropped', sleeveStyle: 'bishop' }, ['летучая мышь']],
  ['Kimono sleeve', 'Цельнокроеный рукав кимоно', 'wide straight kimono sleeves', { sleeves: 'dropped', sleeveStyle: 'bell' }, ['рукав кимоно']],
  ['Dropped-shoulder sleeve', 'Спущенная линия плеча', 'relaxed dropped-shoulder long sleeves', { sleeves: 'dropped', sleeveStyle: 'standard' }, ['спущенное плечо']],
  ['Lantern / Balloon sleeve', 'Рукав-баллон (lantern)', 'sculptural sculpted balloon lantern sleeves', { sleeves: 'long', sleeveStyle: 'bishop' }, ['рукав баллон']],
  ['Tulip / Petal sleeve', 'Рукав-тюльпан (лепесток)', 'overlapping curved petal tulip short sleeves', { sleeves: 'short', sleeveStyle: 'puff' }],
  ['Cold-shoulder sleeve', 'Рукав с вырезами на плечах (cold-shoulder)', 'long sleeves with open cold-shoulder cut-outs', { sleeves: 'long', sleeveStyle: 'cold_shoulder' }, ['вырезы на плечах']],
  ['Off-shoulder Bardot sleeve', 'Спущенный рукав с открытыми плечами', 'off-shoulder Bardot draped sleeves', { sleeves: 'short', neckline: 'off_shoulder' }],
  ['Cape sleeve', 'Рукав-кейп (накидка)', 'split flowing cape sleeves draping over arms', { sleeves: 'long', sleeveStyle: 'bell' }, ['рукав кейп']],
  ['Split / Slit sleeve', 'Рукав с продольным разрезом', 'dramatic long sleeves with open vertical arm slit', { sleeves: 'long', sleeveStyle: 'bell' }, ['рукав с разрезом']],
  ['Flared cuff sleeve', 'Рукав с расклешённой манжетой', 'slim sleeves with dramatic flared cuffs', { sleeves: 'long', sleeveStyle: 'bell' }],
  ['Three-quarter (3/4) sleeve', 'Рукав три четверти (3/4)', 'tailored three-quarter length sleeves', { sleeves: 'long', sleeveStyle: 'standard' }, ['рукав 3/4', 'три четверти']],
  ['Elbow-length sleeve', 'Рукав до локтя', 'clean elbow-length half sleeves', { sleeves: 'short', sleeveStyle: 'standard' }, ['до локтя']],
  ['Sleeveless armhole', 'Без рукавов (чистая пройма)', 'clean sleeveless cut with tailored armholes', { sleeves: 'sleeveless', sleeveStyle: 'standard' }, ['без рукавов']],
  ['Spaghetti strap', 'Тонкие бретели-спагетти', 'delicate thin spaghetti shoulder straps', { sleeves: 'sleeveless', sleeveStyle: 'spaghetti' }, ['тонкие бретели']],
  ['Wide tank strap', 'Широкие бретели майки', 'clean wide tank shoulder straps', { sleeves: 'sleeveless', sleeveStyle: 'tank' }],
  ['Racerback armhole', 'Спортивная пройма «борцовка»', 'athletic racerback cut-in armholes', { sleeves: 'sleeveless', sleeveStyle: 'racerback' }, ['борцовка']],
  ['One-sleeve asymmetric', 'Один рукав (асимметрия)', 'avant-garde asymmetric single long sleeve leaving one arm bare', { sleeves: 'long', sleeveStyle: 'one_sleeve', neckline: 'one_shoulder' }, ['один рукав']],
]);

// ============================================================================
// 3. МАНЖЕТЫ — CUFFS (17 типов >= 15+)
// ============================================================================
const CUFF_ELEMENTS = buildGroup('cuff', [
  ['Single-button barrel cuff', 'Классическая манжета на 1 пуговице', 'tailored single-button barrel cuffs', { cuffs: 'buttoned', buttons: 'minimal' }],
  ['Double-button tall cuff', 'Высокая манжета на 2 пуговицах', 'elongated double-button tailored cuffs', { cuffs: 'buttoned', buttons: 'minimal' }],
  ['French double cuff', 'Французская манжета под запонки', 'folded French double cuffs with cufflinks', { cuffs: 'buttoned' }, ['французская манжета', 'французскими манжетами', 'французские манжеты']],
  ['Convertible cuff', 'Универсальная манжета (пуговица/запонка)', 'convertible formal shirt cuffs', { cuffs: 'buttoned' }],
  ['Ribbed knit cuff', 'Трикотажная манжета в рубчик', 'snug ribbed-knit elastic cuffs', { cuffs: 'ribbed' }, ['манжета резинка', 'трикотажная манжета']],
  ['Elasticated gathered cuff', 'Собранная манжета на резинке', 'softly gathered elasticated wrist cuffs', { cuffs: 'ribbed' }],
  ['Turn-back folded cuff', 'Отворотная манжета с подворотом', 'wide folded turn-back cuffs', { cuffs: 'buttoned', hemline: 'cuffed' }, ['отворотная манжета']],
  ['Flared bell cuff', 'Расклешённая манжета-волан', 'wide dramatic flared bell cuffs', { cuffs: 'none', sleeveStyle: 'bell' }],
  ['Split / Slit cuff', 'Манжета с разрезом', 'tailored cuffs with crisp side slit opening', { cuffs: 'buttoned' }],
  ['Zippered moto cuff', 'Манжета на металлической молнии', 'exposed metallic zippered moto cuffs', { cuffs: 'none', zipper: 'front_full' }, ['молнии на манжетах']],
  ['Belted trench tab cuff', 'Манжета с хлястиком и пряжкой', 'belted trench sleeve straps with buckles at cuffs', { cuffs: 'buttoned' }, ['хлястики на рукавах']],
  ['Contrast-trim cuff', 'Контрастная манжета с кантом', 'crisp contrast-piped tailored cuffs', { cuffs: 'buttoned' }],
  ['Lace-trimmed cuff', 'Манжета с кружевной отделкой', 'delicate scalloped lace-trimmed sleeve cuffs', { cuffs: 'none', laceZones: ['sleeves'] }, ['кружевные манжеты']],
  ['Ruffled frill cuff', 'Манжета с оборкой / рюшем', 'romantic ruffled frill cuffs', { cuffs: 'none', hemline: 'ruffle' }],
  ['Raw frayed denim cuff', 'Необработанная манжета с бахромой', 'raw frayed-edge denim cuffs', { cuffs: 'raw' }, ['необработанный край манжет']],
  ['Thumbhole athletic cuff', 'Спортивная манжета с прорезью для пальца', 'elongated athletic cuffs with thumbholes', { cuffs: 'ribbed' }],
  ['Clean hemmed no-cuff', 'Без манжет (чистый край)', 'clean minimal straight hemmed sleeve ends without cuffs', { cuffs: 'none' }, ['без манжет']],
]);

// ============================================================================
// 4. ВЫРЕЗЫ — NECKLINES (22 типа >= 20+)
// ============================================================================
const NECKLINE_ELEMENTS = buildGroup('neckline', [
  ['Crew round neckline', 'Классический круглый вырез (crew)', 'classic close-fitting crew round neckline', { neckline: 'crew', collar: 'crew' }, ['круглый вырез']],
  ['Jewel high-round neckline', 'Вырез «под горло» (jewel)', 'clean collarless jewel neckline sitting at collarbone', { neckline: 'collarless', collar: 'crew' }],
  ['Classic V-neck', 'V-образный вырез', 'clean crisp V-neckline', { neckline: 'v_neck', collar: 'v_neck' }, ['v вырез', 'v-вырез']],
  ['Deep plunge V-neck', 'Глубокий декольтированный V-вырез', 'dramatic deep plunging V-neckline', { neckline: 'v_neck', collar: 'v_neck' }, ['глубокий вырез']],
  ['Scoop neckline', 'Глубокий округлый вырез (scoop)', 'open curved scoop neckline', { neckline: 'scoop', collar: 'crew' }],
  ['U-shaped neckline', 'U-образный вырез', 'deep structured U-shaped neckline', { neckline: 'scoop', collar: 'crew' }],
  ['Square neckline', 'Квадратный вырез (каре)', 'crisp architectural square neckline', { neckline: 'square', collar: 'crew' }, ['каре', 'квадратный вырез']],
  ['Sweetheart neckline', 'Вырез «сердечко» (sweetheart)', 'romantic curved sweetheart bodice neckline', { neckline: 'strapless', collar: 'v_neck' }, ['вырез сердечко']],
  ['Boat / Bateau neckline', 'Вырез «лодочка» (boat neck)', 'wide graceful boat bateau neckline across collarbones', { neckline: 'boat', collar: 'crew' }, ['лодочка']],
  ['Sabrina wide neckline', 'Широкий вырез Сабрина', 'wide elegant Sabrina neckline extending to shoulder tips', { neckline: 'boat', collar: 'crew' }],
  ['Queen Anne neckline', 'Вырез «Королева Анна»', 'high-back Queen Anne framed sweetheart neckline', { neckline: 'square', collar: 'stand' }],
  ['Halter neckline', 'Вырез халтер (через шею)', 'wrap-around halter neckline leaving shoulders bare', { neckline: 'halter', sleeves: 'sleeveless' }, ['халтер']],
  ['Off-shoulder Bardot', 'Открытые плечи (Бардо)', 'straight off-shoulder Bardot neckline exposing collarbones and shoulders', { neckline: 'off_shoulder' }, ['открытые плечи', 'бардо']],
  ['One-shoulder asymmetric', 'Асимметричный вырез на одно плечо', 'diagonal one-shoulder asymmetric neckline', { neckline: 'one_shoulder' }, ['на одно плечо']],
  ['Strapless straight neckline', 'Без бретелей (прямой лиф)', 'clean straight strapless neckline', { neckline: 'strapless', sleeves: 'sleeveless' }, ['без бретелей']],
  ['Bandeau bustier neckline', 'Бандо / бюстье', 'contoured strapless bandeau bustier neckline', { neckline: 'strapless', sleeves: 'sleeveless' }],
  ['Cowl draped neckline', 'Вырез «качели» (драпировка)', 'soft fluid bias-draped cowl neckline', { neckline: 'scoop', hemline: 'draped' }, ['вырез качели']],
  ['Keyhole neckline', 'Вырез-капля (keyhole)', 'high neckline with centered teardrop keyhole cut-out', { neckline: 'crew', hemline: 'cut_out' }, ['вырез капля']],
  ['Illusion sheer neckline', 'Прозрачная вставка в зоне декольте (illusion)', 'sheer tulle illusion yoke neckline', { neckline: 'crew', surfaceFinish: 'sheer' }],
  ['High turtleneck neckline', 'Высокая закрытая горловина', 'fitted high turtleneck neckline', { neckline: 'turtleneck', collar: 'stand' }],
  ['Surplice wrap V-neckline', 'Вырез на запах (surplice)', 'overlapping diagonal wrap surplice V-neckline', { neckline: 'v_neck', hemline: 'wrap' }],
  ['Corset lace-up neckline', 'Вырез со шнуровкой спереди', 'front lace-up grommet neckline', { neckline: 'v_neck', collar: 'v_neck' }, ['шнуровка на вырезе']],
]);

// ============================================================================
// 5. КАРМАНЫ — POCKETS (22 типа >= 20+)
// ============================================================================
const POCKET_ELEMENTS = buildGroup('pocket', [
  ['Classic square patch pockets', 'Классические накладные карманы', 'clean stitched square patch pockets', { pockets: 'patch' }, ['накладные карманы']],
  ['Rounded patch pockets', 'Закруглённые накладные карманы', 'tailored rounded-bottom patch pockets', { pockets: 'patch' }],
  ['Flap patch pockets', 'Карманы с клапанами', 'tailored pockets with crisp buttoned flaps', { pockets: 'patch' }, ['карманы с клапанами']],
  ['Bellows safari pockets', 'Объёмные карманы-портфели (сафари)', 'expandable pleated safari bellows pockets', { pockets: 'cargo' }, ['карманы портфели']],
  ['3D Cargo utility pockets', 'Объёмные карманы карго', 'dimensional 3D cargo utility flap pockets', { pockets: 'cargo' }, ['карманы карго', 'карманами карго', 'карго']],
  ['Single welt pocket', 'Прорезной карман с листочкой', 'minimalist tailored single-welt pocket', { pockets: 'welt' }, ['прорезной карман', 'с листочкой']],
  ['Double-welt besom pocket', 'Прорезной карман в рамку (besom)', 'crisp tailored double-welt besom pockets', { pockets: 'welt' }, ['в рамку']],
  ['Jetted piped pocket', 'Карман с контрастным кантом', 'piped jetted tailored pockets', { pockets: 'welt' }],
  ['Slant angled side pockets', 'Косые боковые карманы', 'clean slanted angled side entry pockets', { pockets: 'welt' }, ['косые карманы']],
  ['On-seam hidden pockets', 'Потайные карманы в боковых швах', 'invisible in-seam side pockets', { pockets: 'none' }, ['карманы в швах']],
  ['Five-pocket denim scoop', 'Классические джинсовые карманы (5-pocket)', 'classic 5-pocket curved denim scoop pockets with rivets', { pockets: 'patch' }],
  ['Coin / Watch pocket', 'Маленький часовой карман (coin pocket)', 'mini denim coin watch pocket with rivets', { pockets: 'patch' }],
  ['Kangaroo muff pocket', 'Карман-кенгуру спереди', 'front pullover kangaroo muff pocket', { pockets: 'kangaroo' }, ['карман кенгуру']],
  ['Zippered welt pockets', 'Прорезные карманы на молнии', 'sleek exposed metallic zippered pockets', { pockets: 'welt', zipper: 'front_full' }, ['карманы на молнии']],
  ['Tailored breast chest pocket', 'Нагрудный карман-листочка', 'single tailored left breast welt chest pocket', { pockets: 'welt' }, ['нагрудный карман']],
  ['Dual buttoned chest pockets', 'Два нагрудных кармана с клапанами', 'symmetrical dual buttoned chest flap pockets', { pockets: 'patch' }],
  ['Tailored ticket pocket', 'Дополнительный карман для билета (ticket pocket)', 'British tailored flap pocket with mini ticket pocket above', { pockets: 'welt' }],
  ['Carpenter utility loop pocket', 'Карманы карпентер с петлёй', 'utility carpenter side pockets with hammer loop', { pockets: 'cargo' }],
  ['Heart-shaped patch pockets', 'Фигурные карманы-сердечки', 'playful heart-shaped stitched patch pockets', { pockets: 'patch' }],
  ['Back patch jeans pockets', 'Задние накладные карманы с отстрочкой', 'classic stitched rear patch pockets', { pockets: 'patch' }],
  ['Drawstring pouch pocket', 'Карман-мешочек на кулиске', 'technical cinched drawstring utility pockets', { pockets: 'cargo' }],
  ['No pockets (clean minimal)', 'Без карманов (чистый силуэт)', 'completely pocketless ultra-clean minimalist silhouette', { pockets: 'none' }, ['без карманов']],
]);

// ============================================================================
// 6. ЗАСТЁЖКИ — CLOSURES (17 типов >= 15+)
// ============================================================================
const CLOSURE_ELEMENTS = buildGroup('closure', [
  ['Single-breasted buttons', 'Однобортная застёжка на пуговицы', 'tailored single-breasted front button closure', { doubleBreasted: false, buttons: 'minimal', zipper: 'none' }, ['однобортный', 'однобортная', 'single-breasted']],
  ['Double-breasted buttons', 'Двубортная застёжка (2 ряда пуговиц)', 'structured double-breasted front closure with two parallel rows of buttons', { doubleBreasted: true, buttons: 'horn', zipper: 'none' }, ['двубортный', 'двубортная', 'double-breasted']],
  ['Concealed fly-front placket', 'Супатная (потайная) застёжка', 'clean concealed hidden-placket front closure', { buttons: 'concealed', zipper: 'none' }, ['потайная застёжка', 'супатная']],
  ['Full exposed metal zipper', 'Сквозная металлическая молния спереди', 'full-length exposed metallic front zipper', { zipper: 'front_full', buttons: 'none' }, ['молния спереди']],
  ['Two-way separating zipper', 'Двусторонняя (двухзамковая) молния', 'sleek two-way double-pull metallic front zipper', { zipper: 'front_full', buttons: 'none' }, ['двусторонняя молния']],
  ['Half-zip / Quarter-zip', 'Короткая молния до середины груди (half-zip)', 'sporty metallic half-zip front placket', { zipper: 'half_zip', buttons: 'none' }, ['половинная молния', 'half-zip']],
  ['Invisible side/back zipper', 'Потайная молния сбоку / сзади', 'clean invisible concealed side-seam zipper', { zipper: 'hidden_side', buttons: 'none' }, ['потайная молния']],
  ['Asymmetric moto zipper', 'Косая молния (как на косухе)', 'diagonal asymmetric exposed metallic biker zipper', { zipper: 'front_full', buttons: 'none' }, ['косая молния']],
  ['Metal press snaps', 'Металлические кнопки', 'polished metallic snap-button front fasteners', { buttons: 'metal', zipper: 'none' }, ['на кнопках']],
  ['Horn toggle duffle closures', 'Клыки-клеванты (дафлкот)', 'classic horn toggle loops and leather tabs', { buttons: 'horn', zipper: 'none' }, ['клеванты', 'клыки']],
  ['Hook-and-eye closure', 'Потайные крючки', 'minimalist concealed hook-and-eye front closure', { buttons: 'concealed', zipper: 'none' }, ['на крючках']],
  ['Corset ribbon lace-up', 'Корсетная шнуровка на люверсах', 'structured corset ribbon lace-up closure through metal eyelets', { buttons: 'none', zipper: 'none' }, ['корсетная шнуровка']],
  ['Wrap tie ribbon closure', 'Завязки на запах', 'side tie-wrap ribbon closure', { buttons: 'none', zipper: 'none', hemline: 'wrap', belted: true }, ['на завязках']],
  ['Belt-only open wrap', 'Без пуговиц — фиксация поясом', 'buttonless open wrap front secured solely by waist belt', { buttons: 'none', zipper: 'none', belted: true }],
  ['Chinese frog knot buttons', 'Воздушные петли и узелки (мандарин)', 'ornate braided silk frog knot closures', { buttons: 'minimal', zipper: 'none' }, ['узелки мандарин']],
  ['D-ring buckle straps', 'Ремешки с металлическими пряжками', 'utilitarian metallic D-ring buckle strap closures', { buttons: 'metal', zipper: 'none' }],
  ['Pull-on seamless (no closure)', 'Без застёжки (надевается через голову)', 'clean seamless pull-on construction with no visible fasteners', { buttons: 'none', zipper: 'none' }, ['без застёжки']],
]);

// ============================================================================
// 7. ПОЯСА — WAISTBANDS & BELTS (17 типов >= 15+)
// ============================================================================
const WAISTBAND_ELEMENTS = buildGroup('waistband', [
  ['Classic tailored waistband', 'Классический притачной пояс', 'clean structured tailored waistband', { waistRise: 'mid' }],
  ['Denim belt-loop waistband', 'Джинсовый пояс со шлёвками', 'topstitched denim waistband with belt loops and metal button', { buttons: 'metal' }],
  ['Self-fabric tie belt', 'Мягкий пояс-лента из основной ткани', 'matching self-fabric waist tie belt knotted at waist', { belted: true }, ['пояс из ткани', 'мягкий пояс']],
  ['Structured buckle belt', 'Ремень с металлической пряжкой', 'structured waist belt with polished metallic buckle', { belted: true }, ['ремень с пряжкой']],
  ['Wide corset waist cincher', 'Широкий корсетный пояс', 'sculpted wide boned corset waist cincher', { belted: true, fit: 'slim' }, ['корсетный пояс']],
  ['Obi wrap sash belt', 'Широкий пояс-оби (обёртка)', 'wide sculptural folded obi wrap waist sash', { belted: true }, ['пояс оби']],
  ['Paperbag ruffled waistband', 'Пояс «пэйпербэг» со сборкой и бантом', 'high-waisted gathered paperbag waistband with tie belt', { waistRise: 'high', belted: true }, ['пэйпербэг', 'paperbag']],
  ['Elasticated drawstring waist', 'Эластичный пояс на кулиске со шнурком', 'comfortable elasticated waist with woven drawstring cord', { fit: 'relaxed' }, ['пояс на резинке', 'кулиска']],
  ['Smocked shirred waistband', 'Широкий пояс-резинка (сборка smocked)', 'wide stretch smocked shirred waistband', { surfaceFinish: 'ribbed' }],
  ['Ribbed knit waistband', 'Трикотажный пояс в рубчик', 'snug ribbed-knit waistband', { surfaceFinish: 'ribbed' }],
  ['Contoured curved yoke waist', 'Фигурная кокетка по талии', 'anatomical contoured V-shaped yoke waistband', { waistRise: 'mid' }],
  ['Dropped low-rise waistband', 'Заниженный пояс на бёдрах', 'low-rise waistband resting on hip bones', { waistRise: 'low' }],
  ['Empire under-bust seam', 'Завышенная линия талии «ампир»', 'elevated empire waist seam directly beneath the bust', { waistRise: 'ultra_high' }, ['талия ампир']],
  ['Metallic chain waist belt', 'Пояс-цепь из металла', 'draped metallic link chain belt at the waist', { belted: true }, ['пояс цепь']],
  ['Utilitarian webbing D-ring belt', 'Стропа с тактической пряжкой', 'utility canvas webbing waist belt with D-ring buckle', { belted: true }],
  ['Sculpted peplum waist', 'Пояс с баской (peplum)', 'defined waist flaring into a sculpted peplum ruffle', { hemline: 'peplum' }, ['пояс с баской']],
  ['Clean invisible faced waist', 'Гладкий внутренний пояс без шва', 'clean minimalist seamless faced waistband', { belted: false }],
]);

// ============================================================================
// 8. ПОДОЛЫ — HEMS (22 типа >= 20+)
// ============================================================================
const HEM_ELEMENTS = buildGroup('hem', [
  ['Straight tailored hem', 'Прямой классический подол', 'crisp straight tailored hem', { hemline: 'standard' }],
  ['Blind invisible dress hem', 'Потайная подгибка (невидимый шов)', 'couture invisible blind-stitched hem', { hemline: 'standard' }],
  ['Raw frayed denim hem', 'Необработанный край с бахромой (raw hem)', 'raw distressed frayed-edge hem', { hemline: 'raw', cuffs: 'raw' }, ['необработанный подол', 'raw hem']],
  ['Rolled cuffed hem', 'Подвёрнутый край (cuffed)', 'neat rolled-up cuffed hems', { hemline: 'cuffed' }, ['подвёрнутый низ']],
  ['Wide folded turn-up hem', 'Широкий фиксированный отворот (folded)', 'statement wide folded turn-up denim cuffs', { hemline: 'folded' }, ['широкий подворот']],
  ['Asymmetric diagonal hem', 'Асимметричный диагональный подол', 'dramatic diagonal asymmetric hemline', { hemline: 'asymmetric', skirtSilhouette: 'asymmetric' }, ['асимметричный подол']],
  ['High-low cascade hem', 'Подол high-low (короче спереди, длиннее сзади)', 'cascading high-low hemline shorter in front and sweeping longer in back', { hemline: 'high_low', skirtSilhouette: 'high_low' }, ['high-low']],
  ['Handkerchief pointed hem', 'Подол «платок» с острыми углами', 'fluid draped handkerchief hem with pointed corners', { hemline: 'asymmetric' }, ['подол платок']],
  ['Scalloped lace-edged hem', 'Фигурный фестонный край с кружевом', 'delicate scalloped lace-trimmed bottom hem', { laceZones: ['hem'] }, ['фестонный край', 'кружевной подол']],
  ['Ruffled flounced hem', 'Подол с широким воланом / оборкой', 'playful ruffled flounced bottom hem', { hemline: 'ruffle' }, ['волан по низу']],
  ['Peplum flared waist hem', 'Баска по нижнему краю (peplum)', 'tailored waist-flared peplum hemline', { hemline: 'peplum' }, ['баска']],
  ['Tiered gathered hem', 'Ярусный подол со сборками', 'multi-tiered gathered skirt hemline', { skirtSilhouette: 'tiered' }, ['ярусный подол']],
  ['Lettuce wavy merrow hem', 'Волнистый край «салат» (lettuce hem)', 'delicate curly wavy lettuce-edge overlock hem', { hemline: 'ruffle' }, ['волнистый край']],
  ['Bubble tucked balloon hem', 'Подвёрнутый объёмный подол-баллон (bubble)', 'voluminous tucked-under bubble balloon hem', { skirtSilhouette: 'bubble' }, ['подол баллон']],
  ['Curved shirttail hem', 'Закруглённый рубашечный низ (shirttail)', 'classic curved rounded shirttail hemline', { hemline: 'standard' }],
  ['Ribbed knit band hem', 'Трикотажная резинка по низу', 'snug ribbed-knit bottom waistband hem', { cuffs: 'ribbed' }],
  ['Drawstring cinched toggle hem', 'Низ на кулиске со стопперами', 'adjustable cinched bungee-cord drawstring hem', { hemline: 'standard' }, ['низ на кулиске']],
  ['Fringe / Tassel hem', 'Подол с бахромой', 'long swaying fringe tassel hemline', { hemline: 'raw' }, ['подол с бахромой']],
  ['Split ankle / hem notches', 'Подол с разрезами по краю', 'crisp open split-hem bottom edges', { hemline: 'split' }, ['разрезы по подолу']],
  ['Sharkbite pointed sides hem', 'Подол «акулий зуб» (удлинённые бока)', 'draped sharkbite hemline dipping longer at both sides', { hemline: 'asymmetric' }],
  ['Knife-pleated hem', 'Плиссированный край', 'crisp knife-pleated bottom hem', { skirtSilhouette: 'pleated', surfaceFinish: 'pleated' }],
  ['Cropped boxy straight hem', 'Укороченный прямой край (cropped)', 'crisp waist-cropped boxy straight hem', { length: 'cropped', hemline: 'standard' }],
]);

// ============================================================================
// 9. РАЗРЕЗЫ — SLITS & VENTS (12 типов >= 10+)
// ============================================================================
const SLIT_ELEMENTS = buildGroup('slit', [
  ['Center back tailored vent', 'Одна шлица сзади по центру', 'classic tailored center-back vent slit', { hemline: 'split' }, ['шлица сзади']],
  ['Double side back vents', 'Две боковые шлицы сзади (британский крой)', 'tailored twin side-back jacket vents', { hemline: 'split' }, ['две шлицы']],
  ['High side thigh slit', 'Высокий разрез по бедру сбоку', 'dramatic high side thigh slit', { skirtSilhouette: 'slit', hemline: 'split' }, ['высокий разрез', 'высоким разрезом', 'разрезом сбоку', 'разрез сбоку']],
  ['Front center slit', 'Разрез спереди по центру', 'crisp straight center-front walking slit', { skirtSilhouette: 'slit', hemline: 'split' }, ['разрез спереди']],
  ['Double front slits', 'Два симметричных разреза спереди', 'twin symmetrical front walking slits', { skirtSilhouette: 'slit', hemline: 'split' }],
  ['Ankle inner split hem', 'Внутренние разрезы у щиколотки', 'inner-ankle vertical split hems on trousers/jeans', { hemline: 'split' }, ['разрезы у щиколотки']],
  ['Ankle front split hem', 'Передние разрезы на штанинах', 'tailored front-crease ankle split hems', { hemline: 'split' }],
  ['Sleeve cuff slit', 'Разрезы на манжетах рукавов', 'tailored vertical slits at sleeve cuffs', { hemline: 'split' }],
  ['Keyhole chest cut-out', 'Фигурный вырез-капля на груди', 'centered front chest keyhole cut-out', { hemline: 'cut_out' }],
  ['Waist side cut-outs', 'Боковые вырезы на талии', 'modern architectural side-waist cut-outs', { hemline: 'cut_out' }, ['вырезы на талии']],
  ['Open back cut-out / slit', 'Открытый разрез / вырез на спине', 'dramatic open back slit cut-out', { hemline: 'backless' }, ['вырез на спине']],
  ['Closed (no slits / vents)', 'Без разрезов и шлиц', 'clean closed construction with no slits or vents', { hemline: 'standard' }, ['без разрезов']],
]);

// ============================================================================
// 10. ДЕКОРАТИВНЫЕ ЭЛЕМЕНТЫ — DECORATIVE ELEMENTS (34 типа >= 30+)
// ============================================================================
const DECORATIVE_ELEMENTS = buildGroup('decorative', [
  ['Satin ribbon bow', 'Атласный бант', 'delicate satin ribbon bow detail', {}],
  ['Oversized butterfly bow', 'Объёмный кутюрный бант-бабочка', 'statement oversized sculptural butterfly bow', {}],
  ['Velvet tie bow', 'Бархатный бант', 'plush velvet ribbon bow accent', {}],
  ['Pearl buttons & beading', 'Жемчужные пуговицы и россыпь жемчуга', 'luminous white pearl buttons and delicate pearl beading', { buttons: 'minimal' }, ['жемчуг', 'жемчугом', 'жемчужными пуговицами']],
  ['Crystal rhinestones', 'Россыпь страз и кристаллов', 'sparkling faceted crystal rhinestones scattered over fabric', { pattern: 'rhinestones' }, ['стразы', 'кристаллы']],
  ['All-over sequins', 'Отделка пайетками', 'shimmering couture sequin embellishment', { surfaceFinish: 'sequin' }, ['пайетки']],
  ['Scalloped lace trim', 'Кружевная отделка с фестонами', 'delicate scalloped lace trim accents', { laceZones: ['hem', 'neckline'] }, ['кружевная отделка']],
  ['Guipure lace inserts', 'Вставки из рельефного гипюра', 'floral guipure lace paneling inserts', { surfaceFinish: 'lace' }, ['гипюр']],
  ['Eyelet broderie anglaise', 'Английская вышивка ришелье', 'perforated broderie anglaise eyelet embroidery', { surfaceFinish: 'embroidered' }, ['ришелье']],
  ['3D fabric rosette flower', 'Объёмный 3D-цветок (роза)', 'sculpted 3D couture fabric rose rosette appliqué', {}, ['объемный цветок']],
  ['Botanical floral embroidery', 'Цветочная гладьевая вышивка', 'intricate botanical silk thread floral embroidery', { surfaceFinish: 'embroidered' }, ['цветочная вышивка']],
  ['Kazakh / Ethnic gold embroidery', 'Национальный золотой орнамент (ою-өрнек)', 'ornate gold metallic Kazakh traditional oyu-ornek embroidery', { surfaceFinish: 'embroidered' }, ['ою-өрнек', 'орнамент', 'қазақша ою']],
  ['Metallic pyramid studs', 'Металлические клёпки и шипы', 'polished metallic stud rivets along seams', {}, ['клёпки']],
  ['Silver grommet eyelets', 'Металлические люверсы', 'industrial silver metal grommet eyelets', {}, ['люверсы']],
  ['Draped silver chain accent', 'Декоративная металлическая цепочка', 'draped polished silver decorative chain', {}, ['цепочка']],
  ['Contrast topstitching', 'Контрастная отстрочка швов', 'crisp contrast couture topstitching along every seam', {}, ['контрастная строчка']],
  ['Satin piping cord trim', 'Контрастный кант по краям', 'tailored contrast satin cord piping trim', {}, ['кант']],
  ['Knife pleats', 'Чёткие плоские складки (knife pleats)', 'crisp architectural knife pleats', { surfaceFinish: 'pleated', skirtSilhouette: 'pleated' }],
  ['Accordion micro-pleats', 'Мелкая плиссировка-гофре', 'fine fluid accordion micro-pleats', { surfaceFinish: 'pleated', skirtSilhouette: 'pleated' }, ['гофре']],
  ['Sculpted ruching', 'Драпировка-сборка (ruching)', 'figure-sculpting gathered ruching folds', { hemline: 'ruched' }, ['сборка ruching']],
  ['Honeycomb smocking', 'Эластичная вафельная сборка (smocking)', 'textured honeycomb smocked panels', { hemline: 'smocked' }],
  ['Fluid cowl draping', 'Свободная скульптурная драпировка', 'soft fluid bias-cut couture draping', { hemline: 'draped' }, ['драпировка']],
  ['Tiered ruffles & frills', 'Воздушные оборки и рюши', 'romantic layered ruffles and frills', { hemline: 'ruffle' }, ['рюши', 'оборки']],
  ['Swaying fringe & tassels', 'Бахрома и кисти', 'long kinetic decorative fringe and tassels', {}, ['бахрома']],
  ['Ostrich feather trim', 'Отделка перьями страуса', 'glamorous wispy ostrich feather trim along edges', {}, ['перья']],
  ['Faux-fur cuff & collar trim', 'Меховая оторочка', 'plush tonal faux-fur trim on collar and cuffs', { surfaceFinish: 'faux_fur' }, ['меховая отделка']],
  ['Diamond quilted stitching', 'Ромбовидная стёжка', 'precision diamond-pattern quilted stitching', { surfaceFinish: 'quilted' }, ['ромбовидная стёжка']],
  ['Color-block patchwork panels', 'Декоративный пэчворк', 'contrasting geometric patchwork fabric panels', { surfaceFinish: 'patchwork' }, ['пэчворк']],
  ['Distressed whiskers & rips', 'Потёртости и рваные эффекты', 'authentic worn distressed denim whiskering and ripped details', { surfaceFinish: 'ripped' }, ['потёртости']],
  ['Raw couture frayed seams', 'Наружные необработанные швы', 'avant-garde exposed raw-edge frayed couture seams', { hemline: 'raw' }],
  ['Shoulder epaulette tabs', 'Погоны на плечах (эполеты)', 'structured buttoned shoulder epaulette tabs', {}, ['погоны', 'эполеты']],
  ['Couture safety-pin brooch', 'Кутюрная булавка-брошь', 'oversized metallic couture safety-pin brooch accent', {}],
  ['Embroidered monogram crest', 'Вышитый герб / монограмма', 'tailored gold-thread embroidered chest crest emblem', { pattern: 'monogram' }, ['монограмма', 'герб']],
  ['Corset satin ribbon lacing', 'Декоративная шнуровка лентой', 'intricate satin ribbon corset lacing detail', {}],
]);

export const CONSTRUCTIVE_ELEMENT_CATALOG: readonly ConstructiveElementEntry[] = [
  ...COLLAR_ELEMENTS,
  ...SLEEVE_ELEMENTS,
  ...CUFF_ELEMENTS,
  ...NECKLINE_ELEMENTS,
  ...POCKET_ELEMENTS,
  ...CLOSURE_ELEMENTS,
  ...WAISTBAND_ELEMENTS,
  ...HEM_ELEMENTS,
  ...SLIT_ELEMENTS,
  ...DECORATIVE_ELEMENTS,
];

const BY_ID = new Map<string, ConstructiveElementEntry>(
  CONSTRUCTIVE_ELEMENT_CATALOG.map((el) => [el.id, el]),
);

export function getConstructiveElementById(id: string | undefined): ConstructiveElementEntry | undefined {
  return id ? BY_ID.get(id) : undefined;
}

export function getConstructiveElementsByGroup(
  groupId: ConstructiveElementGroupId,
): ConstructiveElementEntry[] {
  return CONSTRUCTIVE_ELEMENT_CATALOG.filter((el) => el.groupId === groupId);
}

const GROUP_FIELD_MAP: Record<Exclude<ConstructiveElementGroupId, 'decorative'>, keyof GarmentConstructionSpecs> = {
  collar: 'collarType',
  sleeve: 'sleeveType',
  cuff: 'cuffType',
  neckline: 'necklineType',
  pocket: 'pocketType',
  closure: 'closureType',
  waistband: 'waistbandType',
  hem: 'hemType',
  slit: 'slitType',
};

/**
 * Orthogonally applies a Section 18 constructive element onto CreateGarmentDetails
 * WITHOUT clobbering unrelated constructive elements already set by the user!
 */
export function applyConstructiveElement(
  details: CreateGarmentDetails,
  entry: ConstructiveElementEntry,
): Partial<CreateGarmentDetails> {
  const prevConstruction: GarmentConstructionSpecs = { ...(details.construction ?? {}) };
  let nextConstruction: GarmentConstructionSpecs;

  if (entry.groupId === 'decorative') {
    const prevList = prevConstruction.decorativeTypes ?? [];
    const exists = prevList.includes(entry.id);
    const nextList = exists
      ? prevList.filter((x) => x !== entry.id)
      : [...prevList, entry.id].slice(-6);
    nextConstruction = { ...prevConstruction, decorativeTypes: nextList };
    if (exists) {
      // Removing a decorative element simply unregisters it from construction
      return { construction: nextConstruction };
    }
  } else {
    const field = GROUP_FIELD_MAP[entry.groupId];
    const current = prevConstruction[field];
    if (current === entry.id) {
      // Toggle off cleanly
      nextConstruction = { ...prevConstruction, [field]: undefined };
      return { construction: nextConstruction };
    }
    nextConstruction = { ...prevConstruction, [field]: entry.id };
  }

  // Merge laceZones additively if both existing & new patch specify lace zones
  const mergedLace =
    entry.detailsPatch.laceZones && details.laceZones
      ? [...new Set([...details.laceZones, ...entry.detailsPatch.laceZones])]
      : entry.detailsPatch.laceZones;

  return {
    ...entry.detailsPatch,
    ...(mergedLace ? { laceZones: mergedLace } : {}),
    construction: nextConstruction,
  };
}

/**
 * Scans a natural-language prompt (EN/RU/KZ) for Section 18 constructive elements across ALL 10 groups.
 * Returns matched elements (best 1 per single-select group + up to 4 decorative elements) for combinatorial stacking.
 */
export function parseConstructiveElementsFromPrompt(prompt: string): ConstructiveElementEntry[] {
  const q = prompt.trim().toLowerCase().replace(/ё/g, 'е');
  if (q.length < 3) return [];

  const bestSingle = new Map<ConstructiveElementGroupId, { entry: ConstructiveElementEntry; score: number }>();
  const decorHits: { entry: ConstructiveElementEntry; score: number }[] = [];

  for (const entry of CONSTRUCTIVE_ELEMENT_CATALOG) {
    let entryBest = 0;
    for (const rawAlias of entry.aliases) {
      const alias = rawAlias.replace(/ё/g, 'е');
      if (alias.length < 4) continue;
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(?:^|[^a-zа-я0-9])${escaped}(?:$|[^a-zа-я0-9])`, 'i');
      if (re.test(q)) {
        const score = alias.length + (alias.includes(' ') ? 8 : 0);
        if (score > entryBest) entryBest = score;
      }
    }
    if (entryBest === 0) continue;

    if (entry.groupId === 'decorative') {
      decorHits.push({ entry, score: entryBest });
    } else {
      const prev = bestSingle.get(entry.groupId);
      if (!prev || entryBest > prev.score) {
        bestSingle.set(entry.groupId, { entry, score: entryBest });
      }
    }
  }

  decorHits.sort((a, b) => b.score - a.score);
  return [
    ...[...bestSingle.values()].map((x) => x.entry),
    ...decorHits.slice(0, 4).map((x) => x.entry),
  ];
}

/**
 * Turns active Section 18 constructive specs into concise English tailoring phrases for FLUX & Gemini.
 */
export function summarizeConstructionEn(construction?: GarmentConstructionSpecs): string[] {
  if (!construction) return [];
  const phrases: string[] = [];
  const singleIds = [
    construction.collarType,
    construction.necklineType,
    construction.sleeveType,
    construction.cuffType,
    construction.pocketType,
    construction.closureType,
    construction.waistbandType,
    construction.hemType,
    construction.slitType,
  ];
  for (const id of singleIds) {
    const hit = getConstructiveElementById(id);
    if (hit) phrases.push(hit.renderPromptEn);
    else if (id && id.trim().length > 2) phrases.push(id.replace(/_/g, ' '));
  }
  for (const id of construction.decorativeTypes ?? []) {
    const hit = getConstructiveElementById(id);
    if (hit) phrases.push(hit.renderPromptEn);
    else if (id && id.trim().length > 2) phrases.push(id.replace(/_/g, ' '));
  }
  return phrases;
}
